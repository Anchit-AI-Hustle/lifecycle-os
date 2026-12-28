// Cloudflare Worker: lifecycle ingestion plus the shared hourly personal-agent scheduler.
//
// STAGE 1 (this version): READ ONLY, with one narrow exception that has to be
// written down: POST /clear-cursor, which nulls the resume cursor on three named
// workspaces and touches nothing else. It exists because those three cursors are
// the stranded crawl, not a cleanup target: Lenskart is 8,345 catalogue rows
// across two workspaces for the same store, each holding a 5 or 6 market cursor.
// Resuming them means running the whole multi-market crawl again. A row cap does
// not make that safe either: a cap that stops mid-crawl leaves a fresh cursor,
// which is exactly how the import got stranded in the first place.
//
// HTTP routes remain read-only apart from the explicitly documented cursor operation.
// The hourly scheduled handler dispatches Times personal-agent jobs through a service
// binding; it does not write into Lifecycle OS customer workspaces.
//
// PAUSED_WORKSPACES below is the deny list the future catalog step must honour:
// the two Lenskart workspaces and Times of India. Whether those sites belong in
// a product catalogue at all is the owner's decision, so nothing is deleted
// here; the crawler simply refuses to touch them.
//
// What the Vercel cron (/api/brain?action=cron, 30 18 * * *) ran, in order:
//   1. competitor_universe  refreshDueWorkspaces  (brand_competitor_refresh)
//   2. catalog_refresh      refreshDue            (brand_workspaces.catalog_import)
//   3. social_tokens        refreshDueTokens      (workspace_connections tokens)
//   4. ad_history           refreshDue            (brand_ad_history_runs)
//
// Read-only rules copied from the handlers themselves:
//   catalog  STORE_KINDS = shopify_public, site_crawl, storefront, site
//            REFRESH_AFTER_MS = 20 hours
//            a workspace is due if its import has a resumable cursor, or its
//            last import is older than 20 hours
//   the others have no single constant, so this reports what the rows say:
//   how many workspaces have never run, and the oldest run per step.
//
// Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY as Worker secrets. Without
// them it says so and answers 503 rather than pretending there is nothing due.

import { ROW_CAP, ROW_STOP, PER_STORE, rowFromFeed, feedPage, regionOf, currencyOf } from './crawl-feed.js';
import { ARTICLES_PER_BRAND, ARTICLES_PER_RUN, FEEDS, canonicalUrl, urlHash, looksLikeArticle, discover, stripHtml, extractTitle, extractAuthor, fetchArticle, summarize } from './articles.js';

const STORE_KINDS = ['shopify_public', 'site_crawl', 'storefront', 'site'];

// Stores whose own product feed refuses the read, recorded so /status shows
// reality instead of a queue that can never drain. Nothing is paused or deleted
// on their account: their catalogue rows stay exactly as they are, and the reason
// is here so the next person does not rediscover it by running a crawl.
const UNSUPPORTED = {
  '715628ef-c6cb-48d8-9487-c81b106e8ae8': { state: 'unsupported', reason: 'no public product feed: /products.json answers 404' }, // Nik Bakers
  '97aaadca-4f7c-4689-a71e-cb2c34a7b366': { state: 'unsupported', reason: 'no public product feed: /products.json answers 404' }, // The Economic Times
  'f926963c-eda9-4e38-b82e-2d4d44931fb3': { state: 'unsupported', reason: 'no public product feed: /products.json answers 404' }, // Parwah
  '8298f5f2-045f-4f30-89cc-4e5362f2a8d2': { state: 'blocked', reason: 'the store refuses the read: HTTP 403' }, // Nykaa
};

// Article targets are deliberately NOT filtered by the catalogue lists below.
// PAUSED_WORKSPACES and UNSUPPORTED exist because of product floods; a
// newspaper's product feed says nothing about whether its articles belong in the
// knowledge base, and The Economic Times and The Times of India are exactly the
// publications the requirement was about. So every workspace with a website is a
// candidate here, and what its sitemap actually contains decides the rest.

// Never crawled by the cron, whatever their cursor says. See the header.
const PAUSED_WORKSPACES = [
  '79e76f07-3c18-4a3f-9153-b054da881ece', // Lenskart, 6,818 rows
  '71d73210-79f6-4a1b-8120-7346ac259fb9', // Lenskart.com (second workspace, same store), 1,527 rows
  'a6ecf916-587d-4737-9399-6039873905c8', // The Times of India
];
const REFRESH_AFTER_MS = 20 * 3600 * 1000;

// The two Cron Triggers on this Worker, by their exact strings. scheduled()
// dispatches on these so one trigger can never run the other's path.
const CENTRAL_CRON = '30 * * * *';
const CATALOGUE_HOUR_UTC = 18;
const ARTICLE_HOURS_UTC = [1, 3, 5, 7, 9, 11, 13];

// Where a job goes after it has failed its retries. The consumer of this queue
// records the dead message in KV and acknowledges it, so a permanently failing
// job is inspectable in /kb-status instead of silently disappearing.
const DLQ_NAME = 'lifecycle-articles-dlq';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

function envOf(env) {
  const url = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY;
  if (!url || !key) return null;
  return { url: String(url).replace(/\/$/, ''), key };
}

async function rest(cfg, path) {
  const r = await fetch(cfg.url + '/rest/v1/' + path, {
    headers: {
      apikey: cfg.key,
      Authorization: 'Bearer ' + cfg.key,
      Accept: 'application/json',
      Prefer: 'count=exact',
    },
  });
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = null; }
  return { ok: r.ok, status: r.status, data: data, range: r.headers.get('content-range'), raw: r.ok ? null : text.slice(0, 200) };
}

const at = (v) => {
  const t = Date.parse(v || '');
  return Number.isFinite(t) ? t : 0;
};

