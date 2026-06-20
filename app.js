(() => {
  "use strict";

  const STORAGE_KEY = "vi-playground-progress-v1";
  const MODES = {
    NORMAL: "NORMAL",
    INSERT: "INSERT",
    COMMAND: "COMMAND"
  };

  const dom = {};
  let lessons = [];
  let currentLessonIndex = 0;
  let completedLessonIds = new Set();
  let lastLessonId = null;
  let state = null;

  document.addEventListener("DOMContentLoaded", init);

  async function init() {
    bindDom();
    bindEvents();

    try {
      const response = await fetch("lessons.json", { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`lessons.json を読み込めませんでした (${response.status})`);
      }
      lessons = await response.json();
      if (!Array.isArray(lessons) || lessons.length === 0) {
        throw new Error("lessons.json にレッスンがありません。");
      }
    } catch (error) {
      showLoadError(error);
      return;
    }

    readProgress();
    const restoredIndex = lessons.findIndex((lesson) => lesson.id === lastLessonId);
    loadLesson(restoredIndex >= 0 ? restoredIndex : 0);
  }

  function bindDom() {
    dom.lessonList = document.getElementById("lessonList");
    dom.editor = document.getElementById("editor");
    dom.editorLines = document.getElementById("editorLines");
    dom.commandLine = document.getElementById("commandLine");
    dom.modeBadge = document.getElementById("modeBadge");
    dom.cursorPosition = document.getElementById("cursorPosition");
    dom.lastAction = document.getElementById("lastAction");
    dom.judgeMessage = document.getElementById("judgeMessage");
    dom.nextLessonButton = document.getElementById("nextLessonButton");
    dom.restartLessonButton = document.getElementById("restartLessonButton");
    dom.resetProgressButton = document.getElementById("resetProgressButton");
    dom.lessonTitle = document.getElementById("lessonTitle");
    dom.lessonDescription = document.getElementById("lessonDescription");
    dom.lessonHint = document.getElementById("lessonHint");
  }

  function bindEvents() {
    document.addEventListener("keydown", handleKeydown);
    dom.editor.addEventListener("click", () => dom.editor.focus());
    dom.nextLessonButton.addEventListener("click", goToNextLesson);
    dom.restartLessonButton.addEventListener("click", () => loadLesson(currentLessonIndex));
    dom.resetProgressButton.addEventListener("click", resetProgress);
    dom.lessonList.addEventListener("click", (event) => {
      const button = event.target.closest("[data-lesson-index]");
      if (!button) {
        return;
      }
      loadLesson(Number(button.dataset.lessonIndex));
    });
  }

  function handleKeydown(event) {
    if (!state || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    if (isInteractiveElement(event.target) && event.target !== dom.editor) {
      return;
    }

    const handled = handleKey(event.key);
    if (!handled) {
      return;
    }

    event.preventDefault();
    evaluateLesson();
    render();
  }

  function handleKey(key) {
    if (state.mode === MODES.INSERT) {
      return handleInsertKey(key);
    }
    if (state.mode === MODES.COMMAND) {
      return handleCommandKey(key);
    }
    return handleNormalKey(key);
  }

  function handleInsertKey(key) {
    if (key === "Escape") {
      state.mode = MODES.NORMAL;
      state.pendingKey = "";
      clampCursor();
      if (currentLine().length > 0) {
        state.cursor.col = Math.min(state.cursor.col, currentLine().length - 1);
      }
      state.lastAction = "Normalモードに戻りました。";
      return true;
    }

    if (key === "Backspace") {
      deleteBeforeCursor();
      state.lastAction = "カーソル左側を削除しました。";
      return true;
    }

    if (key === "Enter") {
      splitLineAtCursor();
      state.lastAction = "改行しました。";
      return true;
    }

    if (key.length === 1) {
      insertText(key);
      state.lastAction = `${key} を入力しました。`;
      return true;
    }

    return false;
  }

  function handleCommandKey(key) {
    if (key === "Escape") {
      state.mode = MODES.NORMAL;
      state.commandBuffer = "";
      state.lastAction = "Commandモードを終了しました。";
      return true;
    }

    if (key === "Backspace") {
      state.commandBuffer = state.commandBuffer.slice(0, -1);
      state.lastAction = "コマンドを1文字消しました。";
      return true;
    }

    if (key === "Enter") {
      executeCommand(state.commandBuffer.trim());
      return true;
    }

    if (key.length === 1) {
      state.commandBuffer += key;
      state.lastAction = `:${state.commandBuffer}`;
      return true;
    }

    return false;
  }

  function handleNormalKey(key) {
    if (state.pendingKey) {
      return handlePendingNormalKey(key);
    }

    switch (key) {
      case "Escape":
        state.pendingKey = "";
        state.lastAction = "Normalモードです。";
        return true;
      case "i":
        state.mode = MODES.INSERT;
        state.lastAction = "Insertモードに入りました。";
        return true;
      case "a":
        if (currentLine().length > 0) {
          state.cursor.col = Math.min(state.cursor.col + 1, currentLine().length);
        }
        state.mode = MODES.INSERT;
        state.lastAction = "カーソル右側からInsertモードに入りました。";
        return true;
      case ":":
        state.mode = MODES.COMMAND;
        state.commandBuffer = "";
        state.lastAction = "Commandモードに入りました。";
        return true;
      case "h":
        moveCursor(0, -1);
        state.lastAction = "左へ移動しました。";
        return true;
      case "j":
        moveCursor(1, 0);
        state.lastAction = "下へ移動しました。";
        return true;
      case "k":
        moveCursor(-1, 0);
        state.lastAction = "上へ移動しました。";
        return true;
      case "l":
        moveCursor(0, 1);
        state.lastAction = "右へ移動しました。";
        return true;
      case "x":
        deleteCharacterAtCursor();
        return true;
      case "d":
      case "y":
        state.pendingKey = key;
        state.lastAction = `${key} をもう一度押すと ${key === "d" ? "1行削除" : "1行コピー"} します。`;
        return true;
      case "p":
        pasteYankedLine();
        return true;
      case "Backspace":
        state.lastAction = "BackspaceはInsertモードで使います。";
        return true;
      default:
        if (key.length === 1 || key === "Enter") {
          state.lastAction = `${key} はこのシミュレーターでは未対応です。`;
          return true;
        }
        return false;
    }
  }

  function handlePendingNormalKey(key) {
    const pending = state.pendingKey;
    state.pendingKey = "";

    if (pending === "d" && key === "d") {
      deleteCurrentLine();
      state.lastAction = "1行削除しました。";
      return true;
    }

    if (pending === "y" && key === "y") {
      state.yankBuffer = currentLine();
      state.lastAction = "1行コピーしました。";
      return true;
    }

    if (key === "Escape") {
      state.lastAction = "操作をキャンセルしました。";
      return true;
    }

    state.lastAction = `${pending}${key} は未対応です。`;
    return true;
  }

  function executeCommand(command) {
    state.commandBuffer = "";
    state.mode = MODES.NORMAL;
    state.pendingKey = "";

    if (command === "w") {
      state.commandHistory.push(command);
      state.lastAction = "保存しました（練習用の表示です）。";
      return;
    }

    if (command === "q") {
      state.commandHistory.push(command);
      state.lastAction = "終了しました（練習用の表示です）。";
      return;
    }

    if (command === "wq") {
      state.commandHistory.push(command);
      state.lastAction = "保存して終了しました（練習用の表示です）。";
      return;
    }

    state.lastAction = command ? `:${command} は未対応のコマンドです。` : "コマンドが空です。";
  }

  function insertText(text) {
    const line = currentLine();
    state.lines[state.cursor.line] = line.slice(0, state.cursor.col) + text + line.slice(state.cursor.col);
    state.cursor.col += text.length;
  }

  function deleteBeforeCursor() {
    if (state.cursor.col > 0) {
      const line = currentLine();
      state.lines[state.cursor.line] = line.slice(0, state.cursor.col - 1) + line.slice(state.cursor.col);
      state.cursor.col -= 1;
      return;
    }

    if (state.cursor.line === 0) {
      return;
    }

    const previousLine = state.lines[state.cursor.line - 1];
    const current = currentLine();
    state.lines[state.cursor.line - 1] = previousLine + current;
    state.lines.splice(state.cursor.line, 1);
    state.cursor.line -= 1;
    state.cursor.col = previousLine.length;
  }

  function splitLineAtCursor() {
    const line = currentLine();
    const before = line.slice(0, state.cursor.col);
    const after = line.slice(state.cursor.col);
    state.lines[state.cursor.line] = before;
    state.lines.splice(state.cursor.line + 1, 0, after);
    state.cursor.line += 1;
    state.cursor.col = 0;
  }

  function deleteCharacterAtCursor() {
    const line = currentLine();
    if (line.length === 0) {
      state.lastAction = "削除する文字がありません。";
      return;
    }

    const col = Math.min(state.cursor.col, line.length - 1);
    state.lines[state.cursor.line] = line.slice(0, col) + line.slice(col + 1);
    clampCursor();
    state.lastAction = "1文字削除しました。";
  }

  function deleteCurrentLine() {
    if (state.lines.length === 1) {
      state.lines = [""];
      state.cursor = { line: 0, col: 0 };
      return;
    }

    state.lines.splice(state.cursor.line, 1);
    state.cursor.line = Math.min(state.cursor.line, state.lines.length - 1);
    clampCursor();
  }

  function pasteYankedLine() {
    if (state.yankBuffer === null) {
      state.lastAction = "先に yy で行をコピーしてください。";
      return;
    }

    state.lines.splice(state.cursor.line + 1, 0, state.yankBuffer);
    state.cursor.line += 1;
    state.cursor.col = 0;
    state.lastAction = "コピーした行を貼り付けました。";
  }

  function moveCursor(deltaLine, deltaCol) {
    state.cursor.line = clampNumber(state.cursor.line + deltaLine, 0, state.lines.length - 1);
    state.cursor.col = clampNumber(state.cursor.col + deltaCol, 0, maxNormalCol(currentLine()));
  }

  function currentLine() {
    return state.lines[state.cursor.line] ?? "";
  }

  function getText() {
    return state.lines.join("\n");
  }

  function loadLesson(index) {
    if (!Number.isInteger(index) || index < 0 || index >= lessons.length) {
      return;
    }

    currentLessonIndex = index;
    const lesson = lessons[currentLessonIndex];
    state = {
      mode: normalizeMode(lesson.initialMode),
      lines: textToLines(lesson.initialText),
      cursor: {
        line: lesson.initialCursor?.line ?? 0,
        col: lesson.initialCursor?.col ?? 0
      },
      commandBuffer: "",
      commandHistory: [],
      yankBuffer: null,
      pendingKey: "",
      lastAction: "レッスンを開始しました。",
      judgement: "未判定",
      judgementClass: "neutral",
      isCorrect: false
    };
    clampCursor();
    writeProgress();
    evaluateLesson({ initial: true });
    render();
    window.setTimeout(() => dom.editor.focus(), 0);
  }

  function evaluateLesson(options = {}) {
    const lesson = lessons[currentLessonIndex];
    const failures = [];

    if (Object.prototype.hasOwnProperty.call(lesson, "goalText") && getText() !== lesson.goalText) {
      failures.push("text");
    }

    if (lesson.goalMode && state.mode !== lesson.goalMode) {
      failures.push("mode");
    }

    if (lesson.goalCursor && !cursorMatches(lesson.goalCursor)) {
      failures.push("cursor");
    }

    if (lesson.requiredCommand && !state.commandHistory.includes(lesson.requiredCommand)) {
      failures.push("command");
    }

    state.isCorrect = failures.length === 0;
    if (state.isCorrect) {
      state.judgement = "正解です";
      state.judgementClass = "success";
      completedLessonIds.add(lesson.id);
      writeProgress();
      return;
    }

    state.judgement = options.initial ? "未判定" : "まだ正解ではありません";
    state.judgementClass = options.initial ? "neutral" : "error";
  }

  function render() {
    renderLessonList();
    renderGuide();
    renderEditor();
    renderStatus();
  }

  function renderLessonList() {
    dom.lessonList.replaceChildren();
    lessons.forEach((lesson, index) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      const number = document.createElement("span");
      const title = document.createElement("span");
      const status = document.createElement("span");

      button.type = "button";
      button.className = "lesson-button";
      button.dataset.lessonIndex = String(index);
      if (index === currentLessonIndex) {
        button.classList.add("active");
        button.setAttribute("aria-current", "step");
      }
      if (completedLessonIds.has(lesson.id)) {
        button.classList.add("completed");
      }

      number.className = "lesson-number";
      number.textContent = String(index + 1).padStart(2, "0");
      title.textContent = lesson.title;
      status.className = "lesson-status";
      status.textContent = completedLessonIds.has(lesson.id) ? "完了" : "";

      button.append(number, title, status);
      item.append(button);
      dom.lessonList.append(item);
    });
  }

  function renderGuide() {
    const lesson = lessons[currentLessonIndex];
    dom.lessonTitle.textContent = lesson.title;
    dom.lessonDescription.textContent = lesson.description;
    dom.lessonHint.textContent = lesson.hint;
  }

  function renderEditor() {
    dom.editorLines.replaceChildren();
    state.lines.forEach((line, index) => {
      const row = document.createElement("div");
      const number = document.createElement("span");
      const text = document.createElement("span");

      row.className = "editor-line";
      number.className = "line-number";
      number.textContent = String(index + 1);
      text.className = "line-text";
      fillLineText(text, line, index);

      row.append(number, text);
      dom.editorLines.append(row);
    });

    dom.commandLine.textContent = state.mode === MODES.COMMAND ? `:${state.commandBuffer}` : `-- ${state.mode} --`;
  }

  function fillLineText(container, line, lineIndex) {
    if (lineIndex !== state.cursor.line) {
      container.textContent = line;
      return;
    }

    if (state.mode === MODES.INSERT) {
      const col = clampNumber(state.cursor.col, 0, line.length);
      container.append(document.createTextNode(line.slice(0, col)));
      container.append(createCursor("insert", ""));
      container.append(document.createTextNode(line.slice(col)));
      return;
    }

    if (line.length === 0) {
      container.append(createCursor("block", " "));
      return;
    }

    const col = clampNumber(state.cursor.col, 0, line.length - 1);
    container.append(document.createTextNode(line.slice(0, col)));
    container.append(createCursor("block", line[col]));
    container.append(document.createTextNode(line.slice(col + 1)));
  }

  function createCursor(kind, text) {
    const cursor = document.createElement("span");
    cursor.className = `cursor ${kind}`;
    cursor.textContent = text;
    return cursor;
  }

  function renderStatus() {
    dom.modeBadge.textContent = state.mode;
    dom.modeBadge.className = "mode-badge";
    if (state.mode === MODES.INSERT) {
      dom.modeBadge.classList.add("insert");
    }
    if (state.mode === MODES.COMMAND) {
      dom.modeBadge.classList.add("command");
    }

    dom.cursorPosition.textContent = `${state.cursor.line + 1}行 ${state.cursor.col + 1}列`;
    dom.lastAction.textContent = state.lastAction;
    dom.judgeMessage.textContent = state.judgement;
    dom.judgeMessage.className = `judge-message ${state.judgementClass}`;
    dom.nextLessonButton.hidden = !state.isCorrect || currentLessonIndex >= lessons.length - 1;
  }

  function goToNextLesson() {
    if (!state?.isCorrect || currentLessonIndex >= lessons.length - 1) {
      return;
    }
    loadLesson(currentLessonIndex + 1);
  }

  function resetProgress() {
    const ok = window.confirm("完了済みレッスンと最後に開いたレッスンをリセットします。");
    if (!ok) {
      return;
    }
    completedLessonIds = new Set();
    lastLessonId = null;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.warn("localStorage の削除に失敗しました。", error);
    }
    loadLesson(0);
  }

  function readProgress() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw);
      completedLessonIds = new Set(Array.isArray(parsed.completedLessonIds) ? parsed.completedLessonIds : []);
      lastLessonId = typeof parsed.lastLessonId === "string" ? parsed.lastLessonId : null;
    } catch (error) {
      console.warn("localStorage の読み込みに失敗しました。", error);
      completedLessonIds = new Set();
      lastLessonId = null;
    }
  }

  function writeProgress() {
    if (!lessons[currentLessonIndex]) {
      return;
    }

    const payload = {
      completedLessonIds: Array.from(completedLessonIds),
      lastLessonId: lessons[currentLessonIndex].id
    };

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (error) {
      console.warn("localStorage の保存に失敗しました。", error);
    }
  }

  function showLoadError(error) {
    console.error(error);
    dom.lessonTitle.textContent = "レッスンを読み込めませんでした";
    dom.lessonDescription.textContent = "GitHub Pagesまたはローカルサーバー上で開いているか確認してください。";
    dom.lessonHint.textContent = String(error.message || error);
    dom.judgeMessage.textContent = "読み込みエラー";
    dom.judgeMessage.className = "judge-message error";
    dom.commandLine.textContent = "-- ERROR --";
  }

  function textToLines(text) {
    const value = String(text ?? "");
    return value.length === 0 ? [""] : value.split("\n");
  }

  function normalizeMode(mode) {
    return Object.values(MODES).includes(mode) ? mode : MODES.NORMAL;
  }

  function clampCursor() {
    state.cursor.line = clampNumber(state.cursor.line, 0, state.lines.length - 1);
    const maxCol = state.mode === MODES.INSERT ? currentLine().length : maxNormalCol(currentLine());
    state.cursor.col = clampNumber(state.cursor.col, 0, maxCol);
  }

  function maxNormalCol(line) {
    return Math.max(0, line.length - 1);
  }

  function clampNumber(value, min, max) {
    return Math.min(Math.max(Number(value) || 0, min), max);
  }

  function cursorMatches(goalCursor) {
    return state.cursor.line === goalCursor.line && state.cursor.col === goalCursor.col;
  }

  function isInteractiveElement(element) {
    return Boolean(element.closest("button, input, textarea, select, a"));
  }
})();
