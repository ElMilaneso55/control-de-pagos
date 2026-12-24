/* ==========================================================================
   CORE / STORAGE: Persistencia local en localStorage (estado y tema)
   Usa llaves genéricas para la versión pública de la aplicación.
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  const STATE_KEY = 'control_pagos_state_v1';
  const THEME_KEY = 'control_pagos_theme';

  /** Lee el estado guardado localmente o devuelve null si no existe. */
  function loadStateCache() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  /** Guarda el estado actual en localStorage (devuelve true si tuvo éxito). */
  function saveStateCache(state) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      console.warn('No se pudo guardar en localStorage (posible límite de espacio):', err);
      return false;
    }
  }

  /** Lee el tema local preferido ('light' | 'dark' | null). */
  function getTheme() {
    try {
      return localStorage.getItem(THEME_KEY);
    } catch (err) {
      return null;
    }
  }

  /** Guarda el tema únicamente en este dispositivo. */
  function setTheme(theme) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (err) {}
  }

  App.storage = {
    STATE_KEY,
    THEME_KEY,
    loadStateCache,
    saveStateCache,
    getTheme,
    setTheme
  };
})(window.App);
