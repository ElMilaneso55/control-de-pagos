/* ==========================================================================
   CORE / SYNC: Autenticación con Google y respaldo privado en Firestore
   Cada usuario guarda sus datos en: users/{uid}/app/state
   Si no inicia sesión (o abre en file://), la app funciona en modo local.
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  const { firebaseConfig, FIREBASE_CONFIGURED, IS_FILE_PROTOCOL, MAX_CLOUD_BYTES } = App.config;
  const { flashSaved, estimateBytes, formatBytes } = App.utils;

  let db = null;
  let auth = null;
  let currentUser = null;
  let userDocRef = null;
  let unsubscribe = null;
  let initialized = false;
  let startupPromptShown = false;
  let lastLocalWriteId = null;
  let pendingRemoteState = null;

  function showStartupPrompt() {
    if (startupPromptShown || currentUser) return;
    startupPromptShown = true;
    if (App.modals && App.modals.openAccountModal) {
      App.modals.openAccountModal(true);
    }
  }

  function isSignedIn() {
    return !!currentUser;
  }

  function getUser() {
    return currentUser;
  }

  function refreshAccountUI() {
    const btn = document.getElementById('accountBtn');
    const avatar = document.getElementById('accountAvatar');
    const label = document.getElementById('accountLabel');

    if (btn && avatar && label) {
      if (currentUser) {
        btn.classList.add('is-online');
        const firstName = (currentUser.displayName || currentUser.email || 'Cuenta').split(' ')[0];
        label.textContent = firstName;
        if (currentUser.photoURL) {
          avatar.innerHTML = '<img class="avatar" src="' + App.utils.esc(currentUser.photoURL) + '" alt="">';
        } else {
          avatar.textContent = firstName.charAt(0).toUpperCase();
        }
      } else {
        btn.classList.remove('is-online');
        avatar.textContent = 'L';
        label.textContent = 'Modo local';
      }
    }

    if (App.modals && App.modals.renderAccountModal) {
      App.modals.renderAccountModal();
    }
  }

  function isUserActivelyEditing() {
    if (App.bloc && typeof App.bloc.isEditing === 'function' && App.bloc.isEditing()) {
      return true;
    }
    const el = document.activeElement;
    if (!el) return false;
    return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable;
  }

  function applyRemoteState(parsed, options) {
    const opts = Object.assign({ fromRemote: true, render: true }, options || {});
    if (opts.render && isUserActivelyEditing()) {
      pendingRemoteState = parsed;
      flashSaved('Cambio listo al salir');
      return;
    }
    pendingRemoteState = null;
    App.state.set(parsed, opts);
  }

  function flushPendingRemote() {
    if (!pendingRemoteState) return false;
    if (isUserActivelyEditing()) return false;
    const next = pendingRemoteState;
    pendingRemoteState = null;
    App.state.set(next, { fromRemote: true, render: true });
    return true;
  }

  function startListener() {
    if (unsubscribe) unsubscribe();
    if (!userDocRef) return;

    unsubscribe = userDocRef.onSnapshot(
      function (snap) {
        if (snap.metadata && snap.metadata.hasPendingWrites) return;
        const remote = snap.data();
        if (!remote || !remote.data) return;
        if (remote.writeId && remote.writeId === lastLocalWriteId) return;
        try {
          const parsed = JSON.parse(remote.data);
          applyRemoteState(parsed, { fromRemote: true, render: true });
        } catch (err) {
          console.error('Error al leer respaldo en la nube:', err);
        }
      },
      function (err) {
        console.error('Error de sincronización:', err);
        flashSaved('Sin conexión');
      }
    );
  }

  function stopListener() {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
    userDocRef = null;
    pendingRemoteState = null;
  }

  function push(state) {
    if (!userDocRef || !state) return Promise.resolve(false);

    const bytes = estimateBytes(state);
    if (bytes > MAX_CLOUD_BYTES) {
      flashSaved('Muy pesado (' + formatBytes(bytes) + ')');
      return Promise.resolve(false);
    }

    const writeId = App.utils.uid('w');
    lastLocalWriteId = writeId;

    return userDocRef
      .set({
        data: JSON.stringify(state),
        writeId: writeId,
        updatedAt: window.firebase.firestore.FieldValue.serverTimestamp()
      })
      .then(function () {
        if (!isUserActivelyEditing()) {
          flashSaved('Sincronizado');
        }
        return true;
      })
      .catch(function (err) {
        console.error('No se pudo sincronizar con la nube:', err);
        flashSaved('⚠ Error de nube');
        return false;
      });
  }

  function syncOnLogin(user) {
    userDocRef = db.collection('users').doc(user.uid).collection('app').doc('state');

    return userDocRef
      .get()
      .then(function (snap) {
        const hasPendingLocal = !!(App.bloc && typeof App.bloc.hasPendingSave === 'function' && App.bloc.hasPendingSave());
        if (snap.exists && snap.data() && snap.data().data) {
          const remoteParsed = JSON.parse(snap.data().data);
          if (hasPendingLocal || isUserActivelyEditing()) {
            pendingRemoteState = remoteParsed;
            if (App.bloc && typeof App.bloc.flushSave === 'function') {
              return App.bloc.flushSave();
            }
          } else {
            applyRemoteState(remoteParsed, { fromRemote: true, render: true });
          }
        } else {
          return push(App.state.get());
        }
      })
      .then(function () {
        startListener();
      });
  }

  function signInWithGoogle() {
    if (!FIREBASE_CONFIGURED) {
      return Promise.reject(new Error('Firebase no está configurado todavía.'));
    }
    if (IS_FILE_PROTOCOL) {
      return Promise.reject(new Error('Para iniciar sesión con Google, abre la app desde tu sitio publicado o localhost.'));
    }
    const provider = new window.firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return auth.signInWithPopup(provider);
  }

  function signOut() {
    stopListener();
    if (!auth) return Promise.resolve();
    return auth.signOut();
  }

  function friendlyAuthError(err) {
    const code = err && err.code ? err.code : '';
    if (code === 'auth/popup-closed-by-user') return 'Se cerró la ventana antes de iniciar sesión.';
    if (code === 'auth/unauthorized-domain') return 'Este dominio aún no está autorizado en Firebase Authentication.';
    if (code === 'auth/operation-not-allowed') return 'El inicio de sesión con Google aún no está activado en Firebase Console.';
    if (code === 'auth/operation-not-supported-in-this-environment') {
      return 'El navegador no permite iniciar sesión desde file://. Usa tu sitio publicado o localhost.';
    }
    return (err && err.message) || 'No se pudo iniciar sesión. Intenta de nuevo.';
  }

  function start() {
    refreshAccountUI();

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        if (App.bloc && typeof App.bloc.flushSave === 'function') {
          App.bloc.flushSave();
        }
      } else {
        flushPendingRemote();
      }
    });

    if (!FIREBASE_CONFIGURED || IS_FILE_PROTOCOL) {
      showStartupPrompt();
      return;
    }
    if (initialized) return;
    initialized = true;

    try {
      window.firebase.initializeApp(firebaseConfig);
      auth = window.firebase.auth();
      db = window.firebase.firestore();
      try {
        db.enablePersistence({ synchronizeTabs: true }).catch(function () {});
      } catch (err) {}

      let resolvedFirstCheck = false;
      auth.onAuthStateChanged(function (user) {
        currentUser = user || null;
        if (currentUser) {
          resolvedFirstCheck = true;
          syncOnLogin(currentUser).finally(refreshAccountUI);
        } else {
          stopListener();
          refreshAccountUI();
          if (!resolvedFirstCheck) {
            resolvedFirstCheck = true;
            showStartupPrompt();
          }
        }
      });
    } catch (err) {
      console.error('No se pudo inicializar Firebase:', err);
      showStartupPrompt();
    }
  }

  App.sync = {
    isSignedIn,
    getUser,
    signInWithGoogle,
    signOut,
    push,
    flushPendingRemote,
    friendlyAuthError,
    refreshAccountUI,
    start
  };
})(window.App);
