import test from "node:test";
import assert from "node:assert/strict";
import { COUNTRIES } from "../js/countries.js";
import { createMapGameEngine } from "../js/map-game.js";
import { REGION_DURATIONS } from "../js/game.js";

test("map game lifecycle: idle, start, correct guess, wrong guesses, reveal, and completion", () => {
  const engine = createMapGameEngine({
    countries: COUNTRIES,
    region: "All",
    mode: "classic",
    order: "alpha",
    customCodes: ["br", "id", "jp"],
  });

  // Alpha order: Brazil (br), Indonesia (id), Japan (jp)
  assert.equal(engine.getState().status, "idle");
  assert.equal(engine.getTarget().code, "br");
  assert.equal(engine.guess("br").status, "ignored");

  engine.start();
  assert.equal(engine.getState().status, "playing");

  // Correct first try on Brazil
  const r1 = engine.guess("br");
  assert.equal(r1.status, "correct");
  assert.equal(r1.attempts, 1);
  assert.equal(r1.finished, false);
  assert.equal(engine.getState().firstTryCount, 1);
  assert.equal(engine.getTarget().code, "id");

  // Wrong attempts on Indonesia -> revealed on 3rd wrong
  const w1 = engine.guess("br"); // already resolved counts as wrong
  assert.equal(w1.status, "wrong");
  assert.equal(w1.guessed.code, "br");
  assert.equal(w1.attemptsLeft, 2);

  const w2 = engine.guess("jp");
  assert.equal(w2.status, "wrong");
  assert.equal(w2.attemptsLeft, 1);

  const w3 = engine.guess("us");
  assert.equal(w3.status, "revealed");
  assert.equal(w3.target.code, "id");
  assert.equal(w3.guessed.code, "us");
  assert.equal(w3.finished, false);
  assert.deepEqual(engine.getMissedCodes(), ["id"]);
  assert.equal(engine.getTarget().code, "jp");

  // Complete with Japan
  const r3 = engine.guess("jp");
  assert.equal(r3.status, "correct");
  assert.equal(r3.finished, true);
  assert.equal(engine.getState().status, "finished");
  assert.equal(engine.getState().endReason, "completed");

  const summary = engine.getSummary();
  assert.equal(summary.gameType, "map");
  assert.equal(summary.score, 2);
  assert.equal(summary.total, 3);
  assert.equal(summary.firstTryCount, 2);
  assert.deepEqual(summary.missedCodes, ["id"]);
});

test("map game skip, hint levels 1->2 cap, and pause/resume", () => {
  const engine = createMapGameEngine({
    countries: COUNTRIES,
    region: "All",
    mode: "practice",
    order: "alpha",
    customCodes: ["ar", "br"],
  });
  engine.start();

  // First target: Argentina (ar)
  assert.equal(engine.getTarget().code, "ar");
  const h1 = engine.getHint();
  assert.deepEqual(h1, { level: 1, code: "ar" });
  assert.equal(engine.getState().hintsUsed, 1);

  const h2 = engine.getHint();
  assert.deepEqual(h2, { level: 2, code: "ar", region: "South America" });
  assert.equal(engine.getState().hintsUsed, 2);

  const h3 = engine.getHint();
  assert.equal(h3.level, 2);
  assert.equal(engine.getState().hintsUsed, 2);

  // Skip rotates queue and resets hint & attempts
  const skipRes = engine.skip();
  assert.equal(skipRes.skipped, true);
  assert.equal(engine.getTarget().code, "br");
  assert.equal(engine.getState().currentHintLevel, 0);
  assert.equal(engine.getState().attemptsUsed, 0);

  // Pause ignores guesses and tick
  engine.pause();
  assert.equal(engine.guess("br").status, "ignored");
  assert.equal(engine.tick().changed, false);

  engine.resume();
  assert.equal(engine.tick().changed, true);
  assert.equal(engine.guess("br").status, "correct");

  // Skipping with 1 item left is a no-op
  assert.equal(engine.skip().skipped, false);
});

test("map game timeout on Oceania and giveUp marks remaining missed", () => {
  const tEngine = createMapGameEngine({
    countries: COUNTRIES,
    region: "Oceania",
    mode: "classic",
  });
  tEngine.start();
  for (let i = 0; i < REGION_DURATIONS.Oceania; i += 1) {
    tEngine.tick();
  }
  assert.equal(tEngine.getState().status, "finished");
  assert.equal(tEngine.getState().endReason, "timeout");
  assert.equal(tEngine.getMissedCodes().length, 14);

  const gEngine = createMapGameEngine({
    countries: COUNTRIES,
    region: "South America",
    mode: "practice",
    order: "alpha",
  });
  gEngine.start();
  const first = gEngine.getTarget().code;
  gEngine.guess(first);
  gEngine.giveUp();
  assert.equal(gEngine.getState().status, "finished");
  assert.equal(gEngine.getState().endReason, "gave_up");
  assert.equal(gEngine.getMissedCodes().length, 11);
});
