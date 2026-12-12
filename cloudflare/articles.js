// Article discovery for the knowledge base, read-only for now.
//
// The requirement (Dec 11): every newly published article gets ingested so the
// brand assistant can use it. The repo has the ingest half (api/kb.js
// action=ingest: fetch, strip, one LLM call, store in kb_knowledge) but nothing
// watches a publication for new posts, and no cron step covers it. This file is
// the missing half: find what is new, and say so.
//
// Identity is the repo's own rule (api/_shared/kb-url.js): a knowledge row is
// de-duplicated on (workspace_id, url_hash) and url_hash is sha1 of the
// canonical url. The same canonicalisation is ported here, so a page the
// operator pasted and a page this watcher finds cannot land twice.
//
// Discovery, in order, and nothing else: a verified feed for the brand when one is
// known (FEEDS below), then the site's sitemap (following one level of sitemap
// index), then the usual feed paths. A brand with neither is skipped and said so,
// never scraped from its homepage.
//
// FEEDS holds sources that were checked by hand, not guessed: The Economic Times
// publishes a working RSS feed there, and its sitemap paths all answer 404.
export const FEEDS = {
  '97aaadca-4f7c-4689-a71e-cb2c34a7b366': 'https://economictimes.indiatimes.com/rssfeedstopstories.cms',
};

export const ARTICLES_PER_BRAND = 5;
export const ARTICLES_PER_RUN = 20;
const MAX_SITEMAPS = 4;
const MAX_URLS_SCANNED = 400;

const UA = 'Mozilla/5.0 (compatible; lifecycle-os-articles/1.0; +https://lifecycle-os.anchit-tandon.com)';

const TRACKING = /^(utm_|fbclid$|gclid$|mc_|_hsenc$|_hsmi$|hsCtaTracking$|ref$|source$)/i;

// Port of api/_shared/kb-url.js canonicalUrl.
export function canonicalUrl(raw) {
  try {
    const u = new URL(raw);
    u.hash = '';
    Array.from(u.searchParams.keys()).forEach((k) => { if (TRACKING.test(k)) u.searchParams.delete(k); });
    if (u.pathname.endsWith('/') && u.pathname !== '/') u.pathname = u.pathname.slice(0, -1);
    return u.toString();
  } catch {
    return raw;
  }
}

// sha1 hex, the same digest the repo stores in kb_knowledge.url_hash.
export async function urlHash(url) {
  const data = new TextEncoder().encode(canonicalUrl(url));
  const buf = await crypto.subtle.digest('SHA-1', data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function get(url, accept) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: accept || '*/*' }, redirect: 'follow' });
    const text = await r.text();
    return { ok: r.ok, status: r.status, text: text, type: r.headers.get('content-type') || '' };
  } catch (e) {
    return { ok: false, status: 0, text: '', error: String((e && e.message) || e) };
  }
}

function locs(xml) {
  const out = [];
  const re = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  let m;
  while ((m = re.exec(xml || '')) !== null) out.push(m[1]);
  return out;
}

