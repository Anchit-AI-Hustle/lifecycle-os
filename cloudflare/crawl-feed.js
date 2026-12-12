// The catalog refresh, ported narrow: the store's own public product feed.
//
// Why this shape. The Vercel handler (api/_shared/catalog-import.js) runs a
// four-route crawler (feed, sitemap, crawl, pages) across a 3,000-line module
// plus a scope module and an SSRF guard, and its bundle is 49.6 MB, five times
// the Worker limit. So this port keeps only the route that matters for the
// stores in this project, the one the repo calls `feed`: Shopify's public
// /products.json, which every Shopify store answers without a key. The mapping
// below is a port of the repo's own rowFromFeed, field for field, so the rows
// land in brand_catalog_merge in the shape the rest of the app already reads.
//
// Safety rules, deliberately conservative:
//   - p_complete is ALWAYS false. A complete run is what marks products the
//     store dropped as stale; getting that wrong would hide a brand's catalogue,
//     so this port never claims completion.
//   - ROW_CAP bounds what one run may add. A cap that stops mid-crawl leaves a
//     cursor behind, which is exactly how the Lenskart import got stranded, so
//     this port writes NO cursor: it is a bounded top-up, not a resumable crawl.
//   - PAUSED_WORKSPACES (in cron-api.js) are never touched.
//   - If the row count in the project passes ROW_STOP, the run stops before the
//     next store instead of finishing for completeness.

export const ROW_CAP = 300;
export const ROW_STOP = 14000;
export const PER_STORE = 150;

const CURRENCY = { IN: 'INR', IND: 'INR', INDIA: 'INR', US: 'USD', USA: 'USD', GB: 'GBP', UK: 'GBP', AE: 'AED', SA: 'SAR', EU: 'EUR', EUROPE: 'EUR', GLOBAL: 'USD' };
const UA = 'Mozilla/5.0 (compatible; lifecycle-os-catalog/1.0; +https://lifecycle-os.anchit-tandon.com)';

const str = (v, max) => {
  const s = v == null ? '' : String(v).trim();
  return s ? s.slice(0, max) : '';
};
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function storePath(base, path) {
  const url = new URL(base);
  url.pathname = url.pathname.replace(/\/+$/, '') + path;
  url.hash = '';
  return url;
}

// Port of rowFromFeed (api/_shared/catalog-import.js:722). Same fields, same
// caps, same nulls. If the repo's mapping changes, this must change with it.
export function rowFromFeed(p, { region, base, currency, feedUrl }) {
  const title = str(p && p.title, 300);
  if (!title) return null;
  const variants = (Array.isArray(p.variants) ? p.variants : []).slice(0, 100).map((v) => ({
    id: v && v.id != null ? String(v.id) : null,
    sku: str(v && v.sku, 120) || null,
    title: str(v && v.title, 120) || null,
    price: num(v && v.price),
    compare_at: num(v && v.compare_at_price),
    available: typeof (v && v.available) === 'boolean' ? v.available : null,
  }));
  const images = (Array.isArray(p.images) ? p.images : [])
    .map((im) => {
      const raw = im && (im.src || im.url);
      if (!raw) return null;
      try { return new URL(raw, base).href; } catch { return null; }
    })
    .filter(Boolean)
    .slice(0, 30);
  const first = variants[0] || {};
  const handle = str(p.handle, 200) || null;
  const anyAvail = variants.some((v) => v.available === true) ? true : (variants.length && variants.every((v) => v.available === false) ? false : null);
  return {
    region,
    title,
    handle,
    sku: str(p.sku, 120) || (p.id != null ? String(p.id) : null),
    description: str(p.body_html, 4000) || null,
    product_type: str(p.product_type, 120) || null,
    collections: [],
    price: first.price != null ? first.price : null,
    compare_at: first.compare_at != null ? first.compare_at : null,
    currency: currency || null,
    image_url: images[0] || null,
    image_urls: images,
    variants,
    product_url: handle ? storePath(base, `/products/${encodeURIComponent(handle)}`).href : null,
    in_stock: anyAvail,
    tags: (Array.isArray(p.tags) ? p.tags : String(p.tags || '').split(',')).map((t) => str(t, 60)).filter(Boolean).slice(0, 30),
    source: 'shopify_public',
    source_url: feedUrl,
    raw: { id: p.id, handle: p.handle, vendor: p.vendor || null, updated_at: p.updated_at || null, options: p.options || [] },
  };
}

// One page of the store's own feed. A store that does not answer with products
// is reported, not retried and not guessed at.
export async function feedPage(base, page, limit) {
  // Build the query properly: putting "?limit=" inside pathname percent-encodes
  // the question mark and every store answers 404.
  const u = storePath(base, '/products.json');
  u.searchParams.set('limit', String(limit));
  u.searchParams.set('page', String(page));
  const url = u.href;
  const r = await fetch(url, { headers: { accept: 'application/json', 'user-agent': UA }, redirect: 'follow' });
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = null; }
  const products = (data && Array.isArray(data.products)) ? data.products : null;
  return { url, status: r.status, ok: r.ok && !!products, products: products || [], notJson: !data };
}

export function regionOf(w) {
  const src = w.catalog_source || {};
  const imp = w.catalog_import || {};
  return String(src.region || imp.region || (Array.isArray(w.regions) && w.regions[0]) || 'in').toLowerCase();
}

export function currencyOf(region) {
  const r = String(region || '').toUpperCase();
  return CURRENCY[r] || null;
}
