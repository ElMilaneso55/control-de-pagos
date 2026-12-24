/* ==========================================================================
   FEATURE / TOTAL (Resumen): KPIs, anillo de uso y gráficas comparativas
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  const { money, typeLabel, toBool, reduceMotion, setMoneyAnimated } = App.utils;
  const { computeSummary, periodTotal } = App.calc;

  const RING_CIRCUMFERENCE = 326.7;
  const CATEGORY_COLORS = {
    debt: '#b03a2b',
    service: '#0b6e6a',
    purchase: '#a67118',
    loan: '#1565c0',
    other: '#6d7866'
  };

  /** Actualiza el anillo SVG y el texto de porcentaje utilizado. */
  function updateRing(pctSpent) {
    const ring = document.getElementById('heroRing');
    if (ring) {
      if (reduceMotion) ring.style.transition = 'none';
      ring.style.strokeDashoffset = RING_CIRCUMFERENCE - (RING_CIRCUMFERENCE * pctSpent) / 100;
      if (pctSpent > 85) ring.style.stroke = 'var(--debit)';
      else if (pctSpent > 60) ring.style.stroke = 'var(--warn)';
      else ring.style.stroke = 'var(--brand)';
    }

    const rounded = Math.round(pctSpent);
    const label = document.getElementById('heroRingLabel');
    if (label) label.textContent = rounded + '%';
    const pill = document.getElementById('heroPillRatio');
    if (pill) pill.textContent = rounded + '% utilizado';
  }

  /** Construye los datos para la gráfica de barras (Ingresos vs Gastos por periodo). */
  function renderPeriodBars(state) {
    const container = document.getElementById('resumenBarsChart');
    const sub = document.getElementById('resumenBarsSub');
    if (!container || !App.charts) return;

    // Toma hasta los últimos 6 periodos cronológicamente para mantener legibilidad
    const ordered = state.periods.slice().sort(function (a, b) {
      return Number(a.year) - Number(b.year);
    }).slice(-6);

    const items = ordered.map(function (p) {
      let income = 0;
      let expense = 0;
      p.rows.forEach(function (r) {
        if (!toBool(r.confirmed)) return;
        const amt = Number(r.amount || 0);
        if (r.kind === 'in') {
          income += amt;
        } else {
          const linked = r.debtId ? state.debts.find(function (d) { return d.id === r.debtId; }) : null;
          if (!App.calc.isPaidOutside(r, linked)) expense += amt;
        }
      });
      const short = p.title.length > 13 ? p.title.slice(0, 12) + '…' : p.title;
      return { label: p.title + ' (' + p.year + ')', shortLabel: short, income, expense, net: periodTotal(p, state.debts) };
    });

    if (sub) {
      sub.textContent = items.length ? 'Últimos ' + items.length + ' periodos' : 'Sin periodos';
    }
    App.charts.renderGroupedBars(container, items);
  }

  /** Construye la dona de distribución de deudas por categoría. */
  function renderDebtDonut(state) {
    const container = document.getElementById('resumenDonutChart');
    if (!container || !App.charts) return;

    const totalsByType = {};
    state.debts.forEach(function (d) {
      const key = d.type || 'other';
      totalsByType[key] = (totalsByType[key] || 0) + Number(d.amount || 0);
    });

    const segments = Object.keys(totalsByType)
      .map(function (type) {
        return {
          label: typeLabel(type),
          value: totalsByType[type],
          color: CATEGORY_COLORS[type] || CATEGORY_COLORS.other
        };
      })
      .sort(function (a, b) { return b.value - a.value; });

    App.charts.renderDonut(container, segments, 'Deudas');
  }

  /** Pinta todos los KPIs, las dos gráficas principales y el desglose final. */
  function render(state) {
    const s = computeSummary(state);

    updateRing(s.pctSpent);
    setMoneyAnimated(document.getElementById('kpiAvailable'), s.available);
    const availableEl = document.getElementById('kpiAvailable');
    if (availableEl) availableEl.classList.toggle('danger', s.available < 0);

    setMoneyAnimated(document.getElementById('kpiDebtsPending'), s.debtsPendingAmount);
    const debtsMeta = document.getElementById('kpiDebtsMeta');
    if (debtsMeta) {
      debtsMeta.textContent = s.debtsPendingCount === 1
        ? '1 pendiente · ver lista'
        : s.debtsPendingCount + ' pendientes · ver lista';
    }

    setMoneyAnimated(document.getElementById('kpiIncomeTotal'), s.grossIncome);
    setMoneyAnimated(document.getElementById('kpiSpentTotal'), s.totalSpent);

    renderPeriodBars(state);
    renderDebtDonut(state);

    const summaryBox = document.getElementById('summaryBox');
    if (summaryBox) {
      summaryBox.innerHTML =
        '<div class="summary-item is-income"><span>Ingresos confirmados</span><strong>+ ' + money(s.grossIncome) + '</strong></div>' +
        '<div class="summary-item is-expense"><span>Gastos en periodos</span><strong>- ' + money(s.periodDiscounts) + '</strong></div>' +
        '<div class="summary-item is-expense"><span>Deudas pagadas directo</span><strong>- ' + money(s.manualPaidDebts) + '</strong></div>' +
        '<div class="summary-item is-final"><span>Saldo disponible</span><strong>' + money(s.available) + '</strong></div>';
    }
  }

  /** Conecta los atajos rápidos de las tarjetas hacia sus pestañas. */
  function init() {
    const heroCard = document.getElementById('heroCardGraph');
    if (heroCard) heroCard.onclick = function () { App.tabs.switchTo('pagos'); };

    const cardDebts = document.getElementById('cardDebtsPending');
    if (cardDebts) cardDebts.onclick = function () { App.tabs.goToDebts('pending'); };

    const cardIncome = document.getElementById('cardIncomeTotal');
    if (cardIncome) cardIncome.onclick = function () { App.tabs.switchTo('pagos'); };
  }

  App.total = { render, init };
})(window.App);
