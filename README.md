# TabGecko SDKs & OpenAPI Specification

Official zero-dependency client SDKs (TypeScript, Python, C#), OpenAPI 3.x specification (**429 operations** across 351 paths, v0.7.33), and competitor migration guide for **[TabGecko](https://tabgecko.com/go/github-sdk)**.

[Website](https://tabgecko.com/go/github-sdk) · [Documentation](https://tabgecko.com/go/github-sdk?to=docs) · [Releases (Windows & macOS)](https://github.com/Sucukdeluxe/tabgecko-releases) · [MCP Server & Bridge](https://github.com/Sucukdeluxe/tabgecko-mcp)

## Contents

| Path | Description | Runtime requirements |
| --- | --- | --- |
| [`typescript/src/index.ts`](./typescript/src/index.ts) ([`adbrowser.ts`](./typescript/adbrowser.ts)) | Typed TypeScript/JavaScript SDK (`@tabgecko/sdk`: `TabGeckoClient`, `TabGeckoError`, resource namespaces, 429 retry, Playwright helper + legacy `AdbrowserClient` alias) | Node.js 18+ (zero runtime dependencies) |
| [`python/tabgecko/client.py`](./python/tabgecko/client.py) ([`adbrowser.py`](./python/adbrowser.py)) | Python SDK (`tabgecko`: `TabGeckoClient`, `TabGeckoError`, resource namespaces, 429 retry, Playwright helper + legacy `AdbrowserClient` alias) | Python 3.8+ (standard library only) |
| [`csharp/TabGeckoClient.cs`](./csharp/TabGeckoClient.cs) ([`AdbrowserClient.cs`](./csharp/AdbrowserClient.cs)) | Async C# SDK (`TabGecko.Sdk`: `TabGeckoClient`, `TabGeckoException`, resource namespaces, 429 retry + legacy `Adbrowser.Sdk.AdbrowserClient` alias) | .NET 8+ (`System.Net.Http`, `System.Text.Json`) |
| [`openapi/openapi.json`](./openapi/openapi.json) | Complete OpenAPI specification for TabGecko Local API v0.7.33 (429 operations across 351 paths) | Any OpenAPI 3.x generator / Swagger / Postman |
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

## Install the SDKs

Install Python from [PyPI](https://pypi.org/project/tabgecko/0.7.27/). For TypeScript and C#, use the repository root for the source commands below. The SDKs target TabGecko Desktop 0.7.33.
The desktop app and its local API are required to run the examples.

| Client | Build or install |
| --- | --- |
| TypeScript / JavaScript | `npm install --prefix typescript`, then `npm run build --prefix typescript`. From your project, run `npm install /path/to/tabgecko-sdk/typescript`. |
| Python | `python -m pip install tabgecko==0.7.27` |
| C# | From your .NET 8 project, run `dotnet add reference /path/to/tabgecko-sdk/csharp/TabGecko.Sdk.csproj`. |

For packaged builds, the identifiers are `@tabgecko/sdk` (npm), `tabgecko` (PyPI), and `TabGecko.Sdk` (NuGet).
The source instructions above work independently of registry availability.

## Quickstarts

On Windows x64 and macOS (Apple silicon), Chromium 160.0.8195.45-r1 is the latest stable build and the default for new Chromium profiles. Existing profiles and explicit version choices stay unchanged. Chromium 159.0.8154.113-r2 and Firefox 153.9.0-r22 (ESR) are also available.

### TypeScript / JavaScript (Node.js 18+)

```ts
import { TabGeckoClient, TabGeckoError } from '@tabgecko/sdk';

const client = new TabGeckoClient({
  token: process.env.TABGECKO_API_TOKEN!,
  baseUrl: process.env.TABGECKO_API_URL ?? 'http://127.0.0.1:47300',
  maxRetries: 3,
});

const profile = await client.profiles.create({ name: 'Shop 1' });
const session = await client.profiles.start(profile.id, { headless: false });
console.log('CDP / BiDi endpoint:', session.ws_endpoint);

await client.profiles.stop(profile.id);
```

### Python (3.8+, Standard Library Only)

```python
import os
from tabgecko import TabGeckoClient, TabGeckoError

client = TabGeckoClient(
    token=os.environ["TABGECKO_API_TOKEN"],
    base_url=os.environ.get("TABGECKO_API_URL", "http://127.0.0.1:47300"),
    max_retries=3,
)

page = client.profiles.list(search="Shop", limit=50)
profile_id = page["items"][0]["id"]
session = client.profiles.start(profile_id)
print("Endpoint:", session["ws_endpoint"])

client.profiles.stop(profile_id)
```

### C# (.NET 8+)

```csharp
using TabGecko.Sdk;

using var client = new TabGeckoClient(
    Environment.GetEnvironmentVariable("TABGECKO_API_TOKEN")!,
    Environment.GetEnvironmentVariable("TABGECKO_API_URL") ?? "http://127.0.0.1:47300",
    maxRetries: 3
);

var page = await client.Profiles.ListAsync(search: "Shop", limit: 50);
var id = page.GetProperty("items")[0].GetProperty("id").GetString()!;
var session = await client.Profiles.StartAsync(id);
Console.WriteLine(session.GetProperty("ws_endpoint").GetString());

await client.Profiles.StopAsync(id);
```

### Playwright / Puppeteer Attachment

Start a Chromium profile via `POST /api/v1/profiles/{id}/start` (or use `client.connectPlaywright(profileId, ...)` directly) and attach using the returned WebSocket / CDP endpoint:

```ts
import { chromium } from 'playwright';
import { TabGeckoClient } from '@tabgecko/sdk';

const client = new TabGeckoClient({ token: process.env.TABGECKO_API_TOKEN! });
const { browser, close } = await client.connectPlaywright(process.env.TABGECKO_PROFILE_ID!, {
  chromium,
  headless: true,
  stopOnDisconnect: true,
});
try {
  const context = browser.contexts?.()[0];
  console.log('Connected context:', Boolean(context));
} finally {
  await close();
}
```

## Python package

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

Alternatively, install from GitHub:

```bash
pip install "git+https://github.com/Sucukdeluxe/tabgecko-sdk.git"
```

## Starter Examples

| Example | Description |
| --- | --- |
| [`examples/playwright-multi-profile/`](./examples/playwright-multi-profile/) | Launch multiple isolated Chromium profiles and attach Playwright over CDP |
| [`examples/puppeteer-proxy-rotation/`](./examples/puppeteer-proxy-rotation/) | Rotate saved TabGecko proxies across a profile using `puppeteer-core` |
| [`examples/claude-mcp-automation/`](./examples/claude-mcp-automation/) | Connect Claude Desktop, Claude Code, or Remote MCP to TabGecko's modular MCP toolsets |
| [`examples/adspower-csv-import/`](./examples/adspower-csv-import/) | Import AdsPower CSV profile exports into TabGecko via Local API with `--dry-run` |

## Error Handling & Request Correlation

All three SDKs raise structured errors (`TabGeckoError` in TypeScript/Python, `TabGeckoException` in C#; legacy `AdbrowserError` / `AdbrowserException` aliases remain available) with automatic HTTP `429` `Retry-After` + exponential backoff retry, preserving:

- HTTP `status`
- Machine-readable `code` (for example `profile.not_found`, `request.rate_limited`)
- `message` and `details`
- `requestId` (TypeScript), `request_id` (Python), or `RequestId` (C#), which can be passed to `GET /api/v1/audit?request_id=...` to inspect the corresponding audit entries.
- `retryAfterMs` (TypeScript), `retry_after` (Python), or `RetryAfter` (C#).

## OpenAPI Specification

[`openapi/openapi.json`](./openapi/openapi.json) documents all **429 operations** across 351 paths in TabGecko Local API v0.7.33, including `x-required-scopes` route-level scope metadata. When connected to a running TabGecko instance, the authoritative schema for that installed version is always served at `GET /openapi.json`.

## Migrating from AdsPower, Dolphin Anty & GoLogin

TabGecko ships with built-in local drop-in compatibility APIs for AdsPower (default port `50325`, v1 and v2 endpoints), Dolphin Anty, and GoLogin, plus 1-click direct migration from AdsPower, Dolphin Anty, GoLogin, Octo Browser, and Multilogin X. See [`migration/adspower-migration.md`](./migration/adspower-migration.md) and [`migration/migrate-adspower.mjs`](./migration/migrate-adspower.mjs).

## Plans & Free Trial

- **Free**: 0€/month (no payment method required) - 10 profiles, 500 launches/day, 3 team members, 60 API/MCP requests/min.
- **Premium**: 9.99€/month - 10,000 profiles, 50,000 launches/day, 25 team members, 1,800 API/MCP requests/min, RPA, Cloud Sync, Synchronizer.
- **1 Month Premium Free**: Redeem gift code `TABGECKO10` under **Subscription** after creating a Free account at [tabgecko.com](https://tabgecko.com/go/github-sdk) (valid until December 31, 2026).

## License

The SDK files, OpenAPI specification, and migration scripts in this repository are licensed under the [MIT License](./LICENSE).
