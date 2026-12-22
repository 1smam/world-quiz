import test from "node:test";
import assert from "node:assert/strict";
import { COUNTRIES, codeToFlagEmoji } from "../js/countries.js";
import {
  normalizeAnswer,
  detectCollisions,
  buildLookupIndex,
  findMatch,
} from "../js/matcher.js";
import { createGameEngine, REGION_DURATIONS } from "../js/game.js";

test("COUNTRIES contains exactly 197 unique countries with accurate regional counts", () => {
  assert.equal(COUNTRIES.length, 197);

  const countsByRegion = {};
  const seenCodes = new Set();

  for (const country of COUNTRIES) {
    assert.match(country.code, /^[a-z]{2}$/, `Invalid code: ${country.code}`);
    assert.equal(seenCodes.has(country.code), false, `Duplicate code: ${country.code}`);
    seenCodes.add(country.code);

    assert.ok(country.name.length > 0, `Empty name for ${country.code}`);
    countsByRegion[country.region] = (countsByRegion[country.region] || 0) + 1;
  }

  assert.deepEqual(countsByRegion, {
    Africa: 54,
    Asia: 49,
    Europe: 45,
    "North America": 23,
    "South America": 12,
    Oceania: 14,
  });

  for (const required of ["va", "ps", "xk", "tw"]) {
    assert.equal(seenCodes.has(required), true, `Missing required code: ${required}`);
  }
});

test("detectCollisions returns empty array (zero alias collisions)", () => {
  const collisions = detectCollisions(COUNTRIES);
  assert.deepEqual(collisions, []);
});

test("normalizeAnswer and findMatch handle tricky punctuation, diacritics, and aliases", () => {
  assert.equal(normalizeAnswer("U.S.A."), "usa");
  assert.equal(normalizeAnswer("Côte d'Ivoire"), "cote divoire");
  assert.equal(normalizeAnswer("cote divoire"), "cote divoire");
  assert.equal(normalizeAnswer("Timor-Leste"), "timor leste");
  assert.equal(normalizeAnswer("St. Kitts & Nevis"), "st kitts and nevis");

  const index = buildLookupIndex(COUNTRIES);
  const allCodes = new Set(COUNTRIES.map((c) => c.code));
  const solved = new Set();

  const cases = [
    ["U.S.A.", "us"],
    ["Côte d'Ivoire", "ci"],
    ["cote divoire", "ci"],
    ["Timor-Leste", "tl"],
    ["St. Kitts & Nevis", "kn"],
    ["Inggris", "gb"],
    ["Korea Selatan", "kr"],
    ["Vatican", "va"],
    ["Taiwan", "tw"],
    ["Kosovo", "xk"],
    ["Palestine", "ps"],
    ["Jepang", "jp"],
    ["Selandia Baru", "nz"],
    ["DRC", "cd"],
  ];

  for (const [input, expectedCode] of cases) {
    const match = findMatch(input, allCodes, solved, index);
    assert.equal(match.status, "matched", `Expected "${input}" to match "${expectedCode}"`);
    assert.equal(match.code, expectedCode);
  }

  // Ambiguous bare terms must NOT mis-match wrong countries
  assert.equal(findMatch("korea", allCodes, solved, index).status, "none");
  assert.equal(findMatch("congo", allCodes, solved, index).status, "none");
});

test("codeToFlagEmoji produces valid regional indicator pairs", () => {
  assert.equal(codeToFlagEmoji("id"), "🇮🇩");
  assert.equal(codeToFlagEmoji("jp"), "🇯🇵");
  assert.equal(codeToFlagEmoji("us"), "🇺🇸");
});

test("game engine lifecycle: auto-start, duplicate handling, pause/resume, hint, and completion", () => {
  const engine = createGameEngine({
    countries: COUNTRIES,
    region: "All",
    mode: "classic",
    order: "alpha",
    customCodes: ["id", "jp", "us"],
  });

  assert.equal(engine.getState().status, "idle");
  assert.equal(engine.getState().total, 3);

  // Typing directly from idle starts the game
  const r1 = engine.submitInput("Indonesia");
  assert.equal(r1.status, "matched");
  assert.equal(r1.code, "id");
  assert.equal(r1.state.status, "playing");
  assert.equal(r1.state.score, 1);

  // Duplicate guess does not increment score
  const dup = engine.submitInput("indonesia");
  assert.equal(dup.status, "already_solved");
  assert.equal(dup.state.score, 1);

  // Pause & resume prevent ticking and matching
  engine.pause();
  assert.equal(engine.getState().status, "paused");
  assert.equal(engine.tick().changed, false);
  assert.equal(engine.submitInput("Japan").status, "ignored");

  engine.resume();
  assert.equal(engine.getState().status, "playing");
  assert.equal(engine.tick().changed, true);
  assert.equal(engine.getState().elapsedSeconds, 1);

  // Hint increments hintsUsed per level (capped at level 2) and gives metadata
  const hint1 = engine.getHint("jp");
  assert.equal(hint1.code, "jp");
  assert.equal(hint1.level, 1);
  assert.equal(hint1.region, "Asia");
  assert.equal(hint1.firstLetter, "J");
  assert.equal(hint1.length, 5);
  assert.equal(engine.getState().hintsUsed, 1);

  const hint2 = engine.getHint("jp");
  assert.equal(hint2.level, 2);
  assert.equal(engine.getState().hintsUsed, 2);

  const hint3 = engine.getHint("jp");
  assert.equal(hint3.level, 2);
  assert.equal(engine.getState().hintsUsed, 2);

  // Solve remaining two
  assert.equal(engine.submitInput("Jepang").status, "matched");
  const final = engine.submitInput("USA");
  assert.equal(final.status, "matched");
  assert.equal(final.completed, true);
  assert.equal(final.state.status, "finished");
  assert.equal(final.state.endReason, "completed");
  assert.deepEqual(engine.getMissedCodes(), []);
});

test("game engine handles timeout, giveUp, and Retry Missed subset", () => {
  const timeoutEngine = createGameEngine({
    countries: COUNTRIES,
    region: "Oceania",
    mode: "classic",
  });
  timeoutEngine.start();

  const duration = REGION_DURATIONS.Oceania;
  for (let i = 0; i < duration; i += 1) {
    timeoutEngine.tick();
  }
  assert.equal(timeoutEngine.getState().status, "finished");
  assert.equal(timeoutEngine.getState().endReason, "timeout");
  assert.equal(timeoutEngine.getMissedCodes().length, 14);

  const giveUpEngine = createGameEngine({
    countries: COUNTRIES,
    region: "South America",
    mode: "practice",
  });
  giveUpEngine.submitInput("Brasil");
  giveUpEngine.submitInput("Argentina");
  giveUpEngine.giveUp();

  assert.equal(giveUpEngine.getState().status, "finished");
  assert.equal(giveUpEngine.getState().endReason, "gave_up");
  const missed = giveUpEngine.getMissedCodes();
  assert.equal(missed.length, 10);

  const retryEngine = createGameEngine({
    countries: COUNTRIES,
    region: "South America",
    mode: "classic",
    customCodes: missed,
  });
  assert.equal(retryEngine.getState().isCustomSubset, true);
  assert.equal(retryEngine.getState().total, 10);
});
