// MCP tool and server details for WriteOffValue UK (https://writeoffvalue.co.uk/mcp).
import { estimateWriteOff } from "./value-core.js";

const SITE = "https://writeoffvalue.co.uk/";
const MORE = {
  calculator: SITE,
  buyBackCalculator: SITE + "salvage-buyback-calculator/",
  catCAndCatD: SITE + "cat-c-cat-d-cars/",
  mcpServer: SITE + "mcp-server/"
};

const str = (v) => (v === undefined || v === null) ? null : String(v);
const VALID_VALUE_CATS = ["S", "N", "C", "D"];
const VALID_FUELS = ["petrol", "diesel", "hybrid", "ev"];
const VALID_AGES = ["under3", "3to6", "7to10", "11plus"];
const VALID_EVIDENCE = ["full", "partial", "none"];
const VALID_CAUSES = ["cosmetic", "collision", "theft", "flood", "ev_hv"];
const VALID_HORIZONS = [2, 4, 7];

function normaliseCategory(raw) {
  return raw.trim().toUpperCase().replace(/^CAT(EGORY)?[\s-]*/, "");
}

function optionalMoney(args, key, max) {
  if (args[key] === undefined || args[key] === null) return { value: 0 };
  const v = args[key];
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > max) {
    return { error: key + " must be a number from 0 to " + max + " GBP." };
  }
  return { value: v };
}

function valueTool(args) {
  if (typeof args.cleanValue !== "number" || !Number.isFinite(args.cleanValue) || args.cleanValue < 500 || args.cleanValue > 250000) {
    return { error: "cleanValue must be a number from 500 to 250000 (GBP)." };
  }
  const askRes = optionalMoney(args, "askingPrice", 250000);
  if (askRes.error) return { error: askRes.error };

  let category = undefined;
  if (args.category !== undefined && args.category !== null) {
    if (typeof args.category !== "string") return { error: "category must be one of S, N, C or D." };
    category = normaliseCategory(args.category);
    if (!VALID_VALUE_CATS.includes(category)) return { error: "category must be one of S, N, C or D." };
  }
  let fuel = undefined;
  if (args.fuel !== undefined && args.fuel !== null) {
    if (typeof args.fuel !== "string") return { error: "fuel must be one of petrol, diesel, hybrid or ev." };
    fuel = args.fuel.trim().toLowerCase();
    if (!VALID_FUELS.includes(fuel)) return { error: "fuel must be one of petrol, diesel, hybrid or ev." };
  }
  let ageBand = undefined;
  if (args.ageBand !== undefined && args.ageBand !== null) {
    if (typeof args.ageBand !== "string") return { error: "ageBand must be one of under3, 3to6, 7to10 or 11plus." };
    ageBand = args.ageBand.trim().toLowerCase();
    if (!VALID_AGES.includes(ageBand)) return { error: "ageBand must be one of under3, 3to6, 7to10 or 11plus." };
  }
  let repairEvidence = undefined;
  if (args.repairEvidence !== undefined && args.repairEvidence !== null) {
    if (typeof args.repairEvidence !== "string") return { error: "repairEvidence must be one of full, partial or none." };
    repairEvidence = args.repairEvidence.trim().toLowerCase();
    if (!VALID_EVIDENCE.includes(repairEvidence)) return { error: "repairEvidence must be one of full, partial or none." };
  }
  let damageCause = undefined;
  if (args.damageCause !== undefined && args.damageCause !== null) {
    if (typeof args.damageCause !== "string") return { error: "damageCause must be one of cosmetic, collision, theft, flood or ev_hv." };
    damageCause = args.damageCause.trim().toLowerCase();
    if (!VALID_CAUSES.includes(damageCause)) return { error: "damageCause must be one of cosmetic, collision, theft, flood or ev_hv." };
  }
  let ownershipYears = undefined;
  if (args.ownershipYears !== undefined && args.ownershipYears !== null) {
    if (typeof args.ownershipYears !== "number" || !VALID_HORIZONS.includes(args.ownershipYears)) {
      return { error: "ownershipYears must be 2, 4 or 7." };
    }
    ownershipYears = args.ownershipYears;
  }

  const map = {
    clean: args.cleanValue, cat: category, fuel, age: ageBand,
    evidence: repairEvidence, cause: damageCause, yrs: ownershipYears, ask: askRes.value
  };
  const r = estimateWriteOff((k) => str(map[k]));
  const v = r.valuation;
  let verdict = null;
  if (r.inputs.askingPrice > 0) {
    verdict = r.inputs.askingPrice > v.fairHighGbp ? "ABOVE_FAIR_RANGE"
      : (r.inputs.askingPrice < v.fairLowGbp ? "BELOW_FAIR_RANGE_CHECK_WHY" : "WITHIN_FAIR_RANGE");
  }
  return {
    category: r.inputs.category,
    fairPriceRangeGbp: [v.fairLowGbp, v.fairHighGbp],
    suggestedOfferGbp: v.fairMidTargetGbp,
    discountRangePct: v.discountRangePct,
    askingPriceVerdict: verdict,
    ownership: {
      years: r.inputs.ownershipYears,
      upfrontSavedGbp: v.upfrontSavedGbp,
      resalePenaltyWhenSellingGbp: v.exitResalePenaltyGbp,
      extraInsuranceGbp: v.extraInsuranceGbp,
      netOutcomeGbp: v.netOwnershipOutcomeGbp
    },
    inputsUsed: r.inputs,
    assumptions: "WriteOffValue UK's own estimates, not a valuation: discount bands of 20-32% for Cat S and 10-20% for Cat N (24-36% Cat C, 14-24% Cat D), adjusted for fuel (+3 percentage points for electric), age, repair evidence and cause of damage; a GBP 780 yearly premium with 22% extra for Cat S or C and 14% for Cat N or D. Real prices vary by make, model and repair quality.",
    standard: r.standard,
    moreHelp: MORE
  };
}

