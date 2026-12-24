/* ==========================================================================
   UI / CHARTS: Gráficas SVG ligeras, animadas y adaptables a tema claro/oscuro
   No requiere librerías externas (funciona en file:// y GitHub Pages).
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  const { money, esc } = App.utils;

  /**
   * Formatea un monto corto para los ejes Y (ej. $16.5k o $850).
   */
  function shortMoney(value) {
    const abs = Math.abs(value);
    if (abs >= 1000000) return '$' + (value / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    if (abs >= 1000) return '$' + (value / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return '$' + Math.round(value);
  }

  /**
   * Renderiza una gráfica de barras agrupadas (Ingresos vs Gastos) en SVG.
   * items: [{ label, income, expense }]
   */
  function renderGroupedBars(container, items, opts) {
    if (!container) return;
    if (!items || items.length === 0) {
      container.innerHTML = '<div class="chart-empty">Agrega registros para ver la gráfica comparativa.</div>';
      return;
    }

    const maxVal = Math.max(
      100,
      ...items.map(function (it) { return Math.max(it.income || 0, it.expense || 0); })
    );
    // Redondea el tope del eje Y para tener líneas de referencia limpias
    const step = Math.pow(10, Math.floor(Math.log10(maxVal)));
    const niceMax = Math.ceil((maxVal * 1.12) / (step / 2)) * (step / 2);

    const barsHTML = items.map(function (it, idx) {
      const inPct = Math.max(0, Math.min(100, ((it.income || 0) / niceMax) * 100));
      const outPct = Math.max(0, Math.min(100, ((it.expense || 0) / niceMax) * 100));
      const net = (it.income || 0) - (it.expense || 0);
      const delay = Math.min(idx * 65, 360);
      const tip = esc(it.label) + ' — Ingresos: ' + money(it.income || 0) + ' · Gastos: ' + money(it.expense || 0) + ' · Balance: ' + money(net);

      return (
        '<div class="bar-group" title="' + tip + '">' +
          '<div class="bar-pair">' +
            '<div class="bar-slot">' +
              '<div class="bar-fill in" style="--bar-h:' + inPct.toFixed(1) + '%;animation-delay:' + delay + 'ms"></div>' +
            '</div>' +
            '<div class="bar-slot">' +
              '<div class="bar-fill out" style="--bar-h:' + outPct.toFixed(1) + '%;animation-delay:' + (delay + 45) + 'ms"></div>' +
            '</div>' +
          '</div>' +
          '<div class="bar-label">' + esc(it.shortLabel || it.label) + '</div>' +
          '<div class="bar-net ' + (net < 0 ? 'neg' : 'pos') + '">' + shortMoney(net) + '</div>' +
        '</div>'
      );
    }).join('');

    const legendHTML =
      '<div class="chart-legend">' +
        '<span><i class="lg-dot in"></i>' + esc((opts && opts.inLabel) || 'Ingresos') + '</span>' +
        '<span><i class="lg-dot out"></i>' + esc((opts && opts.outLabel) || 'Gastos') + '</span>' +
      '</div>';

    container.innerHTML =
      legendHTML +
      '<div class="bar-chart">' +
        '<div class="bar-y-axis">' +
          '<span>' + shortMoney(niceMax) + '</span>' +
          '<span>' + shortMoney(niceMax / 2) + '</span>' +
          '<span>$0</span>' +
        '</div>' +
        '<div class="bar-plot">' +
          '<div class="bar-gridlines"><span></span><span></span><span></span></div>' +
          '<div class="bar-groups">' + barsHTML + '</div>' +
        '</div>' +
      '</div>';
  }

  /**
   * Renderiza una gráfica de dona SVG con leyenda interactiva al costado.
   * segments: [{ label, value, color }]
   */
  function renderDonut(container, segments, centerTitle, centerValue) {
    if (!container) return;
    const active = (segments || []).filter(function (s) { return s.value > 0; });
    const total = active.reduce(function (sum, s) { return sum + s.value; }, 0);

    if (total <= 0) {
      container.innerHTML = '<div class="chart-empty">Sin datos suficientes para graficar.</div>';
      return;
    }

    const r = 46;
    const c = 2 * Math.PI * r;
    let offset = 0;

    const arcs = active.map(function (seg, idx) {
      const pct = seg.value / total;
      const len = pct * c;
      const dashArray = Math.max(0, len - (active.length > 1 ? 2.5 : 0)) + ' ' + c;
      const currentOffset = -offset;
      offset += len;
      return (
        '<circle class="donut-seg" cx="60" cy="60" r="' + r + '" ' +
          'stroke="' + seg.color + '" ' +
          'stroke-dasharray="' + dashArray + '" ' +
          'stroke-dashoffset="' + currentOffset + '" ' +
          'style="animation-delay:' + (idx * 70) + 'ms">' +
          '<title>' + esc(seg.label) + ': ' + money(seg.value) + ' (' + Math.round(pct * 100) + '%)</title>' +
        '</circle>'
      );
    }).join('');

    const legend = active.map(function (seg) {
      const pct = Math.round((seg.value / total) * 100);
      return (
        '<div class="donut-leg-row">' +
          '<span class="donut-leg-left"><i class="lg-dot" style="background:' + seg.color + '"></i>' + esc(seg.label) + '</span>' +
          '<span class="donut-leg-right"><strong>' + money(seg.value) + '</strong> <small>' + pct + '%</small></span>' +
        '</div>'
      );
    }).join('');

    container.innerHTML =
      '<div class="donut-wrap">' +
        '<div class="donut-svg-box">' +
          '<svg viewBox="0 0 120 120">' +
            '<circle class="donut-track" cx="60" cy="60" r="' + r + '"></circle>' +
            arcs +
          '</svg>' +
          '<div class="donut-center">' +
            '<small>' + esc(centerTitle || 'Total') + '</small>' +
            '<strong>' + esc(centerValue || shortMoney(total)) + '</strong>' +
          '</div>' +
        '</div>' +
        '<div class="donut-legend">' + legend + '</div>' +
      '</div>';
  }

  /**
   * Renderiza una barra segmentada horizontal (ej. estados de turnos o pagado vs pendiente).
   * segments: [{ label, value, color, display }]
   */
  function renderStackedBar(container, segments) {
    if (!container) return;
    const total = (segments || []).reduce(function (s, x) { return s + (x.value || 0); }, 0);
    if (total <= 0) {
      container.innerHTML = '';
      return;
    }

    const barSegs = segments
      .filter(function (s) { return s.value > 0; })
      .map(function (s, idx) {
        const pct = (s.value / total) * 100;
        return (
          '<span class="stack-seg" style="width:' + pct.toFixed(1) + '%;background:' + s.color + ';animation-delay:' + (idx * 60) + 'ms" ' +
            'title="' + esc(s.label) + ': ' + esc(s.display || String(s.value)) + ' (' + Math.round(pct) + '%)"></span>'
        );
      }).join('');

    const legend = segments.map(function (s) {
      const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
      return (
        '<span class="stack-leg-item">' +
          '<i class="lg-dot" style="background:' + s.color + '"></i>' +
          esc(s.label) + ': <strong>' + esc(s.display || String(s.value)) + '</strong> <small>(' + pct + '%)</small>' +
        '</span>'
      );
    }).join('');

    container.innerHTML =
      '<div class="stack-bar-wrap">' +
        '<div class="stack-bar">' + barSegs + '</div>' +
        '<div class="stack-legend">' + legend + '</div>' +
      '</div>';
  }

  /**
   * Renderiza una barra comparativa simple de 2 lados (ej. Sumas vs Restas en Bloc).
   */
  function renderDualMeter(container, leftVal, rightVal, leftLabel, rightLabel) {
    if (!container) return;
    const total = (leftVal || 0) + (rightVal || 0);
    const leftPct = total > 0 ? (leftVal / total) * 100 : 50;
    const rightPct = total > 0 ? (rightVal / total) * 100 : 50;

    container.innerHTML =
      '<div class="dual-meter">' +
        '<div class="dual-meter-track">' +
          '<span class="dm-in" style="width:' + leftPct.toFixed(1) + '%"></span>' +
          '<span class="dm-out" style="width:' + rightPct.toFixed(1) + '%"></span>' +
        '</div>' +
        '<div class="dual-meter-labels">' +
          '<span>' + esc(leftLabel) + ' ' + Math.round(leftPct) + '%</span>' +
          '<span>' + esc(rightLabel) + ' ' + Math.round(rightPct) + '%</span>' +
        '</div>' +
      '</div>';
  }

  App.charts = {
    shortMoney,
    renderGroupedBars,
    renderDonut,
    renderStackedBar,
    renderDualMeter
  };
})(window.App);
