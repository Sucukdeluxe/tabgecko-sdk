import { chromium } from 'playwright';

const BASE_URL = process.env.TABGECKO_API_URL || 'http://127.0.0.1:47300';
const TOKEN = process.env.TABGECKO_API_TOKEN || '';
const TARGET_URL = process.env.TARGET_URL || 'https://example.com';

if (!TOKEN) {
  console.error('Set TABGECKO_API_TOKEN before running this example.');
  process.exit(1);
}

async function api(method, endpoint, body) {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${method} ${endpoint} failed (${res.status}): ${data.message || JSON.stringify(data)}`);
  }
  return data;
}

async function runProfile(profile) {
  const session = await api('POST', `/api/v1/profiles/${encodeURIComponent(profile.id)}/start`, {
    headless: false,
  });
  const wsEndpoint = session.ws_endpoint || session.wsEndpoint || session.cdp_url;
  if (!wsEndpoint) {
    throw new Error(`No CDP WebSocket endpoint returned for profile ${profile.id}`);
  }
  const browser = await chromium.connectOverCDP(wsEndpoint);
  try {
    const context = browser.contexts()[0] || (await browser.newContext());
    const page = context.pages()[0] || (await context.newPage());
    await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const title = await page.title();
    console.log(`[${profile.name}] ${title}`);
  } finally {
    await browser.close();
    await api('POST', `/api/v1/profiles/${encodeURIComponent(profile.id)}/stop`, {});
  }
}

async function main() {
  const list = await api('GET', '/api/v1/profiles?limit=3');
  const profiles = (list.items || []).filter((p) => (p.browser_type || 'chromium') === 'chromium');
  if (!profiles.length) {
    console.log('No Chromium profiles found. Create at least one profile in TabGecko first.');
    return;
  }
  await Promise.all(profiles.map((profile) => runProfile(profile)));
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
