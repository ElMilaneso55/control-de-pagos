/* ==========================================================================
   CONFIG / DEFAULTS: Datos de demostración genéricos para nuevos usuarios
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  /** Genera un estado inicial de ejemplo para mostrar cómo funciona la app. */
  function createDemoState() {
    const year = new Date().getFullYear();
    const prevYear = year - 1;

    return {
      debts: [
        { id: 'demo-debt-1', name: 'Servicio de internet', amount: 650, type: 'service', paid: false },
        { id: 'demo-debt-2', name: 'Suscripción de streaming', amount: 220, type: 'service', paid: true },
        { id: 'demo-debt-3', name: 'Tarjeta de crédito (corte mensual)', amount: 4200, type: 'debt', paid: false },
        { id: 'demo-debt-4', name: 'Compra a meses sin intereses', amount: 2800, type: 'purchase', paid: false }
      ],
      periods: [
        {
          id: 'demo-per-1',
          year: prevYear,
          title: 'Diciembre ' + prevYear + ' · Cierre de año',
          rows: [
            { id: 'demo-r1', label: 'Ingreso mensual', amount: 16500, kind: 'in', debtId: null, confirmed: true },
            { id: 'demo-r2', label: 'Renta y servicios', amount: 5200, kind: 'out', debtId: null, confirmed: true }
          ]
        },
        {
          id: 'demo-per-2',
          year: year,
          title: 'Quincena 1',
          rows: [
            { id: 'demo-r3', label: 'Salario quincenal', amount: 8500, kind: 'in', debtId: null, confirmed: true },
            { id: 'demo-r4', label: 'Ingreso extra', amount: 1800, kind: 'in', debtId: null, confirmed: false },
            { id: 'demo-r5', label: 'Aportación de tanda', amount: 1500, kind: 'out', debtId: null, confirmed: true },
            { id: 'demo-r6', label: 'Pago de internet', amount: 650, kind: 'out', debtId: 'demo-debt-1', confirmed: false }
          ]
        },
        {
          id: 'demo-per-3',
          year: year,
          title: 'Quincena 2',
          rows: [
            { id: 'demo-r7', label: 'Salario quincenal', amount: 8500, kind: 'in', debtId: null, confirmed: true },
            { id: 'demo-r8', label: 'Gastos básicos', amount: 2400, kind: 'out', debtId: null, confirmed: true }
          ]
        }
      ],
      tandas: [
        {
          id: 'demo-tanda-1',
          title: 'Tanda de ejemplo',
          baseAmount: 1500,
          members: [
            { id: 'demo-tm-1', name: 'Ana García', date: '15 ENE.', amount: 1500, isMine: false, status: 'paid' },
            { id: 'demo-tm-2', name: 'Luis Martínez', date: '30 ENE.', amount: 1500, isMine: false, status: 'paid' },
            { id: 'demo-tm-3', name: 'Tu turno', date: '15 FEB.', amount: 1500, isMine: true, status: 'pending' },
            { id: 'demo-tm-4', name: 'Sofía López', date: '28 FEB.', amount: 1500, isMine: false, status: 'pending' },
            { id: 'demo-tm-5', name: 'Carlos Ruiz', date: '15 MAR.', amount: 1500, isMine: false, status: 'pending' },
            { id: 'demo-tm-6', name: 'Elena Torres', date: '30 MAR.', amount: 1500, isMine: false, status: 'pending' }
          ]
        }
      ],
      notes: [
        {
          id: 'demo-note-1',
          title: 'Presupuesto rápido del mes',
          text: 'Anota aquí recordatorios, ideas o compras pendientes.\nEn el bloque de cálculo de abajo, cada línea con un número se suma o resta automáticamente.',
          calcText: '+8500 Salario\n+1800 Proyecto extra\n-1500 Tanda\n-1200 Despensa\n-650 Internet\n-320 Transporte',
          images: [],
          updatedAt: new Date().toISOString()
        }
      ]
    };
  }

  /** Devuelve un estado completamente vacío para empezar desde cero. */
  function createEmptyState() {
    return {
      debts: [],
      periods: [],
      tandas: [],
      notes: []
    };
  }

  App.defaults = { createDemoState, createEmptyState };
})(window.App);
