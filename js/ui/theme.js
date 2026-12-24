/* ==========================================================================
   UI / THEME: Interruptor claro/oscuro guardado solo en este dispositivo
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  /** Aplica el tema al documento y actualiza la etiqueta del interruptor. */
  function apply(theme) {
    const mode = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', mode);
    const label = document.querySelector('[data-theme-label]');
    if (label) label.textContent = mode === 'dark' ? 'Claro' : 'Oscuro';
  }

  /** Carga el tema local (o el del sistema) y conecta el botón de cambio. */
  function init() {
    const saved = App.storage.getTheme();
    const initial = saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    apply(initial);

    const toggle = document.querySelector('[data-theme-toggle]');
    if (toggle) {
      toggle.onclick = function () {
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        apply(next);
        App.storage.setTheme(next);
      };
    }
  }

  App.theme = { apply, init };
})(window.App);
