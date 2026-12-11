# Playwright Multi-Profile Example

Starts up to three isolated Chromium profiles concurrently via the TabGecko Local API, connects Playwright over CDP (`ws_endpoint`), opens a URL in each profile, prints each page title, and stops all profiles cleanly.

## Run

```bash
npm install playwright
export TABGECKO_API_TOKEN="tabge_your_token"
export TABGECKO_API_URL="http://127.0.0.1:47300"
node index.mjs
```
