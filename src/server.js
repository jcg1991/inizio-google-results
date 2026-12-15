// Tiny dependency-free server: serves the page and a JSON API.
// GET /api/search?keyword=...&locale=cs|en|de|es
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { buildSearchUrl, buildFallbackUrl, parseOrganicResults, parseFallbackResults, buildBraveUrl, parseBraveResults, toJson, LOCALES } = require('./parser');

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, '..', 'data');

async function fetchResults(keyword, locale) {
  const headers = {
    'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
    'Accept-Language': `${locale},en;q=0.8`,
  };
  // Providers race in parallel with short timeouts: Google first choice,
  // fallbacks cover hosting IPs that Google/DuckDuckGo block or hang on.
  const providers = [
    [buildSearchUrl(keyword, locale), parseOrganicResults],
    [buildFallbackUrl(keyword, locale), parseFallbackResults],
    [buildBraveUrl(keyword, locale), parseBraveResults],
  ];
  const attempts = providers.map(async ([url, parse]) => {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`${url} responded ${res.status}`);
    const results = parse(await res.text());
    if (results.length === 0) throw new Error(`No results from ${url}`);
    return results;
  });
  try { return await Promise.any(attempts); }
  catch (err) { throw new Error((err.errors || [err]).map(e => e.message).join(' | ')); }
}

function saveResults(keyword, locale, results) {
  // Persist as JSON in data/ locally; on serverless hosts (read-only fs)
  // fall back to /tmp, and never fail the search because of storage.
  const payload = toJson(keyword, locale, results);
  const name = `${locale}-${keyword.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.json`;
  for (const dir of [path.join(__dirname, '..', 'data'), '/tmp/inizio-data']) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, name);
      fs.writeFileSync(file, payload);
      return file;
    } catch { /* try next location */ }
  }
  return null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname === '/api/diag') {
      const targets = ['https://example.com/', buildSearchUrl('Brno', 'cs'), buildFallbackUrl('Brno', 'cs'), buildBraveUrl('Brno', 'cs')];
      const out = [];
      for (const t of targets) {
        const started = Date.now();
        try {
          const r = await fetch(t, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) });
          out.push({ url: t, status: r.status, bytes: (await r.text()).length, ms: Date.now() - started });
        } catch (e) { out.push({ url: t, error: e.message, cause: e.cause && e.cause.code, ms: Date.now() - started }); }
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(out, null, 2));
    }
    if (url.pathname === '/api/search') {
    const keyword = (url.searchParams.get('keyword') || '').trim();
    const locale = LOCALES[url.searchParams.get('locale')] ? url.searchParams.get('locale') : 'cs';
    if (!keyword) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end('{"error":"keyword is required"}'); }
    try {
      const results = await fetchResults(keyword, locale);
      saveResults(keyword, locale, results);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(toJson(keyword, locale, results));
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: String(err.message || err) }));
    }
  }
  const file = path.join(__dirname, '..', 'public', 'index.html');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  return res.end(fs.readFileSync(file));
});

if (require.main === module) server.listen(PORT, () => console.log(`Listening on http://localhost:${PORT}`));
module.exports = { server, fetchResults, saveResults };
