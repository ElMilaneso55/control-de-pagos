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

  /** Abre la ventana inicial de acceso una sola vez si no hay sesión activa. */
  function showStartupPrompt() {
    if (startupPromptShown || currentUser) return;
    startupPromptShown = true;
    if (App.modals && App.modals.openAccountModal) {
      App.modals.openAccountModal(true);
    }
  }

  /** Indica si hay una sesión de Google activa en este momento. */
  function isSignedIn() {
    return !!currentUser;
  }

  /** Devuelve el usuario actual de Firebase Auth o null. */
  function getUser() {
    return currentUser;
  }

  /** Actualiza el botón de cuenta de la barra superior y el modal si está abierto. */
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

  /** Se suscribe a los cambios del documento privado del usuario en Firestore. */
  function startListener() {
    if (unsubscribe) unsubscribe();
    if (!userDocRef) return;

    unsubscribe = userDocRef.onSnapshot(
      function (snap) {
        if (snap.metadata && snap.metadata.hasPendingWrites) return;
        const remote = snap.data();
        if (!remote || !remote.data) return;
        // Ignora el eco del servidor de una escritura hecha por esta misma pestaña
        if (remote.writeId && remote.writeId === lastLocalWriteId) return;
        try {
          const parsed = JSON.parse(remote.data);
          App.state.set(parsed, { fromRemote: true, render: true });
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

  /** Detiene el listener de Firestore y limpia la referencia de usuario. */
  function stopListener() {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
    userDocRef = null;
  }

  /** Envía el estado actual al documento del usuario (valida límite de tamaño). */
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
        flashSaved('Sincronizado');
        return true;
      })
      .catch(function (err) {
        console.error('No se pudo sincronizar con la nube:', err);
        flashSaved('⚠ Error de nube');
        return false;
      });
  }

  /** Carga los datos remotos del usuario o sube los locales si es su primera vez. */
  function syncOnLogin(user) {
    userDocRef = db.collection('users').doc(user.uid).collection('app').doc('state');

    return userDocRef
      .get()
      .then(function (snap) {
        if (snap.exists && snap.data() && snap.data().data) {
          App.state.set(JSON.parse(snap.data().data), { fromRemote: true, render: true });
        } else {
          return push(App.state.get());
        }
      })
      .then(function () {
        startListener();
      });
  }

  /** Abre el popup de inicio de sesión con Google y devuelve una promesa con el resultado. */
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

  /** Cierra la sesión de Google y regresa a modo local (sin borrar los datos locales). */
  function signOut() {
    stopListener();
    if (!auth) return Promise.resolve();
    return auth.signOut();
  }

  /** Traduce errores comunes de Firebase Auth a mensajes claros en español. */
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

  /** Inicializa Firebase Auth/Firestore y escucha cambios de sesión. */
  function start() {
    refreshAccountUI();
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
    friendlyAuthError,
    refreshAccountUI,
    start
  };
})(window.App);
