/* ==========================================================================
   FEATURE / TANDA: Gestión de múltiples tandas, barra de progreso y vistas
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  const { money, esc, toBool } = App.utils;
  const ico = App.icons.get;

  let activeTandaId = null;
  let viewMode = 'cards';

  const STATUS_META = {
    pending: { label: 'Pendiente', icon: '', next: 'paid', cls: '' },
    paid: { label: 'Pagado', icon: 'check', next: 'received', cls: 'paid' },
    received: { label: 'Recibido', icon: 'star', next: 'pending', cls: 'received' }
  };

  /** Obtiene la tanda activa o selecciona la primera disponible. */
  function getActiveTanda(state) {
    if (!state.tandas.length) {
      activeTandaId = null;
      return null;
    }
    let tanda = state.tandas.find(function (t) { return t.id === activeTandaId; });
    if (!tanda) {
      tanda = state.tandas[0];
      activeTandaId = tanda.id;
    }
    return tanda;
  }

  /** Cambia la tanda activa por ID. */
  function setActiveTanda(tandaId) {
    activeTandaId = tandaId;
  }

  /** Alterna el estado de un turno (Pendiente -> Pagado -> Recibido). */
  function cycleTurnStatus(tanda, memberId) {
    const member = tanda.members.find(function (m) { return m.id === memberId; });
    if (!member) return;
    const meta = STATUS_META[member.status] || STATUS_META.pending;
    member.status = meta.next;
    App.state.commit();
  }

  /** Mueve un turno arriba o abajo dentro de la lista. */
  function moveTurn(tanda, index, delta) {
    const target = index + delta;
    if (target < 0 || target >= tanda.members.length) return;
    const temp = tanda.members[index];
    tanda.members[index] = tanda.members[target];
    tanda.members[target] = temp;
    App.state.commit();
  }

  /** Elimina un turno de la tanda actual. */
  function deleteTurn(tanda, memberId) {
    if (!confirm('¿Eliminar este turno?')) return;
    tanda.members = tanda.members.filter(function (m) { return m.id !== memberId; });
    App.state.commit();
  }

  /** Actualiza el selector superior y habilita/deshabilita botones. */
  function renderSelector(state, active) {
    const select = document.getElementById('tandaSelect');
    if (select) {
      select.disabled = state.tandas.length === 0;
      select.innerHTML = state.tandas.length
        ? state.tandas.map(function (t) {
            return '<option value="' + esc(t.id) + '" ' + (active && t.id === active.id ? 'selected' : '') + '>' + esc(t.title) + '</option>';
          }).join('')
        : '<option value="">Sin tandas</option>';
    }

    ['editTandaBtn', 'deleteTandaBtn', 'addTurnBtn'].forEach(function (id) {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = !active;
    });
  }

  /** Pinta las 4 métricas y la barra segmentada de progreso de la tanda. */
  function renderStats(tanda) {
    const el = document.getElementById('tandaStats');
    const progEl = document.getElementById('tandaProgressBar');
    if (!el || !progEl) return;
    if (!tanda) { el.innerHTML = ''; progEl.innerHTML = ''; return; }

    let totalPool = 0;
    let paidAmt = 0;
    let receivedAmt = 0;
    let pendingAmt = 0;
    let mineCount = 0;

    tanda.members.forEach(function (m) {
      const amt = typeof m.amount === 'number' ? m.amount : 0;
      totalPool += amt;
      if (m.status === 'paid') paidAmt += amt;
      else if (m.status === 'received') receivedAmt += amt;
      else pendingAmt += amt;
      if (toBool(m.isMine)) mineCount++;
    });

    el.innerHTML =
      '<div class="tanda-stat"><div class="label">Pozo total</div><div class="stat-val">' + money(totalPool) + '</div><div class="stat-sub">Base: ' + money(tanda.baseAmount || 0) + ' / turno</div></div>' +
      '<div class="tanda-stat"><div class="label">Cubierto</div><div class="stat-val">' + money(paidAmt + receivedAmt) + '</div><div class="stat-sub">Resta: ' + money(pendingAmt) + '</div></div>' +
      '<div class="tanda-stat"><div class="label">Turnos</div><div class="stat-val">' + tanda.members.length + '</div><div class="stat-sub">Participantes</div></div>' +
      '<div class="tanda-stat"><div class="label">Mis turnos</div><div class="stat-val">' + mineCount + '</div><div class="stat-sub">Resaltados</div></div>';

    if (App.charts && tanda.members.length > 0) {
      App.charts.renderStackedBar(progEl, [
        { label: 'Recibido', value: receivedAmt, color: 'var(--outside-pay)', display: money(receivedAmt) },
        { label: 'Pagado', value: paidAmt, color: 'var(--credit)', display: money(paidAmt) },
        { label: 'Pendiente', value: pendingAmt, color: 'var(--surface3)', display: money(pendingAmt) }
      ]);
    } else {
      progEl.innerHTML = '';
    }
  }

  /** Renderiza la vista de tarjetas de turnos. */
  function renderCardsView(tanda, container) {
    const html = tanda.members.map(function (m, idx) {
      const meta = STATUS_META[m.status] || STATUS_META.pending;
      const mine = toBool(m.isMine);
      const statusIcon = meta.icon ? ico(meta.icon, 'sm') : '';
      const amountHTML = m.amount == null
        ? '<div class="turn-amount is-empty">Sin monto</div>'
        : '<div class="turn-amount">' + money(m.amount) + '</div>';

      return (
        '<div class="turn-card ' + (mine ? 'is-mine' : '') + ' ' + (m.status === 'paid' ? 'is-paid' : '') + '" style="animation-delay:' + Math.min(idx * 0.03, 0.25) + 's">' +
          '<div class="turn-card-head">' +
            '<span class="turn-number">#' + (idx + 1) + '</span>' +
            '<span class="turn-date">' + esc(m.date || 'Sin fecha') + '</span>' +
          '</div>' +
          '<div class="turn-name">' + esc(m.name) + (mine ? ' <span class="badge brand">' + ico('star', 'sm') + ' Mi turno</span>' : '') + '</div>' +
          amountHTML +
          '<div class="turn-foot">' +
            '<button class="turn-status-btn ' + meta.cls + '" data-id="' + esc(m.id) + '" title="Cambiar estado">' + statusIcon + meta.label + '</button>' +
            '<div class="turn-actions">' +
              '<button class="icon-btn move-up" data-idx="' + idx + '" title="Subir" ' + (idx === 0 ? 'disabled' : '') + '>' + ico('arrowUp', 'sm') + '</button>' +
              '<button class="icon-btn move-down" data-idx="' + idx + '" title="Bajar" ' + (idx === tanda.members.length - 1 ? 'disabled' : '') + '>' + ico('arrowDown', 'sm') + '</button>' +
              '<button class="icon-btn edit-turn" data-id="' + esc(m.id) + '" title="Editar">' + ico('edit', 'sm') + '</button>' +
              '<button class="icon-btn del del-turn" data-id="' + esc(m.id) + '" title="Eliminar">' + ico('trash', 'sm') + '</button>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    container.innerHTML = '<div class="turn-grid">' + html + '</div>';
  }

  /** Renderiza la vista de tabla compacta. */
  function renderTableView(tanda, container) {
    const total = tanda.members.reduce(function (s, m) {
      return s + (typeof m.amount === 'number' ? m.amount : 0);
    }, 0);

    const rows = tanda.members.map(function (m, idx) {
      const meta = STATUS_META[m.status] || STATUS_META.pending;
      const mine = toBool(m.isMine);
      const statusIcon = meta.icon ? ico(meta.icon, 'sm') : '';
      return (
        '<tr class="' + (mine ? 'is-mine' : '') + '">' +
          '<td class="col-num">#' + (idx + 1) + '</td>' +
          '<td>' + esc(m.date || '—') + '</td>' +
          '<td>' + esc(m.name) + (mine ? ' <span class="badge brand">' + ico('star', 'sm') + ' Mi turno</span>' : '') + '</td>' +
          '<td class="col-amt">' + (m.amount == null ? '—' : money(m.amount)) + '</td>' +
          '<td><button class="turn-status-btn ' + meta.cls + '" data-id="' + esc(m.id) + '">' + statusIcon + meta.label + '</button></td>' +
          '<td class="col-act">' +
            '<div class="turn-actions" style="justify-content:flex-end">' +
              '<button class="icon-btn edit-turn" data-id="' + esc(m.id) + '" title="Editar">' + ico('edit', 'sm') + '</button>' +
              '<button class="icon-btn del del-turn" data-id="' + esc(m.id) + '" title="Eliminar">' + ico('trash', 'sm') + '</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    container.innerHTML =
      '<div class="tanda-table-wrap">' +
        '<table class="tanda-clean-table">' +
          '<thead><tr><th class="col-num">Turno</th><th>Fecha</th><th>Participante</th><th style="text-align:right">Monto</th><th>Estado</th><th class="col-act">Acciones</th></tr></thead>' +
          '<tbody>' + rows + '</tbody>' +
          '<tfoot><tr><td colspan="3">TOTAL</td><td class="col-amt">' + money(total) + '</td><td colspan="2"></td></tr></tfoot>' +
        '</table>' +
      '</div>';
  }

  /** Renderiza toda la pestaña Tanda y conecta sus eventos. */
  function render(state) {
    const container = document.getElementById('tandaContent');
    if (!container) return;

    const tanda = getActiveTanda(state);
    renderSelector(state, tanda);
    renderStats(tanda);

    if (!tanda) {
      container.innerHTML = '<div class="empty-state">Crea una tanda con "Nueva tanda" para empezar a llevar turnos.</div>';
      return;
    }
    if (tanda.members.length === 0) {
      container.innerHTML = '<div class="empty-state">Esta tanda aún no tiene turnos. Agrega el primero.</div>';
      return;
    }

    if (viewMode === 'table') renderTableView(tanda, container);
    else renderCardsView(tanda, container);

    container.querySelectorAll('.turn-status-btn').forEach(function (btn) {
      btn.onclick = function () { cycleTurnStatus(tanda, btn.dataset.id); };
    });
    container.querySelectorAll('.move-up').forEach(function (btn) {
      btn.onclick = function () { moveTurn(tanda, Number(btn.dataset.idx), -1); };
    });
    container.querySelectorAll('.move-down').forEach(function (btn) {
      btn.onclick = function () { moveTurn(tanda, Number(btn.dataset.idx), 1); };
    });
    container.querySelectorAll('.edit-turn').forEach(function (btn) {
      btn.onclick = function () { App.modals.openTurnModal(tanda.id, btn.dataset.id); };
    });
    container.querySelectorAll('.del-turn').forEach(function (btn) {
      btn.onclick = function () { deleteTurn(tanda, btn.dataset.id); };
    });
  }

  /** Conecta los controles de la barra superior. */
  function init() {
    document.getElementById('tandaSelect').onchange = function (e) {
      setActiveTanda(e.target.value);
      render(App.state.get());
    };
    document.getElementById('newTandaBtn').onclick = function () { App.modals.openTandaModal(null); };
    document.getElementById('editTandaBtn').onclick = function () {
      const tanda = getActiveTanda(App.state.get());
      if (tanda) App.modals.openTandaModal(tanda.id);
    };
    document.getElementById('deleteTandaBtn').onclick = function () {
      const state = App.state.get();
      const tanda = getActiveTanda(state);
      if (!tanda || !confirm('¿Eliminar la tanda "' + tanda.title + '"?')) return;
      state.tandas = state.tandas.filter(function (t) { return t.id !== tanda.id; });
      activeTandaId = null;
      App.state.commit();
    };
    document.getElementById('addTurnBtn').onclick = function () {
      const tanda = getActiveTanda(App.state.get());
      if (tanda) App.modals.openTurnModal(tanda.id, null);
    };
    document.querySelectorAll('#tandaViewToggle button').forEach(function (btn) {
      btn.onclick = function () {
        viewMode = btn.dataset.view === 'table' ? 'table' : 'cards';
        document.querySelectorAll('#tandaViewToggle button').forEach(function (b) {
          b.classList.toggle('active', b.dataset.view === viewMode);
        });
        render(App.state.get());
      };
    });
  }

  App.tanda = { render, setActiveTanda, init };
})(window.App);
