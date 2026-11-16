<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# analocs

This contains everything you need to run your app locally.

## Run Locally

**Prerequisites:**  Node.js

1. Install dependencies:
   `npm install`
2. Run the app:
   `npm run dev`

## NASA TerraAnalog dataset

The source is `public/datos_4d.json`, exported from the three SQLite databases
in the sibling `data` directory: 14 lunar sites, 14 Martian sites, and 1,000
Earth analog regions with their daily series. `npm run validate:data` checks
the source SHA-256, record counts, calendars, and numeric series before every
build. The production build gzip-compresses the dataset to
`dist/datos_4d.json.gz`; the app decompresses it in the browser. Development
continues to load the uncompressed source file.

When parsing the bundled NASA 4D export, the app preserves only source variables
and rejects incomplete required solar/temperature series instead of generating
substitute cycles. The current Mars schema has no daily minimum-temperature
series, so that field remains unavailable and is excluded from Mars scoring.
If the NASA export fails to load, the app labels its local catalog as a built-in
reference, not as the connected NASA dataset.

To refresh the bundled data, run `python ../data/conectar_web_db.py` from this
directory, copy `../data/NASA/datos_4d.json` to `public/datos_4d.json`, update
`scripts/nasa-dataset.sha256` with its SHA-256, then run `npm run validate:data`.
Deploy the contents of `dist/` to a static web host.

An optional external JSON/REST endpoint can be configured with
`VITE_TERRA_DB_URL` and `VITE_TERRA_API_KEY`; do not put private API keys in
client-side environment variables for a public deployment.
