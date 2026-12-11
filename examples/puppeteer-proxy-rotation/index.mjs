import puppeteer from 'puppeteer-core';

const BASE_URL = process.env.TABGECKO_API_URL || 'http://127.0.0.1:47300';
const TOKEN = process.env.TABGECKO_API_TOKEN || '';
const PROFILE_ID = process.env.TABGECKO_PROFILE_ID || '';

if (!TOKEN || !PROFILE_ID) {
  console.error('Set TABGECKO_API_TOKEN and TABGECKO_PROFILE_ID before running this example.');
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

async function main() {
  const proxiesResp = await api('GET', '/api/v1/proxies?limit=10');
  const proxies = proxiesResp.items || [];
  if (!proxies.length) {
    console.log('No saved proxies found in TabGecko. Add proxies in the Proxies view first.');
    return;
  }

  for (const proxy of proxies.slice(0, 3)) {
    await api('PATCH', `/api/v1/profiles/${encodeURIComponent(PROFILE_ID)}`, {
      proxy_id: proxy.id,
    });
    const session = await api('POST', `/api/v1/profiles/${encodeURIComponent(PROFILE_ID)}/start`, {});
    const wsEndpoint = session.ws_endpoint || session.wsEndpoint || session.cdp_url;
    const browser = await puppeteer.connect({ browserWSEndpoint: wsEndpoint });
    try {
      const pages = await browser.pages();
      const page = pages[0] || (await browser.newPage());
      await page.goto('https://example.com', { waitUntil: 'domcontentloaded', timeout: 30000 });
      console.log(`Proxy ${proxy.name || proxy.host}:${proxy.port} -> ${await page.title()}`);
    } finally {
      await browser.disconnect();
      await api('POST', `/api/v1/profiles/${encodeURIComponent(PROFILE_ID)}/stop`, {});
    }
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