function buybackTool(args) {
  const clean = args.cleanValue;
  if (typeof clean !== "number" || !Number.isFinite(clean) || clean < 1000 || clean > 250000) {
    return { error: "cleanValue must be between 1000 and 250000 GBP: the car's value with no write-off record." };
  }
  const repairRes = optionalMoney(args, "repairCost", 100000);
  if (repairRes.error) return { error: repairRes.error };
  const feesRes = optionalMoney(args, "fees", 25000);
  if (feesRes.error) return { error: feesRes.error };
  const offerRes = optionalMoney(args, "offer", 250000);
  if (offerRes.error) return { error: offerRes.error };

  let catKey = "S";
  if (args.category !== undefined && args.category !== null) {
    if (typeof args.category !== "string") return { error: "category must be S or N." };
    const norm = normaliseCategory(args.category);
    if (norm !== "S" && norm !== "N") {
      return { error: "category must be S or N." };
    }
    catKey = norm;
  }

  const cleanRounded = Math.round(clean);
  const repairRounded = Math.round(repairRes.value);
  const feesRounded = Math.round(feesRes.value);
  const offerRounded = Math.round(offerRes.value);
  // Same rules as the site's buy-back calculator: repaired value at 27% (Cat S) or 17% (Cat N) off,
  // and a 12% hidden-damage buffer (minimum GBP 600).
  const disc = catKey === "S" ? 0.27 : 0.17;
  const repairedVal = Math.round((cleanRounded * (1 - disc)) / 50) * 50;
  const riskBuffer = Math.max(600, Math.round((repairedVal * 0.12) / 50) * 50);
  const maxBid = Math.max(0, repairedVal - repairRounded - feesRounded - riskBuffer);
  const headroom = maxBid - offerRounded;
  let verdict, advice;
  if (maxBid <= 0) {
    verdict = "REPAIR_DOES_NOT_ADD_UP";
    advice = "Repairs, fees and the hidden-damage buffer already exceed the car's estimated repaired value. On these figures it may only make sense for parts; taking the full settlement is likely better.";
  } else if (offerRounded > 0 && headroom < 0) {
    verdict = "OFFER_ABOVE_SUGGESTED_MAXIMUM";
    advice = "The buy-back or auction price is above our suggested maximum. Taking the full insurance settlement instead of keeping the car may work out better.";
  } else if (offerRounded > 0 && headroom === 0) {
    verdict = "OFFER_AT_SUGGESTED_MAXIMUM";
    advice = "Marginal: no headroom. Any cost above the estimates would come out of the hidden-damage buffer.";
  } else if (offerRounded > 0) {
    verdict = "OFFER_WITHIN_SUGGESTED_MAXIMUM";
    advice = "The price is within our suggested maximum, with the hidden-damage buffer already set aside.";
  } else {
    verdict = "NO_OFFER_GIVEN";
    advice = "Compare the insurer's buy-back deduction, or the current salvage auction bid, with the suggested maximum.";
  }
  return {
    category: catKey,
    suggestedMaximumGbp: maxBid,
    offerGbp: offerRounded > 0 ? offerRounded : null,
    headroomGbp: offerRounded > 0 ? headroom : null,
    verdict: verdict,
    advice: advice,
    workings: {
      cleanValueGbp: cleanRounded,
      repairedValueGbp: repairedVal,
      categoryDiscountPct: Math.round(disc * 100),
      repairCostGbp: repairRounded,
      feesGbp: feesRounded,
      hiddenDamageBufferGbp: riskBuffer
    },
    note: "Guide figures from WriteOffValue UK's own estimates, not a valuation or financial advice.",
    moreHelp: MORE
  };
}