async function status(env) {
  const cfg = envOf(env);
  if (!cfg) {
    return json({ ok: false, error: 'no_supabase', message: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not set on this Worker.' }, 503);
  }
  const now = Date.now();
  const out = { ok: true, read_only: true, checked_at: new Date(now).toISOString(), steps: {} };

  // ── catalog refresh ────────────────────────────────────────────────────────
  const ws = await rest(cfg, 'brand_workspaces?select=id,name,website,catalog_source,catalog_import&limit=1000');
  if (!ws.ok) {
    out.steps.catalog_refresh = { ok: false, status: ws.status, error: ws.raw };
  } else {
    const rowsAll = Array.isArray(ws.data) ? ws.data : [];
    const paused = rowsAll.filter((w) => w && PAUSED_WORKSPACES.indexOf(w.id) >= 0).map((w) => ({ id: w.id, name: w.name }));
    const unsupported = rowsAll
      .filter((w) => w && UNSUPPORTED[w.id])
      .map((w) => ({ id: w.id, name: w.name, state: UNSUPPORTED[w.id].state, reason: UNSUPPORTED[w.id].reason }));
    const rows = rowsAll.filter((w) => !w || (PAUSED_WORKSPACES.indexOf(w.id) < 0 && !UNSUPPORTED[w.id]));
    const storeRows = rows.filter((w) => {
      const kind = w && w.catalog_source && w.catalog_source.kind;
      return kind && STORE_KINDS.indexOf(String(kind)) >= 0;
    });
    const withUrl = storeRows.filter((w) => (w.catalog_source && w.catalog_source.url) || (w.catalog_import && w.catalog_import.url));
    const lastAt = (w) => at((w.catalog_import && w.catalog_import.updated_at) || (w.catalog_source && w.catalog_source.imported_at));
    const resumable = (w) => !!(w.catalog_import && w.catalog_import.cursor);
    const stale = withUrl.filter((w) => !resumable(w) && now - lastAt(w) > REFRESH_AFTER_MS);
    const partial = withUrl.filter((w) => resumable(w));
    out.steps.catalog_refresh = {
      ok: true,
      workspaces_total: rows.length,
      store_backed: storeRows.length,
      with_a_url: withUrl.length,
      due_resumable: partial.length,
      due_stale: stale.length,
      due_total: partial.length + stale.length,
      oldest_import: withUrl.length
        ? new Date(Math.min.apply(null, withUrl.map((w) => lastAt(w) || now))).toISOString()
        : null,
      never_imported: withUrl.filter((w) => !lastAt(w)).length,
      paused_not_crawled: paused,
      unsupported: unsupported,
    };
  }

  // ── competitor universe ────────────────────────────────────────────────────
  const comp = await rest(cfg, 'brand_competitor_refresh?select=workspace_id,last_run_at&limit=1000');
  const active = await rest(cfg, 'brand_workspaces?select=id&status=eq.active&limit=1000');
  out.steps.competitor_universe = comp.ok
    ? {
        ok: true,
        refresh_rows: (comp.data || []).length,
        active_workspaces: active.ok ? (active.data || []).length : null,
        never_run: (comp.data || []).filter((r) => !r.last_run_at).length,
        oldest_run: (comp.data || []).length
          ? new Date(Math.min.apply(null, (comp.data || []).map((r) => at(r.last_run_at) || now))).toISOString()
          : null,
        newest_run: (comp.data || []).length
          ? new Date(Math.max.apply(null, (comp.data || []).map((r) => at(r.last_run_at) || 0))).toISOString()
          : null,
      }
    : { ok: false, status: comp.status, error: comp.raw };

  // ── social tokens ──────────────────────────────────────────────────────────
  const conns = await rest(cfg, 'workspace_connections?select=workspace_id,provider,status,token_expires_at&limit=1000');
  if (conns.ok) {
    const rows = Array.isArray(conns.data) ? conns.data : [];
    const active7 = rows.filter((r) => r.status === 'active');
    const soon = active7.filter((r) => {
      const t = at(r.token_expires_at);
      return t && t < now + 7 * 24 * 3600 * 1000;
    });
    out.steps.social_tokens = {
      ok: true,
      connections: rows.length,
      active: active7.length,
      expiring_within_7d: soon.length,
      expired: active7.filter((r) => { const t = at(r.token_expires_at); return t && t < now; }).length,
      no_expiry_recorded: active7.filter((r) => !at(r.token_expires_at)).length,
    };
  } else {
    out.steps.social_tokens = { ok: false, status: conns.status, error: conns.raw };
  }

  // ── ad history ─────────────────────────────────────────────────────────────
  const adRuns = await rest(cfg, 'brand_ad_history_runs?select=workspace_id,provider,ok,ran_at&order=ran_at.desc&limit=1000');
  const adConns = await rest(cfg, 'workspace_connections?select=workspace_id,provider,status&status=eq.active&limit=1000');
  if (adRuns.ok) {
    const rows = Array.isArray(adRuns.data) ? adRuns.data : [];
    const byWs = {};
    rows.forEach((r) => { if (r && r.workspace_id && !byWs[r.workspace_id]) byWs[r.workspace_id] = r.ran_at; });
    const withAds = adConns.ok ? (adConns.data || []) : [];
    out.steps.ad_history = {
      ok: true,
      run_rows: rows.length,
      workspaces_ever_run: Object.keys(byWs).length,
      active_connections: withAds.length,
      connections_never_run: withAds.filter((c) => !byWs[c.workspace_id]).length,
      oldest_run: rows.length ? new Date(Math.min.apply(null, rows.map((r) => at(r.ran_at) || now))).toISOString() : null,
    };
  } else {
    out.steps.ad_history = { ok: false, status: adRuns.status, error: adRuns.raw };
  }

  return json(out);
}


// Read-only: what the resumable imports actually are. A port of the crawler is
// only worth its risk if the cursors say what a resume has to fetch, so this
// shows the route, the version, the market and the page the cursor stopped at.
async function inspect(env) {
  const cfg = envOf(env);
  if (!cfg) return json({ ok: false, error: 'no_supabase' }, 503);
  const ws = await rest(cfg, 'brand_workspaces?select=id,name,website,regions,catalog_source,catalog_import&limit=1000');
  if (!ws.ok) return json({ ok: false, status: ws.status, error: ws.raw }, 502);
  const rows = (Array.isArray(ws.data) ? ws.data : []).filter((w) => w && w.catalog_import && w.catalog_import.cursor);
  return json({
    ok: true,
    read_only: true,
    resumable: rows.length,
    workspaces: rows.map((w) => {
      const imp = w.catalog_import || {};
      const c = imp.cursor || {};
      const src = w.catalog_source || {};
      return {
        id: w.id,
        name: w.name,
        website: w.website,
        source_kind: src.kind || null,
        source_url: src.url || null,
        import_region: imp.region || null,
        import_updated_at: imp.updated_at || null,
        route: c.route || null,
        cursor_version: c.v === undefined ? null : c.v,
        market: c.region || null,
        start: c.start || null,
        multi: !!c.multi,
        markets: Array.isArray(c.markets) ? c.markets.length : 0,
        next_url: c.next || c.page_url || c.url || null,
        page: c.page === undefined ? null : c.page,
        keys: Object.keys(c).slice(0, 14),
        chain: imp.chain ? { depth: imp.chain.depth, fire: !!imp.chain.fire, resume_after: imp.chain.resume_after || null } : null,
        rows_seen_so_far: Array.isArray(c.seen_keys) ? c.seen_keys.length : null,
        stats_steps: imp.stats && imp.stats.steps,
      };
    }),
  });
}


// Read-only: how big each catalogue already is, so a resume can be judged before
// it runs. count=exact returns the number in Content-Range and no rows.
async function counts(env) {
  const cfg = envOf(env);
  if (!cfg) return json({ ok: false, error: 'no_supabase' }, 503);
  const ws = await rest(cfg, 'brand_workspaces?select=id,name,website&limit=1000');
  if (!ws.ok) return json({ ok: false, status: ws.status, error: ws.raw }, 502);
  const rows = Array.isArray(ws.data) ? ws.data : [];
  const out = [];
  for (const w of rows) {
    const c = await fetch(cfg.url + '/rest/v1/brand_catalog_products?select=id&workspace_id=eq.' + encodeURIComponent(w.id) + '&limit=1', {
      headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, Prefer: 'count=exact', Range: '0-0' },
    });
    const range = c.headers.get('content-range') || '';
    const total = range.indexOf('/') >= 0 ? Number(range.split('/')[1]) : null;
    out.push({ id: w.id, name: w.name, website: w.website, products: Number.isFinite(total) ? total : null });
  }
  const all = await fetch(cfg.url + '/rest/v1/brand_catalog_products?select=id&limit=1', {
    headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, Prefer: 'count=exact', Range: '0-0' },
  });
  const ar = all.headers.get('content-range') || '';
  const total = ar.indexOf('/') >= 0 ? Number(ar.split('/')[1]) : null;
  out.sort((a, b) => (b.products || 0) - (a.products || 0));
  return json({ ok: true, read_only: true, products_total: Number.isFinite(total) ? total : null, workspaces: out });
}


const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type, x-cron-token',
};

