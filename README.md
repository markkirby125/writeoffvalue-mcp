# WriteOffValue MCP server: Cat S and Cat N write-off values for AI assistants

[![mcptry](https://mcptry.com/badge/uk.co.writeoffvalue/write-off-tools)](https://mcptry.com/servers/uk.co.writeoffvalue/write-off-tools)

A free, remote [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server that lets Claude, Cursor, VS Code and other AI assistants work with UK insurance write-offs. It uses the same estimates as the free [WriteOffValue Cat S and Cat N value calculator](https://writeoffvalue.co.uk/): a fair price for a repaired Cat S, N, C or D car, whether an insurer's buy-back offer adds up, and what each write-off category means under the ABI salvage code.

- **Endpoint:** `https://writeoffvalue.co.uk/mcp` (Streamable HTTP, stateless)
- **Cost:** free, no API key, no sign-up (fair-use rate limit)
- **Privacy:** inputs are processed in memory and not stored or logged
- **Registry name:** `uk.co.writeoffvalue/write-off-tools`
- **Licence:** MIT

## Quick start

No install needed: point your MCP client at the hosted endpoint.

**Claude Code**

```bash
claude mcp add --transport http writeoffvalue https://writeoffvalue.co.uk/mcp
```

**Claude (web, desktop and mobile apps):** add a custom connector with the URL `https://writeoffvalue.co.uk/mcp`.

**Cursor** (`~/.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "writeoffvalue": {
      "url": "https://writeoffvalue.co.uk/mcp"
    }
  }
}
```

**VS Code** (`.vscode/mcp.json`)

```json
{
  "servers": {
    "writeoffvalue": {
      "type": "http",
      "url": "https://writeoffvalue.co.uk/mcp"
    }
  }
}
```

Any other MCP client that supports the Streamable HTTP transport can use the same URL. Step-by-step instructions are on the [WriteOffValue MCP server setup guide](https://writeoffvalue.co.uk/mcp-server/).

## Tools

| Tool | What it does | Inputs |
| --- | --- | --- |
| `estimate_write_off_value` | Estimates a fair GBP price range for a repaired Cat S, N, C or D car from its clean value, adjusted for fuel, age, repair evidence and cause of damage, and rates an asking price as above, within or below the range. | `cleanValue` (required), `category`, `askingPrice`, `fuel`, `ageBand`, `repairEvidence`, `damageCause`, `ownershipYears` |
| `check_buyback_offer` | Works out the most it is worth paying to keep or buy an unrepaired Cat S or Cat N car (with a 12% hidden-damage buffer, minimum GBP 600) and compares an insurer's buy-back or salvage auction price with it. | `cleanValue` (required), `category`, `repairCost`, `fees`, `offer` |
| `explain_write_off_category` | Explains Cat A, B, S, N and the pre-2017 Cat C and D: meaning, whether the car can return to the road, typical discounts and buyer checks. | `category` (optional) |

All tools are read-only and idempotent, make no network calls and return both text and `structuredContent`.

## Example prompts

- A Cat S 2019 Golf is for sale at GBP 11,900 and clean ones are about GBP 14,000. Is that fair?
- My car was written off as Cat N. The insurer will let me keep it for GBP 2,000 and repairs are GBP 1,800. Worth it?
- What's the difference between Cat C and Cat S?

## Example

Request:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "estimate_write_off_value",
    "arguments": {
      "cleanValue": 14000,
      "category": "S",
      "askingPrice": 11900
    }
  }
}
```

Shortened result:

```json
{
  "category": "S",
  "fairPriceRangeGbp": [
    9250,
    10900
  ],
  "suggestedOfferGbp": 10100,
  "askingPriceVerdict": "ABOVE_FAIR_RANGE"
}
```

Try it with curl:

```bash
curl -s https://writeoffvalue.co.uk/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc": "2.0", "id": 1, "method": "tools/list"}'
```

## Limits

Figures are WriteOffValue's own estimates, not a valuation. Real prices vary by make, model, damage and repair quality.

## Run your own copy

The server is a single Cloudflare Worker with no dependencies.

```bash
git clone https://github.com/markkirby125/writeoffvalue-mcp.git
cd writeoffvalue-mcp
npm test            # runs the tests in Node 18+
npx wrangler dev    # local server at http://localhost:8787/mcp
npx wrangler deploy # deploy to your own Cloudflare account
```

## How it works

- `src/mcp-server.js`: a small, dependency-free MCP server for the Streamable HTTP transport (initialize, ping, tools/list, tools/call; protocol versions 2024-11-05 to 2025-11-25).
- `src/tools.js`: tool definitions and input schemas.
- `src/value-core.js`: the checks themselves, shared with [WriteOffValue Cat S and Cat N value calculator](https://writeoffvalue.co.uk/).
- `server.json`: the listing for the official [MCP Registry](https://registry.modelcontextprotocol.io/).

## About

Built and run by Paul Kirby, a UK sole trader in Ascot, Berkshire, as part of [WriteOffValue UK](https://writeoffvalue.co.uk/). See also the guide to [salvage buy-back calculator](https://writeoffvalue.co.uk/salvage-buyback-calculator/). Corrections and issues are welcome on GitHub.

This project is independent and is not affiliated with DVLA, GOV.UK, the ABI or any AI tool vendor. Results are guidance, not legal, financial or insurance advice.
