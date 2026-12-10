#!/usr/bin/env node
import { readFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const token = process.env.TABGECKO_API_TOKEN || process.env.ADBR_API_TOKEN || '';
const compatUrl = (process.env.TABGECKO_COMPAT_URL || 'http://127.0.0.1:50325').replace(/\/+$/, '');
const nativeUrl = (process.env.TABGECKO_API_URL || 'http://127.0.0.1:47300').replace(/\/+$/, '');

function usage() {
  console.log(
    [
      'TabGecko AdsPower Migration Helper (Node.js 18+)',
      '',
      'Environment variables:',
      '  TABGECKO_API_TOKEN   Required Bearer token (tabge_...)',
      '  TABGECKO_COMPAT_URL  Optional compat base URL (default: http://127.0.0.1:50325)',
      '  TABGECKO_API_URL     Optional native base URL (default: http://127.0.0.1:47300)',
      '',
      'Commands:',
      '  check                             Check compat /status and list profile count',
      '  import <FILE.json> [--apply]      Preview (default) or create profiles via native POST /api/v1/profiles',
    ].join('\n'),
  );
}

function assertLoopback(rawUrl, label) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
    throw new Error(`${label} must be a local loopback http:// URL.`);
  }
}

async function requestJson(baseUrl, path, method = 'GET', body = undefined) {
  if (!token.trim()) throw new Error('TABGECKO_API_TOKEN is required.');
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const code = data?.error?.code ? ` (${data.error.code})` : '';
    throw new Error(`HTTP ${response.status}${code}: ${data?.error?.message || text}`);
  }
  return data;
}

function mapAdsPowerEntry(entry, index) {
  const name = String(entry?.name || entry?.user_name || `Imported Profile ${index + 1}`).trim();
  const notes = typeof entry?.remark === 'string' ? entry.remark : typeof entry?.notes === 'string' ? entry.notes : undefined;
  const engine = String(entry?.browser_type || entry?.engine || '').toLowerCase().includes('firefox')
    ? 'firefox'
    : 'chromium';
  const payload = { name, engine };
  if (notes) payload.notes = notes;
  return payload;
}

async function runCheck() {
  assertLoopback(compatUrl, 'TABGECKO_COMPAT_URL');
  const status = await requestJson(compatUrl, '/status', 'GET');
  const list = await requestJson(compatUrl, '/api/v2/browser-profile/list', 'POST', { page: 1, limit: 1 });
  console.log(
    JSON.stringify(
      {
        compat_url: compatUrl,
        status,
        profile_list_code: list?.code,
        sample_count: Array.isArray(list?.data?.list) ? list.data.list.length : 0,
      },
      null,
      2,
    ),
  );
}

async function runImport(filePath, apply) {
  assertLoopback(nativeUrl, 'TABGECKO_API_URL');
  const raw = JSON.parse(await readFile(filePath, 'utf8'));
  const items = Array.isArray(raw) ? raw : Array.isArray(raw?.data?.list) ? raw.data.list : Array.isArray(raw?.items) ? raw.items : null;
  if (!items) throw new Error('Input JSON must be an array or contain data.list / items.');

  const mapped = items.map(mapAdsPowerEntry);
  if (!apply) {
    console.log(
      JSON.stringify(
        {
          mode: 'dry-run',
          total: mapped.length,
          preview: mapped.slice(0, 5),
        },
        null,
        2,
      ),
    );
    return;
  }

  const created = [];
  const failed = [];
  for (const payload of mapped) {
    try {
      const profile = await requestJson(nativeUrl, '/api/v1/profiles', 'POST', payload);
      created.push({ id: profile?.id, name: payload.name, engine: payload.engine });
    } catch (error) {
      failed.push({ name: payload.name, error: error instanceof Error ? error.message : String(error) });
    }
  }
  console.log(JSON.stringify({ mode: 'apply', created_count: created.length, failed_count: failed.length, created, failed }, null, 2));
}

async function main() {
  const [command, target, flag] = args;
  if (!command || ['help', '--help', '-h'].includes(command)) {
    usage();
    return;
  }
  if (command === 'check') {
    await runCheck();
    return;
  }
  if (command === 'import') {
    if (!target) throw new Error('Usage: import <FILE.json> [--apply]');
    if (flag && flag !== '--apply') throw new Error(`Unknown option: ${flag}`);
    await runImport(target, flag === '--apply');
    return;
  }
  throw new Error(`Unknown command: ${command}`);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(token ? message.split(token).join('[REDACTED]') : message);
  process.exitCode = 1;
});