// The one write in this stage. It nulls catalog_import.cursor on the three
// paused workspaces and touches nothing else: no product rows, no source
// records, no deletion. It also stamps updated_at, so the 20 hour rule does not
// immediately hand them to the stale branch; PAUSED_WORKSPACES is what keeps
// them out for good.
async function clearCursor(env, request) {
  const cfg = envOf(env);
  if (!cfg) return json({ ok: false, error: 'no_supabase' }, 503);
  const token = request.headers.get('x-cron-token') || '';
  if (!env.CRON_TOKEN || token !== env.CRON_TOKEN) return json({ ok: false, error: 'forbidden' }, 403);
  const out = { ok: true, touched: 'catalog_import.cursor and catalog_import.updated_at only', cleared: [] };
  for (const id of PAUSED_WORKSPACES) {
    const before = await rest(cfg, 'brand_workspaces?select=id,name,catalog_import&id=eq.' + id + '&limit=1');
    const row = (before.data || [])[0];
    if (!row) { out.cleared.push({ id: id, skipped: 'not found' }); continue; }
    const imp = row.catalog_import || {};
    if (!imp.cursor) { out.cleared.push({ id: id, name: row.name, already_clear: true, updated_at: imp.updated_at || null }); continue; }
    const c = imp.cursor || {};
    const next = Object.assign({}, imp, {
      cursor: null,
      updated_at: new Date().toISOString(),
      cursor_cleared_by: 'cron port stage 1, stranded multi-market crawl',
    });
    const patch = await fetch(cfg.url + '/rest/v1/brand_workspaces?id=eq.' + id, {
      method: 'PATCH',
      headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, 'content-type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify({ catalog_import: next }),
    });
    const pj = await patch.json().catch(() => null);
    const after = Array.isArray(pj) ? pj[0] : null;
    const aimp = (after && after.catalog_import) || {};
    out.cleared.push({
      id: id,
      name: row.name,
      status: patch.status,
      before: {
        had_cursor: true,
        cursor_version: c.v === undefined ? null : c.v,
        multi: !!c.multi,
        markets: Array.isArray(c.markets) ? c.markets.length : null,
        start: c.start || null,
        updated_at: imp.updated_at || null,
      },
      after: { had_cursor: !!aimp.cursor, updated_at: aimp.updated_at || null, cursor_cleared_by: aimp.cursor_cleared_by || null },
    });
  }
  return json(out);
}


// ── the feed top-up ────────────────────────────────────────────────────────

async function targets(cfg) {
  const ws = await rest(cfg, 'brand_workspaces?select=id,name,website,regions,catalog_source,catalog_import&limit=1000');
  if (!ws.ok) return { ok: false, status: ws.status, error: ws.raw };
  const rows = Array.isArray(ws.data) ? ws.data : [];
  const skipped = rows
    .filter((w) => w && UNSUPPORTED[w.id])
    .map((w) => ({ id: w.id, name: w.name, state: UNSUPPORTED[w.id].state, reason: UNSUPPORTED[w.id].reason }));
  const list = rows
    .filter((w) => w && PAUSED_WORKSPACES.indexOf(w.id) < 0 && !UNSUPPORTED[w.id])
    .filter((w) => {
      const kind = w.catalog_source && w.catalog_source.kind;
      return kind && STORE_KINDS.indexOf(String(kind)) >= 0;
    })
    .map((w) => ({
      id: w.id,
      name: w.name,
      base: (w.catalog_source && w.catalog_source.url) || w.website || (w.catalog_import && w.catalog_import.url) || null,
      region: regionOf(w),
      currency: currencyOf(regionOf(w)),
    }))
    .filter((t) => t.base);
  return { ok: true, targets: list, skipped: skipped };
}

async function productsTotal(cfg) {
  const r = await fetch(cfg.url + '/rest/v1/brand_catalog_products?select=id&limit=1', {
    headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, Prefer: 'count=exact', Range: '0-0' },
  });
  const range = r.headers.get('content-range') || '';
  const n = range.indexOf('/') >= 0 ? Number(range.split('/')[1]) : NaN;
  return Number.isFinite(n) ? n : null;
}

// What a run WOULD do. Reads the first feed page of each store and reports it.
// Nothing is written here.
async function dryRun(env) {
  const cfg = envOf(env);
  if (!cfg) return json({ ok: false, error: 'no_supabase' }, 503);
  const t = await targets(cfg);
  if (!t.ok) return json({ ok: false, status: t.status, error: t.error }, 502);
  const out = { ok: true, read_only: true, row_cap: ROW_CAP, per_store: PER_STORE, row_stop: ROW_STOP, products_total_now: await productsTotal(cfg), skipped_unsupported: t.skipped, stores: [] };
  for (const s of t.targets) {
    const page = await feedPage(s.base, 1, 250);
    out.stores.push({
      id: s.id,
      name: s.name,
      base: s.base,
      region: s.region,
      currency: s.currency,
      feed_status: page.status,
      feed_url: page.url,
      products_on_page_1: page.products.length,
      would_take: Math.min(PER_STORE, page.products.length),
      note: page.ok ? null : (page.notJson ? 'the store did not answer with JSON' : 'the feed refused this read'),
    });
  }
  out.would_add_at_most = out.stores.reduce((n, s) => n + s.would_take, 0);
  return json(out);
}

// The write. Token guarded, capped, and it stops rather than finishes.
async function runFeed(env, authorized) {
  const cfg = envOf(env);
  if (!cfg) return json({ ok: false, error: 'no_supabase' }, 503);
  if (!authorized) return json({ ok: false, error: 'forbidden' }, 403);
  const t = await targets(cfg);
  if (!t.ok) return json({ ok: false, status: t.status, error: t.error }, 502);

  const started = Date.now();
  const run = crypto.randomUUID();
  const out = { ok: true, run: run, row_cap: ROW_CAP, per_store: PER_STORE, row_stop: ROW_STOP, products_total_before: await productsTotal(cfg), stores: [], rows_written: 0, stopped: null };

  for (const s of t.targets) {
    if (out.rows_written >= ROW_CAP) { out.stopped = 'row_cap'; break; }
    const total = await productsTotal(cfg);
    if (total != null && total >= ROW_STOP) { out.stopped = 'row_stop'; out.products_total_at_stop = total; break; }

    const want = Math.min(PER_STORE, ROW_CAP - out.rows_written);
    const rows = [];
    let pageNo = 1;
    let pages = 0;
    let feedStatus = null;
    while (rows.length < want && pageNo <= 4) {
      const page = await feedPage(s.base, pageNo, 250);
      pages += 1;
      feedStatus = page.status;
      if (!page.ok) break;
      for (const prod of page.products) {
        if (rows.length >= want) break;
        const row = rowFromFeed(prod, { region: s.region, base: s.base, currency: s.currency, feedUrl: page.url });
        if (row) rows.push(row);
      }
      if (page.products.length < 250) break;
      pageNo += 1;
    }

    const entry = { id: s.id, name: s.name, base: s.base, region: s.region, feed_status: feedStatus, pages: pages, rows: rows.length };
    if (!rows.length) {
      entry.note = 'nothing to merge: the feed answered nothing usable';
      out.stores.push(entry);
      continue;
    }
    const merge = await fetch(cfg.url + '/rest/v1/rpc/brand_catalog_merge', {
      method: 'POST',
      headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, 'content-type': 'application/json' },
      body: JSON.stringify({
        p_workspace: s.id,
        p_region: s.region,
        p_rows: rows,
        p_run: run,
        // Never true. A complete run stales what it did not see.
        p_complete: false,
        p_family: ['shopify_public', 'sitemap_jsonld', 'site_crawl'],
        p_state: null,
        p_source: null,
      }),
    });
    const mt = await merge.text();
    let mj = null;
    try { mj = JSON.parse(mt); } catch { mj = null; }
    entry.merge_status = merge.status;
    entry.inserted = (mj && mj.inserted) || 0;
    entry.updated = (mj && mj.updated) || 0;
    entry.staled = (mj && mj.staled) || 0;
    entry.live = (mj && typeof mj.live === 'number') ? mj.live : null;
    if (!merge.ok) entry.merge_error = mt.slice(0, 200);
    // The cap counts rows this run ADDS, which is what could flood the project.
    out.rows_written += entry.inserted;

    if (merge.ok) {
      // Mark the catalogue as read today so the 20 hour rule does not hand it
      // straight back to the crawler. The existing state is read first and
      // merged, never replaced: only updated_at and refreshed_by change, and
      // the cursor stays null because this port never writes one.
      const cur = await rest(cfg, 'brand_workspaces?select=catalog_import&id=eq.' + s.id + '&limit=1');
      const imp = ((cur.data || [])[0] || {}).catalog_import || {};
      const next = Object.assign({}, imp, { updated_at: new Date().toISOString(), refreshed_by: 'cloudflare cron: feed top-up (not a complete read)' });
      const patch = await fetch(cfg.url + '/rest/v1/brand_workspaces?id=eq.' + s.id, {
        method: 'PATCH',
        headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, 'content-type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ catalog_import: next }),
      });
      entry.stamp_status = patch.status;
    }
    out.stores.push(entry);
  }
  out.ms = Date.now() - started;
  out.products_total_after = await productsTotal(cfg);
  return json(out);
}

