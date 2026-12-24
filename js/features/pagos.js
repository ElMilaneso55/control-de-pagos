/* ==========================================================================
   FEATURE / PAGOS: Periodos por año, gráfica anual y movimientos confirmables
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  const { money, esc, toBool } = App.utils;
  const { isPaidOutside, periodTotal, getAvailableYears, computeYearSummary, computeSummary } = App.calc;
  const ico = App.icons.get;

  let selectedYear = new Date().getFullYear();

  /** Cambia el año seleccionado en la vista de Pagos. */
  function setYear(year, skipRender) {
    const parsed = Number(year);
    if (!Number.isInteger(parsed) || parsed < 1990 || parsed > 2100) return;
    selectedYear = parsed;
    if (!skipRender) render(App.state.get());
  }

  /** Devuelve el año actualmente seleccionado. */
  function getYear() {
    return selectedYear;
  }

  /** Construye el HTML de una fila de movimiento con iconos SVG limpios. */
  function buildMovRowHTML(periodId, row, debts) {
    const linked = row.debtId ? debts.find(function (d) { return d.id === row.debtId; }) : null;
    const outsidePaid = isPaidOutside(row, linked);
    const confirmed = toBool(row.confirmed);

    let checkboxHTML = '';
    if (linked && outsidePaid) {
      checkboxHTML =
        '<label class="mrow-link is-locked">' +
          '<input type="checkbox" disabled checked> Liquidado desde Deudas' +
        '</label>';
    } else {
      const text = row.kind === 'in'
        ? (confirmed ? 'Cobrado' : 'Marcar como cobrado')
        : (linked
          ? (confirmed ? 'Pagado (deuda liquidada)' : 'Marcar como pagado')
          : (confirmed ? 'Pagado' : 'Marcar como pagado'));

      checkboxHTML =
        '<label class="mrow-link">' +
          '<input type="checkbox" class="confirm-check" data-period="' + esc(periodId) + '" data-row="' + esc(row.id) + '" ' + (confirmed ? 'checked' : '') + '> ' +
          text +
        '</label>';
    }

    const stateClass = outsidePaid ? 'outside-pay' : (row.kind + (confirmed ? '' : ' pending-row'));
    const arrowIcon = outsidePaid ? ico('check', 'sm') : (row.kind === 'in' ? ico('arrowUp', 'sm') : ico('arrowDown', 'sm'));
    const sign = row.kind === 'in' ? '+' : '-';
    const typeBadge = outsidePaid
      ? '<span class="badge info">Pago externo</span>'
      : '<span class="badge ' + (confirmed ? (row.kind === 'in' ? 'ok' : 'warn') : '') + '">' +
          (row.kind === 'in' ? 'Ingreso' : 'Gasto') + (confirmed ? '' : ' · Pendiente') +
        '</span>';
    const linkBadge = linked && !outsidePaid
      ? '<span class="badge info">' + ico('link', 'sm') + ' ' + esc(linked.name) + '</span>'
      : '';

    return (
      '<div class="mrow ' + stateClass + '">' +
        '<span class="mrow-arrow">' + arrowIcon + '</span>' +
        '<div class="mrow-text">' +
          '<div class="mrow-top">' +
            '<span class="mrow-label">' + esc(row.label) + '</span>' +
            typeBadge +
            linkBadge +
          '</div>' +
          checkboxHTML +
        '</div>' +
        '<div class="mrow-amount">' + sign + ' ' + money(row.amount) + '</div>' +
        '<div class="mrow-actions">' +
          '<button class="icon-btn edit-mov" data-period="' + esc(periodId) + '" data-row="' + esc(row.id) + '" title="Editar">' + ico('edit', 'sm') + '</button>' +
          '<button class="icon-btn del del-mov" data-period="' + esc(periodId) + '" data-row="' + esc(row.id) + '" title="Eliminar">' + ico('trash', 'sm') + '</button>' +
        '</div>' +
      '</div>'
    );
  }

  /** Pinta la barra del selector de año y sus accesos rápidos. */
  function renderYearBar(state) {
    const label = document.getElementById('pagosYearLabel');
    const chipsBox = document.getElementById('pagosYearChips');
    if (label) label.textContent = selectedYear;

    if (chipsBox) {
      const years = getAvailableYears(state);
      chipsBox.innerHTML = years.map(function (y) {
        return '<button class="year-chip ' + (y === selectedYear ? 'active' : '') + '" data-year="' + y + '">' + y + '</button>';
      }).join('');

      chipsBox.querySelectorAll('.year-chip').forEach(function (btn) {
        btn.onclick = function () { setYear(btn.dataset.year); };
      });
    }
  }

  /** Renderiza la comparativa de barras para los periodos del año activo. */
  function renderYearChart(periodsOfYear, debts) {
    const container = document.getElementById('pagosYearChart');
    const sub = document.getElementById('pagosChartSub');
    if (!container || !App.charts) return;

    const items = periodsOfYear.map(function (p) {
      let income = 0;
      let expense = 0;
      p.rows.forEach(function (r) {
        if (!toBool(r.confirmed)) return;
        const amt = Number(r.amount || 0);
        if (r.kind === 'in') {
          income += amt;
        } else {
          const linked = r.debtId ? debts.find(function (d) { return d.id === r.debtId; }) : null;
          if (!isPaidOutside(r, linked)) expense += amt;
        }
      });
      const short = p.title.length > 14 ? p.title.slice(0, 13) + '…' : p.title;
      return { label: p.title, shortLabel: short, income, expense };
    });

    if (sub) sub.textContent = 'Periodos de ' + selectedYear;
    App.charts.renderGroupedBars(container, items);
  }

  /** Renderiza selector de año, métricas, gráfica anual, periodos y acumulado. */
  function render(state) {
    const box = document.getElementById('periodsBox');
    const yearStatsEl = document.getElementById('pagosYearStats');
    const summaryEl = document.getElementById('paymentsSummary');
    if (!box || !yearStatsEl || !summaryEl) return;

    renderYearBar(state);

    const yearSummary = computeYearSummary(state, selectedYear);
    yearStatsEl.innerHTML =
      '<div class="year-stat in"><div class="label">Ingresos ' + selectedYear + '</div><div class="stat-val">+ ' + money(yearSummary.income) + '</div></div>' +
      '<div class="year-stat out"><div class="label">Gastos ' + selectedYear + '</div><div class="stat-val">- ' + money(yearSummary.discounts) + '</div></div>' +
      '<div class="year-stat ' + (yearSummary.balance < 0 ? 'neg' : '') + '"><div class="label">Balance ' + selectedYear + '</div><div class="stat-val">' + money(yearSummary.balance) + '</div></div>';

    const periodsOfYear = state.periods.filter(function (p) {
      return Number(p.year) === Number(selectedYear);
    });

    renderYearChart(periodsOfYear, state.debts);

    if (periodsOfYear.length === 0) {
      box.innerHTML =
        '<div class="empty-state">No hay periodos registrados en <strong>' + selectedYear + '</strong>. Crea uno con "Nuevo periodo".</div>';
    } else {
      box.innerHTML = periodsOfYear.map(function (period, idx) {
        const total = periodTotal(period, state.debts);
        const rowsHTML = period.rows.length
          ? period.rows.map(function (row) { return buildMovRowHTML(period.id, row, state.debts); }).join('')
          : '<div class="empty-state">Sin movimientos en este periodo.</div>';

        return (
          '<div class="period" data-period="' + esc(period.id) + '" style="animation-delay:' + Math.min(idx * 0.04, 0.22) + 's">' +
            '<div class="period-head">' +
              '<div class="period-title-wrap">' +
                '<h3>' + esc(period.title) + '</h3>' +
                '<div class="period-meta">' +
                  '<span class="badge brand">' + period.year + '</span>' +
                  '<span class="helper">' + period.rows.length + ' movimiento(s)</span>' +
                '</div>' +
              '</div>' +
              '<div class="period-actions">' +
                '<button class="btn sm ghost add-mov" data-period="' + esc(period.id) + '">' + ico('plus', 'sm') + ' Movimiento</button>' +
                '<button class="icon-btn edit-period" data-id="' + esc(period.id) + '" title="Editar periodo">' + ico('edit', 'sm') + '</button>' +
                '<button class="icon-btn del del-period" data-id="' + esc(period.id) + '" title="Eliminar periodo">' + ico('trash', 'sm') + '</button>' +
              '</div>' +
            '</div>' +
            '<div class="mrows">' + rowsHTML + '</div>' +
            '<div class="period-total">' +
              '<span>Balance del periodo</span>' +
              '<strong class="' + (total < 0 ? 'neg' : '') + '">' + money(total) + '</strong>' +
            '</div>' +
          '</div>'
        );
      }).join('');
    }

    const global = computeSummary(state);
    summaryEl.innerHTML =
      '<div class="summary-item is-income"><span>Ingresos acumulados</span><strong>+ ' + money(global.grossIncome) + '</strong></div>' +
      '<div class="summary-item is-expense"><span>Gastos en periodos</span><strong>- ' + money(global.periodDiscounts) + '</strong></div>' +
      '<div class="summary-item is-final"><span>Balance acumulado</span><strong>' + money(global.grossIncome - global.periodDiscounts) + '</strong></div>';

    box.querySelectorAll('.confirm-check').forEach(function (el) {
      el.onchange = function (e) {
        const period = state.periods.find(function (p) { return p.id === e.target.dataset.period; });
        const row = period ? period.rows.find(function (r) { return r.id === e.target.dataset.row; }) : null;
        if (!row) return;
        row.confirmed = e.target.checked;
        if (row.debtId) {
          const debt = state.debts.find(function (d) { return d.id === row.debtId; });
          if (debt) debt.paid = e.target.checked;
        }
        App.state.commit();
      };
    });

    box.querySelectorAll('.add-mov').forEach(function (el) {
      el.onclick = function () { App.modals.openMovModal(el.dataset.period, null); };
    });
    box.querySelectorAll('.edit-mov').forEach(function (el) {
      el.onclick = function () { App.modals.openMovModal(el.dataset.period, el.dataset.row); };
    });
    box.querySelectorAll('.del-mov').forEach(function (el) {
      el.onclick = function () {
        if (!confirm('¿Eliminar este movimiento?')) return;
        const period = state.periods.find(function (p) { return p.id === el.dataset.period; });
        if (period) period.rows = period.rows.filter(function (r) { return r.id !== el.dataset.row; });
        App.state.commit();
      };
    });
    box.querySelectorAll('.edit-period').forEach(function (el) {
      el.onclick = function () { App.modals.openPeriodModal(el.dataset.id, selectedYear); };
    });
    box.querySelectorAll('.del-period').forEach(function (el) {
      el.onclick = function () {
        if (!confirm('¿Eliminar este periodo y sus movimientos?')) return;
        state.periods = state.periods.filter(function (p) { return p.id !== el.dataset.id; });
        App.state.commit();
      };
    });
  }

  /** Conecta el selector de año y el botón "Nuevo periodo". */
  function init() {
    document.getElementById('openPeriodModal').onclick = function () {
      App.modals.openPeriodModal(null, selectedYear);
    };
    document.getElementById('pagosPrevYear').onclick = function () { setYear(selectedYear - 1); };
    document.getElementById('pagosNextYear').onclick = function () { setYear(selectedYear + 1); };
  }

  App.pagos = { render, setYear, getYear, init };
})(window.App);
