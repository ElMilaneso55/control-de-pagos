/* ==========================================================================
   FEATURE / DEUDAS: Lista filtrable, iconos vectoriales y barra de avance
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  const { money, esc, typeLabel, toBool } = App.utils;
  const { computeSummary, isPaidInsidePeriod } = App.calc;
  const ico = App.icons.get;

  let filterMode = 'all';

  /** Actualiza visualmente el filtro segmentado activo. */
  function syncFilterButtons() {
    document.querySelectorAll('#debtFilter button').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.f === filterMode);
    });
  }

  /** Cambia el filtro activo ('all' | 'pending' | 'paid') y vuelve a renderizar. */
  function setFilter(mode) {
    filterMode = (mode === 'paid' || mode === 'pending') ? mode : 'all';
    syncFilterButtons();
    render(App.state.get());
  }

  /** Elimina una deuda y limpia cualquier vínculo `debtId` en Pagos. */
  function deleteDebt(debtId) {
    if (!confirm('¿Eliminar esta deuda?')) return;
    const state = App.state.get();
    state.debts = state.debts.filter(function (d) { return d.id !== debtId; });
    state.periods.forEach(function (p) {
      p.rows.forEach(function (r) {
        if (r.debtId === debtId) r.debtId = null;
      });
    });
    App.state.commit();
  }

  /** Genera el HTML de una fila de deuda. */
  function buildDebtRowHTML(debt, index, grossIncome, hasLink) {
    const paid = toBool(debt.paid);
    const pct = grossIncome > 0 ? Math.min(100, Math.round((debt.amount / grossIncome) * 100)) : 0;
    const progressHTML = paid
      ? ''
      : '<div class="debt-progress-bar" title="' + pct + '% de tus ingresos confirmados"><div class="debt-progress-fill" style="width:' + pct + '%"></div></div>';
    const linkBadge = hasLink
      ? '<span class="badge info">' + ico('link', 'sm') + ' Vinculada</span>'
      : '';

    return (
      '<div class="item ' + (paid ? 'paid' : '') + '" data-id="' + esc(debt.id) + '" style="animation-delay:' + Math.min(index * 0.03, 0.3) + 's">' +
        '<input type="checkbox" class="debt-check" data-id="' + esc(debt.id) + '" ' + (paid ? 'checked' : '') + '>' +
        '<div>' +
          '<div class="name ' + (paid ? 'line-through' : '') + '">' + esc(debt.name) + '</div>' +
          '<div class="meta">' +
            '<span class="badge">' + esc(typeLabel(debt.type)) + '</span>' +
            linkBadge +
          '</div>' +
          progressHTML +
        '</div>' +
        '<div class="amountbox">' +
          '<div class="remain">' + (paid ? 'Pagado · ' : '') + money(debt.amount) + '</div>' +
        '</div>' +
        '<div class="row-actions">' +
          '<button class="icon-btn edit-debt" data-id="' + esc(debt.id) + '" title="Editar">' + ico('edit', 'sm') + '</button>' +
          '<button class="icon-btn del del-debt" data-id="' + esc(debt.id) + '" title="Eliminar">' + ico('trash', 'sm') + '</button>' +
        '</div>' +
      '</div>'
    );
  }

  /** Renderiza la lista filtrada, la barra de avance y el resumen. */
  function render(state) {
    const list = document.getElementById('debtList');
    const summaryEl = document.getElementById('debtSummary');
    const ratioEl = document.getElementById('debtRatioBar');
    if (!list || !summaryEl) return;

    const s = computeSummary(state);

    let items = state.debts.filter(function (d) {
      if (isPaidInsidePeriod(s.linkMap[d.id])) return false;
      const paid = toBool(d.paid);
      if (filterMode === 'paid') return paid;
      if (filterMode === 'pending') return !paid;
      return true;
    });

    if (filterMode === 'all') {
      items = items.slice().sort(function (a, b) {
        return toBool(a.paid) === toBool(b.paid) ? 0 : (toBool(a.paid) ? 1 : -1);
      });
    }

    if (items.length === 0) {
      const emptyText = filterMode === 'paid'
        ? 'Aún no hay deudas pagadas directamente.'
        : (filterMode === 'pending'
          ? 'No tienes deudas pendientes.'
          : 'Aún no hay deudas registradas.');
      list.innerHTML = '<div class="empty-state">' + emptyText + '</div>';
    } else {
      list.innerHTML = items.map(function (debt, idx) {
        return buildDebtRowHTML(debt, idx, s.grossIncome, !!s.linkMap[debt.id]);
      }).join('');
    }

    // Barra segmentada: Pagadas vs Pendientes
    if (ratioEl && App.charts) {
      App.charts.renderStackedBar(ratioEl, [
        { label: 'Pagadas', value: s.manualPaidDebts, color: 'var(--credit)', display: money(s.manualPaidDebts) },
        { label: 'Pendientes', value: s.visiblePendingAmount, color: 'var(--warn)', display: money(s.visiblePendingAmount) }
      ]);
    }

    const totalVisible = s.manualPaidDebts + s.visiblePendingAmount;
    summaryEl.innerHTML =
      '<div class="summary-item clickable ' + (filterMode === 'pending' ? 'is-selected' : '') + '" id="debtSumPending">' +
        '<span>Pendientes (' + s.visiblePendingCount + ')</span><strong>' + money(s.visiblePendingAmount) + '</strong>' +
      '</div>' +
      '<div class="summary-item clickable ' + (filterMode === 'paid' ? 'is-selected' : '') + '" id="debtSumPaid">' +
        '<span>Pagadas directo (' + s.visiblePaidCount + ')</span><strong>' + money(s.manualPaidDebts) + '</strong>' +
      '</div>' +
      '<div class="summary-item is-final"><span>Total visible</span><strong>' + money(totalVisible) + '</strong></div>';

    document.getElementById('debtSumPending').onclick = function () { setFilter('pending'); };
    document.getElementById('debtSumPaid').onclick = function () { setFilter('paid'); };

    list.querySelectorAll('.debt-check').forEach(function (el) {
      el.onchange = function (e) {
        const debt = state.debts.find(function (d) { return d.id === e.target.dataset.id; });
        if (debt) {
          debt.paid = !!e.target.checked;
          App.state.commit();
        }
      };
    });

    list.querySelectorAll('.edit-debt').forEach(function (el) {
      el.onclick = function () { App.modals.openDebtModal(el.dataset.id); };
    });

    list.querySelectorAll('.del-debt').forEach(function (el) {
      el.onclick = function () { deleteDebt(el.dataset.id); };
    });
  }

  /** Conecta los controles estáticos de la pestaña. */
  function init() {
    document.getElementById('openDebtModal').onclick = function () {
      App.modals.openDebtModal(null);
    };
    document.querySelectorAll('#debtFilter button').forEach(function (btn) {
      btn.onclick = function () { setFilter(btn.dataset.f); };
    });
  }

  App.deudas = { render, setFilter, init };
})(window.App);
