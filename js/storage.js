const STATS_KEY = "flagpulse_stats_v1";
const PREFS_KEY = "flagpulse_prefs_v1";
const MAX_HISTORY = 10;

const DEFAULT_STATS = {
  personalBests: {},
  history: [],
};

const DEFAULT_PREFS = {
  theme: "light",
  sound: true,
  gameType: "flags",
};

function safeRead(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return structuredClone(fallback);
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : structuredClone(fallback);
  } catch {
    return structuredClone(fallback);
  }
}

function safeWrite(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function loadPrefs() {
  const saved = safeRead(PREFS_KEY, DEFAULT_PREFS);
  return {
    theme: saved.theme === "dark" ? "dark" : "light",
    sound: saved.sound !== false,
    gameType: saved.gameType === "map" ? "map" : "flags",
  };
}

export function savePrefs(prefs) {
  safeWrite(PREFS_KEY, {
    theme: prefs.theme === "dark" ? "dark" : "light",
    sound: prefs.sound !== false,
    gameType: prefs.gameType === "map" ? "map" : "flags",
  });
}

export function loadStats() {
  const saved = safeRead(STATS_KEY, DEFAULT_STATS);
  return {
    personalBests:
      saved.personalBests && typeof saved.personalBests === "object"
        ? saved.personalBests
        : {},
    history: Array.isArray(saved.history) ? saved.history : [],
  };
}

export function recordRun(summary) {
  if (summary.isCustomSubset) {
    return { stats: loadStats(), isNewBest: false };
  }

  const stats = loadStats();
  const gameType = summary.gameType === "map" ? "map" : "flags";
  const key =
    gameType === "map"
      ? `map:${summary.region}:${summary.mode}`
      : `${summary.region}:${summary.mode}`;
  const prev = stats.personalBests[key];

  let isNewBest = false;
  if (!prev) {
    isNewBest = summary.score > 0;
  } else if (summary.score > prev.bestScore) {
    isNewBest = true;
  } else if (
    summary.score === prev.bestScore &&
    summary.score > 0 &&
    summary.elapsedSeconds < prev.bestTimeSeconds
  ) {
    isNewBest = true;
  }

  if (isNewBest) {
    stats.personalBests[key] = {
      gameType,
      region: summary.region,
      mode: summary.mode,
      bestScore: summary.score,
      total: summary.total,
      pct: summary.pct,
      bestTimeSeconds: summary.elapsedSeconds,
      updatedAt: new Date().toISOString(),
    };
  }

  stats.history.unshift({
    gameType,
    region: summary.region,
    mode: summary.mode,
    score: summary.score,
    total: summary.total,
    pct: summary.pct,
    elapsedSeconds: summary.elapsedSeconds,
    endReason: summary.endReason,
    hintsUsed: summary.hintsUsed,
    playedAt: new Date().toISOString(),
  });
  stats.history = stats.history.slice(0, MAX_HISTORY);

  safeWrite(STATS_KEY, stats);
  return { stats, isNewBest };
}

export function resetStats() {
  safeWrite(STATS_KEY, DEFAULT_STATS);
  return structuredClone(DEFAULT_STATS);
}
