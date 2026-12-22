import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { geoNaturalEarth1, geoPath, geoArea } from "d3-geo";
import topojsonClient from "topojson-client";
import { COUNTRIES } from "../js/countries.js";

const { feature, merge } = topojsonClient;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const topologyPath = path.join(rootDir, "node_modules/world-atlas/countries-50m.json");
const outputPath = path.join(rootDir, "data/world-map.js");

// Complete ISO 3166-1 numeric -> alpha-2 mapping for the 196 numeric entries in COUNTRIES.
// Kosovo ("xk") has no numeric id in world-atlas and is matched by name.
const NUMERIC_TO_ALPHA2 = {
  "004": "af", "008": "al", "012": "dz", "020": "ad", "024": "ao",
  "028": "ag", "031": "az", "032": "ar", "036": "au", "040": "at",
  "044": "bs", "048": "bh", "050": "bd", "051": "am", "052": "bb",
  "056": "be", "064": "bt", "068": "bo", "070": "ba", "072": "bw",
  "076": "br", "084": "bz", "090": "sb", "096": "bn", "100": "bg",
  "104": "mm", "108": "bi", "112": "by", "116": "kh", "120": "cm",
  "124": "ca", "132": "cv", "140": "cf", "144": "lk", "148": "td",
  "152": "cl", "156": "cn", "158": "tw", "170": "co", "174": "km",
  "178": "cg", "180": "cd", "188": "cr", "191": "hr", "192": "cu",
  "196": "cy", "203": "cz", "204": "bj", "208": "dk", "212": "dm",
  "214": "do", "218": "ec", "222": "sv", "226": "gq", "231": "et",
  "232": "er", "233": "ee", "242": "fj", "246": "fi", "250": "fr",
  "262": "dj", "266": "ga", "268": "ge", "270": "gm", "275": "ps",
  "276": "de", "288": "gh", "296": "ki", "300": "gr", "308": "gd",
  "320": "gt", "324": "gn", "328": "gy", "332": "ht", "336": "va",
  "340": "hn", "348": "hu", "352": "is", "356": "in", "360": "id",
  "364": "ir", "368": "iq", "372": "ie", "376": "il", "380": "it",
  "384": "ci", "388": "jm", "392": "jp", "398": "kz", "400": "jo",
  "404": "ke", "408": "kp", "410": "kr", "414": "kw", "417": "kg",
  "418": "la", "422": "lb", "426": "ls", "428": "lv", "430": "lr",
  "434": "ly", "438": "li", "440": "lt", "442": "lu", "450": "mg",
  "454": "mw", "458": "my", "462": "mv", "466": "ml", "470": "mt",
  "478": "mr", "480": "mu", "484": "mx", "492": "mc", "496": "mn",
  "498": "md", "499": "me", "504": "ma", "508": "mz", "512": "om",
  "516": "na", "520": "nr", "524": "np", "528": "nl", "548": "vu",
  "554": "nz", "558": "ni", "562": "ne", "566": "ng", "578": "no",
  "583": "fm", "584": "mh", "585": "pw", "586": "pk", "591": "pa",
  "598": "pg", "600": "py", "604": "pe", "608": "ph", "616": "pl",
  "620": "pt", "624": "gw", "626": "tl", "634": "qa", "642": "ro",
  "643": "ru", "646": "rw", "659": "kn", "662": "lc", "670": "vc",
  "674": "sm", "678": "st", "682": "sa", "686": "sn", "688": "rs",
  "690": "sc", "694": "sl", "702": "sg", "703": "sk", "704": "vn",
  "705": "si", "706": "so", "710": "za", "716": "zw", "724": "es",
  "728": "ss", "729": "sd", "740": "sr", "748": "sz", "752": "se",
  "756": "ch", "760": "sy", "762": "tj", "764": "th", "768": "tg",
  "776": "to", "780": "tt", "784": "ae", "788": "tn", "792": "tr",
  "795": "tm", "800": "ug", "804": "ua", "807": "mk", "818": "eg",
  "826": "gb", "834": "tz", "840": "us", "854": "bf", "858": "uy",
  "860": "uz", "862": "ve", "882": "ws", "887": "ye", "894": "zm",
};

