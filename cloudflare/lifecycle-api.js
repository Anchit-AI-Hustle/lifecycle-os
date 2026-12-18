// Cloudflare Worker: `lifecycle-os-api`, bound to `lifecycle-os.anchit-tandon.com/api/*`.
//
// Proxies every /api/* request (GET, POST, PUT, PATCH, DELETE, OPTIONS) to the
// full Node.js Lifecycle OS server running on Google Cloud Run
// (scripts/cloudrun-server.js -> api/public-config.js, api/brain.js,
// api/calendar.js, api/ai/generate.js, api/auth.js, Supabase DB persistence,
// brand extraction, catalogue import, credits, connections, Smart Brain, etc.).
//
// Preserves Authorization, Cookie, Content-Type, X-Lifecycle-Token, and query
// parameters so authenticated Supabase JWT sessions and RLS policies work
// end-to-end on https://lifecycle-os.anchit-tandon.com.

const DEFAULT_UPSTREAM = 'https://lifecycle-os-git-gjnk62idlq-em.a.run.app';

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Lifecycle-Token, X-Workspace-Id, X-Requested-With',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Vary': 'Origin',
  };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    const upstreamBase = String((env && env.CLOUDRUN_ORIGIN) || DEFAULT_UPSTREAM).replace(/\/$/, '');
    const incomingUrl = new URL(request.url);
    const targetUrl = upstreamBase + incomingUrl.pathname + incomingUrl.search;

    const headers = new Headers(request.headers);
    headers.delete('host');
    headers.set('x-forwarded-host', incomingUrl.host);
    headers.set('x-forwarded-proto', incomingUrl.protocol.replace(':', ''));

    const init = {
      method: request.method,
      headers,
      redirect: 'manual',
    };
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      init.body = request.body;
    }

    try {
      const upstreamRes = await fetch(targetUrl, init);
      const outHeaders = new Headers(upstreamRes.headers);
      const cors = corsHeaders(request);
      for (const [k, v] of Object.entries(cors)) {
        if (!outHeaders.has(k)) outHeaders.set(k, v);
      }
      if (!outHeaders.has('cache-control')) {
        outHeaders.set('cache-control', 'no-store');
      }
      return new Response(upstreamRes.body, {
        status: upstreamRes.status,
        statusText: upstreamRes.statusText,
        headers: outHeaders,
      });
    } catch (e) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'upstream_unreachable',
          message: 'The Lifecycle OS backend did not answer: ' + String((e && e.message) || e),
        }),
        {
          status: 502,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
            ...corsHeaders(request),
          },
        },
      );
    }
  },
};
