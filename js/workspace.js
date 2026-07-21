(function () {
  const session = Auth.requireSession();
  if (!session) return;

  const NOTES_KEY = 'novanote_entries_' + session.email;
  const DRAFT_KEY = 'novanote_draft_' + session.email;
  const MIN_SIZE = 12;
  const MAX_SIZE = 32;
  const DEFAULT_SIZE = 16;

  const editor = document.getElementById('noteEditor');
  const editorPlaceholder = document.getElementById('editorPlaceholder');
  const titleInput = document.getElementById('noteTitle');
  const sizeLabel = document.getElementById('sizeLabel');
  const notesList = document.getElementById('notesList');
  const notesCount = document.getElementById('notesCount');
  const notesPanelTitle = document.getElementById('notesPanelTitle');
  const toast = document.getElementById('toast');
  const helpModal = document.getElementById('helpModal');
  const helpBtn = document.getElementById('helpBtn');
  const btnFavorite = document.getElementById('btnFavorite');
  const btnTask = document.getElementById('btnTask');
  const btnArchiveNote = document.getElementById('btnArchiveNote');

  const SECTION_TITLES = {
    home: 'Мои записи',
    loved: 'Любимое',
    tasks: 'Задачи',
    archive: 'Архив',
    trash: 'Корзина',
  };

  let fontSize = DEFAULT_SIZE;
  let currentId = null;
  let savedRange = null;
  let currentSection = 'home';
  let draftFlags = { favorite: false, isTask: false, archived: false, trashed: false };

  /* ---------- Storage ---------- */
  function normalizeNote(note) {
    return {
      id: note.id,
      title: note.title || '',
      html: note.html || '',
      fontSize: note.fontSize || DEFAULT_SIZE,
      updatedAt: note.updatedAt || Date.now(),
      createdAt: note.createdAt || note.updatedAt || Date.now(),
      favorite: !!note.favorite,
      isTask: !!note.isTask,
      archived: !!note.archived,
      trashed: !!note.trashed,
    };
  }

  function loadNotes() {
    try {
      return JSON.parse(localStorage.getItem(NOTES_KEY) || '[]').map(normalizeNote);
    } catch {
      return [];
    }
  }

  function saveNotes(notes) {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
  }

  function getCurrentFlags() {
    if (!currentId) return draftFlags;
    const note = loadNotes().find(function (n) {
      return n.id === currentId;
    });
    return note
      ? {
          favorite: !!note.favorite,
          isTask: !!note.isTask,
          archived: !!note.archived,
          trashed: !!note.trashed,
        }
      : draftFlags;
  }

  function syncFlagButtons() {
    const flags = getCurrentFlags();
    btnFavorite.classList.toggle('is-active', flags.favorite);
    btnFavorite.classList.toggle('is-fav', flags.favorite);
    btnFavorite.setAttribute('aria-pressed', flags.favorite ? 'true' : 'false');
    btnTask.classList.toggle('is-active', flags.isTask);
    btnTask.setAttribute('aria-pressed', flags.isTask ? 'true' : 'false');
  }

  function filterBySection(notes, section) {
    return notes.filter(function (n) {
      if (section === 'trash') return n.trashed;
      if (section === 'archive') return n.archived && !n.trashed;
      if (section === 'loved') return n.favorite && !n.trashed && !n.archived;
      if (section === 'tasks') return n.isTask && !n.trashed && !n.archived;
      return !n.trashed && !n.archived;
    });
  }

  function saveDraft() {
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        id: currentId,
        title: titleInput.value,
        html: editor.innerHTML,
        fontSize: fontSize,
        flags: getCurrentFlags(),
        section: currentSection,
      })
    );
  }

  function loadDraft() {
    try {
      return JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    } catch {
      return null;
    }
  }

  /* ---------- UI helpers ---------- */
  function showToast(message) {
    toast.textContent = message;
    toast.hidden = false;
    toast.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(function () {
      toast.classList.remove('show');
      setTimeout(function () {
        toast.hidden = true;
      }, 280);
    }, 2200);
  }

  const confirmModal = document.getElementById('confirmModal');
  const confirmTitle = document.getElementById('confirmTitle');
  const confirmMessage = document.getElementById('confirmMessage');
  const confirmOkBtn = document.getElementById('confirmOkBtn');
  const confirmCancelBtn = document.getElementById('confirmCancelBtn');
  const confirmCloseBtn = document.getElementById('confirmCloseBtn');
  let confirmResolver = null;

  function closeConfirm(result) {
    if (confirmModal.hidden) return;
    confirmModal.hidden = true;
    const resolve = confirmResolver;
    confirmResolver = null;
    if (resolve) resolve(!!result);
  }

  function showConfirm(options) {
    const opts = options || {};
    return new Promise(function (resolve) {
      if (confirmResolver) closeConfirm(false);
      confirmResolver = resolve;
      confirmTitle.textContent = opts.title || 'Подтверждение';
      confirmMessage.textContent = opts.message || '';
      confirmOkBtn.textContent = opts.okText || 'ОК';
      confirmCancelBtn.textContent = opts.cancelText || 'Отмена';
      confirmOkBtn.classList.toggle('btn-danger', opts.danger !== false);
      confirmModal.hidden = false;
      confirmOkBtn.focus();
    });
  }

  function setFontSize(size) {
    fontSize = Math.min(MAX_SIZE, Math.max(MIN_SIZE, size));
    editor.style.fontSize = fontSize + 'px';
    sizeLabel.textContent = String(fontSize);
    saveDraft();
    autoGrowEditor();
  }

  function isEditorVisuallyEmpty() {
    const text = String(editor.innerText || '')
      .replace(/\u00A0/g, ' ')
      .replace(/\n/g, '')
      .trim();
    return !text;
  }

  function syncEditorPlaceholder() {
    if (!editorPlaceholder) return;
    editorPlaceholder.hidden = !isEditorVisuallyEmpty();
  }

  function countEditorLines() {
    const text = String(editor.innerText || '').replace(/\r/g, '');
    if (!text) return 1;
    const endsWithNl = /\n$/.test(text);
    const trimmed = text.replace(/^\n+/, '').replace(/\n+$/, '');
    if (!trimmed) return 1;
    return trimmed.split('\n').length + (endsWithNl ? 1 : 0);
  }

  /** Убирает только лишние пустые строки в конце (две и больше подряд). */
  function pruneTrailingEmptyBlocks() {
    const blocks = Array.prototype.slice.call(editor.children);
    while (blocks.length > 1) {
      const last = blocks[blocks.length - 1];
      const prev = blocks[blocks.length - 2];
      const isEmpty = function (el) {
        return !String(el.textContent || '')
          .replace(/\u00A0/g, ' ')
          .trim();
      };
      if (isEmpty(last) && isEmpty(prev)) {
        last.remove();
        blocks.pop();
        continue;
      }
      break;
    }
  }

  function autoGrowEditor() {
    // Высота по содержимому — без фиксированного clip, чтобы Enter не «съедал» текст
    editor.style.height = 'auto';
    editor.style.minHeight = fontSize * 1.7 * 3 + 'px';
    syncEditorPlaceholder();
  }

  function insertEditorNewLine() {
    editor.focus();
    let inserted = false;
    try {
      inserted = document.execCommand('insertParagraph', false);
    } catch (err) {
      inserted = false;
    }
    if (!inserted) {
      try {
        document.execCommand('insertHTML', false, '<div><br></div>');
      } catch (err2) {
        const sel = window.getSelection();
        if (sel && sel.rangeCount) {
          const range = sel.getRangeAt(0);
          range.deleteContents();
          const div = document.createElement('div');
          div.appendChild(document.createElement('br'));
          range.insertNode(div);
          range.setStart(div, 0);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }
    }
    syncEditorPlaceholder();
    saveDraft();
  }

  function clearEditor(keepId) {
    titleInput.value = '';
    editor.innerHTML = '';
    if (!keepId) {
      currentId = null;
      draftFlags = {
        favorite: false,
        isTask: currentSection === 'tasks',
        archived: false,
        trashed: false,
      };
    }
    finishListMode();
    setFontSize(DEFAULT_SIZE);
    syncFlagButtons();
    saveDraft();
    autoGrowEditor();
  }

  function openNote(note) {
    currentId = note.id;
    titleInput.value = note.title || '';
    editor.innerHTML = note.html || '';
    draftFlags = {
      favorite: !!note.favorite,
      isTask: !!note.isTask,
      archived: !!note.archived,
      trashed: !!note.trashed,
    };
    finishListMode();
    setFontSize(note.fontSize || DEFAULT_SIZE);
    syncFlagButtons();
    saveDraft();
    renderNotesList();
    autoGrowEditor();
  }

  function patchNote(id, patch) {
    const notes = loadNotes();
    const idx = notes.findIndex(function (n) {
      return n.id === id;
    });
    if (idx < 0) return null;
    notes[idx] = normalizeNote(Object.assign({}, notes[idx], patch, { updatedAt: Date.now() }));
    saveNotes(notes);
    return notes[idx];
  }

  function handleNoteAction(note) {
    const title = note.title || 'Без заголовка';

    if (currentSection === 'trash') {
      showConfirm({
        title: 'Удалить навсегда',
        message: 'Удалить навсегда «' + title + '»? Это действие нельзя отменить.',
        okText: 'Удалить навсегда',
        cancelText: 'Отмена',
        danger: true,
      }).then(function (ok) {
        if (!ok) return;
        saveNotes(
          loadNotes().filter(function (n) {
            return n.id !== note.id;
          })
        );
        if (currentId === note.id) clearEditor(false);
        renderNotesList();
        showToast('Удалено навсегда');
      });
      return;
    }

    showConfirm({
      title: 'В корзину',
      message: 'Переместить «' + title + '» в корзину?',
      okText: 'В корзину',
      cancelText: 'Отмена',
      danger: true,
    }).then(function (ok) {
      if (!ok) return;
      patchNote(note.id, { trashed: true, archived: false });
      if (currentId === note.id) clearEditor(false);
      renderNotesList();
      showToast('В корзине');
    });
  }

  function renderNotesList() {
    const all = loadNotes().sort(function (a, b) {
      return b.updatedAt - a.updatedAt;
    });
    const notes = filterBySection(all, currentSection);
    notesCount.textContent = String(notes.length);
    notesPanelTitle.textContent = SECTION_TITLES[currentSection] || 'Мои записи';
    notesList.innerHTML = '';

    if (!notes.length) {
      const empty = document.createElement('li');
      empty.className = 'notes-empty';
      empty.textContent =
        currentSection === 'trash'
          ? 'Корзина пуста'
          : currentSection === 'archive'
            ? 'Архив пуст'
            : currentSection === 'loved'
              ? 'Пока нет любимых'
              : currentSection === 'tasks'
                ? 'Пока нет задач'
                : 'Пока нет сохранённых записей';
      notesList.appendChild(empty);
      return;
    }

    notes.forEach(function (note) {
      const li = document.createElement('li');
      li.className = 'notes-item' + (note.id === currentId ? ' is-active' : '');

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'notes-item-btn';
      const marks =
        (note.favorite ? '♥ ' : '') + (note.isTask ? '✓ ' : '');
      btn.innerHTML =
        '<strong>' +
        escapeHtml(marks + (note.title || 'Без заголовка')) +
        '</strong><span>' +
        formatDate(note.updatedAt) +
        '</span>';
      btn.addEventListener('click', function () {
        openNote(note);
      });

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'notes-item-del';
      del.setAttribute('data-tooltip', currentSection === 'trash' ? 'Удалить навсегда' : 'В корзину');
      del.setAttribute('aria-label', currentSection === 'trash' ? 'Удалить навсегда' : 'В корзину');
      del.textContent = '×';
      del.addEventListener('click', function (e) {
        e.stopPropagation();
        handleNoteAction(note);
      });

      li.appendChild(btn);
      li.appendChild(del);
      notesList.appendChild(li);
    });
  }

  function setSection(section) {
    if (section === 'new') {
      currentSection = 'home';
      document.querySelectorAll('.nav-btn').forEach(function (btn) {
        btn.classList.toggle('is-active', btn.dataset.section === 'home');
      });
      clearEditor(false);
      renderNotesList();
      titleInput.focus();
      showToast('Новый блокнот');
      return;
    }

    currentSection = section;
    document.querySelectorAll('.nav-btn').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.dataset.section === section);
    });
    renderNotesList();
    showToast(SECTION_TITLES[section] || 'Раздел');
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDate(ts) {
    try {
      return new Date(ts).toLocaleString('ru-RU', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  }

  /* ---------- Formatting ---------- */
  function rememberSelection() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editor.contains(sel.anchorNode)) {
      savedRange = sel.getRangeAt(0).cloneRange();
    }
  }

  function restoreSelection() {
    if (!savedRange) return;
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(savedRange);
  }

  function syncFormatButtons() {
    const states = {
      btnBold: 'bold',
      btnItalic: 'italic',
      btnUnderline: 'underline',
      btnStrike: 'strikeThrough',
      btnCenter: 'justifyCenter',
    };
    Object.keys(states).forEach(function (id) {
      const btn = document.getElementById(id);
      if (!btn) return;
      let on = false;
      try {
        on = document.queryCommandState(states[id]);
      } catch (err) {
        on = false;
      }
      btn.classList.toggle('is-active', !!on);
    });
  }

  function applyFormat(command, value) {
    editor.focus();
    restoreSelection();
    try {
      document.execCommand(command, false, value === undefined ? null : value);
    } catch (err) {
      /* ignore */
    }
    rememberSelection();
    syncFormatButtons();
    saveDraft();
  }

  function applySizeToSelection(delta) {
    editor.focus();
    restoreSelection();
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) {
      setFontSize(fontSize + delta);
      syncFormatButtons();
      return;
    }

    const range = sel.getRangeAt(0);
    const span = document.createElement('span');
    const current = window.getComputedStyle(
      range.startContainer.nodeType === 3
        ? range.startContainer.parentElement
        : range.startContainer
    ).fontSize;
    const base = parseFloat(current) || fontSize;
    const next = Math.min(MAX_SIZE, Math.max(MIN_SIZE, base + delta));
    span.style.fontSize = next + 'px';

    try {
      range.surroundContents(span);
    } catch {
      const fragment = range.extractContents();
      span.appendChild(fragment);
      range.insertNode(span);
    }

    sel.removeAllRanges();
    const newRange = document.createRange();
    newRange.selectNodeContents(span);
    sel.addRange(newRange);
    rememberSelection();
    syncFormatButtons();
    saveDraft();
  }

  /* ---------- Lists: • and 1) — одна логика для обоих ---------- */
  const BULLET = '•';
  const LIST_GAP = '\u00A0';
  const LIST_LINE_RE = /^(\s*)(?:([•\-\*])|(\d+)\))([\s\u00A0]*)(.*)$/;

  function getCaretPlainOffset(root) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return 0;
    const range = sel.getRangeAt(0).cloneRange();
    const pre = range.cloneRange();
    pre.selectNodeContents(root);
    pre.setEnd(range.endContainer, range.endOffset);
    return pre.toString().length;
  }

  /** Ставит курсор по смещению как в innerText (учитывает \\n между блоками). */
  function setCaretPlainOffset(root, offset) {
    const sel = window.getSelection();
    const range = document.createRange();
    let remaining = Math.max(0, offset);
    const blocks = Array.prototype.slice.call(root.childNodes);

    function placeInBlock(block, pos) {
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      let left = pos;
      let node = walker.nextNode();
      while (node) {
        const len = node.textContent.length;
        if (left <= len) {
          range.setStart(node, left);
          range.collapse(true);
          return true;
        }
        left -= len;
        node = walker.nextNode();
      }
      range.setStart(block, 0);
      range.collapse(true);
      return true;
    }

    if (!blocks.length) {
      range.selectNodeContents(root);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      return;
    }

    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      const lineText = block.textContent || '';
      const lineLen = lineText.length;

      if (remaining <= lineLen) {
        placeInBlock(block, remaining);
        sel.removeAllRanges();
        sel.addRange(range);
        root.focus();
        return;
      }

      remaining -= lineLen;

      if (i < blocks.length - 1) {
        if (remaining === 0) {
          placeInBlock(blocks[i + 1], 0);
          sel.removeAllRanges();
          sel.addRange(range);
          root.focus();
          return;
        }
        remaining -= 1;
      }
    }

    const last = blocks[blocks.length - 1];
    placeInBlock(last, (last.textContent || '').length);
    sel.removeAllRanges();
    sel.addRange(range);
    root.focus();
  }

  function plainToHtml(plain) {
    return plain
      .split('\n')
      .map(function (line) {
        if (!line) return '<div><br></div>';
        return '<div>' + escapeHtml(line).replace(/\u00A0/g, '&nbsp;') + '</div>';
      })
      .join('');
  }

  function parseListLine(line) {
    const match = String(line || '').match(LIST_LINE_RE);
    if (!match) return null;
    return {
      indent: match[1] || '',
      kind: match[2] ? 'bullet' : 'number',
      number: match[3] ? parseInt(match[3], 10) : null,
      content: match[5] || '',
    };
  }

  function getEditorLines() {
    const text = editor.innerText.replace(/\r/g, '');
    const caret = getCaretPlainOffset(editor);
    const before = text.slice(0, caret);
    const after = text.slice(caret);
    const lineStart = before.lastIndexOf('\n') + 1;
    const lineEndRel = after.indexOf('\n');
    const lineEnd = lineEndRel === -1 ? text.length : caret + lineEndRel;
    return {
      text: text,
      caret: caret,
      before: before,
      after: after,
      lineStart: lineStart,
      lineEnd: lineEnd,
      line: text.slice(lineStart, lineEnd),
    };
  }

  function rewriteEditor(nextText, nextCaret, options) {
    void options;
    let text = String(nextText || '').replace(/\r/g, '');
    while (text.endsWith('\n\n')) text = text.slice(0, -1);
    editor.innerHTML = plainToHtml(text) || '<div><br></div>';
    pruneTrailingEmptyBlocks();
    const caret = Math.max(0, Math.min(nextCaret, text.length));
    requestAnimationFrame(function () {
      setCaretPlainOffset(editor, caret);
      rememberSelection();
      requestAnimationFrame(function () {
        setCaretPlainOffset(editor, caret);
        rememberSelection();
        pruneTrailingEmptyBlocks();
        autoGrowEditor();
      });
    });
    saveDraft();
  }

  function markerPrefix(kind, indent, number) {
    if (kind === 'bullet') return (indent || '') + BULLET + LIST_GAP;
    return (indent || '') + number + ')' + LIST_GAP;
  }

  function nextNumberFromContext(ctx) {
    if (ctx.lineStart <= 0) return 1;
    const prevBlock = ctx.text.slice(0, ctx.lineStart - 1);
    const prevStart = prevBlock.lastIndexOf('\n') + 1;
    const prev = parseListLine(prevBlock.slice(prevStart));
    if (prev && prev.kind === 'number') return prev.number + 1;
    return 1;
  }

  /** Следующий маркер для • и 1) — одинаковая схема. */
  function nextListPrefix(kind, ctx, currentParsed) {
    const indent = currentParsed ? currentParsed.indent : '';
    if (kind === 'bullet') return markerPrefix('bullet', indent);
    const num =
      currentParsed && currentParsed.kind === 'number'
        ? currentParsed.number + 1
        : nextNumberFromContext(ctx);
    return markerPrefix('number', indent, num);
  }

  let listMode = null; // null | 'bullet' | 'number'
  const btnBullet = document.getElementById('btnBullet');
  const btnNumber = document.getElementById('btnNumber');

  function syncListButtons() {
    const bulletOn = listMode === 'bullet';
    const numberOn = listMode === 'number';
    btnBullet.classList.toggle('is-active', bulletOn);
    btnBullet.setAttribute('aria-pressed', bulletOn ? 'true' : 'false');
    btnNumber.classList.toggle('is-active', numberOn);
    btnNumber.setAttribute('aria-pressed', numberOn ? 'true' : 'false');
  }

  function finishListMode() {
    listMode = null;
    syncListButtons();
  }

  /** Включение пункта: • и 1) работают одинаково — строка становится пунктом. */
  function startListItem(kind) {
    const ctx = getEditorLines();
    const parsed = parseListLine(ctx.line);
    const indent = parsed ? parsed.indent : (ctx.line.match(/^\s*/) || [''])[0];
    const content = parsed ? parsed.content : ctx.line.replace(/^\s+/, '');

    // Уже этот тип списка — только курсор после маркера
    if (parsed && parsed.kind === kind) {
      const prefix =
        kind === 'bullet'
          ? markerPrefix('bullet', parsed.indent)
          : markerPrefix('number', parsed.indent, parsed.number);
      rewriteEditor(ctx.text, ctx.lineStart + prefix.length, { grow: false });
      return;
    }

    // Превращаем текущую строку в пункт (и для •, и для 1))
    const prefix =
      kind === 'bullet'
        ? markerPrefix('bullet', indent)
        : markerPrefix('number', indent, 1);
    const newLine = prefix + content;
    const nextText =
      ctx.text.slice(0, ctx.lineStart) + newLine + ctx.text.slice(ctx.lineEnd);
    rewriteEditor(nextText, ctx.lineStart + prefix.length, { grow: false });
  }

  function toggleListMode(kind) {
    editor.focus();
    restoreSelection();

    if (listMode === kind) {
      finishListMode();
      return;
    }

    listMode = kind;
    syncListButtons();
    startListItem(kind);
  }

  function handleListEnter(e) {
    if (e.key !== 'Enter' || e.shiftKey) return false;
    if (!listMode) return false;

    const ctx = getEditorLines();
    const fullParsed = parseListLine(ctx.line);
    e.preventDefault();

    // Пустой пункт — выключить режим (одинаково для • и 1))
    if (fullParsed && fullParsed.kind === listMode && !fullParsed.content.trim()) {
      finishListMode();
      const after = ctx.text.slice(ctx.lineEnd);
      const nextText =
        ctx.text.slice(0, ctx.lineStart) +
        (after.charAt(0) === '\n' ? after.slice(1) : after);
      rewriteEditor(nextText || '', ctx.lineStart, { grow: false });
      return true;
    }

    // Пустая строка — пункт на ней же
    if (!ctx.line.trim()) {
      const prefix = nextListPrefix(listMode, ctx, null);
      const nextText =
        ctx.text.slice(0, ctx.lineStart) + prefix + ctx.text.slice(ctx.lineEnd);
      rewriteEditor(nextText, ctx.lineStart + prefix.length, { grow: false });
      return true;
    }

    // После текста — новая строка со следующим пунктом (• → •, 1) → 2))
    const prefix = nextListPrefix(listMode, ctx, fullParsed);
    const tail = ctx.text.slice(ctx.lineEnd);

    if (tail.charAt(0) === '\n') {
      const afterBreak = tail.slice(1);
      const nextLineEndRel = afterBreak.indexOf('\n');
      const nextLine =
        nextLineEndRel === -1 ? afterBreak : afterBreak.slice(0, nextLineEndRel);
      if (!nextLine.trim()) {
        const rest =
          nextLineEndRel === -1 ? '' : afterBreak.slice(nextLineEndRel);
        const nextText = ctx.text.slice(0, ctx.lineEnd + 1) + prefix + rest;
        rewriteEditor(nextText, ctx.lineEnd + 1 + prefix.length, { grow: true });
        return true;
      }
    }

    const nextText = ctx.text.slice(0, ctx.lineEnd) + '\n' + prefix + tail;
    rewriteEditor(nextText, ctx.lineEnd + 1 + prefix.length, { grow: true });
    return true;
  }

  function openHelp() {
    helpModal.hidden = false;
  }

  function closeHelp() {
    helpModal.hidden = true;
  }

  /* ---------- Events ---------- */
  document.getElementById('logoutBtn').addEventListener('click', function () {
    Auth.logout();
    window.location.href = 'index.html';
  });

  document.getElementById('newNoteBtn').addEventListener('click', function () {
    clearEditor(false);
    renderNotesList();
    titleInput.focus();
    showToast('Новая запись');
  });

  document.querySelectorAll('.nav-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      setSection(btn.dataset.section);
    });
  });

  btnFavorite.addEventListener('click', function () {
    if (currentId) {
      const note = patchNote(currentId, { favorite: !getCurrentFlags().favorite });
      if (note) {
        draftFlags.favorite = note.favorite;
        syncFlagButtons();
        renderNotesList();
        showToast(note.favorite ? 'В любимом' : 'Убрано из любимого');
      }
      return;
    }
    draftFlags.favorite = !draftFlags.favorite;
    syncFlagButtons();
    saveDraft();
  });

  btnTask.addEventListener('click', function () {
    if (currentId) {
      const note = patchNote(currentId, { isTask: !getCurrentFlags().isTask });
      if (note) {
        draftFlags.isTask = note.isTask;
        syncFlagButtons();
        renderNotesList();
        showToast(note.isTask ? 'Отмечено как задача' : 'Снято с задач');
      }
      return;
    }
    draftFlags.isTask = !draftFlags.isTask;
    syncFlagButtons();
    saveDraft();
  });

  btnArchiveNote.addEventListener('click', function () {
    if (!currentId) {
      showToast('Сначала сохраните запись');
      return;
    }
    const flags = getCurrentFlags();
    if (flags.trashed) {
      showToast('Сначала восстановите из корзины');
      return;
    }
    const next = !flags.archived;
    patchNote(currentId, { archived: next });
    draftFlags.archived = next;
    clearEditor(false);
    renderNotesList();
    showToast(next ? 'В архиве' : 'Из архива');
  });

  document.getElementById('btnBold').addEventListener('mousedown', function (e) {
    e.preventDefault();
    applyFormat('bold');
  });
  document.getElementById('btnItalic').addEventListener('mousedown', function (e) {
    e.preventDefault();
    applyFormat('italic');
  });
  document.getElementById('btnUnderline').addEventListener('mousedown', function (e) {
    e.preventDefault();
    applyFormat('underline');
  });
  document.getElementById('btnStrike').addEventListener('mousedown', function (e) {
    e.preventDefault();
    applyFormat('strikeThrough');
  });
  document.getElementById('btnCenter').addEventListener('mousedown', function (e) {
    e.preventDefault();
    editor.focus();
    restoreSelection();
    let centered = false;
    try {
      centered = document.queryCommandState('justifyCenter');
    } catch (err) {
      centered = false;
    }
    applyFormat(centered ? 'justifyLeft' : 'justifyCenter');
  });
  document.getElementById('btnUndo').addEventListener('mousedown', function (e) {
    e.preventDefault();
    applyFormat('undo');
    autoGrowEditor();
  });
  document.getElementById('btnRedo').addEventListener('mousedown', function (e) {
    e.preventDefault();
    applyFormat('redo');
    autoGrowEditor();
  });
  document.getElementById('btnBullet').addEventListener('mousedown', function (e) {
    e.preventDefault();
    toggleListMode('bullet');
  });
  document.getElementById('btnNumber').addEventListener('mousedown', function (e) {
    e.preventDefault();
    toggleListMode('number');
  });

  document.getElementById('btnSizeUp').addEventListener('mousedown', function (e) {
    e.preventDefault();
    applySizeToSelection(2);
  });
  document.getElementById('btnSizeDown').addEventListener('mousedown', function (e) {
    e.preventDefault();
    applySizeToSelection(-2);
  });

  document.getElementById('clearNote').addEventListener('click', function () {
    showConfirm({
      title: 'Очистить лист',
      message: 'Очистить текущий лист?',
      okText: 'Очистить',
      cancelText: 'Отмена',
      danger: true,
    }).then(function (ok) {
      if (!ok) return;
      clearEditor(!!currentId);
      showToast('Лист очищен');
    });
  });

  document.getElementById('saveNoteBtn').addEventListener('click', function () {
    const title = titleInput.value.trim();
    const html = editor.innerHTML.trim();
    const plain = editor.innerText.trim();

    if (!title && !plain) {
      showToast('Добавьте заголовок или текст');
      return;
    }

    const notes = loadNotes();
    const now = Date.now();
    const flags = getCurrentFlags();
    const payload = normalizeNote({
      id: currentId || 'note_' + now + '_' + Math.random().toString(36).slice(2, 8),
      title: title || 'Без заголовка',
      html: html,
      fontSize: fontSize,
      updatedAt: now,
      createdAt: now,
      favorite: flags.favorite,
      isTask: flags.isTask || currentSection === 'tasks',
      archived: currentSection === 'archive' ? true : flags.archived,
      trashed: false,
    });

    const idx = notes.findIndex(function (n) {
      return n.id === payload.id;
    });
    if (idx >= 0) {
      payload.createdAt = notes[idx].createdAt || now;
      notes[idx] = payload;
    } else {
      notes.push(payload);
    }

    currentId = payload.id;
    draftFlags = {
      favorite: payload.favorite,
      isTask: payload.isTask,
      archived: payload.archived,
      trashed: payload.trashed,
    };
    saveNotes(notes);
    saveDraft();
    syncFlagButtons();
    renderNotesList();
    showToast('Запись сохранена');
  });

  editor.addEventListener('mouseup', function () {
    rememberSelection();
    syncFormatButtons();
  });
  editor.addEventListener('keyup', function () {
    rememberSelection();
    syncFormatButtons();
  });
  document.addEventListener('selectionchange', function () {
    const sel = window.getSelection();
    if (!sel || !sel.anchorNode || !editor.contains(sel.anchorNode)) return;
    syncFormatButtons();
  });

  editor.addEventListener('keydown', function (e) {
    const listHandled = handleListEnter(e);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      applyFormat('bold');
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      applyFormat('italic');
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u') {
      e.preventDefault();
      applyFormat('underline');
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      applyFormat('undo');
      autoGrowEditor();
    }
    if (
      ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
      ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
    ) {
      e.preventDefault();
      applyFormat('redo');
      autoGrowEditor();
    }
    if (e.key === 'Enter' && !e.shiftKey && !listHandled) {
      e.preventDefault();
      insertEditorNewLine();
      return;
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      requestAnimationFrame(function () {
        pruneTrailingEmptyBlocks();
        autoGrowEditor();
      });
    }
  });

  editor.addEventListener('input', function () {
    saveDraft();
    syncFormatButtons();
    syncEditorPlaceholder();
    autoGrowEditor();
  });
  titleInput.addEventListener('input', saveDraft);
  window.addEventListener('resize', autoGrowEditor);

  helpBtn.addEventListener('click', openHelp);
  document.getElementById('closeHelpBtn').addEventListener('click', closeHelp);
  document.getElementById('helpOkBtn').addEventListener('click', closeHelp);
  helpModal.addEventListener('click', function (e) {
    if (e.target === helpModal) closeHelp();
  });

  confirmOkBtn.addEventListener('click', function () {
    closeConfirm(true);
  });
  confirmCancelBtn.addEventListener('click', function () {
    closeConfirm(false);
  });
  confirmCloseBtn.addEventListener('click', function () {
    closeConfirm(false);
  });
  confirmModal.addEventListener('click', function (e) {
    if (e.target === confirmModal) closeConfirm(false);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !confirmModal.hidden) {
      closeConfirm(false);
      return;
    }
    if (e.key === 'Escape' && !helpModal.hidden) closeHelp();
  });

  /* ---------- Init ---------- */
  currentId = null;
  titleInput.value = '';
  editor.innerHTML = '';
  finishListMode();

  const draft = loadDraft();
  const draftHasContent =
    draft &&
    ((draft.title && draft.title.trim()) ||
      (draft.html &&
        draft.html
          .replace(/<br\s*\/?>/gi, '')
          .replace(/&nbsp;/gi, ' ')
          .replace(/<[^>]+>/g, '')
          .trim()));

  if (draft && draft.section && SECTION_TITLES[draft.section]) {
    currentSection = draft.section;
  }

  document.querySelectorAll('.nav-btn').forEach(function (btn) {
    btn.classList.toggle('is-active', btn.dataset.section === currentSection);
  });

  if (draftHasContent) {
    currentId = draft.id || null;
    titleInput.value = draft.title || '';
    editor.innerHTML = draft.html || '';
    if (draft.flags) {
      draftFlags = {
        favorite: !!draft.flags.favorite,
        isTask: !!draft.flags.isTask,
        archived: !!draft.flags.archived,
        trashed: !!draft.flags.trashed,
      };
    }
    setFontSize(draft.fontSize || DEFAULT_SIZE);
  } else {
    setFontSize(DEFAULT_SIZE);
  }
  syncFlagButtons();
  syncEditorPlaceholder();
  renderNotesList();
  autoGrowEditor();
})();
