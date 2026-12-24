/* ==========================================================================
   CORE / UTILS: Helpers de formato, HTML seguro, parser de cálculo e imágenes
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const currencyFmt = new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2
  });
  const currencyWholeFmt = new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0
  });

  const DEBT_TYPES = {
    debt: 'Deuda',
    service: 'Servicio',
    purchase: 'Compra',
    loan: 'Préstamo',
    other: 'Otro'
  };

  /** Formatea un número como moneda MXN (omite decimales si son .00). */
  function money(value) {
    const num = Number(value || 0);
    return Number.isInteger(num) ? currencyWholeFmt.format(num) : currencyFmt.format(num);
  }

  /** Genera un ID corto único con prefijo. */
  function uid(prefix) {
    return prefix + '-' + Math.random().toString(36).slice(2, 9);
  }

  /** Escapa caracteres HTML para evitar inyección al renderizar templates. */
  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[c];
    });
  }

  /** Devuelve la etiqueta legible para un tipo de deuda. */
  function typeLabel(type) {
    return DEBT_TYPES[type] || 'Deuda';
  }

  /** Convierte valores heredados o strings a booleano estricto. */
  function toBool(value) {
    return value === true || value === 'true' || value === 'on' || value === 1;
  }

  /** Formatea una fecha ISO en formato corto legible (ej. "24 dic 2026"). */
  function formatDateShort(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleDateString('es-MX', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    } catch (err) {
      return '';
    }
  }

  /** Estima el tamaño en bytes (UTF-8 aproximado) de un texto JSON. */
  function estimateBytes(obj) {
    try {
      const str = JSON.stringify(obj);
      return new Blob([str]).size;
    } catch (err) {
      return 0;
    }
  }

  /** Formatea bytes en KB/MB para mostrar el uso de almacenamiento. */
  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + ' B';
    const kb = bytes / 1024;
    if (kb < 1024) return kb.toFixed(0) + ' KB';
    return (kb / 1024).toFixed(2) + ' MB';
  }

  /**
   * Anima el cambio numérico de un elemento HTML respetando reduced-motion.
   */
  function setMoneyAnimated(el, value) {
    if (!el) return;
    const prev = Number(el.dataset.raw || 0);
    el.dataset.raw = value;
    if (reduceMotion) {
      el.textContent = money(value);
      return;
    }
    const start = performance.now();
    const duration = 500;
    function step(now) {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = prev + (value - prev) * eased;
      el.textContent = money(progress < 1 ? Math.round(current) : value);
      if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /** Muestra brevemente el aviso "✓ Guardado" en la cabecera. */
  function flashSaved(labelText) {
    const badge = document.getElementById('saveBadge');
    if (!badge) return;
    badge.textContent = labelText || '✓ Guardado';
    badge.classList.add('show');
    clearTimeout(flashSaved._timer);
    flashSaved._timer = setTimeout(function () {
      badge.classList.remove('show');
    }, 1500);
  }

  /**
   * Interpreta un texto línea por línea y detecta montos para sumar o restar.
   * Ejemplos válidos: "+500 Bono", "-120 Café", "Renta -4,500", "1,200".
   */
  function parseCalcLines(text) {
    const lines = String(text || '').split(/\r?\n/);
    const entries = [];
    let totalIn = 0;
    let totalOut = 0;

    lines.forEach(function (rawLine) {
      const line = rawLine.trim();
      if (!line) return;

      // Busca el primer monto con signo opcional (+ o -) y símbolo $ opcional
      const match = line.match(/([+-])?\s*\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/);
      if (!match) return;

      const sign = match[1] === '-' ? -1 : 1;
      const intPart = match[2].replace(/,/g, '');
      const decPart = match[3] ? '.' + match[3] : '';
      const amount = parseFloat(intPart + decPart);
      if (!isFinite(amount) || amount === 0) return;

      const desc = line
        .replace(match[0], '')
        .replace(/^[\s:–—-]+|[\s:–—-]+$/g, '')
        .trim() || (sign > 0 ? 'Ingreso' : 'Gasto');

      if (sign > 0) totalIn += amount;
      else totalOut += amount;

      entries.push({ desc, amount, sign });
    });

    return {
      entries,
      totalIn,
      totalOut,
      net: totalIn - totalOut
    };
  }

  /**
   * Comprime y redimensiona una imagen en el cliente usando <canvas> para que
   * pueda guardarse sin problema en localStorage y Firestore.
   */
  function compressImageFile(file, maxWidth, quality) {
    const limitW = maxWidth || 820;
    const jpegQ = quality || 0.68;

    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('No se pudo leer la imagen.')); };
      reader.onload = function () {
        const img = new Image();
        img.onerror = function () { reject(new Error('Formato de imagen no válido.')); };
        img.onload = function () {
          let w = img.width;
          let h = img.height;
          if (w > limitW) {
            h = Math.round((h * limitW) / w);
            w = limitW;
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', jpegQ));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  App.utils = {
    reduceMotion,
    DEBT_TYPES,
    money,
    uid,
    esc,
    typeLabel,
    toBool,
    formatDateShort,
    estimateBytes,
    formatBytes,
    setMoneyAnimated,
    flashSaved,
    parseCalcLines,
    compressImageFile
  };
})(window.App);