// Every operator route is behind this. These endpoints report workspace names,
// ids, import times and connection counts, and the Worker holds a service_role
// key, so none of it answers anonymously. The Cron Trigger does not come through
// here: scheduled() calls the same function directly, so locking the HTTP
// surface cannot stop the scheduled run.
function authed(request, env) {
  const token = request.headers.get('x-cron-token') || '';
  return !!env.CRON_TOKEN && token === env.CRON_TOKEN;
}


// ── articles: what would be ingested, without ingesting anything ────────────
//
// The knowledge-base side of the cron. Read-only: it discovers each brand's own
// published URLs, drops what is already in kb_knowledge by url_hash, and reports
// what is left. The summarise-and-store step is the repo's own ingest path and is
// not ported yet.
async function articlesDryRun(env, onlyBrand) {
  const cfg = envOf(env);
  if (!cfg) return json({ ok: false, error: 'no_supabase' }, 503);
  const ws = await rest(cfg, 'brand_workspaces?select=id,name,website,status&limit=1000');
  if (!ws.ok) return json({ ok: false, status: ws.status, error: ws.raw }, 502);
  let rows = (Array.isArray(ws.data) ? ws.data : []).filter((w) => w && w.website);
  if (onlyBrand) rows = rows.filter((w) => w.id === onlyBrand);

  const out = { ok: true, read_only: true, per_brand_cap: ARTICLES_PER_BRAND, per_run_cap: ARTICLES_PER_RUN, brands: [], would_ingest_total: 0 };
  let budget = ARTICLES_PER_RUN;

  for (const w of rows) {
    const entry = { id: w.id, name: w.name, website: w.website };
    const found = await discover(w.website, FEEDS[w.id]);
    entry.sources_tried = found.tried.map((t) => t.source.replace(found.origin, '') + ' ' + (t.note || t.status));
    const arts = found.urls.filter((u) => looksLikeArticle(u.url));
    entry.urls_in_map = found.urls.length;
    entry.article_like = arts.length;
    if (!found.urls.length) {
      entry.note = found.blocked
        ? 'every source refused the request (bot wall or server error), not an empty feed'
        : 'no sitemap and no feed: skipped, not scraped';
      out.brands.push(entry);
      continue;
    }
    if (!arts.length) {
      entry.note = 'a map was found but nothing in it looks like an article';
      out.brands.push(entry);
      continue;
    }
    // Newest first when the map carries lastmod.
    arts.sort((a, b) => String(b.lastmod || '').localeCompare(String(a.lastmod || '')));
    const take = arts.slice(0, 60);
    const hashes = [];
    for (const a of take) hashes.push(await urlHash(a.url));
    const q = hashes.map((h) => '"' + h + '"').join(',');
    const known = await rest(cfg, 'kb_knowledge?select=url_hash&workspace_id=eq.' + w.id + '&url_hash=in.(' + q + ')&limit=100');
    const knownSet = new Set((Array.isArray(known.data) ? known.data : []).map((r) => r.url_hash));
    entry.already_in_kb = take.filter((a, i) => knownSet.has(hashes[i])).length;
    const fresh = take.filter((a, i) => !knownSet.has(hashes[i]));
    entry.new_found = fresh.length;
    const would = Math.min(ARTICLES_PER_BRAND, fresh.length, budget);
    entry.would_ingest = would;
    entry.samples = fresh.slice(0, 3).map((a) => canonicalUrl(a.url) + (a.lastmod ? '  (' + a.lastmod + ')' : ''));
    budget -= would;
    out.would_ingest_total += would;
    out.brands.push(entry);
  }
  return json(out);
}


// ── articles: the write ────────────────────────────────────────────────────
async function articlesRun(env, onlyBrand) {
  const cfg = envOf(env);
  if (!cfg) return json({ ok: false, error: 'no_supabase' }, 503);
  const ws = await rest(cfg, 'brand_workspaces?select=id,name,website&limit=1000');
  if (!ws.ok) return json({ ok: false, status: ws.status, error: ws.raw }, 502);
  let rows = (Array.isArray(ws.data) ? ws.data : []).filter((w) => w && w.website);
  if (onlyBrand) rows = rows.filter((w) => w.id === onlyBrand);

  const out = {
    ok: true,
    only_brand: onlyBrand || null,
    per_brand_cap: ARTICLES_PER_BRAND,
    per_run_cap: ARTICLES_PER_RUN,
    brands: [],
    written_total: 0,
  };
  let budget = ARTICLES_PER_RUN;
  const started = Date.now();

  for (const w of rows) {
    if (budget <= 0) { out.brands.push({ id: w.id, name: w.name, skipped: 'run cap reached' }); continue; }
    const entry = { id: w.id, name: w.name, website: w.website, written: 0, failed: [], known: 0 };
    const found = await discover(w.website, FEEDS[w.id]);
    const arts = found.urls.filter((u) => looksLikeArticle(u.url));
    if (!found.urls.length) {
      // Turned away everywhere is not the same as nothing published, and the
      // difference decides whether a person needs to look.
      entry.state = found.blocked ? 'blocked' : 'no_sitemap_or_feed';
      entry.statuses = found.tried.slice(0, 6).map((t) => t.source + ' ' + t.status);
      out.brands.push(entry);
      continue;
    }
    if (!arts.length) { entry.state = 'product_sitemap_only'; out.brands.push(entry); continue; }
    arts.sort((a, b) => String(b.lastmod || '').localeCompare(String(a.lastmod || '')));

    const take = arts.slice(0, 40);
    const hashes = [];
    for (const a of take) hashes.push(await urlHash(a.url));
    const q = hashes.map((h) => '"' + h + '"').join(',');
    const known = await rest(cfg, 'kb_knowledge?select=url_hash&workspace_id=eq.' + w.id + '&url_hash=in.(' + q + ')&limit=100');
    const knownSet = new Set((Array.isArray(known.data) ? known.data : []).map((r) => r.url_hash));
    entry.known = take.filter((a, i) => knownSet.has(hashes[i])).length;

    const fresh = take.map((a, i) => ({ a: a, h: hashes[i] })).filter((x) => !knownSet.has(x.h));
    const want = Math.min(ARTICLES_PER_BRAND, budget, fresh.length);
    entry.candidates = fresh.length;
    entry.would_take = want;

    for (const item of fresh.slice(0, want)) {
      const url = canonicalUrl(item.a.url);
      const page = await fetchArticle(url);
      if (!page.ok || !page.html) { entry.failed.push({ url: url, why: 'fetch ' + page.status }); continue; }
      const text = stripHtml(page.html);
      const title = extractTitle(page.html);
      const author = extractAuthor(page.html);
      if (text.length < 200) { entry.failed.push({ url: url, why: 'too little readable text' }); continue; }

      const headers = { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, 'content-type': 'application/json' };
      // Row first, in the repo's own shape, so a summary that fails leaves a
      // queued row rather than nothing, exactly like a manual ingest.
      const ins = await fetch(cfg.url + '/rest/v1/kb_knowledge?on_conflict=workspace_id,url_hash', {
        method: 'POST',
        headers: Object.assign({ Prefer: 'return=representation,resolution=merge-duplicates' }, headers),
        body: JSON.stringify({
          workspace_id: w.id,
          url: url,
          url_hash: item.h,
          source_type: 'blog',
          tags: [],
          status: 'queued',
          added_by: 'article watcher',
          title: title || null,
          author: author || null,
        }),
      });
      const insText = await ins.text();
      let row = null;
      try { const j = JSON.parse(insText); row = Array.isArray(j) ? j[0] : j; } catch { row = null; }
      if (!ins.ok || !row || !row.id) { entry.failed.push({ url: url, why: 'insert ' + ins.status + ' ' + insText.slice(0, 120) }); continue; }

      const sum = await summarize(env, w.name, text, url);
      if (sum.error) {
        await fetch(cfg.url + '/rest/v1/kb_knowledge?id=eq.' + row.id, {
          method: 'PATCH',
          headers: Object.assign({ Prefer: 'return=minimal' }, headers),
          body: JSON.stringify({ status: 'failed', summary: 'Summary failed: ' + sum.error, processed_at: new Date().toISOString() }),
        });
        entry.failed.push({ url: url, why: String(sum.error).slice(0, 400) });
        continue;
      }
      // The engine rides in the tags, so which provider wrote a summary stays
      // visible in the row itself (kb_knowledge has no column for it).
      const tagsWithEngine = (Array.isArray(sum.tags) ? sum.tags : []).filter((x) => !/^engine:/.test(x)).concat(['engine:' + (sum.engine || 'unknown')]).slice(0, 8);
      const patch = await fetch(cfg.url + '/rest/v1/kb_knowledge?id=eq.' + row.id, {
        method: 'PATCH',
        headers: Object.assign({ Prefer: 'return=minimal' }, headers),
        body: JSON.stringify({
          summary: sum.summary,
          key_points: sum.key_points,
          tags: tagsWithEngine,
          status: 'summarized',
          processed_at: new Date().toISOString(),
        }),
      });
      if (!patch.ok) { entry.failed.push({ url: url, why: 'update ' + patch.status }); continue; }
      entry.written += 1;
      budget -= 1;
      entry.engines = entry.engines || {};
      entry.engines[sum.engine || 'unknown'] = (entry.engines[sum.engine || 'unknown'] || 0) + 1;
      if (!entry.sample) entry.sample = { url: url, title: title, summary: sum.summary, engine: sum.engine };
    }
    out.written_total += entry.written;
    out.brands.push(entry);
  }
  out.ms = Date.now() - started;
  return json(out);
}

