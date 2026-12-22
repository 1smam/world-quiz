import { COUNTRIES, codeToFlagEmoji } from "./countries.js";
import { createGameEngine } from "./game.js";
import { createMapController } from "./map-app.js";
import { createWorldMap } from "./map-render.js";
import {
  setSoundEnabled,
  playCorrect,
  playHint,
  playWin,
  playTimeout,
} from "./sound.js";
import {
  loadPrefs,
  savePrefs,
  loadStats,
  recordRun,
  resetStats,
} from "./storage.js";

const countryByCode = new Map(COUNTRIES.map((c) => [c.code, c]));

const els = {
  html: document.documentElement,
  gameBtns: [...document.querySelectorAll("[data-game]")],
  flagsSection: document.getElementById("flags-section"),
  regionPills: [...document.querySelectorAll(".region-pill")],
  modeBtns: [...document.querySelectorAll("[data-mode]")],
  orderBtns: [...document.querySelectorAll("[data-order]")],
  filterTabs: [...document.querySelectorAll(".filter-tab")],
  tabMissed: document.getElementById("tab-missed"),

  btnStats: document.getElementById("btn-stats"),
  btnSound: document.getElementById("btn-sound"),
  btnTheme: document.getElementById("btn-theme"),
  iconSoundOn: document.querySelector(".icon-sound-on"),
  iconSoundOff: document.querySelector(".icon-sound-off"),
  iconSun: document.querySelector(".icon-sun"),
  iconMoon: document.querySelector(".icon-moon"),

  btnStart: document.getElementById("btn-start"),
  answerBox: document.getElementById("answer-box"),
  answerInput: document.getElementById("answer-input"),
  feedbackBadge: document.getElementById("feedback-badge"),
  btnPrev: document.getElementById("btn-prev"),
  btnNext: document.getElementById("btn-next"),
  btnHint: document.getElementById("btn-hint"),

  hudScore: document.getElementById("hud-score"),
  hudTotal: document.getElementById("hud-total"),
  hudPct: document.getElementById("hud-pct"),
  hudTimerLabel: document.getElementById("hud-timer-label"),
  hudTimer: document.getElementById("hud-timer"),
  btnPause: document.getElementById("btn-pause"),
  btnGiveUp: document.getElementById("btn-give-up"),
  btnRestart: document.getElementById("btn-restart"),
  progressFill: document.getElementById("progress-fill"),

  subsetBanner: document.getElementById("subset-banner"),
  subsetBannerText: document.getElementById("subset-banner-text"),
  btnExitSubset: document.getElementById("btn-exit-subset"),
  hintBanner: document.getElementById("hint-banner"),
  hintBannerTitle: document.getElementById("hint-banner-title"),
  hintBannerText: document.getElementById("hint-banner-text"),
  hintBannerTip: document.getElementById("hint-banner-tip"),
  flagHintMap: document.getElementById("flag-hint-map"),
  flagHintLoading: document.getElementById("flag-hint-loading"),
  btnCloseHint: document.getElementById("btn-close-hint"),

  countAll: document.getElementById("count-all"),
  countRemaining: document.getElementById("count-remaining"),
  countSolved: document.getElementById("count-solved"),
  countMissed: document.getElementById("count-missed"),

  gridWrapper: document.getElementById("grid-wrapper"),
  flagGrid: document.getElementById("flag-grid"),
  emptyFilter: document.getElementById("empty-filter"),
  pauseOverlay: document.getElementById("pause-overlay"),
  btnResume: document.getElementById("btn-resume"),

  resultsModal: document.getElementById("results-modal"),
  resultsBadge: document.getElementById("results-badge"),
  resultsTitle: document.getElementById("results-title"),
  resultsSubtitle: document.getElementById("results-subtitle"),
  resScore: document.getElementById("res-score"),
  resPct: document.getElementById("res-pct"),
  resTime: document.getElementById("res-time"),
  resHints: document.getElementById("res-hints"),
  resBreakdown: document.getElementById("res-breakdown"),
  btnCloseResults: document.getElementById("btn-close-results"),
  btnReviewBoard: document.getElementById("btn-review-board"),
  btnRetryMissed: document.getElementById("btn-retry-missed"),
  btnModalPlayAgain: document.getElementById("btn-modal-play-again"),

  statsModal: document.getElementById("stats-modal"),
  statsBests: document.getElementById("stats-bests"),
  statsHistory: document.getElementById("stats-history"),
  btnCloseStats: document.getElementById("btn-close-stats"),
  btnDoneStats: document.getElementById("btn-done-stats"),
  btnResetStats: document.getElementById("btn-reset-stats"),
};

