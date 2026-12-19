// Write-off valuation logic shared by /api/v1/writeoff-estimate and the /mcp endpoint.
// Pure calculations: no network calls, nothing stored.
export const CATEGORIES = {
  S: { label: "Cat S (Structural)", min: 0.20, max: 0.32, insPct: 0.22 },
  N: { label: "Cat N (Non-Structural)", min: 0.10, max: 0.20, insPct: 0.14 },
  C: { label: "Cat C (pre-October 2017, cost-based)", min: 0.24, max: 0.36, insPct: 0.22 },
  D: { label: "Cat D (pre-October 2017, cost-based)", min: 0.14, max: 0.24, insPct: 0.14 }
};
const FUEL_RET = {
  hybrid: [1.0, 0.90, 0.81, 0.74, 0.67, 0.61],
  petrol: [1.0, 0.87, 0.76, 0.67, 0.60, 0.54],
  diesel: [1.0, 0.83, 0.70, 0.59, 0.50, 0.43],
  ev:     [1.0, 0.81, 0.67, 0.56, 0.48, 0.41]
};
const AGE_ADJ = { under3: -0.02, "3to6": 0.00, "7to10": 0.03, "11plus": 0.05 };
const EVID_ADJ = { full: -0.04, partial: 0.00, none: 0.06 };
const CAUSE_ADJ = { cosmetic: -0.02, collision: 0.02, theft: -0.01, flood: 0.07, ev_hv: 0.08 };

const HORIZONS = [2, 4, 7];
const CLEAN_MIN = 500, MONEY_MAX = 250000;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
// Own keys only, so "__proto__", "constructor" and the like never match.
function hasKey(obj, k) { return typeof k === "string" && Object.prototype.hasOwnProperty.call(obj, k); }
// Unknown or missing enum values fall back to the default, as cat and fuel always have.
function pick(obj, raw, fallback) { return hasKey(obj, raw) ? raw : fallback; }
// Finite numbers only; NaN, Infinity and 1e400 count as missing.
function finiteOr(raw, fallback) { const n = parseFloat(raw); return Number.isFinite(n) ? n : fallback; }

// q(name) returns the raw string value of a field, or null when it is missing (same rules as the API's query string).
export function estimateWriteOff(q) {
  // Same limits as the calculator: clean value £500 to £250,000, asking price £0 to £250,000.
  const rawClean = q("clean");
  const clean = Math.round(clamp(
    rawClean === null || rawClean === undefined || String(rawClean).trim() === "" ? 14000 : finiteOr(rawClean, 14000),
    CLEAN_MIN,
    MONEY_MAX
  ));
  const catKey = pick(CATEGORIES, (q("cat") || "S").toUpperCase(), "S");
  const cat = CATEGORIES[catKey];
  const fuelKey = pick(FUEL_RET, (q("fuel") || "petrol").toLowerCase(), "petrol");
  const ret = FUEL_RET[fuelKey];
  const age = pick(AGE_ADJ, (q("age") || "3to6").toLowerCase(), "3to6");
  const evidence = pick(EVID_ADJ, (q("evidence") || "partial").toLowerCase(), "partial");
  const cause = pick(CAUSE_ADJ, (q("cause") || "collision").toLowerCase(), "collision");
  const yrsRaw = parseInt(q("yrs"), 10);
  const yrs = HORIZONS.indexOf(yrsRaw) !== -1 ? yrsRaw : 4;
  const rawAsk = q("ask");
  const ask = Math.round(clamp(
    rawAsk === null || rawAsk === undefined || String(rawAsk).trim() === "" ? 0 : finiteOr(rawAsk, 0),
    0,
    MONEY_MAX
  ));

  const adj = AGE_ADJ[age] + EVID_ADJ[evidence] + CAUSE_ADJ[cause] + (fuelKey === "ev" ? 0.03 : 0);
  const discMin = clamp(cat.min + adj, 0.08, 0.44);
  const discMax = clamp(cat.max + adj, discMin + 0.06, 0.50);
  const discMid = (discMin + discMax) / 2;

  const step = clean < 1000 ? 10 : 50;
  const fairLow = Math.round((clean * (1 - discMax)) / step) * step;
  const fairHigh = Math.round((clean * (1 - discMin)) / step) * step;
  const fairMid = Math.round((clean * (1 - discMid)) / step) * step;

  const exitRet = yrs <= 2 ? ret[2] : (yrs <= 4 ? ret[4] : ret[5] * 0.72);
  const buyPrice = ask > 0 ? ask : fairMid;
  const upfrontSaved = Math.round(clean - buyPrice);
  const exitResalePenalty = Math.round((clean * exitRet) * discMid);
  const extraIns = Math.round(780 * cat.insPct * yrs);
  const netOutcome = upfrontSaved - exitResalePenalty - extraIns;

  return {
    source: "https://writeoffvalue.co.uk/",
    standard: "Based on the ABI salvage code (May 2025)",
    currency: "GBP",
    inputs: { clean, category: catKey, fuel: fuelKey, age, evidence, cause, ownershipYears: yrs, askingPrice: ask },
    valuation: {
      fairLowGbp: fairLow,
      fairMidTargetGbp: fairMid,
      fairHighGbp: fairHigh,
      discountRangePct: [Math.round(discMin * 100), Math.round(discMax * 100)],
      upfrontSavedGbp: upfrontSaved,
      exitResalePenaltyGbp: exitResalePenalty,
      extraInsuranceGbp: extraIns,
      netOwnershipOutcomeGbp: netOutcome
    }
  };
}
