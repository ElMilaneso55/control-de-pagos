/* ==========================================================================
   CORE / CALCULATIONS: Funciones puras de negocio (sin tocar el DOM)
   Única fuente de verdad para Resumen, Deudas, Pagos y Tanda.
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  const { toBool } = App.utils;

  /** Construye un mapa { debtId -> { period, row } } de descuentos vinculados. */
  function buildDebtLinkMap(state) {
    const map = {};
    (state.periods || []).forEach(function (period) {
      (period.rows || []).forEach(function (row) {
        if (row.kind === 'out' && row.debtId && !map[row.debtId]) {
          map[row.debtId] = { period, row };
        }
      });
    });
    return map;
  }

  /** Busca si una deuda está vinculada a algún descuento dentro de Pagos. */
  function findLinkForDebt(state, debtId) {
    for (const period of state.periods || []) {
      const row = (period.rows || []).find(function (r) {
        return r.kind === 'out' && r.debtId === debtId;
      });
      if (row) return { period, row };
    }
    return null;
  }

  /** Indica si un descuento vinculado fue pagado directamente desde Deudas. */
  function isPaidOutside(row, linkedDebt) {
    return !!(linkedDebt && toBool(linkedDebt.paid) && !toBool(row.confirmed));
  }

  /** Indica si una deuda ya se cobró dentro de un periodo confirmado. */
  function isPaidInsidePeriod(link) {
    return !!(link && toBool(link.row.confirmed));
  }

  /** Calcula el balance (ingresos confirmados - descuentos confirmados) de un periodo. */
  function periodTotal(period, debts) {
    let net = 0;
    (period.rows || []).forEach(function (row) {
      const amount = Number(row.amount || 0);
      if (!toBool(row.confirmed)) return;
      if (row.kind === 'in') {
        net += amount;
      } else {
        const linked = row.debtId ? debts.find(function (d) { return d.id === row.debtId; }) : null;
        if (!isPaidOutside(row, linked)) net -= amount;
      }
    });
    return net;
  }

  /** Devuelve los años disponibles ordenados (siempre incluye el año actual). */
  function getAvailableYears(state) {
    const set = new Set([new Date().getFullYear()]);
    (state.periods || []).forEach(function (p) {
      const y = Number(p.year);
      if (Number.isInteger(y) && y > 1990 && y < 2100) set.add(y);
    });
    return Array.from(set).sort(function (a, b) { return a - b; });
  }

  /** Calcula ingresos, descuentos y balance para un año específico. */
  function computeYearSummary(state, year) {
    const debts = state.debts || [];
    let income = 0;
    let discounts = 0;
    let periodCount = 0;

    (state.periods || []).forEach(function (period) {
      if (Number(period.year) !== Number(year)) return;
      periodCount++;
      (period.rows || []).forEach(function (row) {
        const amount = Number(row.amount || 0);
        if (!toBool(row.confirmed)) return;
        if (row.kind === 'in') {
          income += amount;
        } else {
          const linked = row.debtId ? debts.find(function (d) { return d.id === row.debtId; }) : null;
          if (!isPaidOutside(row, linked)) discounts += amount;
        }
      });
    });

    return {
      year: Number(year),
      periodCount,
      income,
      discounts,
      balance: income - discounts
    };
  }

  /** Calcula todos los indicadores globales de la aplicación. */
  function computeSummary(state) {
    const debts = state.debts || [];
    const linkMap = buildDebtLinkMap(state);

    let grossIncome = 0;
    let periodDiscounts = 0;

    (state.periods || []).forEach(function (period) {
      (period.rows || []).forEach(function (row) {
        const amount = Number(row.amount || 0);
        if (!toBool(row.confirmed)) return;
        if (row.kind === 'in') {
          grossIncome += amount;
        } else {
          const linked = row.debtId ? debts.find(function (d) { return d.id === row.debtId; }) : null;
          if (!isPaidOutside(row, linked)) periodDiscounts += amount;
        }
      });
    });

    let manualPaidDebts = 0;
    let debtsPendingAmount = 0;
    let debtsPendingCount = 0;
    let visiblePaidCount = 0;
    let visiblePendingCount = 0;
    let visiblePendingAmount = 0;

    debts.forEach(function (debt) {
      const amount = Number(debt.amount || 0);
      const paid = toBool(debt.paid);
      const paidInPeriod = isPaidInsidePeriod(linkMap[debt.id]);

      if (!paid) {
        debtsPendingAmount += amount;
        debtsPendingCount++;
      }

      if (!paidInPeriod) {
        if (paid) {
          manualPaidDebts += amount;
          visiblePaidCount++;
        } else {
          visiblePendingAmount += amount;
          visiblePendingCount++;
        }
      }
    });

    const totalSpent = periodDiscounts + manualPaidDebts;
    const available = grossIncome - totalSpent;
    const pctSpent = grossIncome > 0
      ? Math.max(0, Math.min(100, (totalSpent / grossIncome) * 100))
      : 0;

    return {
      grossIncome,
      periodDiscounts,
      manualPaidDebts,
      totalSpent,
      available,
      pctSpent,
      debtsPendingAmount,
      debtsPendingCount,
      visiblePaidCount,
      visiblePendingCount,
      visiblePendingAmount,
      linkMap
    };
  }

  App.calc = {
    buildDebtLinkMap,
    findLinkForDebt,
    isPaidOutside,
    isPaidInsidePeriod,
    periodTotal,
    getAvailableYears,
    computeYearSummary,
    computeSummary
  };
})(window.App);