let prefs = loadPrefs();
let currentGame = prefs.gameType === "map" ? "map" : "flags";
let currentRegion = "All";
let currentMode = "classic";
let currentOrder = "shuffled";
let currentFilter = "all";
let engine = null;
let timerId = null;
let feedbackTimeoutId = null;
let lastSummary = null;
let hasRecordedCurrentRun = false;
let worldMapPromise = null;
let flagHintMapView = null;
let activeHintCode = null;

function loadWorldMap() {
  if (!worldMapPromise) {
    worldMapPromise = import("../data/world-map.js").then((mod) => mod.WORLD_MAP);
  }
  return worldMapPromise;
}

const mapController = createMapController({
  getSettings: () => ({
    region: currentRegion,
    mode: currentMode,
    order: currentOrder,
  }),
  loadWorldMap,
  onFinished: (summary) => {
    lastSummary = summary;
    const { isNewBest } = recordRun(summary);
    openResultsModal(summary, isNewBest);
  },
});

const cardMap = new Map();

function formatTime(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function applyTheme(theme) {
  prefs.theme = theme === "dark" ? "dark" : "light";
  els.html.setAttribute("data-theme", prefs.theme);
  const isDark = prefs.theme === "dark";
  els.iconSun.toggleAttribute("hidden", isDark);
  els.iconMoon.toggleAttribute("hidden", !isDark);
  savePrefs(prefs);
}

function applySound(enabled) {
  prefs.sound = Boolean(enabled);
  setSoundEnabled(prefs.sound);
  els.btnSound.setAttribute("aria-pressed", String(prefs.sound));
  els.iconSoundOn.toggleAttribute("hidden", !prefs.sound);
  els.iconSoundOff.toggleAttribute("hidden", prefs.sound);
  savePrefs(prefs);
}

function stopTimer() {
  if (timerId !== null) {
    window.clearInterval(timerId);
    timerId = null;
  }
}

function ensureTimerRunning() {
  if (timerId !== null) return;
  timerId = window.setInterval(() => {
    const result = engine.tick();
    if (!result.changed) return;
    updateHud();
    if (result.finished) {
      handleFinished();
    }
  }, 1000);
}

function showFeedback(text, kind = "solved") {
  if (feedbackTimeoutId !== null) {
    window.clearTimeout(feedbackTimeoutId);
  }
  els.feedbackBadge.textContent = text;
  els.feedbackBadge.className = `feedback-badge ${kind === "dup" ? "is-dup" : "is-solved"}`;
  els.feedbackBadge.hidden = false;

  els.answerBox.classList.remove("flash-solved", "flash-duplicate");
  void els.answerBox.offsetWidth;
  els.answerBox.classList.add(kind === "dup" ? "flash-duplicate" : "flash-solved");

  feedbackTimeoutId = window.setTimeout(() => {
    els.feedbackBadge.hidden = true;
    els.answerBox.classList.remove("flash-solved", "flash-duplicate");
  }, 1200);
}

function createFlagCard(country) {
  const card = document.createElement("article");
  card.className = "flag-card";
  card.dataset.code = country.code;
  card.setAttribute("role", "listitem");
  card.setAttribute("tabindex", "0");

  const frame = document.createElement("div");
  frame.className = "flag-frame";

  const img = document.createElement("img");
  img.className = "flag-img";
  img.src = `https://flagcdn.com/${country.code}.svg`;
  img.alt = "Bendera negara";
  img.loading = "lazy";
  img.decoding = "async";

  const fallback = document.createElement("div");
  fallback.className = "flag-fallback";
  fallback.hidden = true;
  const emojiSpan = document.createElement("span");
  emojiSpan.className = "fallback-emoji";
  emojiSpan.textContent = codeToFlagEmoji(country.code);
  const codeSpan = document.createElement("span");
  codeSpan.className = "fallback-code";
  codeSpan.textContent = country.code.toUpperCase();
  fallback.append(emojiSpan, codeSpan);

  img.addEventListener("error", () => {
    img.hidden = true;
    fallback.hidden = false;
  });

  const statusDot = document.createElement("span");
  statusDot.className = "flag-status-dot";
  statusDot.setAttribute("aria-hidden", "true");

  frame.append(img, fallback, statusDot);

  const caption = document.createElement("div");
  caption.className = "flag-caption";
  const captionText = document.createElement("span");
  captionText.className = "flag-caption-text";
  captionText.textContent = "???";
  caption.append(captionText);

  card.append(frame, caption);

  card.addEventListener("click", () => {
    const state = engine.getState();
    if (state.status === "finished" || state.solvedCodes.includes(country.code)) return;
    engine.selectFocus(country.code);
    updateFocusHighlight();
    els.answerInput.focus();
  });

  card.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      card.click();
    }
  });

  return card;
}

