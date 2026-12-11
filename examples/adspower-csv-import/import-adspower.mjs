import { readFileSync } from 'node:fs';

const BASE_URL = process.env.TABGECKO_API_URL || 'http://127.0.0.1:47300';
const TOKEN = process.env.TABGECKO_API_TOKEN || '';
const DRY_RUN = process.argv.includes('--dry-run');
const csvPath = process.argv.find((arg, idx) => idx >= 2 && !arg.startsWith('--'));

if (!csvPath) {
  console.error('Usage: node import-adspower.mjs <path-to-adspower.csv> [--dry-run]');
  process.exit(1);
}

if (!DRY_RUN && !TOKEN) {
  console.error('Set TABGECKO_API_TOKEN or pass --dry-run to preview parsed profiles.');
  process.exit(1);
}

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

const lines = readFileSync(csvPath, 'utf8')
  .split(/\r?\n/)
  .filter((l) => l.trim().length > 0);
const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
const rows = lines.slice(1).map((line) => {
  const cols = parseCsvLine(line);
  const obj = {};
  headers.forEach((h, idx) => {
    obj[h] = cols[idx] ?? '';
  });
  return obj;
});

async function main() {
  for (const row of rows) {
    const payload = {
      name: row.name || row.profile_name || 'Imported Profile',
      notes: row.remark || row.notes || '',
      browser_type: 'chromium',
    };
    if (row.ua || row.user_agent) {
      payload.user_agent = row.ua || row.user_agent;
    }
    if (DRY_RUN) {
      console.log('DRY RUN:', JSON.stringify(payload));
      continue;
    }
    const res = await fetch(`${BASE_URL}/api/v1/profiles`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(`Failed for "${payload.name}": ${res.status} ${data.message || ''}`);
      continue;
    }
    console.log(`Created profile "${payload.name}" (${data.id})`);
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
