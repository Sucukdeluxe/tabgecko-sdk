# Migrating from AdsPower to TabGecko

TabGecko supports two migration paths:

1. **Drop-in AdsPower Compatibility API** (enabled under **Settings -> API & MCP**, default port `50325`) so existing scripts continue working with minimal changes.
2. **Native TabGecko Local API** (default port `47300`, 392 OpenAPI operations) and **MCP Server** (364 tools) for new scripts, dual-engine (Chromium + Firefox) workflows, Chrome DevTools, and RPA automation.

---

## 1. Enabling the AdsPower Compatibility API

1. Open **Settings -> API & MCP** in TabGecko.
2. Enable **Local API** and the **AdsPower Compatibility API**.
3. Create an API token (`tabge_...`) with the scopes required by your scripts (`admin` is required for Selenium WebDriver attachment and team admin endpoints).
4. Point existing scripts to `http://127.0.0.1:50325` and send `Authorization: Bearer <TOKEN>`.

## 2. Supported AdsPower-Compatible Endpoints

| Category | Endpoints |
| --- | --- |
| Status | `GET /status` |
| Browser start / stop | `GET /api/v1/browser/start`, `POST /api/v2/browser-profile/start`, `GET /api/v1/browser/stop`, `POST /api/v2/browser-profile/stop`, `POST /api/v2/browser-profile/stop-all` |
| Active sessions | `GET /api/v1/browser/active`, `GET /api/v2/browser-profile/active`, `GET /api/v1/browser/local-active`, `POST /api/v1/browser/cloud-active` |
| Profiles (v1 & v2) | `POST /api/v1/user/create`, `POST /api/v2/browser-profile/create`, `POST /api/v1/user/update`, `POST /api/v2/browser-profile/update`, `POST /api/v2/browser-profile/update-patch`, `GET /api/v1/user/list`, `POST /api/v2/browser-profile/list`, `POST /api/v1/user/delete`, `POST /api/v2/browser-profile/delete`, `POST /api/v1/user/regroup`, `POST /api/v1/user/delete-cache`, `POST /api/v2/browser-profile/delete-cache` |
| Cookies, UA, Fingerprints, Kernels | `GET /api/v2/browser-profile/cookies`, `POST /api/v2/browser-profile/ua`, `POST /api/v2/browser-profile/new-fingerprint`, `GET /api/v2/browser-profile/kernels`, `POST /api/v2/browser-profile/download-kernel` |
| Recycle bin | `POST /api/v2/browser-profile/recycle-bin/list`, `POST /api/v2/browser-profile/recycle-bin/restore` |
| Groups & tags | `POST /api/v1/group/create`, `POST /api/v1/group/update`, `GET /api/v1/group/list`, `POST /api/v2/browser-tags/list`, `POST /api/v2/browser-tags/create`, `POST /api/v2/browser-tags/update`, `POST /api/v2/browser-tags/delete` |
| Team & handover | `GET /api/v2/user/list`, `GET /api/v2/user-group/list`, `POST /api/v2/browser-profile/share`, `GET /api/v2/browser-profile/session-status`, `POST /api/v2/browser-profile/handover`, `GET /api/v2/browser-profile/handover-status`, `POST /api/v2/browser-profile/handover-cancel`, `POST /api/v2/browser-profile/handover-approve`, `POST /api/v2/browser-profile/session-discard` |

### Key Differences to Note

- **Authentication**: Always pass `Authorization: Bearer <TABGECKO_API_TOKEN>`.
- **Rate Limits**: Compatibility responses keep HTTP `200` with `code: -1` on rate limits and include the error code and retry delay. Native REST endpoints return HTTP `429` with `Retry-After`.
- **Fingerprint Preservation**: Updating a proxy preserves the existing fingerprint. Request a new fingerprint explicitly via `POST /api/v2/browser-profile/new-fingerprint` (compat) or `PATCH /api/v1/profiles/{id}` with `{ "regenerate_fingerprint": true }` (native).
- **Selenium (Chromium)**: `data.ws.selenium` returns a short-lived local debugger address scoped to the running profile and token; `data.webdriver` returns the matching ChromeDriver path if installed.

### Selenium Example (Compatibility API)

```python
import os
import requests
from selenium import webdriver
from selenium.webdriver.chrome.service import Service

response = requests.get(
    "http://127.0.0.1:50325/api/v1/browser/start",
    headers={"Authorization": "Bearer " + os.environ["TABGECKO_API_TOKEN"]},
    params={"user_id": os.environ["TABGECKO_PROFILE_ID"], "headless": "1"},
    timeout=120,
)
response.raise_for_status()
result = response.json()
if result["code"] != 0:
    raise RuntimeError(result["msg"])

data = result["data"]
options = webdriver.ChromeOptions()
options.debugger_address = data["ws"]["selenium"]
with webdriver.Chrome(service=Service(data["webdriver"]), options=options) as driver:
    print(driver.title)
```

---

## 3. Mapping Compatibility Endpoints to Native Local API

| Task | AdsPower Compat (`:50325`) | TabGecko Native (`:47300`) |
| --- | --- | --- |
| Health check | `GET /status` | `GET /status` |
| List profiles | `POST /api/v2/browser-profile/list` | `GET /api/v1/profiles` |
| Create profile | `POST /api/v2/browser-profile/create` | `POST /api/v1/profiles` |
| Update profile | `POST /api/v2/browser-profile/update` | `PATCH /api/v1/profiles/{id}` |
| Start profile | `POST /api/v2/browser-profile/start` | `POST /api/v1/profiles/{id}/start` |
| Stop profile | `POST /api/v2/browser-profile/stop` | `POST /api/v1/profiles/{id}/stop` |
| List running sessions | `GET /api/v2/browser-profile/active` | `GET /api/v1/runtime` |
| List groups | `GET /api/v1/group/list` | `GET /api/v1/groups` |
| Export cookies | `GET /api/v2/browser-profile/cookies` | `GET /api/v1/profiles/{id}/cookies` |

## 4. Helper Script (`migrate-adspower.mjs`)

Verify your local TabGecko compatibility endpoint or dry-run a profile JSON import into the native API:

```bash
export TABGECKO_API_TOKEN="tabge_..."

# Verify compatibility API connectivity and count profiles
node migration/migrate-adspower.mjs check

# Preview migrating an exported AdsPower profile list JSON into TabGecko native API (dry-run by default)
node migration/migrate-adspower.mjs import ./exported-profiles.json

# Execute the import
node migration/migrate-adspower.mjs import ./exported-profiles.json --apply
```