function renderGrid() {
  const state = engine.getState();
  cardMap.clear();
  const fragment = document.createDocumentFragment();

  for (const code of state.activeCodes) {
    const country = countryByCode.get(code);
    const card = createFlagCard(country);
    cardMap.set(code, card);
    fragment.append(card);
  }

  els.flagGrid.replaceChildren(fragment);
  updateFocusHighlight();
  applyFilter();
}

function markCardSolved(code, animate = true) {
  const card = cardMap.get(code);
  const country = countryByCode.get(code);
  if (!card || !country) return;

  card.classList.remove("is-focused", "is-missed");
  card.classList.add("is-solved");

  const captionText = card.querySelector(".flag-caption-text");
  const statusDot = card.querySelector(".flag-status-dot");
  const img = card.querySelector(".flag-img");
  if (captionText) captionText.textContent = country.name;
  if (statusDot) statusDot.textContent = "✓";
  if (img) img.alt = `Bendera ${country.name}`;

  if (animate) {
    card.classList.remove("just-solved");
    void card.offsetWidth;
    card.classList.add("just-solved");
  }
}

function markCardMissed(code) {
  const card = cardMap.get(code);
  const country = countryByCode.get(code);
  if (!card || !country) return;

  card.classList.remove("is-focused", "is-solved");
  card.classList.add("is-missed");

  const captionText = card.querySelector(".flag-caption-text");
  const statusDot = card.querySelector(".flag-status-dot");
  const img = card.querySelector(".flag-img");
  if (captionText) captionText.textContent = country.name;
  if (statusDot) statusDot.textContent = "✕";
  if (img) img.alt = `Bendera ${country.name}`;
}