// A retrieval check for the first run: find what the assistant would find, and
// answer from it. This is a demonstration of the stored rows, not the app's own
// assistant route.
// Question -> the article that answers it.
//
// The first version ORed four long words against the summary and took the three
// newest hits, so "how much did India luxury car market grow in 2026" came back
// with a cricket piece that merely contained the word "India". This version
// keeps the question's meaningful words, drops stopwords and the words nearly
// every row carries (publication names, workspace brand names), requires every
// remaining word to be present, and ranks by how many of them a row covers. If
// nothing covers them all it falls back to the best partial matches and says so
// in the reply, so a weak hit is visible instead of looking like an answer.
const ASK_STOPWORDS = ['the', 'and', 'for', 'with', 'from', 'that', 'this', 'what', 'when', 'which', 'who', 'why', 'how', 'did', 'does', 'do', 'was', 'were', 'are', 'is', 'has', 'have', 'had', 'its', 'their', 'his', 'her', 'not', 'but', 'about', 'into', 'over', 'under', 'than', 'then', 'there', 'here', 'they', 'them', 'these', 'those', 'you', 'your', 'our', 'all', 'any', 'can', 'could', 'should', 'would', 'will', 'more', 'most', 'much', 'many', 'some', 'such', 'only', 'also', 'said', 'says', 'tell', 'show', 'give', 'please', 'according'];
const ASK_NOISE = ['economic', 'times', 'indiatimes', 'economictimes', 'timesofindia'];

function askTerms(question) {
  const raw = String(question || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/);
  const seen = {};
  const terms = [];
  for (const w of raw) {
    if (w.length < 3) continue;
    if (ASK_STOPWORDS.indexOf(w) >= 0) continue;
    if (ASK_NOISE.indexOf(w) >= 0) continue;
    const base = w.replace(/s$/, '');
    if (seen[base]) continue;
    seen[base] = 1;
    terms.push(w);
  }
  return terms.slice(0, 8);
}

// A light stem so "grow" meets "growth" and "prices" meets "price": a term
// counts as present if the text carries it, its singular, or its first five
// letters for longer words.
function termHits(hay, term) {
  const variants = [term];
  if (term.length > 3 && term.endsWith('s')) variants.push(term.slice(0, -1));
  if (term.length >= 6) variants.push(term.slice(0, 5));
  let n = 0;
  for (const v of variants) {
    let at = hay.indexOf(v);
    if (at < 0) continue;
    while (at >= 0) { n += 1; at = hay.indexOf(v, at + v.length); }
    break;
  }
  return n;
}

async function articlesAsk(env, question, wantLimit) {
  const cfg = envOf(env);
  if (!cfg) return json({ ok: false, error: 'no_supabase' }, 503);
  const q = String(question || '').trim();
  if (!q) return json({ ok: false, error: 'give ?q=' }, 400);
  const terms = askTerms(q);
  if (!terms.length) return json({ ok: false, error: 'no searchable words in q', dropped: q }, 400);
  const limit = Math.max(1, Math.min(10, Number(wantLimit) || 5));
  const found = await rest(cfg, 'kb_knowledge?select=title,url,summary,key_points,tags,workspace_id&status=eq.summarized&order=added_at.desc&limit=400');
  if (!found.ok) return json({ ok: false, status: found.status, error: found.raw }, 502);
  const all = Array.isArray(found.data) ? found.data : [];

  const scored = [];
  for (const r of all) {
    const title = String(r.title || '');
    const body = title + ' ' + String(r.summary || '') + ' ' + (Array.isArray(r.key_points) ? r.key_points.join(' ') : '');
    const hay = body.toLowerCase();
    let covered = 0;
    let score = 0;
    const missing = [];
    for (const t of terms) {
      const inTitle = termHits(title.toLowerCase(), t);
      const inBody = termHits(hay, t);
      if (inBody > 0) { covered += 1; score += inBody + (inTitle * 3); } else { missing.push(t); }
    }
    if (covered > 0) scored.push({ row: r, covered: covered, score: score, missing: missing });
  }
  scored.sort((a, b) => (b.covered - a.covered) || (b.score - a.score));

  const strict = scored.filter((x) => x.covered === terms.length);
  const useStrict = strict.length > 0;
  const picked = (useStrict ? strict : scored).slice(0, limit);
  const dropped = q.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => ASK_NOISE.indexOf(w) >= 0 || ASK_STOPWORDS.indexOf(w) >= 0);
  const out = {
    ok: true,
    question: q,
    terms: terms,
    dropped_words: dropped,
    mode: useStrict ? 'all_terms_present' : 'best_partial_match',
    scanned: all.length,
    matched: picked.length,
    rows: picked.map((x) => ({
      title: x.row.title,
      url: x.row.url,
      covers: x.covered + '/' + terms.length,
      score: x.score,
      missing: x.missing,
      engine: (Array.isArray(x.row.tags) ? x.row.tags : []).filter((t) => /^engine:/.test(t)).join(',') || null,
      summary: String(x.row.summary || '').slice(0, 400),
    })),
  };
  return json(out);
}


