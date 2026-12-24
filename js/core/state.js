/* ==========================================================================
   CORE / STATE: Estado en memoria, normalización y flujo de actualización
   Flujo: mutar state -> commit() -> render + caché local + nube (si hay sesión).
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  const { toBool, uid } = App.utils;

  let current = null;
  let applyingRemote = false;
  const listeners = [];

  /** Normaliza cualquier estado (local o remoto) para garantizar estructura válida. */
  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const data = Object.assign({}, raw);
    const currentYear = new Date().getFullYear();

    // Deudas
    data.debts = Array.isArray(data.debts) ? data.debts.map(function (d) {
      return {
        id: d.id || uid('debt'),
        name: String(d.name || 'Sin nombre'),
        amount: Number(d.amount || 0),
        type: d.type === 'terrain' ? 'other' : (d.type || 'debt'),
        paid: toBool(d.paid)
      };
    }) : [];

    // Periodos con año explícito
    data.periods = Array.isArray(data.periods) ? data.periods.map(function (p) {
      const year = Number(p.year);
      return {
        id: p.id || uid('per'),
        year: Number.isInteger(year) && year > 1990 && year < 2100 ? year : currentYear,
        title: String(p.title || 'Periodo'),
        rows: Array.isArray(p.rows) ? p.rows.map(function (r) {
          return {
            id: r.id || uid('row'),
            label: String(r.label || 'Movimiento'),
            amount: Number(r.amount || 0),
            kind: r.kind === 'in' ? 'in' : 'out',
            debtId: r.kind === 'out' ? (r.debtId || null) : null,
            confirmed: toBool(r.confirmed)
          };
        }) : []
      };
    }) : [];

    // Tandas (lista de tandas con turnos estructurados)
    data.tandas = Array.isArray(data.tandas) ? data.tandas.map(function (t) {
      return {
        id: t.id || uid('tanda'),
        title: String(t.title || 'Tanda'),
        baseAmount: Number(t.baseAmount || 0),
        members: Array.isArray(t.members) ? t.members.map(function (m) {
          return {
            id: m.id || uid('tm'),
            name: String(m.name || 'Sin nombre'),
            date: String(m.date || ''),
            amount: m.amount === null || m.amount === '' || m.amount === undefined ? null : Number(m.amount),
            isMine: toBool(m.isMine),
            status: (m.status === 'paid' || m.status === 'received') ? m.status : 'pending'
          };
        }) : []
      };
    }) : [];

    // Notas del Bloc (texto, calculadora e imágenes comprimidas)
    data.notes = Array.isArray(data.notes) ? data.notes.map(function (n) {
      return {
        id: n.id || uid('note'),
        title: String(n.title || 'Nota sin título'),
        text: String(n.text || ''),
        calcText: String(n.calcText || ''),
        images: Array.isArray(n.images) ? n.images.filter(function (img) {
          return img && typeof img.dataUrl === 'string';
        }) : [],
        updatedAt: n.updatedAt || new Date().toISOString()
      };
    }) : [];

    delete data.theme;
    return data;
  }

  /** Devuelve el estado en memoria actual. */
  function get() {
    return current;
  }

  /** Reemplaza el estado en memoria, guarda caché y opcionalmente renderiza. */
  function set(nextState, opts) {
    current = normalizeState(nextState) || App.defaults.createDemoState();
    if (opts && opts.fromRemote) applyingRemote = true;
    try {
      App.storage.saveStateCache(current);
      if (!opts || opts.render !== false) notify();
    } finally {
      applyingRemote = false;
    }
  }

  /** Registra una función de render que se ejecuta al actualizar el estado. */
  function onRender(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  /** Ejecuta todos los renders suscritos. */
  function notify() {
    listeners.forEach(function (fn) {
      try {
        fn(current);
      } catch (err) {
        console.error('Error al renderizar vista:', err);
      }
    });
  }

  /** Guarda en localStorage y sincroniza con la nube si hay cuenta Google activa. */
  function save(opts) {
    const ok = App.storage.saveStateCache(current);
    if (!ok) {
      App.utils.flashSaved('⚠ Espacio lleno');
    } else if (!applyingRemote && App.sync && App.sync.isSignedIn()) {
      App.sync.push(current);
    } else if (!opts || opts.silent !== true) {
      App.utils.flashSaved('✓ Guardado local');
    }
  }

  /** Re-renderiza todas las vistas y persiste el cambio. */
  function commit() {
    notify();
    save();
  }

  App.state = {
    normalizeState,
    get,
    set,
    onRender,
    notify,
    save,
    commit
  };
})(window.App);
