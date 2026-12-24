/* ==========================================================================
   UI / MODALS: Control central de todos los diálogos <dialog>
   (Deuda, Periodo, Movimiento, Tanda, Turno, Cuenta Google y Vista de imagen)
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  const { uid, esc, money, toBool } = App.utils;
  const { findLinkForDebt } = App.calc;

  let editingDebtId = null;
  let editingPeriodId = null;
  let editingMov = null;
  let editingTandaId = null;
  let editingTurn = null;

  /** Muestra u oculta el mensaje de error de un modal. */
  function setError(id, show, message) {
    const el = document.getElementById(id);
    if (!el) return;
    if (message) el.textContent = message;
    el.classList.toggle('show', !!show);
  }

  /* ----------------------------------------------------------------------
     1. DEUDAS
     ---------------------------------------------------------------------- */
  /** Abre el modal para crear o editar una deuda. */
  function openDebtModal(id) {
    editingDebtId = id || null;
    setError('debtFormError', false);

    const state = App.state.get();
    if (id) {
      const debt = state.debts.find(function (d) { return d.id === id; });
      if (!debt) return;
      document.getElementById('debtModalTitle').textContent = 'Editar deuda';
      document.getElementById('fDebtName').value = debt.name;
      document.getElementById('fDebtAmount').value = debt.amount;
      document.getElementById('fDebtType').value = debt.type;
      document.getElementById('fDebtPaid').checked = toBool(debt.paid);
    } else {
      document.getElementById('debtModalTitle').textContent = 'Nueva deuda';
      document.getElementById('fDebtName').value = '';
      document.getElementById('fDebtAmount').value = '';
      document.getElementById('fDebtType').value = 'debt';
      document.getElementById('fDebtPaid').checked = false;
    }

    document.getElementById('debtModal').showModal();
  }

  /** Valida y guarda una deuda, sincronizando el movimiento vinculado si existe. */
  function saveDebt() {
    const name = document.getElementById('fDebtName').value.trim();
    const amount = Number(document.getElementById('fDebtAmount').value || 0);
    const type = document.getElementById('fDebtType').value;
    const paid = document.getElementById('fDebtPaid').checked;

    if (!name || amount <= 0) {
      setError('debtFormError', true);
      return;
    }

    const state = App.state.get();
    if (editingDebtId) {
      const debt = state.debts.find(function (d) { return d.id === editingDebtId; });
      if (debt) {
        debt.name = name;
        debt.amount = amount;
        debt.type = type;
        debt.paid = paid;
        const link = findLinkForDebt(state, editingDebtId);
        if (link) link.row.confirmed = paid;
      }
    } else {
      state.debts.push({ id: uid('debt'), name, amount, type, paid });
    }

    document.getElementById('debtModal').close();
    App.state.commit();
  }

  /* ----------------------------------------------------------------------
     2. PERIODOS (con año explícito)
     ---------------------------------------------------------------------- */
  /** Abre el modal para crear o editar un periodo de pagos. */
  function openPeriodModal(id, defaultYear) {
    editingPeriodId = id || null;
    setError('periodFormError', false);

    const state = App.state.get();
    if (id) {
      const period = state.periods.find(function (p) { return p.id === id; });
      if (!period) return;
      document.getElementById('periodModalTitle').textContent = 'Editar periodo';
      document.getElementById('fPeriodTitle').value = period.title;
      document.getElementById('fPeriodYear').value = period.year;
    } else {
      document.getElementById('periodModalTitle').textContent = 'Nuevo periodo';
      document.getElementById('fPeriodTitle').value = '';
      document.getElementById('fPeriodYear').value = defaultYear || new Date().getFullYear();
    }

    document.getElementById('periodModal').showModal();
  }

  /** Valida y guarda un periodo, moviendo la vista de Pagos a ese año. */
  function savePeriod() {
    const title = document.getElementById('fPeriodTitle').value.trim();
    const year = Number(document.getElementById('fPeriodYear').value);

    if (!title || !Number.isInteger(year) || year < 1990 || year > 2100) {
      setError('periodFormError', true);
      return;
    }

    const state = App.state.get();
    if (editingPeriodId) {
      const period = state.periods.find(function (p) { return p.id === editingPeriodId; });
      if (period) {
        period.title = title;
        period.year = year;
      }
    } else {
      state.periods.push({ id: uid('per'), year, title, rows: [] });
    }

    if (App.pagos) App.pagos.setYear(year, true);
    document.getElementById('periodModal').close();
    App.state.commit();
  }

  /* ----------------------------------------------------------------------
     3. MOVIMIENTOS
     ---------------------------------------------------------------------- */
  /** Ajusta los campos del modal de movimiento según tipo (ingreso/descuento). */
  function updateMovFieldVisibility() {
    const kind = document.getElementById('fMovKind').value;
    const linkField = document.getElementById('fMovLinkField');
    const linkSelect = document.getElementById('fMovLink');
    const confirmText = document.getElementById('fMovConfirmText');

    const isOut = kind === 'out';
    linkField.style.display = isOut ? '' : 'none';
    if (!isOut) linkSelect.value = '';

    confirmText.textContent = isOut
      ? (linkSelect.value ? 'Ya pagado (descontar en este periodo y marcar deuda)' : 'Confirmado (ya pagado)')
      : 'Confirmado (ya cobrado)';
  }

  /** Abre el modal para crear o editar un movimiento dentro de un periodo. */
  function openMovModal(periodId, rowId) {
    editingMov = { periodId, rowId: rowId || null };
    setError('movFormError', false);

    const state = App.state.get();
    const linkSelect = document.getElementById('fMovLink');
    linkSelect.innerHTML =
      '<option value="">Ninguna</option>' +
      state.debts.map(function (d) {
        return '<option value="' + esc(d.id) + '">' + esc(d.name) + ' (' + money(d.amount) + ')</option>';
      }).join('');

    if (rowId) {
      const period = state.periods.find(function (p) { return p.id === periodId; });
      const row = period ? period.rows.find(function (r) { return r.id === rowId; }) : null;
      if (!row) return;
      document.getElementById('movModalTitle').textContent = 'Editar movimiento';
      document.getElementById('fMovLabel').value = row.label;
      document.getElementById('fMovAmount').value = row.amount;
      document.getElementById('fMovKind').value = row.kind;
      linkSelect.value = row.kind === 'out' ? (row.debtId || '') : '';
      document.getElementById('fMovConfirmed').checked = toBool(row.confirmed);
    } else {
      document.getElementById('movModalTitle').textContent = 'Nuevo movimiento';
      document.getElementById('fMovLabel').value = '';
      document.getElementById('fMovAmount').value = '';
      document.getElementById('fMovKind').value = 'out';
      linkSelect.value = '';
      document.getElementById('fMovConfirmed').checked = true;
    }

    updateMovFieldVisibility();
    document.getElementById('movModal').showModal();
  }

  /** Guarda el movimiento y sincroniza `debt.paid` si tiene una deuda vinculada. */
  function saveMov() {
    const label = document.getElementById('fMovLabel').value.trim();
    const amount = Number(document.getElementById('fMovAmount').value || 0);
    const kind = document.getElementById('fMovKind').value;
    const debtId = kind === 'out' ? (document.getElementById('fMovLink').value || null) : null;
    const confirmed = document.getElementById('fMovConfirmed').checked;

    if (!label || amount <= 0) {
      setError('movFormError', true);
      return;
    }
    if (!editingMov || !editingMov.periodId) {
      document.getElementById('movModal').close();
      return;
    }

    const state = App.state.get();
    const period = state.periods.find(function (p) { return p.id === editingMov.periodId; });
    if (!period) {
      document.getElementById('movModal').close();
      return;
    }

    if (editingMov.rowId) {
      const row = period.rows.find(function (r) { return r.id === editingMov.rowId; });
      if (row) {
        row.label = label;
        row.amount = amount;
        row.kind = kind;
        row.debtId = debtId;
        row.confirmed = confirmed;
      }
    } else {
      period.rows.push({ id: uid('row'), label, amount, kind, debtId, confirmed });
    }

    if (debtId) {
      const linked = state.debts.find(function (d) { return d.id === debtId; });
      if (linked) linked.paid = confirmed;
    }

    document.getElementById('movModal').close();
    App.state.commit();
  }

  /* ----------------------------------------------------------------------
     4. TANDAS Y TURNOS
     ---------------------------------------------------------------------- */
  /** Abre el modal para crear o editar una tanda. */
  function openTandaModal(tandaId) {
    editingTandaId = tandaId || null;
    setError('tandaFormError', false);

    const state = App.state.get();
    if (tandaId) {
      const tanda = state.tandas.find(function (t) { return t.id === tandaId; });
      if (!tanda) return;
      document.getElementById('tandaModalTitle').textContent = 'Configurar tanda';
      document.getElementById('fTandaTitle').value = tanda.title;
      document.getElementById('fTandaBase').value = tanda.baseAmount || '';
    } else {
      document.getElementById('tandaModalTitle').textContent = 'Nueva tanda';
      document.getElementById('fTandaTitle').value = '';
      document.getElementById('fTandaBase').value = '1500';
    }

    document.getElementById('tandaModal').showModal();
  }

  /** Guarda la tanda (nueva o editada) y la activa en la vista. */
  function saveTanda() {
    const title = document.getElementById('fTandaTitle').value.trim();
    const baseAmount = Number(document.getElementById('fTandaBase').value || 0);

    if (!title || baseAmount < 0) {
      setError('tandaFormError', true);
      return;
    }

    const state = App.state.get();
    if (editingTandaId) {
      const tanda = state.tandas.find(function (t) { return t.id === editingTandaId; });
      if (tanda) {
        tanda.title = title;
        tanda.baseAmount = baseAmount;
      }
    } else {
      const newTanda = { id: uid('tanda'), title, baseAmount, members: [] };
      state.tandas.push(newTanda);
      if (App.tanda) App.tanda.setActiveTanda(newTanda.id);
    }

    document.getElementById('tandaModal').close();
    App.state.commit();
  }

  /** Abre el modal para agregar o editar un turno/integrante de la tanda. */
  function openTurnModal(tandaId, memberId) {
    editingTurn = { tandaId, memberId: memberId || null };
    setError('turnFormError', false);

    const state = App.state.get();
    const tanda = state.tandas.find(function (t) { return t.id === tandaId; });
    if (!tanda) return;

    if (memberId) {
      const member = tanda.members.find(function (m) { return m.id === memberId; });
      if (!member) return;
      document.getElementById('turnModalTitle').textContent = 'Editar turno';
      document.getElementById('fTurnName').value = member.name;
      document.getElementById('fTurnDate').value = member.date || '';
      document.getElementById('fTurnAmount').value = member.amount == null ? '' : member.amount;
      document.getElementById('fTurnStatus').value = member.status || 'pending';
      document.getElementById('fTurnMine').checked = toBool(member.isMine);
    } else {
      document.getElementById('turnModalTitle').textContent = 'Nuevo turno';
      document.getElementById('fTurnName').value = '';
      document.getElementById('fTurnDate').value = '';
      document.getElementById('fTurnAmount').value = tanda.baseAmount || '';
      document.getElementById('fTurnStatus').value = 'pending';
      document.getElementById('fTurnMine').checked = false;
    }

    document.getElementById('turnModal').showModal();
  }

  /** Guarda un turno dentro de la tanda seleccionada. */
  function saveTurn() {
    const name = document.getElementById('fTurnName').value.trim();
    const date = document.getElementById('fTurnDate').value.trim();
    const rawAmount = document.getElementById('fTurnAmount').value;
    const amount = rawAmount === '' ? null : Number(rawAmount);
    const status = document.getElementById('fTurnStatus').value;
    const isMine = document.getElementById('fTurnMine').checked;

    if (!name || (amount !== null && amount < 0)) {
      setError('turnFormError', true);
      return;
    }

    const state = App.state.get();
    const tanda = state.tandas.find(function (t) { return t.id === editingTurn.tandaId; });
    if (!tanda) {
      document.getElementById('turnModal').close();
      return;
    }

    if (editingTurn.memberId) {
      const member = tanda.members.find(function (m) { return m.id === editingTurn.memberId; });
      if (member) {
        member.name = name;
        member.date = date;
        member.amount = amount;
        member.status = status;
        member.isMine = isMine;
      }
    } else {
      tanda.members.push({ id: uid('tm'), name, date, amount, status, isMine });
    }

    document.getElementById('turnModal').close();
    App.state.commit();
  }

  /* ----------------------------------------------------------------------
     5. CUENTA GOOGLE / MODO LOCAL
     ---------------------------------------------------------------------- */
  /** Dibuja el contenido del modal de cuenta según el estado de sesión. */
  function renderAccountModal(isWelcome) {
    const body = document.getElementById('accountModalBody');
    const titleEl = document.querySelector('#accountModal .wh h2');
    if (!body) return;

    const user = App.sync ? App.sync.getUser() : null;
    if (titleEl) {
      titleEl.textContent = (!user && isWelcome) ? 'Bienvenido a Control de pagos' : 'Cuenta y respaldo';
    }
    const bytes = App.utils.estimateBytes(App.state.get() || {});
    const sizeLabel = App.utils.formatBytes(bytes);

    if (user) {
      const avatarHTML = user.photoURL
        ? '<img src="' + esc(user.photoURL) + '" alt="">'
        : '<div class="avatar-lg">' + esc((user.displayName || user.email || 'U').charAt(0).toUpperCase()) + '</div>';

      body.innerHTML =
        '<div class="account-card">' +
          avatarHTML +
          '<div>' +
            '<div class="acc-name">' + esc(user.displayName || 'Usuario de Google') + '</div>' +
            '<div class="acc-email">' + esc(user.email || '') + '</div>' +
          '</div>' +
        '</div>' +
        '<p class="helper account-help">Tus datos se respaldan de forma privada en tu cuenta de Google. Tamaño actual: <strong>' + sizeLabel + '</strong>.</p>' +
        '<div class="actions">' +
          '<button class="btn primary" id="btnSyncNow">Sincronizar ahora</button>' +
          '<button class="btn" id="btnSignOut">Cerrar sesión</button>' +
        '</div>' +
        '<div class="divider"></div>' +
        '<div class="actions">' +
          '<button class="btn sm ghost" id="btnLoadDemo">Cargar datos de ejemplo</button>' +
          '<button class="btn sm danger" id="btnClearAll">Vaciar todo</button>' +
        '</div>' +
        '<p class="helper account-status" id="accountStatus"></p>';

      document.getElementById('btnSyncNow').onclick = function () {
        const status = document.getElementById('accountStatus');
        status.textContent = 'Sincronizando...';
        App.sync.push(App.state.get()).then(function (ok) {
          status.textContent = ok
            ? '✓ Respaldo actualizado en la nube.'
            : 'No se pudo sincronizar (revisa conexión o el tamaño de tus imágenes).';
        });
      };
      document.getElementById('btnSignOut').onclick = function () {
        App.sync.signOut();
      };
    } else {
      const fileWarning = App.config.IS_FILE_PROTOCOL
        ? '<div class="account-note">Estás abriendo el archivo localmente (<code>file://</code>). Para iniciar sesión con Google, abre la app desde tu sitio publicado (GitHub Pages) o <code>localhost</code>. Mientras tanto, tus cambios se guardan en este navegador.</div>'
        : '';

      body.innerHTML =
        '<p class="helper account-help">Elige cómo quieres usar la app: inicia sesión con Google para sincronizar entre dispositivos, o continúa sin conexión en <strong>modo local</strong>.</p>' +
        fileWarning +
        '<button class="btn google" id="btnGoogleLogin">' +
          '<svg class="google-icon" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.2-1.5 3.6-5.5 3.6-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 2.7 14.7 1.8 12 1.8 6.4 1.8 1.8 6.3 1.8 12S6.4 22.2 12 22.2c6.9 0 9.6-4.8 9.6-7.3 0-.6-.1-1.1-.2-1.5H12z"/><path fill="#34A853" d="M3.1 7.3l3.2 2.4C7.2 7.6 9.4 5.9 12 5.9c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 2.7 14.7 1.8 12 1.8c-4.1 0-7.6 2.3-8.9 5.5z"/><path fill="#FBBC05" d="M12 22.2c2.7 0 5-.9 6.6-2.5l-3.1-2.5c-.8.6-2 1-3.5 1-3.3 0-6-2.2-7-5.1l-3.3 2.5c1.5 3.9 5.4 6.6 10.3 6.6z"/><path fill="#4285F4" d="M21.6 14.9c0-.6-.1-1.1-.2-1.5H12v3.9h5.5c-.3 1.4-1.1 2.5-2 3.1l3.1 2.5c1.8-1.7 3-4.2 3-8z"/></svg>' +
          'Continuar con Google' +
        '</button>' +
        '<div class="actions" style="margin-top:10px">' +
          '<button class="btn" id="btnContinueOffline" style="width:100%;min-height:42px">Continuar sin conexión (modo local)</button>' +
        '</div>' +
        '<p class="helper account-status" id="accountStatus">Guardado en este navegador: <strong>' + sizeLabel + '</strong>.</p>' +
        '<div class="divider"></div>' +
        '<div class="actions">' +
          '<button class="btn sm ghost" id="btnLoadDemo">Cargar datos de ejemplo</button>' +
          '<button class="btn sm danger" id="btnClearAll">Vaciar todo</button>' +
        '</div>';

      document.getElementById('btnGoogleLogin').onclick = function () {
        const status = document.getElementById('accountStatus');
        status.textContent = 'Abriendo ventana de Google...';
        App.sync
          .signInWithGoogle()
          .then(function () {
            status.textContent = 'Sesión iniciada.';
            setTimeout(function () {
              try { document.getElementById('accountModal').close(); } catch (err) {}
            }, 500);
          })
          .catch(function (err) {
            status.textContent = App.sync.friendlyAuthError(err);
          });
      };

      document.getElementById('btnContinueOffline').onclick = function () {
        document.getElementById('accountModal').close();
      };
    }

    document.getElementById('btnLoadDemo').onclick = function () {
      if (!confirm('¿Reemplazar los datos actuales con los de ejemplo?')) return;
      App.state.set(App.defaults.createDemoState(), { render: false });
      App.state.commit();
      renderAccountModal(isWelcome);
    };

    document.getElementById('btnClearAll').onclick = function () {
      if (!confirm('¿Borrar todos tus datos y empezar desde cero?')) return;
      App.state.set(App.defaults.createEmptyState(), { render: false });
      App.state.commit();
      renderAccountModal(isWelcome);
    };
  }

  /** Abre el modal de cuenta Google / modo sin conexión. */
  function openAccountModal(isWelcome) {
    renderAccountModal(!!isWelcome);
    const modal = document.getElementById('accountModal');
    if (modal && !modal.open) modal.showModal();
  }

  /* ----------------------------------------------------------------------
     6. VISTA AMPLIADA DE IMAGEN (LIGHTBOX)
     ---------------------------------------------------------------------- */
  /** Muestra una imagen en grande dentro de un diálogo modal. */
  function openLightbox(src, title) {
    const img = document.getElementById('lightboxImg');
    const heading = document.getElementById('lightboxTitle');
    if (img) img.src = src;
    if (heading) heading.textContent = title || 'Imagen adjunta';
    document.getElementById('lightboxModal').showModal();
  }

  /** Conecta todos los botones estáticos de cierre y guardado de modales. */
  function init() {
    document.getElementById('closeDebtModal').onclick = function () { document.getElementById('debtModal').close(); };
    document.getElementById('saveDebtBtn').onclick = saveDebt;

    document.getElementById('closePeriodModal').onclick = function () { document.getElementById('periodModal').close(); };
    document.getElementById('savePeriodBtn').onclick = savePeriod;

    document.getElementById('closeMovModal').onclick = function () { document.getElementById('movModal').close(); };
    document.getElementById('fMovKind').onchange = updateMovFieldVisibility;
    document.getElementById('fMovLink').onchange = updateMovFieldVisibility;
    document.getElementById('saveMovBtn').onclick = saveMov;

    document.getElementById('closeTandaModal').onclick = function () { document.getElementById('tandaModal').close(); };
    document.getElementById('saveTandaBtn').onclick = saveTanda;

    document.getElementById('closeTurnModal').onclick = function () { document.getElementById('turnModal').close(); };
    document.getElementById('saveTurnBtn').onclick = saveTurn;

    document.getElementById('accountBtn').onclick = function () { openAccountModal(false); };
    document.getElementById('closeAccountModal').onclick = function () { document.getElementById('accountModal').close(); };

    document.getElementById('closeLightboxModal').onclick = function () { document.getElementById('lightboxModal').close(); };
  }

  App.modals = {
    openDebtModal,
    openPeriodModal,
    openMovModal,
    openTandaModal,
    openTurnModal,
    openAccountModal,
    renderAccountModal,
    openLightbox,
    init
  };
})(window.App);