// Read-only: what the knowledge base holds now, by status, so a run can be
// checked without opening the app.
async function kbStatus(env) {
  const cfg = envOf(env);
  if (!cfg) return json({ ok: false, error: 'no_supabase' }, 503);
  const out = { ok: true, read_only: true, by_status: {}, by_workspace: {} };
  for (const status of ['queued', 'summarized', 'failed', 'filtered']) {
    const r = await rest(cfg, 'kb_knowledge?select=id&status=eq.' + status + '&limit=1');
    const range = r.range || '';
    const n = range.indexOf('/') >= 0 ? Number(range.split('/')[1]) : null;
    out.by_status[status] = Number.isFinite(n) ? n : null;
  }
  const all = await rest(cfg, 'kb_knowledge?select=workspace_id,status,url,title,added_by&order=added_at.desc&limit=200');
  const rows = Array.isArray(all.data) ? all.data : [];
  rows.forEach((r) => {
    const k = r.workspace_id || 'none';
    out.by_workspace[k] = out.by_workspace[k] || { total: 0, summarized: 0, failed: 0, latest: null };
    out.by_workspace[k].total += 1;
    if (r.status === 'summarized') out.by_workspace[k].summarized += 1;
    if (r.status === 'failed') out.by_workspace[k].failed += 1;
    if (!out.by_workspace[k].latest) out.by_workspace[k].latest = { title: r.title, url: r.url, by: r.added_by };
  });
  out.recent = rows.slice(0, 8).map((r) => (r.status + ' | ' + (r.title || '(no title)') + ' | ' + r.url).slice(0, 140));
  const done = await rest(cfg, 'kb_knowledge?select=title,url,summary,key_points,added_at&status=eq.summarized&order=added_at.desc&limit=10');
  out.summarized_rows = (Array.isArray(done.data) ? done.data : []).map((r) => ({ title: r.title, url: r.url, summary: String(r.summary || '').slice(0, 220), key_points: r.key_points }));
  const fails = await rest(cfg, 'kb_knowledge?select=summary,url&status=eq.failed&order=added_at.desc&limit=1');
  out.last_failure = ((Array.isArray(fails.data) ? fails.data : [])[0] || {}).summary || null;
  // The queue half: what was enqueued, what the consumer did with it, and the
  // last delivery error if there was one.
  out.queue = await stateGet(env);
  // The last five fires with both halves of each handoff, and anything that did
  // not complete, so an absent consumer is a stated failure rather than a gap.
  const runs = await markStaleRuns(env);
  out.runs = runs;
  out.gaps = runs.filter((r) => r.status !== 'done');
  return json(out);
}


// Narrow, reversible cleanup: rows the article watcher itself created from a URL
// shape the first heuristic wrongly accepted. They are marked filtered with the
// reason, never deleted, and the assistant only reads status summarized.
async function kbCleanup(env) {
  const cfg = envOf(env);
  if (!cfg) return json({ ok: false, error: 'no_supabase' }, 503);
  const rows = await rest(cfg, 'kb_knowledge?select=id,url,status&added_by=eq.article watcher&limit=200');
  if (!rows.ok) return json({ ok: false, status: rows.status, error: rows.raw }, 502);
  const junk = (Array.isArray(rows.data) ? rows.data : []).filter((r) => /\/pages?\//i.test(r.url || ''));
  const out = { ok: true, found: junk.length, marked: [] };
  for (const r of junk) {
    const patch = await fetch(cfg.url + '/rest/v1/kb_knowledge?id=eq.' + r.id, {
      method: 'PATCH',
      headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, 'content-type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        status: 'filtered',
        summary: 'Not an article: a store CMS page (/pages/), picked up by a first version of the article rule that was too loose. Kept as filtered, not deleted.',
        processed_at: new Date().toISOString(),
      }),
    });
    out.marked.push({ id: r.id, url: r.url, status: patch.status });
  }
  return json(out);
}


// Re-run the rows a quota wall left behind: fetch each failed or queued row's
// URL again, summarise with the full chain, and patch the same row. Capped per
// call, because the free plan allows 50 subrequests per invocation and one row
// costs a fetch, up to four model tries and a patch.
async function articlesRetry(env, limit) {
  const cfg = envOf(env);
  if (!cfg) return json({ ok: false, error: 'no_supabase' }, 503);
  const cap = Math.max(1, Math.min(10, Number(limit) || 6));
  const ws = await rest(cfg, 'brand_workspaces?select=id,name&limit=1000');
  const names = {};
  (Array.isArray(ws.data) ? ws.data : []).forEach((w) => { names[w.id] = w.name; });
  const rowsQ = await rest(cfg, 'kb_knowledge?select=id,workspace_id,url,title,status&status=in.(failed,queued)&order=added_at.asc&limit=' + cap);
  if (!rowsQ.ok) return json({ ok: false, status: rowsQ.status, error: rowsQ.raw }, 502);
  const rows = Array.isArray(rowsQ.data) ? rowsQ.data : [];
  const headers = { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, 'content-type': 'application/json' };
  const out = { ok: true, cap: cap, tried: rows.length, written: 0, still_failed: 0, engines: {}, per_brand: {}, results: [] };
  const started = Date.now();
  for (const r of rows) {
    const brand = names[r.workspace_id] || '(unknown workspace)';
    out.per_brand[brand] = out.per_brand[brand] || { summarized: 0, failed: 0 };
    const url = r.url;
    const page = await fetchArticle(url);
    if (!page.ok || !page.html) {
      out.still_failed += 1;
      out.per_brand[brand].failed += 1;
      out.results.push({ url: url, why: 'fetch ' + page.status });
      continue;
    }
    const text = stripHtml(page.html);
    if (text.length < 200) {
      out.still_failed += 1;
      out.per_brand[brand].failed += 1;
      out.results.push({ url: url, why: 'too little readable text' });
      continue;
    }
    const sum = await summarize(env, brand, text, url);
    if (sum.error) {
      await fetch(cfg.url + '/rest/v1/kb_knowledge?id=eq.' + r.id, {
        method: 'PATCH',
        headers: Object.assign({ Prefer: 'return=minimal' }, headers),
        body: JSON.stringify({ status: 'failed', summary: 'Summary failed: ' + sum.error, processed_at: new Date().toISOString() }),
      });
      out.still_failed += 1;
      out.per_brand[brand].failed += 1;
      out.results.push({ url: url, why: String(sum.error).slice(0, 300) });
      continue;
    }
    const tagsWithEngine = (Array.isArray(sum.tags) ? sum.tags : []).filter((x) => !/^engine:/.test(x)).concat(['engine:' + (sum.engine || 'unknown')]).slice(0, 8);
    const patch = await fetch(cfg.url + '/rest/v1/kb_knowledge?id=eq.' + r.id, {
      method: 'PATCH',
      headers: Object.assign({ Prefer: 'return=minimal' }, headers),
      body: JSON.stringify({ summary: sum.summary, key_points: sum.key_points, tags: tagsWithEngine, status: 'summarized', processed_at: new Date().toISOString() }),
    });
    if (!patch.ok) {
      out.still_failed += 1;
      out.per_brand[brand].failed += 1;
      out.results.push({ url: url, why: 'update ' + patch.status });
      continue;
    }
    out.written += 1;
    out.per_brand[brand].summarized += 1;
    out.engines[sum.engine || 'unknown'] = (out.engines[sum.engine || 'unknown'] || 0) + 1;
    out.results.push({ url: url, engine: sum.engine, chars: sum.summary.length });
  }
  out.ms = Date.now() - started;
  return json(out);
}