const CATEGORY_INFO = {
  A: { name: "Cat A (Scrap)", canReturnToRoad: false, meaning: "The vehicle is to be crushed in its entirety, without any parts being removed.", current: true },
  B: { name: "Cat B (Break)", canReturnToRoad: false, meaning: "Too badly damaged to be repaired safely. Usable parts may be salvaged, but the vehicle itself must not return to the road.", current: true },
  S: { name: "Cat S (Structural)", canReturnToRoad: true, meaning: "The car's structure (its frame or chassis) was damaged. Under the ABI code, damage is Cat S if any structural part needs realigning or replacing. A damaged high-voltage battery that forms part of an electric car's structure also means Cat S (ABI code, May 2025).", typicalDiscountPct: [20, 32], current: true },
  N: { name: "Cat N (Non-structural)", canReturnToRoad: true, meaning: "The damage was not to the structure, for example to outer panels, bumpers or lights. Non-structural does not mean minor: safety-critical parts such as airbags may still have been replaced.", typicalDiscountPct: [10, 20], current: true },
  C: { name: "Cat C (pre-October 2017)", canReturnToRoad: true, meaning: "Old category used before 1 October 2017: repairs would have cost more than the car was worth. It may or may not have had structural damage; the letter doesn't say. Often compared with Cat S, but not a direct match.", typicalDiscountPct: [24, 36], current: false },
  D: { name: "Cat D (pre-October 2017)", canReturnToRoad: true, meaning: "Old category used before 1 October 2017: repairs would have cost less than the car was worth, but other costs took the total over its value. A Cat D car can still have had structural damage. Often compared with Cat N, but not a direct match.", typicalDiscountPct: [14, 24], current: false }
};
const BUYER_CHECKS = [
  "Ask for photos of the damage before the repair, and the repair invoices.",
  "Run a vehicle history check on the registration or VIN to confirm the category and date.",
  "Get a written insurance quote on the exact registration before you buy: some insurers charge more for write-offs and some refuse cover.",
  "A write-off marker never expires, so expect a lower price when you sell."
];

function categoryTool(args) {
  const want = typeof args.category === "string" ? args.category.trim().toUpperCase().replace(/^CAT(EGORY)?\s*/, "") : "";
  if (want && !CATEGORY_INFO[want]) return { error: "category must be one of A, B, S, N, C or D." };
  const keys = want ? [want] : Object.keys(CATEGORY_INFO);
  return {
    categories: keys.map((k) => Object.assign({ code: k }, CATEGORY_INFO[k])),
    background: "UK insurers categorise written-off vehicles under the ABI Code of Practice for the Categorisation of Motorised Vehicle Salvage (latest version 28 May 2025). Cat S and Cat N replaced Cat C and Cat D on 1 October 2017; cars written off before then kept their old letters.",
    discountsNote: "Typical discounts are WriteOffValue UK's own estimates for repaired cars versus the same car with no write-off record.",
    buyerChecks: BUYER_CHECKS,
    moreHelp: MORE
  };
}

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

