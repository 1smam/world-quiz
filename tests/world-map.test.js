import test from "node:test";
import assert from "node:assert/strict";
import { COUNTRIES } from "../js/countries.js";
import { WORLD_MAP } from "../data/world-map.js";

test("WORLD_MAP includes all 197 countries with valid paths, centroids, and bboxes", () => {
  assert.ok(WORLD_MAP.width > 0);
  assert.ok(WORLD_MAP.height > 0);
  assert.ok(Array.isArray(WORLD_MAP.otherLand));

  for (const country of COUNTRIES) {
    const geom = WORLD_MAP.countries[country.code];
    assert.ok(geom, `Missing WORLD_MAP entry for ${country.code} (${country.name})`);
    assert.ok(typeof geom.d === "string" && geom.d.length > 0, `Empty path for ${country.code}`);
    assert.ok(Number.isFinite(geom.cx) && Number.isFinite(geom.cy), `Non-finite centroid for ${country.code}`);
    assert.ok(
      geom.cx >= 0 && geom.cx <= WORLD_MAP.width && geom.cy >= 0 && geom.cy <= WORLD_MAP.height,
      `Out-of-bounds centroid for ${country.code}: (${geom.cx}, ${geom.cy})`
    );
    assert.ok(Array.isArray(geom.bbox) && geom.bbox.length === 4, `Invalid bbox for ${country.code}`);
    const [x0, y0, x1, y1] = geom.bbox;
    assert.ok(x1 >= x0 && y1 >= y0, `Inverted bbox for ${country.code}: ${geom.bbox}`);
  }
});

test("WORLD_MAP flags microstates as small and major countries as normal", () => {
  for (const code of ["va", "mc", "sm", "nr", "tv", "mv"]) {
    assert.equal(WORLD_MAP.countries[code].small, true, `Expected ${code} to be small`);
  }
  for (const code of ["ru", "br", "ca"]) {
    assert.ok(!WORLD_MAP.countries[code].small, `Expected ${code} not to be small`);
  }
});
