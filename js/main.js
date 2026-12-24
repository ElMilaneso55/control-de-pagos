/* ==========================================================================
   MAIN: Punto de entrada de la aplicación
   Inicializa tema, pestañas, modales, features, estado local y Google Auth.
   ========================================================================== */

(function (App) {
  /** Secuencia de arranque principal. */
  function bootstrap() {
    // 1. Aplica el tema guardado en este dispositivo antes de pintar vistas
    App.theme.init();

    // 2. Suscribe los renders de las 5 pestañas al estado central
    App.state.onRender(App.deudas.render);
    App.state.onRender(App.pagos.render);
    App.state.onRender(App.tanda.render);
    App.state.onRender(App.bloc.render);
    App.state.onRender(App.total.render);

    // 3. Conecta eventos estáticos de UI y módulos
    App.tabs.init();
    App.modals.init();
    App.total.init();
    App.deudas.init();
    App.pagos.init();
    App.tanda.init();
    App.bloc.init();

    // 4. Carga caché local (o datos genéricos de ejemplo) y renderiza
    const cached = App.storage.loadStateCache();
    App.state.set(cached || App.defaults.createDemoState(), { render: true });

    // 5. Inicializa autenticación con Google y respaldo en Firestore
    App.sync.start();
  }

  bootstrap();
})(window.App);
