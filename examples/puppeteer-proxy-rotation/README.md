# Puppeteer Proxy Rotation Example

Cycles through saved proxies in your TabGecko workspace, assigns each proxy to a profile via `PATCH /api/v1/profiles/{id}`, starts the profile, attaches `puppeteer-core` over CDP, opens a page, and stops the session cleanly.

## Run

```bash
npm install puppeteer-core
export TABGECKO_API_TOKEN="tabge_your_token"
export TABGECKO_PROFILE_ID="your_profile_id"
node index.mjs
```
