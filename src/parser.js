// Parser for Google search result pages (first page, organic results only).
// Pure functions, no dependencies, so they are easy to unit-test.

const LOCALES = {
  cs: { domain: 'google.cz', hl: 'cs', label: 'Čeština (google.cz)' },
  en: { domain: 'google.com', hl: 'en', label: 'English (google.com)' },
  de: { domain: 'google.de', hl: 'de', label: 'Deutsch (google.de)' },
  es: { domain: 'google.es', hl: 'es', label: 'Español (google.es)' },
};

function buildSearchUrl(keyword, locale = 'cs') {
  const { domain, hl } = LOCALES[locale] || LOCALES.cs;
  const q = encodeURIComponent(String(keyword).trim());
  return `https://www.${domain}/search?q=${q}&hl=${hl}&num=10`;
}

function decodeEntities(text) {
  return String(text)
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

function stripTags(html) {
  return decodeEntities(String(html).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

// Google wraps outbound links as /url?q=<real-url>&sa=... in some layouts.
function cleanUrl(href) {
  const decoded = decodeEntities(href);
  const match = decoded.match(/^\/url\?q=([^&]+)/);
  if (match) return decodeURIComponent(match[1]);
  return decoded;
}

function isOrganicUrl(url) {
  return /^https?:\/\//.test(url) && !/google\.[a-z.]+\/(search|aclk|url)/.test(url);
}

/**
 * Extract organic results from a Google SERP HTML string.
 * Handles the classic layout: <div class="g"><a href="..."><h3>Title</h3></a>
 * <div class="VwiC3b">description</div></div>, plus a generic h3 fallback.
 * Returns [{ position, title, url, description }].
 */
function parseOrganicResults(html) {
  const results = [];
  const seen = new Set();
  const blockRe = /<a[^>]+href="([^"]+)"[^>]*>(?:(?!<\/a>)[\s\S])*?<h3[^>]*>([\s\S]*?)<\/h3>/g;
  let m;
  while ((m = blockRe.exec(html)) !== null) {
    const url = cleanUrl(m[1]);
    const title = stripTags(m[2]);
    if (!title || !isOrganicUrl(url) || seen.has(url)) continue;
    seen.add(url);
    // Description: first snippet-like div after this result's heading.
    const tail = html.slice(blockRe.lastIndex, blockRe.lastIndex + 4000);
    const descMatch = tail.match(/<div[^>]*class="[^"]*(?:VwiC3b|aCOpRe|s3v9rd)[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    results.push({
      position: results.length + 1,
      title,
      url,
      description: descMatch ? stripTags(descMatch[1]) : '',
    });
    if (results.length >= 10) break;
  }
  return results;
}

function sortResults(results, key = 'position', direction = 'asc') {
  const factor = direction === 'desc' ? -1 : 1;
  return [...results].sort((a, b) => {
    const va = a[key]; const vb = b[key];
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * factor;
    return String(va).localeCompare(String(vb)) * factor;
  });
}

function toJson(keyword, locale, results) {
  return JSON.stringify({ keyword, locale, fetchedAt: new Date().toISOString(), results }, null, 2);
}

module.exports = { LOCALES, buildSearchUrl, cleanUrl, isOrganicUrl, parseOrganicResults, sortResults, toJson, stripTags };
