export function normalizeAnswer(input) {
  if (typeof input !== "string") return "";
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[.']/g, "")
    .replace(/[\u2018\u2019`]/g, "")
    .replace(/[-_/]/g, " ")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function detectCollisions(countries) {
  const seen = new Map();
  const collisions = [];

  for (const country of countries) {
    const candidates = [country.name, ...(country.aliases || [])];
    const perCountry = new Set();

    for (const candidate of candidates) {
      const key = normalizeAnswer(candidate);
      if (!key || perCountry.has(key)) continue;
      perCountry.add(key);

      if (seen.has(key)) {
        collisions.push({
          key,
          existingCode: seen.get(key),
          conflictingCode: country.code,
          candidate,
        });
      } else {
        seen.set(key, country.code);
      }
    }
  }

  return collisions;
}

export function buildLookupIndex(countries) {
  const collisions = detectCollisions(countries);
  if (collisions.length > 0) {
    const first = collisions[0];
    throw new Error(
      `Alias collision detected for "${first.key}" between "${first.existingCode}" and "${first.conflictingCode}"`
    );
  }

  const index = new Map();
  for (const country of countries) {
    const candidates = [country.name, ...(country.aliases || [])];
    for (const candidate of candidates) {
      const key = normalizeAnswer(candidate);
      if (key) {
        index.set(key, country.code);
      }
    }
  }
  return index;
}

export function findMatch(input, activeCodesSet, solvedCodesSet, lookupIndex) {
  const key = normalizeAnswer(input);
  if (!key) return { status: "none" };

  const code = lookupIndex.get(key);
  if (!code || !activeCodesSet.has(code)) {
    return { status: "none" };
  }

  if (solvedCodesSet.has(code)) {
    return { status: "already_solved", code };
  }

  return { status: "matched", code };
}
