import { COUNTRIES, codeToFlagEmoji } from "./countries.js";
import { createMapGameEngine } from "./map-game.js";
import { createWorldMap } from "./map-render.js";
import { playCorrect, playHint, playWin, playTimeout } from "./sound.js";

const countryByCode = new Map(COUNTRIES.map((c) => [c.code, c]));

function formatTime(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function createMapController({ getSettings, loadWorldMap, onFinished }) {
  const els = {
    section: document.getElementById("map-section"),
    btnStart: document.getElementById("map-btn-start"),
    promptLabel: document.getElementById("map-prompt-label"),
    promptName: document.getElementById("map-prompt-name"),
    attemptDots: [...document.querySelectorAll("#map-attempt-dots .attempt-dot")],
    hintFlagWrap: document.getElementById("map-hint-flag-wrap"),
    hintFlagImg: document.getElementById("map-hint-flag-img"),
    hintFlagEmoji: document.getElementById("map-hint-flag-emoji"),
    hintRegionChip: document.getElementById("map-hint-region-chip"),
    btnHint: document.getElementById("map-btn-hint"),
    btnSkip: document.getElementById("map-btn-skip"),

    hudScore: document.getElementById("map-hud-score"),
    hudTotal: document.getElementById("map-hud-total"),
    hudPct: document.getElementById("map-hud-pct"),
    hudTimerLabel: document.getElementById("map-hud-timer-label"),
    hudTimer: document.getElementById("map-hud-timer"),
    btnPause: document.getElementById("map-btn-pause"),
    btnGiveUp: document.getElementById("map-btn-give-up"),
    btnRestart: document.getElementById("map-btn-restart"),
    progressFill: document.getElementById("map-progress-fill"),

    subsetBanner: document.getElementById("map-subset-banner"),
    subsetBannerText: document.getElementById("map-subset-banner-text"),
    btnExitSubset: document.getElementById("map-btn-exit-subset"),

    stage: document.getElementById("map-stage"),
    canvas: document.getElementById("map-canvas"),
    loading: document.getElementById("map-loading"),
    toast: document.getElementById("map-toast"),
    btnZoomIn: document.getElementById("map-zoom-in"),
    btnZoomOut: document.getElementById("map-zoom-out"),
    btnZoomReset: document.getElementById("map-zoom-reset"),

    learnCard: document.getElementById("map-learn-card"),
    learnFlagImg: document.getElementById("map-learn-flag-img"),
    learnFlagEmoji: document.getElementById("map-learn-flag-emoji"),
    learnName: document.getElementById("map-learn-name"),
    learnMeta: document.getElementById("map-learn-meta"),
    btnCloseLearn: document.getElementById("map-learn-close"),

    pauseOverlay: document.getElementById("map-pause-overlay"),
    btnResume: document.getElementById("map-btn-resume"),
  };

  let worldMapData = null;
  let mapView = null;
  let engine = null;
  let timerId = null;
  let toastTimeoutId = null;
  let revealTimeoutId = null;
  let isVisible = false;
  let activeCustomCodes = null;
  let hasRecordedRun = false;

  els.hintFlagImg.addEventListener("error", () => {
    els.hintFlagImg.hidden = true;
    els.hintFlagEmoji.hidden = false;
  });

  els.learnFlagImg.addEventListener("error", () => {
    els.learnFlagImg.hidden = true;
    els.learnFlagEmoji.hidden = false;
  });

  function stopTimer() {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function clearRevealTimeout() {
    if (revealTimeoutId !== null) {
      window.clearTimeout(revealTimeoutId);
      revealTimeoutId = null;
    }
  }

  function ensureTimerRunning() {
    if (timerId !== null) return;
    timerId = window.setInterval(() => {
      if (!engine) return;
      const result = engine.tick();
      if (!result.changed) return;
      updateHud();
      if (result.finished) {
        handleFinished();
      }
    }, 1000);
  }

  function showToast(text, kind = "info", duration = 2200) {
    if (toastTimeoutId !== null) {
      window.clearTimeout(toastTimeoutId);
    }
    els.toast.textContent = text;
    els.toast.className = `map-toast is-${kind}`;
    els.toast.hidden = false;
    toastTimeoutId = window.setTimeout(() => {
      els.toast.hidden = true;
    }, duration);
  }

  function showLearnCard(code) {
    const country = countryByCode.get(code);
    if (!country) return;
    const state = engine.getState();
    const res = state.results[code];

    els.learnFlagImg.hidden = false;
    els.learnFlagEmoji.hidden = true;
    els.learnFlagImg.src = `https://flagcdn.com/${country.code}.svg`;
    els.learnFlagImg.alt = `Bendera ${country.name}`;
    els.learnFlagEmoji.textContent = codeToFlagEmoji(country.code);
    els.learnName.textContent = country.name;

    let statusLabel = country.region;
    if (res?.status === "correct") {
      statusLabel += ` · Benar (${res.attempts}x)`;
    } else if (res?.status === "missed") {
      statusLabel += " · Terlewat";
    }
    els.learnMeta.textContent = statusLabel;
    els.learnCard.hidden = false;
  }

  function getRegionFocusCodes() {
    const state = engine.getState();
    if (state.region === "All" && !state.isCustomSubset) return null;
    return state.activeCodes;
  }

  function zoomToDefaultView(animate = true) {
    if (!mapView || !engine) return;
    const codes = getRegionFocusCodes();
    if (codes) {
      mapView.zoomToCodes(codes, { padding: 0.22, minSpan: 100, animate });
    } else {
      mapView.resetView(animate);
    }
  }

  function syncMapStates() {
    if (!mapView || !engine) return;
    mapView.clearStates();
    const state = engine.getState();
    const activeSet = new Set(state.activeCodes);

    for (const c of COUNTRIES) {
      if (!activeSet.has(c.code)) {
        mapView.setCountryState(c.code, "dim");
      }
    }
    for (const code of state.solvedCodes) {
      mapView.setCountryState(code, "solved");
    }
    for (const code of state.missedCodes) {
      mapView.setCountryState(code, "missed");
    }
  }

  function updatePromptHintUI(state) {
    const target = engine.getTarget();
    const isFinished = state.status === "finished";
    const isIdle = state.status === "idle";

    if (isFinished) {
      els.promptLabel.textContent = "Learn Mode";
      els.promptName.textContent = "Klik negara mana saja untuk belajar";
    } else if (isIdle) {
      els.promptLabel.textContent = "Siap bermain?";
      els.promptName.textContent = `Temukan ${state.total} negara di peta`;
    } else if (target) {
      els.promptLabel.textContent = "Klik negara:";
      els.promptName.textContent = target.name;
    }

    const attemptsLeft = Math.max(0, state.maxAttempts - state.attemptsUsed);
    els.attemptDots.forEach((dot, idx) => {
      dot.classList.toggle("is-used", idx >= attemptsLeft);
      dot.hidden = isIdle || isFinished;
    });

    const showFlag = !isIdle && !isFinished && target && state.currentHintLevel >= 1;
    if (showFlag) {
      els.hintFlagImg.hidden = false;
      els.hintFlagEmoji.hidden = true;
      els.hintFlagImg.src = `https://flagcdn.com/${target.code}.svg`;
      els.hintFlagImg.alt = "Petunjuk bendera";
      els.hintFlagEmoji.textContent = codeToFlagEmoji(target.code);
      els.hintFlagWrap.hidden = false;
    } else {
      els.hintFlagWrap.hidden = true;
    }

    const showRegion = !isIdle && !isFinished && target && state.currentHintLevel >= 2;
    if (showRegion) {
      els.hintRegionChip.textContent = target.region;
      els.hintRegionChip.hidden = false;
    } else {
      els.hintRegionChip.hidden = true;
    }
  }

  function updateHud() {
    if (!engine) return;
    const state = engine.getState();

    els.hudScore.textContent = String(state.score);
    els.hudTotal.textContent = String(state.total);
    els.hudPct.textContent = `${state.pct}%`;
    els.progressFill.style.width = `${state.pct}%`;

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
    els.btnHint.hidden = isIdle || isFinished;
    els.btnSkip.hidden = isIdle || isFinished;
    els.btnHint.disabled = !isPlaying || state.currentHintLevel >= 2;
    els.btnSkip.disabled = !isPlaying || state.queue.length <= 1;

    els.btnPause.hidden = isFinished;
    els.btnGiveUp.hidden = isFinished;
    els.btnRestart.hidden = !isFinished;
    els.btnPause.disabled = !(isPlaying || isPaused);
    els.btnPause.textContent = isPaused ? "Resume" : "Pause";
    els.btnGiveUp.disabled = isIdle || isFinished;

    els.stage.classList.toggle("is-paused", isPaused);
    els.pauseOverlay.hidden = !isPaused;

    updatePromptHintUI(state);
  }

  function handleCountryClick(code) {
    if (!engine || !code) return;
    const state = engine.getState();

    if (state.status === "finished") {
      showLearnCard(code);
      return;
    }

    if (state.status !== "playing") return;

    const result = engine.guess(code);
    if (result.status === "ignored") return;

    if (result.status === "correct") {
      mapView.setCountryState(result.target.code, "solved");
      mapView.flash(result.target.code, "correct", 650);
      playCorrect();
      showToast(`✓ ${result.target.name}`, "correct", 1500);
      updateHud();
      if (result.finished) {
        handleFinished();
      }
      return;
    }

    if (result.status === "wrong") {
      mapView.flash(code, "wrong", 700);
      const guessedName = result.guessed ? result.guessed.name : code.toUpperCase();
      showToast(`✗ Itu ${guessedName} — sisa ${result.attemptsLeft} percobaan`, "wrong", 2200);
      updateHud();
      return;
    }

    if (result.status === "revealed") {
      mapView.flash(code, "wrong", 650);
      mapView.setCountryState(result.target.code, "missed");
      showToast(`Jawabannya: ${result.target.name}`, "missed", 2400);
      mapView.zoomToCountry(result.target.code, { minSpan: 120, animate: true });
      clearRevealTimeout();
      revealTimeoutId = window.setTimeout(() => {
        revealTimeoutId = null;
        if (!engine || engine.getState().status === "finished") return;
        zoomToDefaultView(true);
      }, 1200);
      updateHud();
      if (result.finished) {
        handleFinished();
      }
    }
  }

  function handleHint() {
    if (!engine || !mapView) return;
    const hint = engine.getHint();
    if (!hint) return;
    ensureTimerRunning();
    playHint();
    if (hint.level === 1) {
      showToast("Petunjuk 1: Bendera negara ditampilkan", "info", 1800);
    } else {
      const regionCodes = COUNTRIES.filter((c) => c.region === hint.region).map((c) => c.code);
      mapView.zoomToCodes(regionCodes, { padding: 0.2, minSpan: 100, animate: true });
      showToast(`Petunjuk 2: Kawasan ${hint.region}`, "info", 2000);
    }
    updateHud();
  }

  function handleSkip() {
    if (!engine) return;
    const res = engine.skip();
    if (!res.skipped) return;
    showToast("Dilewati — pindah ke akhir antrean", "info", 1400);
    updateHud();
  }

  function handleFinished() {
    stopTimer();
    clearRevealTimeout();
    syncMapStates();
    updateHud();

    const summary = engine.getSummary();
    if (summary.endReason === "completed") playWin();
    else playTimeout();

    if (!hasRecordedRun) {
      hasRecordedRun = true;
      onFinished(summary);
    }
  }

  async function ensureMapMounted() {
    if (mapView) return true;
    els.loading.hidden = false;
    try {
      worldMapData = await loadWorldMap();
      els.loading.hidden = true;
      mapView = createWorldMap(els.canvas, worldMapData, {
        interactive: true,
        onCountryClick: handleCountryClick,
      });
      return true;
    } catch {
      els.loading.textContent = "Gagal memuat data peta.";
      return false;
    }
  }

  async function init({ customCodes = null } = {}) {
    stopTimer();
    clearRevealTimeout();
    hasRecordedRun = false;
    activeCustomCodes = customCodes;
    els.learnCard.hidden = true;
    els.toast.hidden = true;

    const { region, mode, order } = getSettings();
    engine = createMapGameEngine({
      countries: COUNTRIES,
      region,
      mode,
      order,
      customCodes,
    });

    if (customCodes && customCodes.length > 0) {
      els.subsetBanner.hidden = false;
      els.subsetBannerText.textContent = `Mode Retry Missed: mengulang ${customCodes.length} negara yang terlewat.`;
    } else {
      els.subsetBanner.hidden = true;
    }

    updateHud();

    const ready = await ensureMapMounted();
    if (!ready) return;
    syncMapStates();
    zoomToDefaultView(false);
  }

  async function show() {
    isVisible = true;
    els.section.hidden = false;
    await init({ customCodes: null });
  }

  function hide() {
    isVisible = false;
    stopTimer();
    clearRevealTimeout();
    els.section.hidden = true;
  }

  function stop() {
    stopTimer();
    clearRevealTimeout();
  }

  function reviewMissed() {
    if (!mapView || !engine) return;
    const missed = engine.getMissedCodes();
    if (missed.length > 0) {
      mapView.zoomToCodes(missed, { padding: 0.2, minSpan: 100, animate: true });
    } else {
      zoomToDefaultView(true);
    }
  }

  function handleEscape() {
    if (!engine || !isVisible) return;
    const state = engine.getState();
    if (state.status === "playing") {
      engine.pause();
      stopTimer();
      updateHud();
    } else if (state.status === "paused") {
      engine.resume();
      ensureTimerRunning();
      updateHud();
    } else if (!els.learnCard.hidden) {
      els.learnCard.hidden = true;
    }
  }

  function handleKeydown(event) {
    if (!isVisible || !engine) return;
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (engine.getState().status !== "playing") return;

    const key = event.key.toLowerCase();
    if (key === "h") {
      event.preventDefault();
      handleHint();
    } else if (key === "s") {
      event.preventDefault();
      handleSkip();
    }
  }

  // Bind UI events
  els.btnStart.addEventListener("click", () => {
    if (!engine) return;
    engine.start();
    ensureTimerRunning();
    updateHud();
  });

  els.btnPause.addEventListener("click", () => {
    if (!engine) return;
    const state = engine.getState();
    if (state.status === "playing") {
      engine.pause();
      stopTimer();
    } else if (state.status === "paused") {
      engine.resume();
      ensureTimerRunning();
    }
    updateHud();
  });

  els.btnResume.addEventListener("click", () => {
    if (!engine) return;
    engine.resume();
    ensureTimerRunning();
    updateHud();
  });

  els.btnGiveUp.addEventListener("click", () => {
    if (!engine) return;
    engine.giveUp();
    handleFinished();
  });

  els.btnRestart.addEventListener("click", () => init());
  els.btnExitSubset.addEventListener("click", () => init());
  els.btnHint.addEventListener("click", handleHint);
  els.btnSkip.addEventListener("click", handleSkip);

  els.btnZoomIn.addEventListener("click", () => mapView?.zoomBy(1.4));
  els.btnZoomOut.addEventListener("click", () => mapView?.zoomBy(1 / 1.4));
  els.btnZoomReset.addEventListener("click", () => zoomToDefaultView(true));
  els.btnCloseLearn.addEventListener("click", () => {
    els.learnCard.hidden = true;
  });

  return {
    init,
    show,
    hide,
    stop,
    reviewMissed,
    handleEscape,
    handleKeydown,
    getActiveCustomCodes: () => activeCustomCodes,
  };
}