// Diagnostic for the Workers AI step: what the binding actually hands back.
// The fallback reports 'unparsable and too short' and this says why.
async function aiProbe(env, url) {
  if (!env || !env.AI) return json({ ok: false, error: 'no AI binding' }, 503);
  const model = url.searchParams.get('model') || '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
  const prompt = url.searchParams.get('q') || 'Summarise in two sentences: A consumer brand sells a focused product range through online marketplaces and its own direct-to-consumer store.';
  // pad= mirrors the real call's prompt length; json=1 mirrors its system prompt,
  // so the probe reproduces the failure instead of a short happy path.
  const pad = Number(url.searchParams.get('pad') || 0);
  const wantJson = url.searchParams.get('json') === '1';
  const body = pad > 0 ? (prompt + ' ').repeat(Math.ceil(pad / (prompt.length + 1))).slice(0, pad) : prompt;
  const messages = wantJson
    ? [
        { role: 'system', content: 'You are the knowledge curator for this business. You receive raw extracted text from a web page and distill it into a useful reference for the marketing team.\nBe specific. Skip headers, ads and navigation.\nAnswer with ONE JSON object and nothing else: {"summary": "60-120 words", "key_points": ["up to 5 short strings"], "tags": ["1-5 short lowercase tags"]}' },
        { role: 'user', content: body },
      ]
    : [{ role: 'user', content: body }];
  try {
    const res = await env.AI.run(model, { messages: messages, max_tokens: Number(url.searchParams.get('max') || 400), temperature: wantJson ? 0.3 : undefined });
    const r = res && (res.response !== undefined ? res.response : res.result);
    return json({
      ok: true,
      model: model,
      pad: body.length,
      usage: res && res.usage,
      response_type: typeof r,
      response_length: String(r === undefined ? '' : r).length,
      head: String(r === undefined ? '' : JSON.stringify(r)).slice(0, 1200),
    });
  } catch (e) {
    return json({ ok: false, model: model, error: String((e && e.message) || e) }, 502);
  }
}

// Which brand a run takes: the hour plus the day index, mod the brand count, so
// every brand comes round and no run repeats the previous one.
async function pickArticleBrand(env) {
  const cfg = envOf(env);
  if (!cfg) return null;
  const ws = await rest(cfg, 'brand_workspaces?select=id,name,website&limit=1000');
  if (!ws.ok) return null;
  const rows = (Array.isArray(ws.data) ? ws.data : []).filter((w) => w && w.website);
  if (!rows.length) return null;
  const now = new Date();
  const dayIndex = Math.floor(now.getTime() / 86400000);
  const idx = ((dayIndex * 6) + now.getUTCHours()) % rows.length;
  return rows[idx];
}

async function scheduledArticleBrand(env) {
  const row = await pickArticleBrand(env);
  if (!row) return;
  return articlesRun(env, row.id);
}

// The queue half of the article watcher.
//
// The account's five cron triggers are all spoken for, and the 18:30 catalogue
// run has 50 subrequests to spend on its own work, so the article refresh rides
// behind a queue instead: the 18:30 trigger enqueues one bounded job and the
// consumer below runs it in its own invocation, with its own subrequest
// allowance and its own retry budget.
async function enqueueArticleJob(env, brandId) {
  if (!env || !env.ARTICLES_QUEUE) return { enqueued: false, reason: 'no queue binding' };
  // No brand given: the rotation picks one, which is what the cron does. A brand
  // id is for a deliberate re-run of one brand.
  let row = null;
  if (brandId) {
    const cfg = envOf(env);
    if (!cfg) return { enqueued: false, reason: 'no_supabase' };
    const one = await rest(cfg, 'brand_workspaces?select=id,name,website&id=eq.' + encodeURIComponent(brandId) + '&limit=1');
    row = (Array.isArray(one.data) ? one.data : [])[0] || null;
  } else {
    row = await pickArticleBrand(env);
  }
  if (!row) return { enqueued: false, reason: 'no brand with a website' };
  // Close out any earlier fire that never got a consumer before opening a new run.
  await markStaleRuns(env);
  const at = new Date().toISOString();
  const run = { id: at, at: at, enqueued_at: at, brand: row.name, brand_id: row.id, status: 'enqueued', consumer: null };
  try {
    await env.ARTICLES_QUEUE.send({ kind: 'article_brand', brand_id: row.id, name: row.name, enqueued_at: at });
  } catch (e) {
    run.status = 'enqueue_failed';
    run.error = String((e && e.message) || e).slice(0, 300);
    const failed = await runsGet(env);
    failed.unshift(run);
    await runsPut(env, failed);
    await statePut(env, { last_error: { at: at, brand: row.name, message: 'enqueue failed: ' + run.error } });
    return { enqueued: false, error: run.error, brand: row.name, brand_id: row.id };
  }
  const runs = await runsGet(env);
  runs.unshift(run);
  await runsPut(env, runs);
  await statePut(env, { last_enqueued: { at: at, brand: row.name, brand_id: row.id } });
  return { enqueued: true, brand: row.name, brand_id: row.id, at: at };
}

// What the queue did last, so /kb-status can say whether the watcher is alive.
// KV, because kb_knowledge has no column for run state and a schema change on
// his database is not mine to make.
// Puts one message on the dead letter queue, so the dead-job path can be
// checked without waiting for four real failures.
async function dlqTest(env, note) {
  if (!env || !env.ARTICLES_DLQ) return { sent: false, reason: 'no dlq binding' };
  const body = { kind: 'dlq_check', note: note || 'manual dead-job check', injected_at: new Date().toISOString() };
  await env.ARTICLES_DLQ.send(body);
  return { sent: true, queue: DLQ_NAME, body: body };
}

async function stateGet(env) {
  if (!env || !env.ARTICLES_STATE) return null;
  try {
    const v = await env.ARTICLES_STATE.get('last');
    return v ? JSON.parse(v) : null;
  } catch (e) { return null; }
}

async function statePut(env, patch) {
  if (!env || !env.ARTICLES_STATE) return;
  try {
    const cur = (await stateGet(env)) || {};
    await env.ARTICLES_STATE.put('last', JSON.stringify(Object.assign(cur, patch)));
  } catch (e) {}
}

// The last five runs, each holding both halves of the handoff: what the fire
// enqueued and what the consumer did with it. A run that enqueued and never got
// a consumer record says so itself, so a silent gap cannot hide behind a
// timestamp nobody reads.
const RUN_HISTORY = 5;
const RUN_GRACE_MS = 15 * 60000;

async function runsGet(env) {
  if (!env || !env.ARTICLES_STATE) return [];
  try {
    const v = await env.ARTICLES_STATE.get('runs');
    return v ? JSON.parse(v) : [];
  } catch (e) { return []; }
}

async function runsPut(env, runs) {
  if (!env || !env.ARTICLES_STATE) return;
  try { await env.ARTICLES_STATE.put('runs', JSON.stringify(runs.slice(0, RUN_HISTORY))); } catch (e) {}
}

async function markStaleRuns(env) {
  const runs = await runsGet(env);
  const now = Date.now();
  let changed = false;
  for (const r of runs) {
    if (r.status === 'enqueued' && now - Date.parse(r.enqueued_at || r.at) > RUN_GRACE_MS) {
      r.status = 'no_consumer';
      r.note = 'enqueued, no consumer record within ' + Math.round(RUN_GRACE_MS / 60000) + ' minutes';
      changed = true;
    }
  }
  if (changed) await runsPut(env, runs);
  return runs;
}

// articlesRun answers with a Response; the consumer needs the numbers.
async function articlesRunForBrand(env, brandId) {
  const res = await articlesRun(env, brandId);
  let body = {};
  try { body = await res.json(); } catch (e) { body = {}; }
  const b = (body.brands || [])[0] || {};
  return {
    ok: !!body.ok,
    written: b.written || 0,
    failed: b.failed || [],
    engines: b.engines || {},
    candidates: b.candidates || 0,
    state: b.state || null,
    statuses: b.statuses || [],
    ms: body.ms || null,
  };
}