const NAME_TO_ALPHA2 = {
  Kosovo: "xk",
};

const MERGE_INTO = {
  Somaliland: "so",
  "N. Cyprus": "cy",
};

const SKIP_TERRITORY_NAMES = new Set([
  "Ashmore and Cartier Is.",
]);

// Countries omitted from Natural Earth 50m due to tiny land area (projected using real coordinates)
const FALLBACK_POINTS = {
  tv: [179.194, -8.521], // Tuvalu (Funafuti atoll)
};

function round1(n) {
  return Math.round(n * 10) / 10;
}

function normSimple(str) {
  return (str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function getLargestPolygonFeature(geom) {
  if (!geom) return null;
  if (geom.type === "Polygon") {
    return { type: "Feature", properties: {}, geometry: geom };
  }
  if (geom.type === "MultiPolygon") {
    let best = null;
    let bestArea = -1;
    for (const coords of geom.coordinates) {
      const poly = { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: coords } };
      const a = geoArea(poly);
      if (a > bestArea) {
        bestArea = a;
        best = poly;
      }
    }
    return best;
  }
  return null;
}

const topology = JSON.parse(fs.readFileSync(topologyPath, "utf8"));
const rawGeoms = topology.objects.countries.geometries;

const countryGeomsByCode = new Map();
const otherGeoms = [];
const featureNamesByCode = new Map();

for (const g of rawGeoms) {
  const name = g.properties?.name || "";
  if (g.id === "010") continue; // Drop Antarctica

  if (SKIP_TERRITORY_NAMES.has(name)) {
    otherGeoms.push(g);
    continue;
  }

  let code = null;
  if (MERGE_INTO[name]) {
    code = MERGE_INTO[name];
  } else if (g.id && NUMERIC_TO_ALPHA2[g.id]) {
    code = NUMERIC_TO_ALPHA2[g.id];
  } else if (NAME_TO_ALPHA2[name]) {
    code = NAME_TO_ALPHA2[name];
  }

  if (code) {
    if (!countryGeomsByCode.has(code)) {
      countryGeomsByCode.set(code, []);
      featureNamesByCode.set(code, []);
    }
    countryGeomsByCode.get(code).push(g);
    featureNamesByCode.get(code).push(name);
  } else {
    otherGeoms.push(g);
  }
}

// Build merged features for projection fitting
const countryFeatures = new Map();
const allKeptFeatures = [];

for (const [code, geoms] of countryGeomsByCode.entries()) {
  const geom =
    geoms.length === 1
      ? feature(topology, geoms[0]).geometry
      : merge(topology, geoms);
  const feat = { type: "Feature", properties: { code }, geometry: geom };
  countryFeatures.set(code, feat);
  allKeptFeatures.push(feat);
}

const otherFeatures = otherGeoms.map((g) => feature(topology, g));
allKeptFeatures.push(...otherFeatures);

for (const [code, [lon, lat]] of Object.entries(FALLBACK_POINTS)) {
  if (!countryFeatures.has(code)) {
    allKeptFeatures.push({
      type: "Feature",
      properties: { code },
      geometry: { type: "Point", coordinates: [lon, lat] },
    });
  }
}

const allFC = { type: "FeatureCollection", features: allKeptFeatures };
const WIDTH = 1000;
const projection = geoNaturalEarth1().fitWidth(WIDTH, allFC);
const pathGen = geoPath(projection).digits(1);

const [, [, maxY]] = pathGen.bounds(allFC);
const HEIGHT = Math.ceil(maxY);

const countriesOut = {};
const ourNameByCode = new Map(COUNTRIES.map((c) => [c.code, c.name]));

const reviewRows = [];
for (const country of COUNTRIES) {
  const code = country.code;
  const feat = countryFeatures.get(code);
  if (!feat) {
    if (FALLBACK_POINTS[code]) {
      const [lon, lat] = FALLBACK_POINTS[code];
      const [px, py] = projection([lon, lat]);
      const cx = round1(px);
      const cy = round1(py);
      const r = 0.6;
      const d = `M${round1(cx - r)},${cy}a${r},${r} 0 1,0 ${round1(r * 2)},0a${r},${r} 0 1,0 -${round1(r * 2)},0Z`;
      countriesOut[code] = {
        d,
        cx,
        cy,
        bbox: [round1(cx - r), round1(cy - r), round1(cx + r), round1(cy + r)],
        small: true,
      };
      reviewRows.push(`${code.padEnd(3)} | ${country.name.padEnd(32)} | [fallback coord ${lon}, ${lat}]`);
      continue;
    }
    console.error(`MISSING geometry for ${code} (${country.name})`);
    process.exit(1);
  }

  const d = pathGen(feat);
  if (!d || d.length === 0) {
    console.error(`EMPTY path for ${code} (${country.name})`);
    process.exit(1);
  }

  const largest = getLargestPolygonFeature(feat.geometry);
  if (!largest) {
    console.error(`NO largest polygon for ${code} (${country.name})`);
    process.exit(1);
  }

  let [cx, cy] = pathGen.centroid(largest);
  let [[x0, y0], [x1, y1]] = pathGen.bounds(largest);

  // Fallback to full feature bounds if centroid/bounds on largest polygon degenerate
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) {
    [cx, cy] = pathGen.centroid(feat);
    [[x0, y0], [x1, y1]] = pathGen.bounds(feat);
  }

  if (!Number.isFinite(cx) || !Number.isFinite(cy)) {
    console.error(`INVALID centroid for ${code} (${country.name})`);
    process.exit(1);
  }

  const bw = x1 - x0;
  const bh = y1 - y0;
  const small = Math.max(bw, bh) < 4;

  countriesOut[code] = {
    d,
    cx: round1(cx),
    cy: round1(cy),
    bbox: [round1(x0), round1(y0), round1(x1), round1(y1)],
    ...(small ? { small: true } : {}),
  };

  const featLabel = featureNamesByCode.get(code).join(" + ");
  if (normSimple(country.name) !== normSimple(featLabel)) {
    reviewRows.push(`${code.padEnd(3)} | ${country.name.padEnd(32)} | ${featLabel}`);
  }
}

