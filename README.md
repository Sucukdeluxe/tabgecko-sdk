# TabGecko SDKs & OpenAPI Specification

Official zero-dependency client SDKs (TypeScript, Python, C#), OpenAPI 3.x specification (**405 operations** across 333 paths, v0.7.26), and AdsPower migration guide for **[TabGecko](https://tabgecko.com)**.

[Website](https://tabgecko.com) · [Documentation](https://tabgecko.com/documentation/) · [Releases (Windows & macOS)](https://github.com/Sucukdeluxe/tabgecko-releases) · [MCP Server & Bridge](https://github.com/Sucukdeluxe/tabgecko-mcp)

## Contents

| Path | Description | Runtime requirements |
| --- | --- | --- |
| [`typescript/adbrowser.ts`](./typescript/adbrowser.ts) | Typed TypeScript/JavaScript client (`AdbrowserClient`, `AdbrowserError`) | Node.js 18+ (zero dependencies) |
| [`python/adbrowser.py`](./python/adbrowser.py) | Python client (`AdbrowserClient`, `AdbrowserError`) | Python 3.8+ (standard library only) |
| [`csharp/AdbrowserClient.cs`](./csharp/AdbrowserClient.cs) | Async C# client (`AdbrowserClient`, `AdbrowserException`) | .NET 8+ (`System.Net.Http`, `System.Text.Json`) |
| [`openapi/openapi.json`](./openapi/openapi.json) | Complete OpenAPI specification for TabGecko Local API v0.7.26 (405 operations) | Any OpenAPI 3.x generator / Swagger / Postman |
| [`migration/adspower-migration.md`](./migration/adspower-migration.md) | AdsPower Compatibility API reference and migration guide | - |
| [`migration/migrate-adspower.mjs`](./migration/migrate-adspower.mjs) | Script to verify compatibility endpoints or migrate profile JSON exports to TabGecko | Node.js 18+ (zero dependencies) |

## Authentication & Base URL

1. Start **[TabGecko](https://github.com/Sucukdeluxe/tabgecko-releases/releases/latest)** and sign in.
2. Open **Settings -> API & MCP** and create an API token with the required scopes.
   - New tokens start with `tabge_`. Existing `adbr_` tokens remain valid until expiry or revocation.
   - Pass the token via `Authorization: Bearer <TOKEN>`.
3. Default local API base URL: `http://127.0.0.1:47300` (check **Settings -> API & MCP** or `runtime/api.json` in your local TabGecko data folder if another port is in use).
4. Method naming follows HTTP method + route path (for example, `POST /api/v1/profiles/{id}/start` maps to `postProfilesIdStart` / `post_profiles_id_start` / `PostProfilesIdStartAsync`). Argument order: path parameters, request body, query parameters.

---

## Quickstarts

### TypeScript / JavaScript (Node.js 18+)

```ts
import { AdbrowserClient, AdbrowserError } from './typescript/adbrowser';

const client = new AdbrowserClient({
  token: process.env.TABGECKO_API_TOKEN!,
  baseUrl: process.env.TABGECKO_API_URL ?? 'http://127.0.0.1:47300',
});

const profile = await client.postProfiles({ name: 'Shop 1' });
const session = await client.postProfilesIdStart(profile.id, { headless: false });
console.log('CDP / BiDi endpoint:', session.ws_endpoint);

await client.postProfilesIdStop(profile.id, {});
```

### Python (3.8+, Standard Library Only)

```python
import os
from adbrowser import AdbrowserClient, AdbrowserError

client = AdbrowserClient(
    token=os.environ["TABGECKO_API_TOKEN"],
    base_url=os.environ.get("TABGECKO_API_URL", "http://127.0.0.1:47300"),
)

page = client.get_profiles(search="Shop", limit=50)
profile_id = page["items"][0]["id"]
session = client.post_profiles_id_start(profile_id, {})
print("Endpoint:", session["ws_endpoint"])

client.post_profiles_id_stop(profile_id, {})
```

### C# (.NET 8+)

```csharp
using Adbrowser.Sdk;

using var client = new AdbrowserClient(
    Environment.GetEnvironmentVariable("TABGECKO_API_TOKEN")!,
    Environment.GetEnvironmentVariable("TABGECKO_API_URL") ?? "http://127.0.0.1:47300"
);

var page = await client.GetProfilesAsync(search: "Shop", limit: 50);
var id = page.GetProperty("items")[0].GetProperty("id").GetString()!;
var session = await client.PostProfilesIdStartAsync(id, new { });
Console.WriteLine(session.GetProperty("ws_endpoint").GetString());

await client.PostProfilesIdStopAsync(id, new { });
```

### Playwright / Puppeteer Attachment

Start a Chromium profile via `POST /api/v1/profiles/{id}/start` and attach using the returned WebSocket / CDP endpoint:

```ts
import { chromium } from 'playwright';
import { AdbrowserClient } from './typescript/adbrowser';

const client = new AdbrowserClient({ token: process.env.TABGECKO_API_TOKEN! });
const session = await client.postProfilesIdStart(process.env.TABGECKO_PROFILE_ID!, {});

const browser = await chromium.connectOverCDP(session.ws_endpoint);
const context = browser.contexts()[0];
const page = context.pages()[0] ?? (await context.newPage());
await page.goto('https://example.com');
await browser.close();
await client.postProfilesIdStop(process.env.TABGECKO_PROFILE_ID!, {});
```

## Python Package (`pip install tabgecko`)

This repository includes a zero-dependency `pyproject.toml` package layout under `python/tabgecko/`:

```python
import os
from tabgecko import TabGeckoClient

client = TabGeckoClient(
    token=os.environ["TABGECKO_API_TOKEN"],
    base_url=os.environ.get("TABGECKO_API_URL", "http://127.0.0.1:47300"),
)
print(client.get_profiles(limit=10))
```

Install directly from GitHub today:

```bash
pip install "git+https://github.com/Sucukdeluxe/tabgecko-sdk.git"
```

## Starter Examples

| Example | Description |
| --- | --- |
| [`examples/playwright-multi-profile/`](./examples/playwright-multi-profile/) | Launch multiple isolated Chromium profiles and attach Playwright over CDP |
| [`examples/puppeteer-proxy-rotation/`](./examples/puppeteer-proxy-rotation/) | Rotate saved TabGecko proxies across a profile using `puppeteer-core` |
| [`examples/claude-mcp-automation/`](./examples/claude-mcp-automation/) | Connect Claude Desktop, Claude Code, or Remote MCP to 391 TabGecko MCP tools |
| [`examples/adspower-csv-import/`](./examples/adspower-csv-import/) | Import AdsPower CSV profile exports into TabGecko via Local API with `--dry-run` |

## Error Handling & Request Correlation

All three SDKs raise structured errors (`AdbrowserError` in TypeScript/Python, `AdbrowserException` in C#) preserving:

- HTTP `status`
- Machine-readable `code` (for example `profile.not_found`, `request.rate_limited`)
- `message` and `details`
- `requestId` (TypeScript), `request_id` (Python), or `RequestId` (C#), which can be passed to `GET /api/v1/audit?request_id=...` to inspect the corresponding audit entries.

## OpenAPI Specification

[`openapi/openapi.json`](./openapi/openapi.json) documents all **405 operations** across 333 paths in TabGecko Local API v0.7.26, including `x-required-scopes` route-level scope metadata. When connected to a running TabGecko instance, the authoritative schema for that installed version is always served at `GET /openapi.json`.

## Migrating from AdsPower

TabGecko ships with a built-in AdsPower-compatible API mode (default port `50325`) supporting v1 and v2 profile, browser, group, tag, recycle-bin, team, Playwright/Puppeteer, and Selenium endpoints. See [`migration/adspower-migration.md`](./migration/adspower-migration.md) and [`migration/migrate-adspower.mjs`](./migration/migrate-adspower.mjs).

## Plans & Free Trial

- **Free**: 0€/month (no payment method required) - 10 profiles, 500 launches/day, 3 team members, 60 API/MCP requests/min.
- **Premium**: 9.99€/month - 10,000 profiles, 50,000 launches/day, 25 team members, 1,800 API/MCP requests/min, RPA, Cloud Sync, Synchronizer.
- **1 Month Premium Free**: Redeem gift code `TABGECKO10` under **Subscription** after creating a Free account at [tabgecko.com](https://tabgecko.com) (valid until December 31, 2026).

## License

The SDK files, OpenAPI specification, and migration scripts in this repository are licensed under the [MIT License](./LICENSE).