function updateFocusHighlight(scrollIntoView = false) {
  const state = engine.getState();
  for (const [code, card] of cardMap.entries()) {
    const isFocused = state.status !== "finished" && code === state.focusedCode && !state.solvedCodes.includes(code);
    card.classList.toggle("is-focused", isFocused);
    if (isFocused && scrollIntoView && !card.hidden) {
      card.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }
}

function applyFilter() {
  const state = engine.getState();
  const solvedSet = new Set(state.solvedCodes);
  let visibleCount = 0;

  for (const code of state.activeCodes) {
    const card = cardMap.get(code);
    if (!card) continue;

    const isSolved = solvedSet.has(code);
    const isMissed = state.status === "finished" && !isSolved;

    let visible = true;
    if (currentFilter === "remaining") visible = !isSolved && state.status !== "finished";
    if (currentFilter === "solved") visible = isSolved;
    if (currentFilter === "missed") visible = isMissed;

    card.hidden = !visible;
    if (visible) visibleCount += 1;
  }

  els.emptyFilter.hidden = visibleCount > 0;
}

function updateHud() {
  const state = engine.getState();
  const remaining = state.total - state.score;
  const missed = state.status === "finished" ? remaining : 0;

  els.hudScore.textContent = String(state.score);
  els.hudTotal.textContent = String(state.total);
  els.hudPct.textContent = `${state.pct}%`;
  els.progressFill.style.width = `${state.pct}%`;

  els.countAll.textContent = String(state.total);
  els.countRemaining.textContent = String(state.status === "finished" ? 0 : remaining);
  els.countSolved.textContent = String(state.score);
  els.countMissed.textContent = String(missed);
  els.tabMissed.hidden = state.status !== "finished";

  const isClassic = state.mode === "classic";
  els.hudTimerLabel.textContent = isClassic ? "Time" : "Elapsed";
  const timeVal = isClassic ? state.remainingSeconds : state.elapsedSeconds;
  els.hudTimer.textContent = formatTime(timeVal);
  els.hudTimer.classList.toggle("is-warning", isClassic && timeVal < 60 && timeVal >= 15 && state.status === "playing");
  els.hudTimer.classList.toggle("is-danger", isClassic && timeVal < 15 && state.status === "playing");

  const isIdle = state.status === "idle";
  const isPlaying = state.status === "playing";
  const isPaused = state.status === "paused";
  const isFinished = state.status === "finished";

  els.btnStart.hidden = !isIdle;
  els.btnPause.hidden = isFinished;
  els.btnGiveUp.hidden = isFinished;
  els.btnRestart.hidden = !isFinished;

  els.btnPause.disabled = !(isPlaying || isPaused);
  els.btnPause.textContent = isPaused ? "Resume" : "Pause";
  els.btnGiveUp.disabled = isIdle || isFinished;
  els.answerInput.disabled = isPaused || isFinished;
  els.btnPrev.disabled = isPaused || isFinished;
  els.btnNext.disabled = isPaused || isFinished;
  els.btnHint.disabled = isPaused || isFinished;

  els.gridWrapper.classList.toggle("is-paused", isPaused);
  els.pauseOverlay.hidden = !isPaused;
}

function setActiveOptionButtons() {
  for (const btn of els.gameBtns) {
    const active = btn.dataset.game === currentGame;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  }
  for (const pill of els.regionPills) {
    pill.classList.toggle("active", pill.dataset.region === currentRegion);
  }
  for (const btn of els.modeBtns) {
    btn.classList.toggle("active", btn.dataset.mode === currentMode);
  }
  for (const btn of els.orderBtns) {
    btn.classList.toggle("active", btn.dataset.order === currentOrder);
  }
  for (const tab of els.filterTabs) {
    tab.classList.toggle("active", tab.dataset.filter === currentFilter);
  }
}

function initGame({ customCodes = null } = {}) {
  stopTimer();
  hasRecordedCurrentRun = false;
  lastSummary = null;
  activeHintCode = null;
  currentFilter = "all";
  els.hintBanner.hidden = true;
  els.resultsModal.hidden = true;
  els.answerInput.value = "";
  els.feedbackBadge.hidden = true;

  engine = createGameEngine({
    countries: COUNTRIES,
    region: currentRegion,
    mode: currentMode,
    order: currentOrder,
    customCodes,
  });

  if (customCodes && customCodes.length > 0) {
    els.subsetBanner.hidden = false;
    els.subsetBannerText.textContent = `Mode Retry Missed: mengulang ${customCodes.length} bendera yang terlewat.`;
  } else {
    els.subsetBanner.hidden = true;
  }

  setActiveOptionButtons();
  renderGrid();
  updateHud();
  els.answerInput.focus();
}

function handleFinished() {
  stopTimer();
  const state = engine.getState();

  for (const code of engine.getMissedCodes()) {
    markCardMissed(code);
  }

  if (currentFilter === "remaining") {
    currentFilter = "all";
    setActiveOptionButtons();
  }
  applyFilter();
  updateFocusHighlight();
  updateHud();

  const summary = engine.getSummary();
  lastSummary = summary;

  let isNewBest = false;
  if (!hasRecordedCurrentRun) {
    hasRecordedCurrentRun = true;
    isNewBest = recordRun(summary).isNewBest;
  }

  if (summary.endReason === "completed") {
    playWin();
  } else {
    playTimeout();
  }

  openResultsModal(summary, isNewBest);
}

function openResultsModal(summary, isNewBest) {
  els.resultsBadge.hidden = !isNewBest;
  const isMap = summary.gameType === "map";
  const noun = isMap ? "negara" : "bendera";

  if (summary.endReason === "completed") {
    els.resultsTitle.textContent = "Luar Biasa! Semua Selesai!";
    if (isMap) {
      els.resultsSubtitle.textContent = `Anda menemukan ${summary.score}/${summary.total} ${noun} dalam ${formatTime(summary.elapsedSeconds)} (${summary.firstTryCount} benar di percobaan pertama).`;
    } else {
      els.resultsSubtitle.textContent = `Anda menaklukkan ${summary.total} ${noun} dalam ${formatTime(summary.elapsedSeconds)}.`;
    }
  } else if (summary.endReason === "timeout") {
    els.resultsTitle.textContent = "Waktu Habis!";
    els.resultsSubtitle.textContent = isMap
      ? `Anda menemukan ${summary.score} dari ${summary.total} ${noun} (${summary.firstTryCount} benar di percobaan pertama).`
      : `Anda berhasil menebak ${summary.score} dari ${summary.total} ${noun}.`;
  } else {
    els.resultsTitle.textContent = "Ronde Diakhiri";
    els.resultsSubtitle.textContent = isMap
      ? `${summary.firstTryCount} benar di percobaan pertama. Klik negara mana saja di peta untuk belajar.`
      : `Semua jawaban yang terlewat sudah dibuka di papan.`;
  }

  els.resScore.textContent = `${summary.score} / ${summary.total}`;
  els.resPct.textContent = `${summary.pct}%`;
  els.resTime.textContent = formatTime(summary.elapsedSeconds);
  els.resHints.textContent = String(summary.hintsUsed);

  els.resBreakdown.replaceChildren();
  if (summary.regionBreakdown.length > 1) {
    const title = document.createElement("p");
    title.className = "breakdown-title";
    title.textContent = "Akurasi per Kawasan";
    els.resBreakdown.append(title);

    for (const row of summary.regionBreakdown) {
      const pct = row.total > 0 ? Math.round((row.solved / row.total) * 100) : 0;
      const div = document.createElement("div");
      div.className = "breakdown-row";

      const nameEl = document.createElement("span");
      nameEl.textContent = row.region;

      const bar = document.createElement("div");
      bar.className = "breakdown-bar";
      const fill = document.createElement("div");
      fill.className = "breakdown-bar-fill";
      fill.style.width = `${pct}%`;
      bar.append(fill);

      const nums = document.createElement("span");
      nums.className = "breakdown-nums";
      nums.textContent = `${row.solved}/${row.total}`;

      div.append(nameEl, bar, nums);
      els.resBreakdown.append(div);
    }
  }

  const missedCount = summary.missedCodes.length;
  els.btnRetryMissed.hidden = missedCount === 0;
  els.btnRetryMissed.textContent = `Retry Missed (${missedCount})`;

  els.resultsModal.hidden = false;
}

function renderStatsModal() {
  const stats = loadStats();
  const bestEntries = Object.values(stats.personalBests).sort((a, b) =>
    `${a.region}:${a.mode}`.localeCompare(`${b.region}:${b.mode}`)
  );

  els.statsBests.replaceChildren();
  if (bestEntries.length === 0) {
    const empty = document.createElement("div");
    empty.className = "stats-empty";
    empty.textContent = "Belum ada rekor tersimpan. Selesaikan satu ronde terlebih dahulu!";
    els.statsBests.append(empty);
  } else {
    const table = document.createElement("table");
    table.className = "stats-table";
    table.innerHTML = `<thead><tr><th>Game</th><th>Kawasan</th><th>Mode</th><th>Skor Terbaik</th><th>Waktu</th></tr></thead>`;
    const tbody = document.createElement("tbody");
    for (const entry of bestEntries) {
      const tr = document.createElement("tr");
      const tdGame = document.createElement("td");
      tdGame.textContent = entry.gameType === "map" ? "Peta" : "Bendera";
      const labelRegion = entry.region === "All" ? "World" : entry.region;
      const tdRegion = document.createElement("td");
      tdRegion.textContent = labelRegion;
      const tdMode = document.createElement("td");
      tdMode.textContent = entry.mode === "classic" ? "Classic" : "Practice";
      const tdScore = document.createElement("td");
      tdScore.className = "mono";
      tdScore.textContent = `${entry.bestScore}/${entry.total} (${entry.pct}%)`;
      const tdTime = document.createElement("td");
      tdTime.className = "mono";
      tdTime.textContent = formatTime(entry.bestTimeSeconds);
      tr.append(tdGame, tdRegion, tdMode, tdScore, tdTime);
      tbody.append(tr);
    }
    table.append(tbody);
    els.statsBests.append(table);
  }

  els.statsHistory.replaceChildren();
  if (stats.history.length === 0) {
    const empty = document.createElement("div");
    empty.className = "stats-empty";
    empty.textContent = "Belum ada riwayat permainan.";
    els.statsHistory.append(empty);
  } else {
    const table = document.createElement("table");
    table.className = "stats-table";
    table.innerHTML = `<thead><tr><th>Game</th><th>Kawasan</th><th>Skor</th><th>Waktu</th><th>Status</th></tr></thead>`;
    const tbody = document.createElement("tbody");
    for (const run of stats.history) {
      const tr = document.createElement("tr");
      const tdGame = document.createElement("td");
      tdGame.textContent = run.gameType === "map" ? "Peta" : "Bendera";
      const tdRegion = document.createElement("td");
      tdRegion.textContent = `${run.region === "All" ? "World" : run.region} (${run.mode})`;
      const tdScore = document.createElement("td");
      tdScore.className = "mono";
      tdScore.textContent = `${run.score}/${run.total} (${run.pct}%)`;
      const tdTime = document.createElement("td");
      tdTime.className = "mono";
      tdTime.textContent = formatTime(run.elapsedSeconds);
      const tdReason = document.createElement("td");
      tdReason.textContent =
        run.endReason === "completed"
          ? "Selesai"
          : run.endReason === "timeout"
          ? "Waktu Habis"
          : "Give Up";
      tr.append(tdGame, tdRegion, tdScore, tdTime, tdReason);
      tbody.append(tr);
    }
    table.append(tbody);
    els.statsHistory.append(table);
  }
}

// Event Bindings
els.answerInput.addEventListener("input", () => {
  const val = els.answerInput.value;
  if (!val.trim()) return;

  const result = engine.submitInput(val);
  if (result.status === "matched") {
    ensureTimerRunning();
    els.answerInput.value = "";
    markCardSolved(result.code, true);
    if (activeHintCode === result.code) {
      activeHintCode = null;
      els.hintBanner.hidden = true;
    }
    applyFilter();
    updateFocusHighlight();
    updateHud();
    showFeedback(`✓ ${result.country.name}`, "solved");
    playCorrect();

    if (result.completed) {
      handleFinished();
    }
  } else if (result.status === "already_solved") {
    els.answerInput.value = "";
    showFeedback(`Sudah: ${result.country.name}`, "dup");
  }
});

els.btnStart.addEventListener("click", () => {
  engine.start();
  ensureTimerRunning();
  updateHud();
  els.answerInput.focus();
});

els.btnPause.addEventListener("click", () => {
  const state = engine.getState();
  if (state.status === "playing") {
    engine.pause();
    stopTimer();
  } else if (state.status === "paused") {
    engine.resume();
    ensureTimerRunning();
    els.answerInput.focus();
  }
  updateHud();
});

els.btnResume.addEventListener("click", () => {
  engine.resume();
  ensureTimerRunning();
  updateHud();
  els.answerInput.focus();
});

els.btnGiveUp.addEventListener("click", () => {
  engine.giveUp();
  handleFinished();
});

els.btnRestart.addEventListener("click", () => initGame());
els.btnModalPlayAgain.addEventListener("click", () => {
  els.resultsModal.hidden = true;
  if (currentGame === "map") mapController.init();
  else initGame();
});
els.btnExitSubset.addEventListener("click", () => initGame());

els.btnRetryMissed.addEventListener("click", () => {
  if (!lastSummary || lastSummary.missedCodes.length === 0) return;
  els.resultsModal.hidden = true;
  if (lastSummary.gameType === "map") {
    mapController.init({ customCodes: lastSummary.missedCodes });
  } else {
    initGame({ customCodes: lastSummary.missedCodes });
  }
});

els.btnReviewBoard.addEventListener("click", () => {
  els.resultsModal.hidden = true;
  if (!lastSummary) return;
  if (lastSummary.gameType === "map") {
    mapController.reviewMissed();
  } else if (lastSummary.missedCodes.length > 0) {
    currentFilter = "missed";
    setActiveOptionButtons();
    applyFilter();
  }
});

els.btnCloseResults.addEventListener("click", () => {
  els.resultsModal.hidden = true;
});

els.btnPrev.addEventListener("click", () => {
  engine.prevUnsolved();
  updateFocusHighlight(true);
  els.answerInput.focus();
});

els.btnNext.addEventListener("click", () => {
  engine.nextUnsolved();
  updateFocusHighlight(true);
  els.answerInput.focus();
});

async function showFlagCrossHint(hint) {
  activeHintCode = hint.code;
  els.hintBanner.hidden = false;

  if (hint.level === 1) {
    els.hintBannerTitle.textContent = "Petunjuk 1 — Lokasi di Peta";
    els.hintBannerText.textContent = `Kawasan: ${hint.region}`;
    els.hintBannerTip.hidden = false;
  } else {
    els.hintBannerTitle.textContent = "Petunjuk 2 — Lokasi & Huruf Awal";
    els.hintBannerText.textContent = `Kawasan: ${hint.region} · Diawali huruf "${hint.firstLetter}" · ${hint.length} huruf (${hint.wordCount} kata).`;
    els.hintBannerTip.hidden = true;
  }

  try {
    const worldMapData = await loadWorldMap();
    if (activeHintCode !== hint.code) return;
    if (!flagHintMapView) {
      els.flagHintLoading.hidden = true;
      flagHintMapView = createWorldMap(els.flagHintMap, worldMapData, {
        interactive: false,
      });
    }
    flagHintMapView.clearStates();
    flagHintMapView.setCountryState(hint.code, "target");
    flagHintMapView.zoomToCountry(hint.code, { minSpan: 160, padding: 0.45, animate: false });
  } catch {
    els.flagHintLoading.textContent = "Peta gagal dimuat.";
    els.flagHintLoading.hidden = false;
  }
}

els.btnHint.addEventListener("click", () => {
  const hint = engine.getHint();
  if (!hint) return;
  ensureTimerRunning();
  updateFocusHighlight(true);
  updateHud();
  playHint();
  showFlagCrossHint(hint);
  els.answerInput.focus();
});

els.btnCloseHint.addEventListener("click", () => {
  els.hintBanner.hidden = true;
});

function switchGame(nextGame) {
  if (nextGame === currentGame) return;
  currentGame = nextGame === "map" ? "map" : "flags";
  prefs.gameType = currentGame;
  savePrefs(prefs);
  els.resultsModal.hidden = true;
  setActiveOptionButtons();

  if (currentGame === "map") {
    stopTimer();
    els.flagsSection.hidden = true;
    mapController.show();
  } else {
    mapController.hide();
    els.flagsSection.hidden = false;
    initGame();
  }
}

function reinitActiveGame() {
  if (currentGame === "map") {
    setActiveOptionButtons();
    mapController.init();
  } else {
    initGame();
  }
}

for (const btn of els.gameBtns) {
  btn.addEventListener("click", () => {
    switchGame(btn.dataset.game);
  });
}

for (const pill of els.regionPills) {
  pill.addEventListener("click", () => {
    currentRegion = pill.dataset.region;
    reinitActiveGame();
  });
}

for (const btn of els.modeBtns) {
  btn.addEventListener("click", () => {
    currentMode = btn.dataset.mode;
    reinitActiveGame();
  });
}

for (const btn of els.orderBtns) {
  btn.addEventListener("click", () => {
    currentOrder = btn.dataset.order;
    reinitActiveGame();
  });
}

for (const tab of els.filterTabs) {
  tab.addEventListener("click", () => {
    currentFilter = tab.dataset.filter;
    setActiveOptionButtons();
    applyFilter();
  });
}

els.btnTheme.addEventListener("click", () => {
  applyTheme(prefs.theme === "dark" ? "light" : "dark");
});

els.btnSound.addEventListener("click", () => {
  applySound(!prefs.sound);
});

els.btnStats.addEventListener("click", () => {
  renderStatsModal();
  els.statsModal.hidden = false;
});

els.btnCloseStats.addEventListener("click", () => {
  els.statsModal.hidden = true;
});

els.btnDoneStats.addEventListener("click", () => {
  els.statsModal.hidden = true;
});

els.btnResetStats.addEventListener("click", () => {
  resetStats();
  renderStatsModal();
});

document.addEventListener("click", (event) => {
  if (event.target === els.resultsModal) els.resultsModal.hidden = true;
  if (event.target === els.statsModal) els.statsModal.hidden = true;
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (!els.resultsModal.hidden) {
      els.resultsModal.hidden = true;
      return;
    }
    if (!els.statsModal.hidden) {
      els.statsModal.hidden = true;
      return;
    }

    if (currentGame === "map") {
      mapController.handleEscape();
      return;
    }

    const state = engine.getState();
    if (state.status === "playing") {
      engine.pause();
      stopTimer();
      updateHud();
    } else if (state.status === "paused") {
      engine.resume();
      ensureTimerRunning();
      updateHud();
      els.answerInput.focus();
    }
    return;
  }

  if (currentGame === "map") {
    mapController.handleKeydown(event);
  }
});

// Boot
applyTheme(prefs.theme);
applySound(prefs.sound);
setActiveOptionButtons();
if (currentGame === "map") {
  els.flagsSection.hidden = true;
  initGame();
  mapController.show();
} else {
  els.flagsSection.hidden = false;
  initGame();
}
