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
