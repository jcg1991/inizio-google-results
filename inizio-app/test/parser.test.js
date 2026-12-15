const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSearchUrl, cleanUrl, isOrganicUrl, parseOrganicResults, sortResults, toJson } = require('../src/parser');

const FIXTURE = `
<div id="search">
  <div class="g"><a href="https://www.example.cz/prace"><h3>Práce Brno &amp; okolí</h3></a>
    <div class="VwiC3b">Nabídky práce v Brně pro všechny.</div></div>
  <div class="g"><a href="/url?q=https://jobs.example.com/brno&sa=U"><h3>Jobs in Brno</h3></a>
    <div class="VwiC3b">Find a job in Brno today.</div></div>
  <div class="g"><a href="https://www.google.cz/search?q=related"><h3>Related search</h3></a></div>
  <div class="g"><a href="https://www.example.cz/prace"><h3>Duplicate</h3></a></div>
</div>`;

test('buildSearchUrl uses the right Google domain per locale', () => {
  assert.match(buildSearchUrl('práce Brno', 'cs'), /^https:\/\/www\.google\.cz\/search\?q=pr%C3%A1ce%20Brno&hl=cs/);
  assert.match(buildSearchUrl('jobs', 'en'), /google\.com/);
  assert.match(buildSearchUrl('Arbeit', 'de'), /google\.de/);
  assert.match(buildSearchUrl('trabajo', 'es'), /google\.es/);
});

test('cleanUrl unwraps /url?q= redirects', () => {
  assert.equal(cleanUrl('/url?q=https://a.example/x&sa=U'), 'https://a.example/x');
  assert.equal(cleanUrl('https://a.example/x'), 'https://a.example/x');
});

test('isOrganicUrl rejects Google internal links', () => {
  assert.equal(isOrganicUrl('https://example.com'), true);
  assert.equal(isOrganicUrl('https://www.google.cz/search?q=x'), false);
  assert.equal(isOrganicUrl('/search?q=x'), false);
});

test('parseOrganicResults extracts position, title, url and description', () => {
  const results = parseOrganicResults(FIXTURE);
  assert.equal(results.length, 2);
  assert.deepEqual(results[0], {
    position: 1,
    title: 'Práce Brno & okolí',
    url: 'https://www.example.cz/prace',
    description: 'Nabídky práce v Brně pro všechny.',
  });
  assert.equal(results[1].position, 2);
  assert.equal(results[1].url, 'https://jobs.example.com/brno');
});

test('sortResults sorts by title and by position descending', () => {
  const results = parseOrganicResults(FIXTURE);
  assert.equal(sortResults(results, 'title')[0].title, 'Jobs in Brno');
  assert.equal(sortResults(results, 'position', 'desc')[0].position, 2);
  assert.equal(results[0].position, 1, 'original array is not mutated');
});

test('toJson produces machine-readable JSON with metadata', () => {
  const parsed = JSON.parse(toJson('práce', 'cs', parseOrganicResults(FIXTURE)));
  assert.equal(parsed.keyword, 'práce');
  assert.equal(parsed.locale, 'cs');
  assert.equal(parsed.results.length, 2);
  assert.ok(parsed.fetchedAt);
});

const { buildFallbackUrl, parseFallbackResults } = require('../src/parser');

test('fallback URL uses DuckDuckGo Lite with the right locale', () => {
  assert.match(buildFallbackUrl('Brno', 'cs'), /lite\.duckduckgo\.com\/lite\/\?q=Brno&kl=cs-cz/);
  assert.match(buildFallbackUrl('jobs', 'de'), /kl=de-de/);
});

test('parseFallbackResults extracts organic results and skips ads', () => {
  const html = `
    <a class='result-link' href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fduckduckgo.com%2Fy.js%3Fad_domain%3Dx.com">Ad</a>
    <a class='result-link' href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FBrno">Brno - Wikipedia</a>
    <td class='result-snippet'>Brno is a city in the Czech Republic.</td>`;
  const results = parseFallbackResults(html);
  assert.equal(results.length, 1);
  assert.deepEqual(results[0], { position: 1, title: 'Brno - Wikipedia', url: 'https://en.wikipedia.org/wiki/Brno', description: 'Brno is a city in the Czech Republic.' });
});

const { buildBraveUrl, parseBraveResults } = require('../src/parser');

test('parseBraveResults extracts title, url and description', () => {
  const html = `<div data-pos="1" data-type="web"><div class="url-wrapper x">https:// cs.wikipedia.org › wiki › Brno</div><div class="title search-snippet-title">Brno – Wikipedie</div><div class="generic-snippet x">Brno je druhé největší město.</div></div>`;
  const results = parseBraveResults(html);
  assert.equal(results.length, 1);
  assert.equal(results[0].url, 'https://cs.wikipedia.org/wiki/Brno');
  assert.match(buildBraveUrl('Brno', 'cs'), /search\.brave\.com\/search\?q=Brno.*country=cz/);
});
