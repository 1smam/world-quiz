import { REGION_DURATIONS, computeSubsetDuration } from "./game.js";

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createMapGameEngine({
  countries,
  region = "All",
  mode = "classic",
  order = "shuffled",
  customCodes = null,
  maxAttempts = 3,
}) {
  const countryMap = new Map(countries.map((c) => [c.code, c]));

  let pool = [];
  const isCustomSubset = Array.isArray(customCodes) && customCodes.length > 0;

  if (isCustomSubset) {
    pool = customCodes.map((code) => countryMap.get(code)).filter(Boolean);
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
  const totalDurationSeconds = isCustomSubset
    ? computeSubsetDuration(activeCodes.length)
    : REGION_DURATIONS[region] ?? 18 * 60;

  const queue = [...activeCodes];
  const results = new Map(); // code -> { status: "correct"|"missed", attempts, hinted }

  const state = {
    status: "idle", // "idle" | "playing" | "paused" | "finished"
    endReason: null, // null | "completed" | "timeout" | "gave_up"
    region,
    mode,
    order,
    isCustomSubset,
    maxAttempts,
    attemptsUsed: 0,
    currentHintLevel: 0,
    elapsedSeconds: 0,
    remainingSeconds: mode === "classic" ? totalDurationSeconds : null,
    totalDurationSeconds,
    hintsUsed: 0,
    firstTryCount: 0,
    streak: 0,
    bestStreak: 0,
  };

  function getTarget() {
    if (state.status === "finished" || queue.length === 0) return null;
    return countryMap.get(queue[0]) || null;
  }

  function finish(reason) {
    if (state.status === "finished") return;
    state.status = "finished";
    state.endReason = reason;
    state.attemptsUsed = 0;
    state.currentHintLevel = 0;
  }

  function countResolved() {
    let correct = 0;
    let missed = 0;
    for (const r of results.values()) {
      if (r.status === "correct") correct += 1;
      else if (r.status === "missed") missed += 1;
    }
    return { correct, missed };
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
        for (const code of queue) {
          if (!results.has(code)) {
            results.set(code, { status: "missed", attempts: 0, hinted: false });
          }
        }
        queue.length = 0;
        finish("timeout");
        return { changed: true, finished: true, state: getState() };
      }
    }

    return { changed: true, finished: false, state: getState() };
  }

  function guess(code) {
    if (state.status !== "playing" || queue.length === 0 || !code) {
      return { status: "ignored", state: getState() };
    }

    const targetCode = queue[0];
    const target = countryMap.get(targetCode);
    const guessed = countryMap.get(code) || null;
    const attemptNumber = state.attemptsUsed + 1;

    if (code === targetCode) {
      const hinted = state.currentHintLevel > 0;
      results.set(targetCode, { status: "correct", attempts: attemptNumber, hinted });
      if (attemptNumber === 1) {
        state.firstTryCount += 1;
      }
      state.streak += 1;
      if (state.streak > state.bestStreak) {
        state.bestStreak = state.streak;
      }

      queue.shift();
      state.attemptsUsed = 0;
      state.currentHintLevel = 0;

      const finished = queue.length === 0;
      if (finished) {
        finish("completed");
      }

      return {
        status: "correct",
        target,
        guessed: target,
        attempts: attemptNumber,
        finished,
        state: getState(),
      };
    }

    // Wrong guess (including clicking an already-resolved country that isn't the target)
    state.attemptsUsed = attemptNumber;
    state.streak = 0;
    const attemptsLeft = Math.max(0, state.maxAttempts - state.attemptsUsed);

    if (attemptsLeft === 0) {
      const hinted = state.currentHintLevel > 0;
      results.set(targetCode, { status: "missed", attempts: attemptNumber, hinted });
      queue.shift();
      state.attemptsUsed = 0;
      state.currentHintLevel = 0;

      const finished = queue.length === 0;
      if (finished) {
        finish("completed");
      }

      return {
        status: "revealed",
        target,
        guessed,
        attemptsLeft: 0,
        finished,
        state: getState(),
      };
    }

    return {
      status: "wrong",
      target,
      guessed,
      attemptsLeft,
      state: getState(),
    };
  }

  function skip() {
    if (state.status !== "playing" || queue.length <= 1) {
      return { skipped: false, state: getState() };
    }
    const current = queue.shift();
    queue.push(current);
    state.attemptsUsed = 0;
    state.currentHintLevel = 0;
    return { skipped: true, target: getTarget(), state: getState() };
  }

  function getHint() {
    if (state.status === "paused" || state.status === "finished" || queue.length === 0) {
      return null;
    }
    if (state.status === "idle") {
      state.status = "playing";
    }

    const target = countryMap.get(queue[0]);
    const nextLevel = Math.min(2, state.currentHintLevel + 1);
    if (nextLevel > state.currentHintLevel) {
      state.currentHintLevel = nextLevel;
      state.hintsUsed += 1;
    }

    if (nextLevel === 1) {
      return { level: 1, code: target.code };
    }
    return { level: 2, code: target.code, region: target.region };
  }

  function giveUp() {
    if (state.status === "finished") return getState();
    for (const code of queue) {
      if (!results.has(code)) {
        results.set(code, { status: "missed", attempts: 0, hinted: false });
      }
    }
    queue.length = 0;
    finish("gave_up");
    return getState();
  }

  function getMissedCodes() {
    return activeCodes.filter((code) => results.get(code)?.status === "missed");
  }

  function getSummary() {
    const total = activeCodes.length;
    const { correct: score } = countResolved();
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;

    const regionTotals = {};
    for (const code of activeCodes) {
      const country = countryMap.get(code);
      if (!regionTotals[country.region]) {
        regionTotals[country.region] = { region: country.region, solved: 0, total: 0 };
      }
      regionTotals[country.region].total += 1;
      if (results.get(code)?.status === "correct") {
        regionTotals[country.region].solved += 1;
      }
    }

    return {
      gameType: "map",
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
      firstTryCount: state.firstTryCount,
      missedCodes: getMissedCodes(),
      regionBreakdown: Object.values(regionTotals),
    };
  }

  function getState() {
    const { correct, missed } = countResolved();
    const solvedCodes = activeCodes.filter((c) => results.get(c)?.status === "correct");
    const missedCodes = activeCodes.filter((c) => results.get(c)?.status === "missed");
    const total = activeCodes.length;
    return {
      ...state,
      activeCodes: [...activeCodes],
      activeSetSize: activeSet.size,
      queue: [...queue],
      targetCode: queue[0] || null,
      solvedCodes,
      missedCodes,
      score: correct,
      missedCount: missed,
      total,
      pct: total > 0 ? Math.round((correct / total) * 100) : 0,
      results: Object.fromEntries(results.entries()),
    };
  }

  return {
    start,
    pause,
    resume,
    tick,
    getTarget,
    guess,
    skip,
    getHint,
    giveUp,
    getMissedCodes,
    getSummary,
    getState,
  };
}
