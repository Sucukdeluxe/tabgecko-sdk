# AdsPower CSV Import Example

Reads an AdsPower CSV profile export and creates matching profiles in TabGecko via the Local API. Supports `--dry-run` to inspect the parsed payloads before writing.

## Run

```bash
node import-adspower.mjs ./adspower-export.csv --dry-run
export TABGECKO_API_TOKEN="tabge_your_token"
node import-adspower.mjs ./adspower-export.csv
```

You can also validate and clean CSV exports locally in your browser first at [tabgecko.com/tools/profile-import-checker/](https://tabgecko.com/tools/profile-import-checker/).
