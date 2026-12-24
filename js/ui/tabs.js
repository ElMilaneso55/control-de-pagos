/* ==========================================================================
   UI / TABS: Cambio de pestañas con transición y re-disparo de animaciones
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  /** Activa la pestaña indicada ('resumen' | 'deudas' | 'pagos' | 'tanda' | 'bloc'). */
  function switchTo(tabName) {
    document.querySelectorAll('.tab-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.window').forEach(function (win) {
      const isTarget = win.id === 'tab-' + tabName;
      if (isTarget) {
        // Reinicia la animación de entrada al cambiar de pestaña
        win.classList.remove('active');
        void win.offsetWidth;
        win.classList.add('active');
      } else {
        win.classList.remove('active');
      }
    });

    // Al volver a pestañas con gráficas, vuelve a pintar para animar barras y donas
    const state = App.state.get();
    if (!state) return;
    if (tabName === 'resumen' && App.total) App.total.render(state);
    if (tabName === 'pagos' && App.pagos) App.pagos.render(state);
    if (tabName === 'deudas' && App.deudas) App.deudas.render(state);
    if (tabName === 'tanda' && App.tanda) App.tanda.render(state);
  }

  /** Salta a la pestaña Deudas aplicando el filtro ('all' | 'pending' | 'paid'). */
  function goToDebts(filterMode) {
    switchTo('deudas');
    if (App.deudas) App.deudas.setFilter(filterMode || 'all');
  }

  /** Conecta los clics en la barra de pestañas. */
  function init() {
    document.querySelectorAll('.tab-btn').forEach(function (btn) {
      btn.onclick = function () {
        switchTo(btn.dataset.tab);
      };
    });
  }

  App.tabs = { switchTo, goToDebts, init };
})(window.App);