const otherLand = [];
for (const feat of otherFeatures) {
  const d = pathGen(feat);
  if (d && d.length > 0) otherLand.push(d);
}

// Verify all 197 codes exist
if (Object.keys(countriesOut).length !== COUNTRIES.length) {
  console.error(`Expected ${COUNTRIES.length} countries, got ${Object.keys(countriesOut).length}`);
  process.exit(1);
}

const worldMapObj = {
  width: WIDTH,
  height: HEIGHT,
  countries: countriesOut,
  otherLand,
};

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
const fileContent = `// Generated by scripts/build-map.mjs from world-atlas/countries-50m.json
// Projection: Natural Earth (fitWidth ${WIDTH})
export const WORLD_MAP = ${JSON.stringify(worldMapObj)};
`;
fs.writeFileSync(outputPath, fileContent, "utf8");

const sizeKB = (Buffer.byteLength(fileContent, "utf8") / 1024).toFixed(1);
const smallCodes = Object.entries(countriesOut).filter(([, v]) => v.small).map(([k]) => k);

console.log(`Built ${outputPath}`);
console.log(`Dimensions: ${WIDTH} x ${HEIGHT}`);
console.log(`Countries: ${Object.keys(countriesOut).length}, otherLand: ${otherLand.length}`);
console.log(`Small (marker) countries (${smallCodes.length}): ${smallCodes.join(", ")}`);
console.log(`File size: ${sizeKB} KB`);
if (reviewRows.length > 0) {
  console.log(`\nReview (normalized name differences, ${reviewRows.length}):`);
  for (const row of reviewRows) console.log("  " + row);
}