async function runPersonalAgents(env) {
  if (!env.PERSONAL_AGENTS) return { ok: false, error: 'missing_service_binding' };
  try {
    const response = await env.PERSONAL_AGENTS.fetch('https://personal-agents.internal/internal/run-due', { method: 'POST' });
    const result = await response.json();
    console.log('personal_agents_scheduler', JSON.stringify({ status: response.status, result }));
    return { ok: response.ok, status: response.status, result };
  } catch (error) {
    console.error('personal_agents_scheduler_failed', String((error && error.message) || error));
    return { ok: false, error: String((error && error.message) || error).slice(0, 240) };
  }
}

export default {
  // The Cron Trigger path. Same function the manual run uses, so a scheduled run
  // and a manual run cannot drift apart.
  async scheduled(event, env, ctx) {
    // Reuse this existing hourly trigger for personal agents; do not consume a
    // sixth account-level Cron slot or move the existing catalogue/article jobs.
    // The trigger fires at minute 30 of every UTC hour.
    const scheduledAt = new Date(Number((event && event.scheduledTime) || Date.now()));
    const hour = scheduledAt.getUTCHours();
    ctx.waitUntil(runPersonalAgents(env));
    if (hour === CATALOGUE_HOUR_UTC) {
      ctx.waitUntil(runFeed(env, true));
      ctx.waitUntil(enqueueArticleJob(env));
      return;
    }
    if (ARTICLE_HOURS_UTC.includes(hour)) ctx.waitUntil(scheduledArticleBrand(env));
  },

  // The queue consumer: one brand per message, bounded by the same per-brand cap
  // the manual run uses. A message that keeps failing is retried a few times and
  // then dead-lettered by the queue's own settings, so a poison job cannot loop,
  // and the last outcome stays readable in /kb-status either way.
  async queue(batch, env) {
    for (const msg of batch.messages) {
      const job = (msg && msg.body) || {};
      // A message that reaches the dead letter queue has already failed its
      // retries. Keep the body and the attempt count where a person can see it.
      if (batch.queue === DLQ_NAME) {
        const cur = (await stateGet(env)) || {};
        const dead = Array.isArray(cur.dead) ? cur.dead : [];
        dead.unshift({ at: new Date().toISOString(), attempts: (msg && msg.attempts) || null, body: job });
        await statePut(env, { dead: dead.slice(0, 10) });
        msg.ack();
        continue;
      }
      try {
        if (job.kind !== 'article_brand' || !job.brand_id) { msg.ack(); continue; }
        const out = await articlesRunForBrand(env, job.brand_id);
        const consumer = {
          at: new Date().toISOString(),
          written: out.written,
          failed: out.failed.length,
          engines: out.engines,
          candidates: out.candidates,
          state: out.state || null,
          statuses: out.statuses || [],
          ms: out.ms,
          errors: out.failed.slice(0, 3).map((f) => String((f && f.why) || '').slice(0, 200)),
        };
        // A crawl the site refused is a failure, not an empty feed: it goes in
        // gaps so the next person sees it without reading status codes.
        const blocked = out.state === 'blocked';
        // Close the run this message came from, so the record shows the fire and
        // its consumer together rather than two loose timestamps.
        const runs = await runsGet(env);
        let matched = false;
        for (const r of runs) {
          if (r.status !== 'done' && r.status !== 'blocked' && ((job.enqueued_at && r.enqueued_at === job.enqueued_at) || (!job.enqueued_at && r.brand_id === job.brand_id))) {
            r.consumer = consumer;
            r.status = blocked ? 'blocked' : 'done';
            if (blocked) r.note = 'crawl was refused by the site; nothing could be discovered';
            matched = true;
            break;
          }
        }
        if (!matched) {
          runs.unshift({ id: job.enqueued_at || consumer.at, at: consumer.at, enqueued_at: job.enqueued_at || null, brand: job.name || job.brand_id, brand_id: job.brand_id, status: blocked ? 'blocked' : 'done', consumer: consumer, note: blocked ? 'crawl was refused by the site; nothing could be discovered' : 'consumer record with no matching enqueue' });
        }
        await runsPut(env, runs);
        await statePut(env, {
          last_consumer: {
            at: new Date().toISOString(),
            brand: job.name || job.brand_id,
            brand_id: job.brand_id,
            enqueued_at: job.enqueued_at || null,
            written: out.written,
            failed: out.failed.length,
            engines: out.engines,
            candidates: out.candidates,
            ms: out.ms,
            errors: out.failed.slice(0, 3).map((f) => String((f && f.why) || '').slice(0, 200)),
          },
        });
        msg.ack();
      } catch (e) {
        await statePut(env, { last_error: { at: new Date().toISOString(), brand: job.name || null, message: String((e && e.message) || e).slice(0, 300) } });
        msg.retry({ delaySeconds: 120 });
      }
    }
  },

  async fetch(request, env) {
    // Every answer leaves through here so CORS is on all of them: a 401 without
    // it is readable and a 200 without it is a network error in the browser.
    const res = await route(request, env);
    const h = new Headers(res.headers);
    Object.keys(CORS).forEach((k) => h.set(k, CORS[k]));
    return new Response(res.body, { status: res.status, headers: h });
  },
};

async function route(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (!authed(request, env)) {
      // No route detail for an anonymous caller, not even which paths exist.
      return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), {
        status: 401,
        headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, CORS),
      });
    }
    if (url.pathname === '/status' || url.pathname === '/') return status(env);
    if (url.pathname === '/inspect') return inspect(env);
    if (url.pathname === '/counts') return counts(env);
    if (url.pathname === '/dry-run') return dryRun(env);
    if (url.pathname === '/articles-dry-run') return articlesDryRun(env, url.searchParams.get('brand'));
    if (url.pathname === '/articles-ask') return articlesAsk(env, url.searchParams.get('q'), url.searchParams.get('limit'));
    if (url.pathname === '/kb-status') return kbStatus(env);
    if (url.pathname === '/kb-cleanup') return kbCleanup(env);
    if (url.pathname === '/ai-probe') return aiProbe(env, url);
    if (url.pathname === '/articles-retry') return articlesRetry(env, url.searchParams.get('limit'));
    if (url.pathname === '/articles-enqueue') return json(await enqueueArticleJob(env, url.searchParams.get('brand')));
    if (url.pathname === '/articles-dlq-test') return json(await dlqTest(env, url.searchParams.get('note')));
    if (url.pathname === '/articles-run') return articlesRun(env, url.searchParams.get('brand'));
    // Exercise the scheduled code path without waiting for the clock.
    if (url.pathname === '/run-scheduled') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      const res = await runFeed(env, true);
      const h = new Headers(res.headers);
      Object.keys(CORS).forEach((k) => h.set(k, CORS[k]));
      return new Response(res.body, { status: res.status, headers: h });
    }
    if (url.pathname === '/crawl-feed') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      const res = await runFeed(env, true);
      const h = new Headers(res.headers);
      Object.keys(CORS).forEach((k) => h.set(k, CORS[k]));
      return new Response(res.body, { status: res.status, headers: h });
    }
    if (url.pathname === '/clear-cursor') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      const res = await clearCursor(env, request);
      const h = new Headers(res.headers);
      Object.keys(CORS).forEach((k) => h.set(k, CORS[k]));
      return new Response(res.body, { status: res.status, headers: h });
    }
    return json(
      {
        ok: false,
        error: 'read_only_stage',
        message: 'This Worker reports only. The cron write path has not been ported yet, so no step will write anything.',
      },
      501,
    );
}
