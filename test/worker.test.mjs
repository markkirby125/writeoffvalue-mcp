// Runs the worker in Node (18+) without a network: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";
import { estimateWriteOff } from "../src/value-core.js";

const rpc = (body, headers = {}) => worker.fetch(new Request("https://example.test/mcp", {
  method: "POST",
  headers: Object.assign({ "Content-Type": "application/json", "Accept": "application/json, text/event-stream" }, headers),
  body: typeof body === "string" ? body : JSON.stringify(body)
}));

const callTool = async (name, args = {}, id = 10) => {
  const res = await rpc({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });
  assert.equal(res.status, 200);
  return res.json();
};

test("initialize returns server info", async () => {
  const res = await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
  assert.equal(res.status, 200);
  const r = await res.json();
  assert.equal(r.result.serverInfo.name, "uk.co.writeoffvalue/write-off-tools");
  assert.equal(r.result.protocolVersion, "2025-06-18");
});

test("tools/list returns the tools and documents GBP 600 buy-back floor", async () => {
  const r = await (await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
  assert.deepEqual(r.result.tools.map((t) => t.name).sort(), ["check_buyback_offer", "estimate_write_off_value", "explain_write_off_category"]);
  const bb = r.result.tools.find((t) => t.name === "check_buyback_offer");
  assert.match(bb.description, /minimum GBP 600/);
});

test("example tool call succeeds", async () => {
  const r = await callTool("estimate_write_off_value", { cleanValue: 14000, category: "S", askingPrice: 11900 }, 3);
  assert.equal(r.result.isError, undefined);
  assert.ok(r.result.structuredContent);
  assert.equal(r.result.structuredContent.category, "S");
  assert.match(r.result.structuredContent.assumptions, /\+3 percentage points for electric/);
});

test("GET is 405, OPTIONS is 204, body cap is 413, bad protocol version is 400", async () => {
  const getRes = await worker.fetch(new Request("https://example.test/mcp"));
  assert.equal(getRes.status, 405);
  assert.equal(getRes.headers.get("allow"), "POST, OPTIONS");

  const optRes = await worker.fetch(new Request("https://example.test/mcp", { method: "OPTIONS" }));
  assert.equal(optRes.status, 204);

  const bigRes = await rpc("a".repeat(33000));
  assert.equal(bigRes.status, 413);

  const pvRes = await rpc({ jsonrpc: "2.0", id: 4, method: "ping" }, { "MCP-Protocol-Version": "1999-01-01" });
  assert.equal(pvRes.status, 400);
  const pvBody = await pvRes.json();
  assert.equal(pvBody.error.code, -32600);
});

test("JSON-RPC 2.0 notifications, client responses and malformed batches", async () => {
  for (const msg of [
    { jsonrpc: "2.0", method: "notifications/initialized" },
    { jsonrpc: "2.0", method: "initialize", params: { protocolVersion: "2025-06-18" } },
    { jsonrpc: "2.0", method: "tools/list" },
    { jsonrpc: "2.0", method: "ping" },
    { jsonrpc: "2.0", method: "tools/call", params: { name: "explain_write_off_category", arguments: {} } },
    { id: 9, result: {} },
    { id: 10, error: { code: -32000, message: "client error" } }
  ]) {
    const res = await rpc(msg);
    assert.equal(res.status, 202);
    assert.equal(await res.text(), "");
  }

  const batchRes = await rpc([
    { jsonrpc: "2.0", method: "notifications/initialized" },
    { foo: "bar" },
    { jsonrpc: "2.0", id: 7, method: "tools/list" },
    { jsonrpc: "2.0", id: 8, method: "ping", params: [] }
  ]);
  assert.equal(batchRes.status, 200);
  const batch = await batchRes.json();
  assert.equal(batch.length, 3);
  assert.equal(batch[0].id, null);
  assert.equal(batch[0].error.code, -32600);
  assert.equal(batch[1].id, 7);
  assert.equal(batch[1].result.tools.length, 3);
  assert.equal(batch[2].id, 8);
  assert.equal(batch[2].error.code, -32602);
});

test("estimateWriteOff clamps clean=0 to 500, defaults empty to 14000, and avoids £500 collapse", () => {
  const zero = estimateWriteOff((k) => ({ clean: "0", cat: "N" })[k] ?? null);
  assert.equal(zero.inputs.clean, 500);

  const omitted = estimateWriteOff((k) => ({ clean: "" })[k] ?? null);
  assert.equal(omitted.inputs.clean, 14000);

  const low = estimateWriteOff((k) => ({ clean: "500", cat: "N", age: "under3", evidence: "full", cause: "cosmetic" })[k] ?? null);
  assert.equal(low.valuation.fairLowGbp, 430);
  assert.equal(low.valuation.fairHighGbp, 460);
  assert.equal(low.valuation.fairMidTargetGbp, 450);
  assert.ok(low.valuation.fairLowGbp < low.valuation.fairHighGbp);

  const mid = estimateWriteOff((k) => ({ clean: "14000", cat: "S", fuel: "petrol" })[k] ?? null);
  assert.equal(mid.valuation.fairLowGbp % 50, 0);
  assert.equal(mid.valuation.fairHighGbp % 50, 0);
});

test("estimate_write_off_value validates bounds, enums, null askingPrice and EV +3pp", async () => {
  const petrol = await callTool("estimate_write_off_value", { cleanValue: 20000, category: "N", fuel: "petrol", askingPrice: null });
  const ev = await callTool("estimate_write_off_value", { cleanValue: 20000, category: "N", fuel: "ev" });
  assert.equal(petrol.result.isError, undefined);
  assert.equal(petrol.result.structuredContent.askingPriceVerdict, null);
  assert.equal(ev.result.structuredContent.discountRangePct[0], petrol.result.structuredContent.discountRangePct[0] + 3);
  assert.equal(ev.result.structuredContent.discountRangePct[1], petrol.result.structuredContent.discountRangePct[1] + 3);

  for (const badArgs of [
    { cleanValue: 100 },
    { cleanValue: 250001 },
    { cleanValue: 14000, askingPrice: -1 },
    { cleanValue: 14000, askingPrice: "5000" },
    { cleanValue: 14000, fuel: "nuclear" },
    { cleanValue: 14000, category: "X" },
    { cleanValue: 14000, category: "cat" },
    { cleanValue: 14000, category: "category" },
    { cleanValue: 14000, category: "" },
    { cleanValue: 14000, category: "   " },
    { cleanValue: 14000, ageBand: "old" },
    { cleanValue: 14000, repairEvidence: "maybe" },
    { cleanValue: 14000, damageCause: "meteor" },
    { cleanValue: 14000, ownershipYears: 5 }
  ]) {
    const r = await callTool("estimate_write_off_value", badArgs);
    assert.equal(r.result.isError, true, `expected error for ${JSON.stringify(badArgs)}`);
  }
});

test("check_buyback_offer normalises lowercase n, rejects invalid inputs, rounds sub-pound values, enforces GBP 600 floor", async () => {
  const frac = await callTool("estimate_write_off_value", { cleanValue: 14000.5, category: "CatS", askingPrice: 11900.4 });
  assert.equal(frac.result.isError, undefined);
  assert.equal(frac.result.structuredContent.category, "S");
  assert.equal(Number.isInteger(frac.result.structuredContent.inputsUsed.clean), true);
  assert.equal(Number.isInteger(frac.result.structuredContent.inputsUsed.askingPrice), true);
  for (const val of [
    frac.result.structuredContent.fairPriceRangeGbp[0],
    frac.result.structuredContent.fairPriceRangeGbp[1],
    frac.result.structuredContent.suggestedOfferGbp,
    frac.result.structuredContent.ownership.upfrontSavedGbp,
    frac.result.structuredContent.ownership.resalePenaltyWhenSellingGbp,
    frac.result.structuredContent.ownership.extraInsuranceGbp,
    frac.result.structuredContent.ownership.netOutcomeGbp
  ]) assert.equal(Number.isInteger(val), true);

  const catN = await callTool("check_buyback_offer", { cleanValue: 10000, category: "n", repairCost: 1000, fees: 200 });
  assert.equal(catN.result.isError, undefined);
  assert.equal(catN.result.structuredContent.category, "N");
  assert.equal(catN.result.structuredContent.workings.repairedValueGbp, 8300);

  const catS = await callTool("check_buyback_offer", { cleanValue: 10000, category: "cat s", repairCost: 1000 });
  assert.equal(catS.result.structuredContent.category, "S");
  assert.equal(catS.result.structuredContent.workings.repairedValueGbp, 7300);

  const catSAlias = await callTool("check_buyback_offer", { cleanValue: 10000, category: "CatS", repairCost: 100.5, fees: 0 });
  assert.equal(catSAlias.result.structuredContent.category, "S");
  const sw = catSAlias.result.structuredContent.workings;
  assert.equal(catSAlias.result.structuredContent.suggestedMaximumGbp, sw.repairedValueGbp - sw.repairCostGbp - sw.feesGbp - sw.hiddenDamageBufferGbp);
  assert.equal(Number.isInteger(sw.cleanValueGbp), true);
  assert.equal(Number.isInteger(sw.repairCostGbp), true);
  assert.equal(Number.isInteger(catSAlias.result.structuredContent.suggestedMaximumGbp), true);

  const subPound = await callTool("check_buyback_offer", { cleanValue: 10000, category: "S", repairCost: 6399.7, fees: 0 });
  assert.equal(subPound.result.structuredContent.suggestedMaximumGbp, 0);
  assert.equal(subPound.result.structuredContent.verdict, "REPAIR_DOES_NOT_ADD_UP");

  const floor = await callTool("check_buyback_offer", { cleanValue: 2000, category: "S" });
  assert.equal(floor.result.structuredContent.workings.hiddenDamageBufferGbp, 600);

  for (const badArgs of [
    { cleanValue: 500 },
    { cleanValue: 10000, category: "C" },
    { cleanValue: 10000, category: "X" },
    { cleanValue: 10000, category: "cat" },
    { cleanValue: 10000, category: "category" },
    { cleanValue: 10000, category: "" },
    { cleanValue: 10000, category: "   " },
    { cleanValue: 10000, category: 123 },
    { cleanValue: 10000, repairCost: false },
    { cleanValue: 10000, fees: "100" },
    { cleanValue: 10000, offer: -5 }
  ]) {
    const r = await callTool("check_buyback_offer", badArgs);
    assert.equal(r.result.isError, true, `expected error for ${JSON.stringify(badArgs)}`);
  }
});

test("explain_write_off_category handles empty, cat n and invalid Z", async () => {
  const all = await callTool("explain_write_off_category", {});
  assert.equal(all.result.structuredContent.categories.length, 6);

  const one = await callTool("explain_write_off_category", { category: "cat n" });
  assert.equal(one.result.structuredContent.categories[0].code, "N");

  const bad = await callTool("explain_write_off_category", { category: "Z" });
  assert.equal(bad.result.isError, true);

  for (const [raw, code] of [["CatS", "S"], ["catn", "N"], ["CATEGORYD", "D"]]) {
    const r = await callTool("explain_write_off_category", { category: raw });
    assert.equal(r.result.isError, undefined, `expected ${raw} to succeed`);
    assert.equal(r.result.structuredContent.categories[0].code, code);
  }
});