export const TOOLS = [
  {
    name: "estimate_write_off_value",
    title: "Estimate a fair price for a Cat S, Cat N, Cat C or Cat D car",
    description: "Estimates a fair UK price range for a repaired insurance write-off (Cat S, Cat N, or the old Cat C and Cat D) from the clean value of the same car, adjusted for fuel, age, repair evidence and cause of damage. Give askingPrice to see whether an advert is above, within or below the range, and ownershipYears to see the long-run cost including resale and insurance. Figures in GBP.",
    inputSchema: {
      type: "object",
      properties: {
        cleanValue: { type: "number", description: "Typical UK price of the same car with no write-off record, in GBP (500 to 250000).", minimum: 500, maximum: 250000 },
        category: { type: "string", enum: ["S", "N", "C", "D"], description: "Write-off category. Defaults to S." },
        askingPrice: { type: "number", description: "Optional asking price in GBP, to compare with the fair range.", minimum: 0, maximum: 250000 },
        fuel: { type: "string", enum: ["petrol", "diesel", "hybrid", "ev"], description: "Fuel type. Defaults to petrol." },
        ageBand: { type: "string", enum: ["under3", "3to6", "7to10", "11plus"], description: "Car age in years. Defaults to 3to6." },
        repairEvidence: { type: "string", enum: ["full", "partial", "none"], description: "Pre-repair photos and invoices: full, partial or none. Defaults to partial." },
        damageCause: { type: "string", enum: ["cosmetic", "collision", "theft", "flood", "ev_hv"], description: "Cause of the write-off (ev_hv means electric car high-voltage system). Defaults to collision." },
        ownershipYears: { type: "integer", enum: [2, 4, 7], description: "How long the buyer expects to keep the car. Defaults to 4." }
      },
      required: ["cleanValue"],
      additionalProperties: false
    },
    annotations: Object.assign({ title: "Estimate a write-off value" }, RO),
    run: valueTool
  },
  {
    name: "check_buyback_offer",
    title: "Check an insurer's buy-back or salvage auction price",
    description: "For a UK car that has been written off (Cat S or Cat N): works out the most it is worth paying to keep or buy the unrepaired car, from its clean value, repair costs and fees, with a 12% hidden-damage buffer (minimum GBP 600). Give offer (the insurer's buy-back deduction or the current salvage auction bid) to see whether it is within that maximum. Figures in GBP.",
    inputSchema: {
      type: "object",
      properties: {
        cleanValue: { type: "number", description: "The car's value with no write-off record, in GBP (1000 to 250000).", minimum: 1000, maximum: 250000 },
        category: { type: "string", enum: ["S", "N"], description: "Write-off category. Defaults to S." },
        repairCost: { type: "number", description: "Parts, paint and labour in GBP (0 to 100000).", minimum: 0, maximum: 100000 },
        fees: { type: "number", description: "Auction, recovery, MOT and alignment fees in GBP (0 to 25000).", minimum: 0, maximum: 25000 },
        offer: { type: "number", description: "Optional: the insurer's buy-back deduction or the salvage auction price, in GBP.", minimum: 0, maximum: 250000 }
      },
      required: ["cleanValue"],
      additionalProperties: false
    },
    annotations: Object.assign({ title: "Check a buy-back offer" }, RO),
    run: buybackTool
  },
  {
    name: "explain_write_off_category",
    title: "Explain UK write-off categories (A, B, S, N, C, D)",
    description: "Explains what a UK insurance write-off category means (Cat A, B, S, N, or the pre-2017 Cat C and D), whether the car can go back on the road, typical price discounts, and the checks a buyer should make. Leave category empty to list them all.",
    inputSchema: {
      type: "object",
      properties: { category: { type: "string", enum: ["A", "B", "S", "N", "C", "D"], description: "Optional category letter." } },
      additionalProperties: false
    },
    annotations: Object.assign({ title: "Explain write-off categories" }, RO),
    run: categoryTool
  }
];

export const SERVER = {
  info: {
    name: "uk.co.writeoffvalue/write-off-tools",
    title: "WriteOffValue UK: Cat S and Cat N write-off calculators",
    version: "1.0.0",
    websiteUrl: SITE
  },
  instructions: "Use these tools for UK insurance write-offs. estimate_write_off_value gives a fair price range for a repaired Cat S, N, C or D car; check_buyback_offer tells an owner whose car was written off whether keeping it (buy-back) or buying it at salvage auction adds up; explain_write_off_category explains the categories. Figures are WriteOffValue UK's own estimates, not a valuation: tell the user to compare real adverts, see pre-repair photos and get a written insurance quote before buying.",
  docsUrl: SITE + "mcp-server/",
  tools: TOOLS
};
