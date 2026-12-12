// Cloudflare Worker: the lifecycle-os daily ingestion cron, moved off Vercel.
//
// STAGE 1 (this version): READ ONLY. Nothing here writes. It reports what each
// of the four cron steps would find, so the numbers can be checked against the
// project before a single row is touched. The write path is a later stage and
// is deliberately absent, not stubbed.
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

const STORE_KINDS = ['shopify_public', 'site_crawl', 'storefront', 'site'];
const REFRESH_AFTER_MS = 20 * 3600 * 1000;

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
  const ws = await rest(cfg, 'brand_workspaces?select=id,website,catalog_source,catalog_import&limit=1000');
  if (!ws.ok) {
    out.steps.catalog_refresh = { ok: false, status: ws.status, error: ws.raw };
  } else {
    const rows = Array.isArray(ws.data) ? ws.data : [];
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/status' || url.pathname === '/') return status(env);
    return json(
      {
        ok: false,
        error: 'read_only_stage',
        message: 'This Worker reports only. The cron write path has not been ported yet, so no step will write anything.',
      },
      501,
    );
  },
};