function feedLinks(xml) {
  const out = [];
  const re = /<(?:link|guid)[^>]*>\s*([^<\s]+)\s*<\/(?:link|guid)>/gi;
  let m;
  while ((m = re.exec(xml || '')) !== null) {
    const u = m[1];
    if (/^https?:\/\//i.test(u)) out.push(u);
  }
  return out;
}

function lastmods(xml) {
  const map = {};
  const re = /<url>([\s\S]*?)<\/url>/gi;
  let m;
  while ((m = re.exec(xml || '')) !== null) {
    const block = m[1];
    const loc = /<loc>\s*([^<\s]+)\s*<\/loc>/i.exec(block);
    const lm = /<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i.exec(block);
    if (loc) map[loc[1]] = lm ? lm[1] : null;
  }
  return map;
}

// What counts as an article, stated plainly so it can be argued with: a dated
// path, or a blog/news/story section, and never a shop or account page.
// /pages/ is Shopify's CMS bucket: a store keeps its shipping, terms and
// collection pages there, and the first version of this rule took them for
// articles. /blogs/ is the opposite: that is where a Shopify store's articles
// actually live, so it counts.
const NOT_ARTICLE = /\/(products?|collections?|cart|checkout|account|login|register|search|tag|tags|category|categories|author|pages?|policies?|privacy|terms|refund|shipping|contact|about|faq|sitemap)(\/|$)/i;
const ARTICLE_PATH = /\/(blog|blogs|news|article|articles|articleshow|stories|story|post|posts|insights|journal|press|guides?|learn)\//i;
const DATED_PATH = /\/20\d\d\//;

export function looksLikeArticle(u) {
  let path;
  try { path = new URL(u).pathname; } catch { return false; }
  // Indiatimes titles end .cms and live under /articleshow/, which is an article
  // even though the path has no date and the slug has no dashes.
  if (/\.cms$/i.test(path) || /\/articleshow\//i.test(path)) return !NOT_ARTICLE.test(path);
  if (path === '/' || path.length < 12) return false;
  if (NOT_ARTICLE.test(path)) return false;
  if (ARTICLE_PATH.test(path) || DATED_PATH.test(path)) return true;
  // A deep path whose last segment looks like a slug (".../a-title-with-dashes")
  // is the shape most publishing sites use, even without /blog/.
  const seg = path.replace(/\/$/, '').split('/').pop() || '';
  return path.split('/').filter(Boolean).length >= 2 && /-/.test(seg) && seg.length > 12;
}

// The site's own map of itself, one level of index followed.
export async function discover(base, feedOverride) {
  const origin = new URL(base).origin;
  const tried = [];
  const found = new Map(); // url -> lastmod

  if (feedOverride) {
    const f = await get(feedOverride, 'application/rss+xml,application/xml,text/xml');
    tried.push({ source: feedOverride, status: f.status, note: f.status === 0 ? 'fetch failed' : String(f.status) });
    if (f.ok) feedLinks(f.text).forEach((u) => { if (!found.has(u)) found.set(u, null); });
    if (found.size) return { origin, tried, urls: Array.from(found.entries()).map(([url, lastmod]) => ({ url, lastmod })) };
  }

  const note = (r) => (r.status === 0 ? 'fetch failed: ' + String(r.error || 'no detail').slice(0, 80) : String(r.status));
  for (const path of ['/sitemap.xml', '/sitemap_index.xml', '/sitemap-index.xml']) {
    const r = await get(origin + path, 'application/xml,text/xml');
    tried.push({ source: origin + path, status: r.status, note: note(r) });
    if (!r.ok || !/<(urlset|sitemapindex)/i.test(r.text)) continue;
    const children = /<sitemapindex/i.test(r.text) ? locs(r.text).slice(0, MAX_SITEMAPS) : [];
    if (children.length) {
      for (const child of children) {
        const c = await get(child, 'application/xml,text/xml');
        tried.push({ source: child, status: c.status, note: note(c) });
        if (!c.ok) continue;
        const lm = lastmods(c.text);
        locs(c.text).forEach((u) => { if (!found.has(u)) found.set(u, lm[u] || null); });
        if (found.size >= MAX_URLS_SCANNED) break;
      }
    } else {
      const lm = lastmods(r.text);
      locs(r.text).forEach((u) => { if (!found.has(u)) found.set(u, lm[u] || null); });
    }
    if (found.size) break;
  }

  if (!found.size) {
    for (const path of ['/feed', '/rss', '/rss.xml', '/feed.xml', '/blog/feed', '/blog/rss.xml', '/news/feed']) {
      const r = await get(origin + path, 'application/rss+xml,application/xml,text/xml');
      tried.push({ source: origin + path, status: r.status, note: note(r) });
      if (!r.ok) continue;
      const links = feedLinks(r.text);
      links.forEach((u) => { if (!found.has(u)) found.set(u, null); });
      if (found.size) break;
    }
  }

  return { origin, tried, urls: Array.from(found.entries()).map(([url, lastmod]) => ({ url, lastmod })) };
}

// ── the write half ─────────────────────────────────────────────────────────
//
// The summarise-and-store step is a port of api/kb.js action=ingest: fetch the
// page, strip it to text, take title and author, one LLM call for the summary,
// then the row is written and updated. The row identity and the columns are the
// repo's own, so the assistant reads these exactly like anything an operator
// pasted in.

export function stripHtml(html) {
  if (!html) return '';
  let s = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<aside[\s\S]*?<\/aside>/gi, ' ')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ');
  s = s.replace(/<\/?[a-z][^>]*>/gi, ' ');
  s = s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  return s.replace(/\s+/g, ' ').trim().slice(0, 50000);
}

export function extractTitle(html) {
  const m = /<title[^>]*>([^<]+)<\/title>/i.exec(html || '');
  if (m) return m[1].trim().slice(0, 240);
  const og = /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(html || '');
  return og ? og[1].trim().slice(0, 240) : null;
}

export function extractAuthor(html) {
  const m = /<meta[^>]+name=["']author["'][^>]+content=["']([^"']+)["']/i.exec(html || '');
  if (m) return m[1].trim().slice(0, 120);
  const og = /<meta[^>]+property=["']article:author["'][^>]+content=["']([^"']+)["']/i.exec(html || '');
  return og ? og[1].trim().slice(0, 120) : null;
}

export async function fetchArticle(url) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' });
    const html = await r.text();
    return { ok: r.ok, status: r.status, html: html };
  } catch (e) {
    return { ok: false, status: 0, html: '', error: String((e && e.message) || e) };
  }
}

// One summary per article, on the free Gemini key the Worker already holds. A
// failure returns null and the caller records it; nothing is written half-done.
export async function summarize(env, brandName, text, url) {
  const key = env.GEMINI_API_KEY;
  if (!key) return { error: 'no GEMINI_API_KEY on this Worker' };
  if (!text || text.length < 200) return { error: 'page had too little readable text' };
  const system = [
    `You are the knowledge curator for ${brandName}. You receive raw extracted text from a web page and distill it into a useful reference for the marketing team.`,
    'Be specific. Reference numbers, brand names and frameworks if the page mentions them. Skip headers, ads and navigation.',
    `Summarise only what the page says. Never add a fact about ${brandName} that the page does not contain.`,
    'Return ONE JSON object: {"summary": "60-120 words", "key_points": ["up to 5 short strings"], "tags": ["1-5 short lowercase tags"]}',
  ].join('\n');
  const user = `URL: ${url}\n\nExtracted text:\n"""\n${text.slice(0, 30000)}\n"""`;
  const notes = [];
  // gemini-flash-latest answers on this project's keys; gemini-2.0-flash and
  // gemini-2.5-flash-lite both answer 404 ("no longer available") for new users,
  // which is what every summary failed on the first runs.
  for (const model of ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash']) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 700, responseMimeType: 'application/json' },
        }),
      });
      const t = await r.text();
      if (!r.ok) { notes.push(model + ' HTTP ' + r.status + ' ' + t.replace(/\s+/g, ' ').slice(0, 120)); continue; }
      const data = JSON.parse(t);
      const parts = (((data.candidates || [])[0] || {}).content || {}).parts || [];
      const raw = parts.map((p) => p.text || '').join('').trim();
      if (!raw) { notes.push(model + ' empty completion'); continue; }
      let j = null;
      try { j = JSON.parse(raw); } catch { j = null; }
      if (!j || !j.summary) continue;
      return {
        model: model,
        summary: String(j.summary).slice(0, 2000),
        key_points: Array.isArray(j.key_points) ? j.key_points.slice(0, 8).map(String) : [],
        tags: Array.isArray(j.tags) ? j.tags.slice(0, 6).map((x) => String(x).toLowerCase()) : [],
      };
    } catch (e) { notes.push(model + ' threw ' + String((e && e.message) || e).slice(0, 80)); }
  }
  return { error: 'every summary model refused: ' + notes.join(' | ').slice(0, 400) };
}
