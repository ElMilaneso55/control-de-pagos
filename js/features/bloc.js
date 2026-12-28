/* ==========================================================================
   FEATURE / BLOC: Apuntes, calculadora automática (con medidor visual)
   e imágenes comprimidas (archivo o pegar con Ctrl+V).
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  const { uid, esc, money, formatDateShort, parseCalcLines, compressImageFile, estimateBytes, formatBytes } = App.utils;
  const ico = App.icons.get;

  let activeNoteId = null;
  let searchQuery = '';
  let localSaveTimer = null;
  let cloudSaveTimer = null;
  let pendingLocalSave = false;
  let pendingCloudPush = false;

  function isTypingInEditor() {
    const activeEl = document.activeElement;
    if (!activeEl) return false;
    return (
      activeEl.id === 'blocTitleInput' ||
      activeEl.id === 'blocTextInput' ||
      activeEl.id === 'blocCalcInput'
    );
  }

  function hasPendingSave() {
    return pendingLocalSave || pendingCloudPush;
  }

  function persistLocalNow() {
    clearTimeout(localSaveTimer);
    localSaveTimer = null;
    pendingLocalSave = false;
    App.storage.saveStateCache(App.state.get());
    updateStorageIndicator();
  }

  function flushSave() {
    persistLocalNow();
    clearTimeout(cloudSaveTimer);
    cloudSaveTimer = null;

    let pushPromise = Promise.resolve(false);
    if (pendingCloudPush) {
      pendingCloudPush = false;
      if (App.sync && App.sync.isSignedIn()) {
        pushPromise = App.sync.push(App.state.get());
      } else {
        App.utils.flashSaved('Guardado');
      }
    }

    if (!isTypingInEditor() && App.sync && typeof App.sync.flushPendingRemote === 'function') {
      App.sync.flushPendingRemote();
    }
    return pushPromise;
  }

  function scheduleSave() {
    pendingLocalSave = true;
    pendingCloudPush = true;

    clearTimeout(localSaveTimer);
    localSaveTimer = setTimeout(function () {
      persistLocalNow();
    }, 350);

    clearTimeout(cloudSaveTimer);
    cloudSaveTimer = setTimeout(function () {
      pendingCloudPush = false;
      if (App.sync && App.sync.isSignedIn()) {
        App.sync.push(App.state.get());
      } else {
        App.utils.flashSaved('Guardado');
      }
    }, 2200);
  }

  function getActiveNote(state) {
    if (!state.notes.length) {
      activeNoteId = null;
      return null;
    }
    let note = state.notes.find(function (n) { return n.id === activeNoteId; });
    if (!note) {
      note = state.notes[0];
      activeNoteId = note.id;
    }
    return note;
  }

  function updateCalcPreview(note) {
    const parsedBox = document.getElementById('blocCalcParsed');
    const totalsBox = document.getElementById('blocCalcTotals');
    const meterBox = document.getElementById('blocCalcMeter');
    if (!parsedBox || !totalsBox) return;

    const result = parseCalcLines(note.calcText);

    if (result.entries.length === 0) {
      parsedBox.innerHTML = '<div class="helper">Un monto por línea. Ej: <code>+500 Venta</code> o <code>-120 Café</code>.</div>';
    } else {
      parsedBox.innerHTML = result.entries.map(function (entry) {
        const cls = entry.sign > 0 ? 'in' : 'out';
        const sign = entry.sign > 0 ? '+' : '-';
        return (
          '<div class="calc-line ' + cls + '">' +
            '<span class="cl-desc">' + esc(entry.desc) + '</span>' +
            '<span class="cl-val">' + sign + ' ' + money(entry.amount) + '</span>' +
          '</div>'
        );
      }).join('');
    }

    if (meterBox && App.charts) {
      if (result.totalIn > 0 || result.totalOut > 0) {
        App.charts.renderDualMeter(meterBox, result.totalIn, result.totalOut, 'Sumas', 'Restas');
      } else {
        meterBox.innerHTML = '';
      }
    }

    const netCls = result.net < 0 ? 'neg' : (result.net > 0 ? 'pos' : '');
    totalsBox.innerHTML =
      '<div class="calc-total-row in"><span>Sumas (+)</span><strong>+ ' + money(result.totalIn) + '</strong></div>' +
      '<div class="calc-total-row out"><span>Restas (-)</span><strong>- ' + money(result.totalOut) + '</strong></div>' +
      '<div class="calc-total-row net ' + netCls + '"><span>Neto</span><strong>' + money(result.net) + '</strong></div>';

    const sideBtn = document.querySelector('.bloc-note-item[data-id="' + note.id + '"] .bn-net');
    if (sideBtn) {
      sideBtn.textContent = money(result.net);
      sideBtn.classList.toggle('pos', result.net > 0);
      sideBtn.classList.toggle('neg', result.net < 0);
    }
  }

  function updateStorageIndicator() {
    const el = document.getElementById('blocStorageInfo');
    if (!el) return;
    const bytes = estimateBytes(App.state.get() || {});
    el.textContent = formatBytes(bytes) + ' / 900 KB nube';
  }

  function addImageFiles(note, fileList) {
    const files = Array.from(fileList || []).filter(function (f) {
      return f && f.type && f.type.startsWith('image/');
    });
    if (!files.length) return;

    Promise.all(files.map(function (file) {
      return compressImageFile(file, 820, 0.68).then(function (dataUrl) {
        return { id: uid('img'), name: file.name || 'Imagen', dataUrl };
      });
    }))
      .then(function (compressed) {
        compressed.forEach(function (img) { note.images.push(img); });
        note.updatedAt = new Date().toISOString();

        const bytes = estimateBytes(App.state.get() || {});
        if (App.sync && App.sync.isSignedIn() && bytes > App.config.MAX_CLOUD_BYTES) {
          alert('Se guardó localmente, pero supera los 900 KB permitidos para sincronizar en la nube. Elimina alguna imagen si deseas respaldar.');
        }
        App.state.commit();
      })
      .catch(function (err) {
        alert(err.message || 'No se pudo agregar la imagen.');
      });
  }

  function createNote() {
    const state = App.state.get();
    const note = {
      id: uid('note'),
      title: 'Nueva nota',
      text: '',
      calcText: '',
      images: [],
      updatedAt: new Date().toISOString()
    };
    state.notes.unshift(note);
    activeNoteId = note.id;
    App.state.commit();
  }

  function deleteNote(noteId) {
    if (!confirm('¿Eliminar esta nota y sus imágenes?')) return;
    const state = App.state.get();
    state.notes = state.notes.filter(function (n) { return n.id !== noteId; });
    activeNoteId = null;
    App.state.commit();
  }

  function renderSidebar(state, active) {
    const list = document.getElementById('blocNoteList');
    if (!list) return;

    const q = searchQuery.trim().toLowerCase();
    const filtered = state.notes.filter(function (n) {
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.text.toLowerCase().includes(q) ||
        n.calcText.toLowerCase().includes(q)
      );
    });

    if (filtered.length === 0) {
      list.innerHTML = '<div class="helper" style="text-align:center;padding:12px">Sin resultados.</div>';
      return;
    }

    list.innerHTML = filtered.map(function (note) {
      const calc = parseCalcLines(note.calcText);
      const netCls = calc.net < 0 ? 'neg' : (calc.net > 0 ? 'pos' : '');
      const hasNums = calc.entries.length > 0;
      const imgMeta = note.images.length ? ' · ' + note.images.length + ' img' : '';

      return (
        '<button type="button" class="bloc-note-item ' + (active && active.id === note.id ? 'active' : '') + '" data-id="' + esc(note.id) + '">' +
          '<div class="bn-title">' + esc(note.title || 'Sin título') + '</div>' +
          '<div class="bn-meta">' +
            '<span>' + esc(formatDateShort(note.updatedAt)) + imgMeta + '</span>' +
            (hasNums ? '<span class="bn-net ' + netCls + '">' + money(calc.net) + '</span>' : '') +
          '</div>' +
        '</button>'
      );
    }).join('');

    list.querySelectorAll('.bloc-note-item').forEach(function (btn) {
      btn.onclick = function () {
        flushSave();
        activeNoteId = btn.dataset.id;
        render(App.state.get(), true);
      };
    });
  }

  function renderEditor(note) {
    const editor = document.getElementById('blocEditor');
    if (!editor) return;

    if (!note) {
      editor.innerHTML = '<div class="empty-state">Crea una nota para guardar apuntes, imágenes y cálculos automáticos.</div>';
      return;
    }

    const imagesHTML = note.images.length
      ? '<div class="bloc-img-grid">' +
          note.images.map(function (img) {
            return (
              '<div class="bloc-img-card">' +
                '<img src="' + img.dataUrl + '" alt="' + esc(img.name) + '" data-img-id="' + esc(img.id) + '">' +
                '<button type="button" class="bloc-img-del" data-del-img="' + esc(img.id) + '" title="Eliminar imagen">' + ico('close', 'sm') + '</button>' +
              '</div>'
            );
          }).join('') +
        '</div>'
      : '<div class="bloc-drop-hint">Sin imágenes todavía. Sube un archivo o pega una captura con <strong>Ctrl + V</strong>.</div>';

    editor.innerHTML =
      '<div class="bloc-editor-head">' +
        '<input type="text" class="bloc-title-input" id="blocTitleInput" value="' + esc(note.title) + '" placeholder="Título de la nota">' +
        '<button type="button" class="btn sm danger" id="blocDeleteNoteBtn">' + ico('trash', 'sm') + ' Eliminar</button>' +
      '</div>' +

      '<div class="bloc-section">' +
        '<div class="bloc-section-head">' +
          '<span class="bloc-section-title">' + ico('note', 'sm') + ' Apuntes</span>' +
          '<span class="helper">' + esc(formatDateShort(note.updatedAt)) + '</span>' +
        '</div>' +
        '<textarea class="bloc-textarea" id="blocTextInput" placeholder="Recordatorios, pendientes o detalles...">' + esc(note.text) + '</textarea>' +
      '</div>' +

      '<div class="bloc-section">' +
        '<div class="bloc-section-head">' +
          '<span class="bloc-section-title">' + ico('calc', 'sm') + ' Cálculo automático</span>' +
          '<div class="calc-quick-btns">' +
            '<button type="button" class="btn sm ghost" id="blocInsertPlus">' + ico('plus', 'sm') + ' Sumar</button>' +
            '<button type="button" class="btn sm ghost" id="blocInsertMinus">' + ico('minus', 'sm') + ' Restar</button>' +
          '</div>' +
        '</div>' +
        '<div class="bloc-calc-grid">' +
          '<textarea class="bloc-calc-input" id="blocCalcInput" placeholder="+1500 Pago recibido&#10;-350 Despensa&#10;-120 Transporte">' + esc(note.calcText) + '</textarea>' +
          '<div class="calc-results">' +
            '<div class="calc-parsed-list" id="blocCalcParsed"></div>' +
            '<div id="blocCalcMeter"></div>' +
            '<div class="calc-totals" id="blocCalcTotals"></div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="bloc-section">' +
        '<div class="bloc-section-head">' +
          '<span class="bloc-section-title">' + ico('image', 'sm') + ' Imágenes</span>' +
          '<div class="bloc-img-toolbar">' +
            '<span class="bloc-storage-note" id="blocStorageInfo"></span>' +
            '<label class="btn sm primary" style="cursor:pointer">' + ico('upload', 'sm') + ' Subir<input type="file" id="blocImageInput" accept="image/*" multiple hidden></label>' +
          '</div>' +
        '</div>' +
        imagesHTML +
      '</div>';

    updateCalcPreview(note);
    updateStorageIndicator();

    const titleInput = document.getElementById('blocTitleInput');
    const textInput = document.getElementById('blocTextInput');
    const calcInput = document.getElementById('blocCalcInput');

    titleInput.oninput = function (e) {
      note.title = e.target.value;
      note.updatedAt = new Date().toISOString();
      const sideTitle = document.querySelector('.bloc-note-item[data-id="' + note.id + '"] .bn-title');
      if (sideTitle) sideTitle.textContent = note.title || 'Sin título';
      scheduleSave();
    };

    textInput.oninput = function (e) {
      note.text = e.target.value;
      note.updatedAt = new Date().toISOString();
      scheduleSave();
    };

    calcInput.oninput = function (e) {
      note.calcText = e.target.value;
      note.updatedAt = new Date().toISOString();
      updateCalcPreview(note);
      scheduleSave();
    };

    [titleInput, textInput, calcInput].forEach(function (field) {
      field.addEventListener('blur', function () {
        setTimeout(function () {
          if (!isTypingInEditor()) {
            flushSave();
          }
        }, 120);
      });
    });

    function insertPrefix(prefix) {
      const val = calcInput.value;
      const sep = val && !val.endsWith('\n') ? '\n' : '';
      calcInput.value = val + sep + prefix;
      calcInput.focus();
      note.calcText = calcInput.value;
      updateCalcPreview(note);
      scheduleSave();
    }
    document.getElementById('blocInsertPlus').onclick = function () { insertPrefix('+'); };
    document.getElementById('blocInsertMinus').onclick = function () { insertPrefix('-'); };
    document.getElementById('blocDeleteNoteBtn').onclick = function () { deleteNote(note.id); };

    document.getElementById('blocImageInput').onchange = function (e) {
      addImageFiles(note, e.target.files);
      e.target.value = '';
    };

    editor.onpaste = function (e) {
      const items = e.clipboardData && e.clipboardData.items ? Array.from(e.clipboardData.items) : [];
      const imgFiles = items
        .filter(function (item) { return item.type && item.type.startsWith('image/'); })
        .map(function (item) { return item.getAsFile(); })
        .filter(Boolean);
      if (imgFiles.length) {
        e.preventDefault();
        addImageFiles(note, imgFiles);
      }
    };

    editor.querySelectorAll('img[data-img-id]').forEach(function (imgEl) {
      imgEl.onclick = function () { App.modals.openLightbox(imgEl.src, imgEl.alt); };
    });
    editor.querySelectorAll('[data-del-img]').forEach(function (btn) {
      btn.onclick = function () {
        note.images = note.images.filter(function (img) { return img.id !== btn.dataset.delImg; });
        note.updatedAt = new Date().toISOString();
        App.state.commit();
      };
    });
  }

  function render(state, forceEditor) {
    const active = getActiveNote(state);
    renderSidebar(state, active);

    const sameNoteVisible = !!(active && document.getElementById('blocTitleInput'));
    if (!forceEditor && isTypingInEditor() && sameNoteVisible) {
      return;
    }

    renderEditor(active);
  }

  function init() {
    document.getElementById('newNoteBtn').onclick = createNote;
    document.getElementById('blocSearch').oninput = function (e) {
      searchQuery = e.target.value;
      renderSidebar(App.state.get(), getActiveNote(App.state.get()));
    };
  }

  App.bloc = {
    render,
    init,
    isEditing: isTypingInEditor,
    hasPendingSave,
    flushSave
  };
})(window.App);
