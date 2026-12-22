import { buildLookupIndex, findMatch } from "./matcher.js";

export const REGION_DURATIONS = {
  All: 18 * 60,
  Africa: 8 * 60,
  Asia: 8 * 60,
  Europe: 8 * 60,
  "North America": 5 * 60,
  "South America": 3 * 60,
  Oceania: 3 * 60,
};

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function computeSubsetDuration(count) {
  return Math.max(60, Math.min(18 * 60, Math.ceil(count * 8)));
}

export function createGameEngine({
  countries,
  region = "All",
  mode = "classic",
  order = "shuffled",
  customCodes = null,
}) {
  const countryMap = new Map(countries.map((c) => [c.code, c]));
  const lookupIndex = buildLookupIndex(countries);

  let pool = [];
  const isCustomSubset = Array.isArray(customCodes) && customCodes.length > 0;

  if (isCustomSubset) {
    pool = customCodes
      .map((code) => countryMap.get(code))
      .filter(Boolean);
  } else if (region === "All") {
    pool = [...countries];
  } else {
    pool = countries.filter((c) => c.region === region);
  }

  if (order === "alpha") {
    pool.sort((a, b) => a.name.localeCompare(b.name));
  } else {
    pool = shuffleArray(pool);
  }

  const activeCodes = pool.map((c) => c.code);
  const activeSet = new Set(activeCodes);
  const solvedSet = new Set();
  const solvedOrder = [];
  const hintLevels = new Map(); // code -> 1 | 2
  const totalDurationSeconds = isCustomSubset
    ? computeSubsetDuration(activeCodes.length)
    : REGION_DURATIONS[region] ?? 18 * 60;

  const state = {
    status: "idle", // "idle" | "playing" | "paused" | "finished"
    endReason: null, // null | "completed" | "timeout" | "gave_up"
    region,
    mode, // "classic" | "practice"
    order, // "shuffled" | "alpha"
    isCustomSubset,
    activeCodes,
    solvedOrder,
    focusedCode: activeCodes[0] || null,
    elapsedSeconds: 0,
    remainingSeconds: mode === "classic" ? totalDurationSeconds : null,
    totalDurationSeconds,
    streak: 0,
    bestStreak: 0,
    hintsUsed: 0,
  };

  function getFirstUnsolvedCode() {
    return activeCodes.find((code) => !solvedSet.has(code)) || null;
  }

  function finish(reason) {
    if (state.status === "finished") return state;
    state.status = "finished";
    state.endReason = reason;
    state.focusedCode = null;
    return state;
  }

  function start() {
    if (state.status === "idle") {
      state.status = "playing";
    }
    return getState();
  }

  function pause() {
    if (state.status === "playing") {
      state.status = "paused";
    }
    return getState();
  }

  function resume() {
    if (state.status === "paused") {
      state.status = "playing";
    }
    return getState();
  }

  function tick() {
    if (state.status !== "playing") {
      return { changed: false, finished: state.status === "finished", state: getState() };
    }

    state.elapsedSeconds += 1;

    if (state.mode === "classic") {
      state.remainingSeconds = Math.max(0, state.remainingSeconds - 1);
      if (state.remainingSeconds === 0) {
        finish("timeout");
        return { changed: true, finished: true, state: getState() };
      }
    }

    return { changed: true, finished: false, state: getState() };
  }

  function submitInput(rawText) {
    if (state.status === "paused" || state.status === "finished") {
      return { status: "ignored", state: getState() };
    }

    const result = findMatch(rawText, activeSet, solvedSet, lookupIndex);
    if (result.status === "none") {
      return { status: "none", state: getState() };
    }

    if (state.status === "idle") {
      state.status = "playing";
    }

    if (result.status === "already_solved") {
      return {
        status: "already_solved",
        code: result.code,
        country: countryMap.get(result.code),
        state: getState(),
      };
    }

    solvedSet.add(result.code);
    solvedOrder.push(result.code);
    state.streak += 1;
    if (state.streak > state.bestStreak) {
      state.bestStreak = state.streak;
    }

    const completed = solvedSet.size === activeCodes.length;
    if (completed) {
      finish("completed");
    } else if (state.focusedCode === result.code) {
      state.focusedCode = getFirstUnsolvedCode();
    }

    return {
      status: "matched",
      code: result.code,
      country: countryMap.get(result.code),
      completed,
      state: getState(),
    };
  }

  function giveUp() {
    if (state.status === "finished") return getState();
    finish("gave_up");
    return getState();
  }

  function selectFocus(code) {
    if (state.status === "finished" || !activeSet.has(code)) {
      return getState();
    }
    state.focusedCode = code;
    return getState();
  }

  function stepUnsolved(delta) {
    const unsolved = activeCodes.filter((code) => !solvedSet.has(code));
    if (unsolved.length === 0) {
      state.focusedCode = null;
      return null;
    }
    const currentIndex = unsolved.indexOf(state.focusedCode);
    const nextIndex =
      currentIndex === -1
        ? 0
        : (currentIndex + delta + unsolved.length) % unsolved.length;
    state.focusedCode = unsolved[nextIndex];
    return state.focusedCode;
  }

  function nextUnsolved() {
    return stepUnsolved(1);
  }

  function prevUnsolved() {
    return stepUnsolved(-1);
  }

  function getHint(targetCode = state.focusedCode) {
    const code =
      targetCode && activeSet.has(targetCode) && !solvedSet.has(targetCode)
        ? targetCode
        : getFirstUnsolvedCode();
    if (!code) return null;

    if (state.status === "idle") {
      state.status = "playing";
    }
    state.focusedCode = code;

    const prevLevel = hintLevels.get(code) || 0;
    const nextLevel = Math.min(2, prevLevel + 1);
    if (nextLevel > prevLevel) {
      hintLevels.set(code, nextLevel);
      state.hintsUsed += 1;
    }

    const country = countryMap.get(code);
    const cleanLen = country.name.replace(/\s+/g, "").length;
    return {
      code,
      level: nextLevel,
      region: country.region,
      firstLetter: country.name[0].toUpperCase(),
      length: cleanLen,
      wordCount: country.name.trim().split(/\s+/).length,
    };
  }

  function getMissedCodes() {
    return activeCodes.filter((code) => !solvedSet.has(code));
  }

  function getSummary() {
    const total = activeCodes.length;
    const score = solvedSet.size;
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;

    const regionTotals = {};
    for (const code of activeCodes) {
      const country = countryMap.get(code);
      if (!regionTotals[country.region]) {
        regionTotals[country.region] = { region: country.region, solved: 0, total: 0 };
      }
      regionTotals[country.region].total += 1;
      if (solvedSet.has(code)) {
        regionTotals[country.region].solved += 1;
      }
    }

    return {
      gameType: "flags",
      score,
      total,
      pct,
      region: state.region,
      mode: state.mode,
      isCustomSubset: state.isCustomSubset,
      endReason: state.endReason,
      elapsedSeconds: state.elapsedSeconds,
      remainingSeconds: state.remainingSeconds,
      bestStreak: state.bestStreak,
      hintsUsed: state.hintsUsed,
      missedCodes: getMissedCodes(),
      regionBreakdown: Object.values(regionTotals),
    };
  }

  function getState() {
    return {
      ...state,
      activeCodes: [...activeCodes],
      solvedCodes: [...solvedSet],
      solvedOrder: [...solvedOrder],
      score: solvedSet.size,
      total: activeCodes.length,
      pct: activeCodes.length > 0 ? Math.round((solvedSet.size / activeCodes.length) * 100) : 0,
    };
  }

  return {
    start,
    pause,
    resume,
    tick,
    submitInput,
    giveUp,
    selectFocus,
    nextUnsolved,
    prevUnsolved,
    getHint,
    getMissedCodes,
    getSummary,
    getState,
  };
}
