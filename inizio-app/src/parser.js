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

// DuckDuckGo Lite fallback (used when Google serves a JS/consent page with
// no parseable organic results, which happens from many server IPs).
const DDG_LOCALES = { cs: 'cs-cz', en: 'en-us', de: 'de-de', es: 'es-es' };

function buildFallbackUrl(keyword, locale = 'cs') {
  const kl = DDG_LOCALES[locale] || DDG_LOCALES.cs;
  return `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(String(keyword).trim())}&kl=${kl}`;
}

function parseFallbackResults(html) {
  const results = [];
  const seen = new Set();
  const linkRe = /<a(?=[^>]*class=['"]result-link['"])(?=[^>]*href="([^"]+)")[^>]*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = linkRe.exec(html)) !== null) {
    let url = decodeEntities(m[1]);
    const uddg = url.match(/[?&]uddg=([^&]+)/);
    if (uddg) url = decodeURIComponent(uddg[1]);
    const title = stripTags(m[2]);
    if (!title || !isOrganicUrl(url) || seen.has(url) || /duckduckgo\.com\/y\.js/.test(url)) continue;
    seen.add(url);
    const tail = html.slice(linkRe.lastIndex, linkRe.lastIndex + 3000);
    const descMatch = tail.match(/class=['"]result-snippet['"][^>]*>([\s\S]*?)<\/td>/);
    results.push({ position: results.length + 1, title, url, description: descMatch ? stripTags(descMatch[1]) : '' });
    if (results.length >= 10) break;
  }
  return results;
}

// Brave Search fallback (server-rendered results; used if both Google and
// DuckDuckGo Lite are unreachable from the hosting IP).
const BRAVE_LOCALES = { cs: ['cz', 'cs'], en: ['us', 'en'], de: ['de', 'de'], es: ['es', 'es'] };

function buildBraveUrl(keyword, locale = 'cs') {
  const [country, lang] = BRAVE_LOCALES[locale] || BRAVE_LOCALES.cs;
  return `https://search.brave.com/search?q=${encodeURIComponent(String(keyword).trim())}&source=web&country=${country}&search_lang=${lang}`;
}

function parseBraveResults(html) {
  const results = [];
  const seen = new Set();
  const blocks = html.split(/data-pos="\d+" data-type="web"/).slice(1);
  for (const block of blocks) {
    const titleMatch = block.match(/search-snippet-title[^>]*>([\s\S]*?)<\//);
    const urlMatch = block.match(/url-wrapper[^>]*>([\s\S]*?)<\//);
    const descMatch = block.match(/generic-snippet[^>]*>([\s\S]*?)<\/div>/);
    if (!titleMatch || !urlMatch) continue;
    const title = stripTags(titleMatch[1]);
    const shown = stripTags(urlMatch[1]).replace(/\s*›\s*/g, '/').replace(/\s+/g, '');
    const url = shown.startsWith('http') ? shown : `https://${shown}`;
    if (!title || seen.has(url) || !isOrganicUrl(url)) continue;
    seen.add(url);
    results.push({ position: results.length + 1, title, url, description: descMatch ? stripTags(descMatch[1]) : '' });
    if (results.length >= 10) break;
  }
  return results;
}

function toJson(keyword, locale, results) {
  return JSON.stringify({ keyword, locale, fetchedAt: new Date().toISOString(), results }, null, 2);
}

module.exports = { LOCALES, buildSearchUrl, buildFallbackUrl, cleanUrl, isOrganicUrl, parseOrganicResults, parseFallbackResults, buildBraveUrl, parseBraveResults, sortResults, toJson, stripTags };
