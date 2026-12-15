# Google organic results extractor

Practical task for INIZIO Internet Media — Jaime Castillo Gutiérrez.

Enter a keyword, choose a language (Czech / English / German / Spanish), and the app
fetches the first Google results page for that locale (google.cz, google.com, google.de,
google.es), extracts the organic results (position, title, URL, description), saves them
as machine-readable JSON in `data/`, and shows them in a table sortable by every column.
The JSON can also be downloaded from the page.

## Run

```bash
npm start          # http://localhost:3000
# or
docker compose up --build
```

No dependencies: plain Node.js >= 18 (built-in http server and fetch).

## Tests

```bash
npm test           # node --test, 6 unit tests
```

Tests cover URL building per locale, redirect unwrapping, organic-link filtering,
SERP parsing (position/title/URL/description, deduplication), sorting and JSON output.

## Structure

- `src/parser.js` — pure functions: `buildSearchUrl`, `parseOrganicResults`,
  `sortResults`, `toJson`. Easy to test, no I/O.
- `src/server.js` — HTTP server: serves the page, exposes
  `GET /api/search?keyword=...&locale=cs|en|de|es`, saves results to `data/*.json`.
- `public/index.html` — form + sortable table + JSON download.
- `test/parser.test.js` — unit tests with a SERP fixture.

## Note

Google sometimes rate-limits automated requests (HTTP 429 / consent redirect),
especially from datacenter IPs. The API surfaces that error instead of failing silently;
from a normal connection the extraction works as shown in the video.
