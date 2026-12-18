// Runs the worker in Node (18+) without a network: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";

const rpc = (body) => worker.fetch(new Request("https://example.test/mcp", {
  method: "POST",
  headers: { "Content-Type": "application/json", "Accept": "application/json, text/event-stream" },
  body: JSON.stringify(body)
}));

test("initialize returns server info", async () => {
  const r = await (await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } })).json();
  assert.equal(r.result.serverInfo.name, "uk.co.writeoffvalue/write-off-tools");
});

test("tools/list returns the tools", async () => {
  const r = await (await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
  assert.deepEqual(r.result.tools.map((t) => t.name).sort(), ["check_buyback_offer", "estimate_write_off_value", "explain_write_off_category"]);
});

test("example tool call succeeds", async () => {
  const r = await (await rpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: {"name": "estimate_write_off_value", "arguments": {"cleanValue": 14000, "category": "S", "askingPrice": 11900}} })).json();
  assert.equal(r.result.isError, undefined);
  assert.ok(r.result.structuredContent);
});

test("GET is not allowed", async () => {
  const r = await worker.fetch(new Request("https://example.test/mcp"));
  assert.equal(r.status, 405);
});
