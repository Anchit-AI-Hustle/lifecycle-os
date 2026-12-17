// Cloudflare Worker: the lifecycle-os API that used to live in Vercel functions.
//
// Deployed as the Worker `lifecycle-os-api`, bound to the zone route
// `lifecycle-os.anchit-tandon.com/api/*`. Any other deployment must use its
// own separately configured Worker route and environment.
//
// Only the routes the pages actually call are ported. Everything else answers
// 501 with a clear message instead of half-working:
//   POST /api/ai/generate   mode=landing_page  -> { ok, text: "<html>" }
//   POST /api/ai/generate   mode=autofill      -> { ok, text: "<json string>" }
//   POST /api/brain?action=agent-public        -> { ok, reply }
//   POST /api/brain?action=agent-chat          -> { ok, reply }   (alias)
//   POST /api/brain?action=agents              -> { ok, agents: [] }
//   POST /api/brain?action=tts                 -> 501, no free TTS provider
//
// Keys are Worker secrets: GEMINI_API_KEY (free tier). Nothing here reads the
// filesystem, which is why the original 1,425-line handler could not be lifted
// as-is (49.7 MB bundle, fs reads).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS },
  });

// Free-tier models, tried in order. Both are on the Gemini free tier.
const MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest'];

// On-platform free provider: Cloudflare Workers AI, through the AI binding. No
// API key, no third-party account, and the free plan includes a daily Neuron
// allowance. This is tried first for every call. Two open models, the bigger one
// first because a landing page is a long, instruction-heavy generation.
const AI_MODELS = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct'];

async function workersAI(env, systemPrompt, userMessage, { jsonMode = false, maxTokens = 4096 } = {}) {
  if (!env || !env.AI) throw new Error('workers-ai: no AI binding on this Worker');
  const sys = jsonMode
    ? systemPrompt + '\nReturn ONLY one JSON object. No prose, no markdown fences.'
    : systemPrompt;
  let lastError = null;
  for (const model of AI_MODELS) {
    try {
      const res = await env.AI.run(model, {
        messages: [{ role: 'system', content: sys }, { role: 'user', content: userMessage }],
        max_tokens: maxTokens,
        temperature: 0.7,
      });
      const raw = typeof res === 'string' ? res : (res && (res.response !== undefined ? res.response : res.result));
      const out = typeof raw === 'string' ? raw : (raw ? JSON.stringify(raw) : '');
      if (out.trim()) return out.trim();
      lastError = new Error(`${model}: empty completion`);
    } catch (e) {
      lastError = new Error(`${model}: ${String((e && e.message) || e)}`);
    }
  }
  throw lastError || new Error('workers-ai: no model answered');
}

// Keyless free provider: Pollinations' OpenAI-compatible endpoint. No key, no
// account, but capped at 100 replies a day per IP, and Workers egress IPs are
// shared, so it is a second choice behind Workers AI and ahead of Gemini.
async function pollinations(systemPrompt, userMessage, { jsonMode = false, maxTokens = 4096 } = {}) {
  const r = await fetch('https://text.pollinations.ai/openai', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'openai',
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userMessage }],
      max_tokens: maxTokens,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`pollinations: HTTP ${r.status} ${text.slice(0, 160)}`);
  let data = null;
  try { data = JSON.parse(text); } catch { return String(text).trim(); }
  const out = (((data.choices || [])[0] || {}).message || {}).content || '';
  if (!out) throw new Error('pollinations: empty completion');
  return String(out).trim();
}

async function gemini(env, systemPrompt, userMessage, { jsonMode = false, maxTokens = 4096 } = {}) {
  // Order of preference. Gemini on the free tier first because its writing is
  // better and it is faster than the open models, then the on-platform Workers
  // AI models, then the keyless third-party endpoint as a last resort.
  const notes = [];
  const key = env.GEMINI_API_KEY;
  if (key) {
    for (const model of MODELS) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
        const body = {
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userMessage }] }],
          generationConfig: {
            temperature: 0.8,
            maxOutputTokens: maxTokens,
            // 2.5 models think before answering by default, which pushed a
            // landing page past 70 s. This route is a single structured
            // generation, so turn thinking off and let the prompt do the work.
            thinkingConfig: { thinkingBudget: 0 },
            ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
          },
        };
        const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        const text = await r.text();
        if (!r.ok) { notes.push(`${model}: HTTP ${r.status} ${text.slice(0, 120)}`); continue; }
        const data = JSON.parse(text);
        const parts = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
        const out = parts.map((p) => p.text || '').join('').trim();
        if (out) return out;
        notes.push(`${model}: empty completion`);
      } catch (e) {
        notes.push(`${model}: ${String((e && e.message) || e)}`);
      }
    }
  } else {
    notes.push('gemini: no GEMINI_API_KEY set');
  }
  try {
    return await workersAI(env, systemPrompt, userMessage, { jsonMode, maxTokens });
  } catch (e) {
    notes.push(String((e && e.message) || e));
  }
  try {
    return await pollinations(systemPrompt, userMessage, { jsonMode, maxTokens });
  } catch (e) {
    notes.push(String((e && e.message) || e));
  }
  const err = new Error('No free provider answered. ' + notes.join(' | '));
  err.code = 'no_key';
  throw err;
}

// The brand block. The old handler resolved this server-side from the brand
// record; the page already knows its brand, so it travels in the body and this
// falls back to a neutral block when it is absent.
function brandBlock(body) {
  const b = body.brand && typeof body.brand === 'object' ? body.brand : {};
  const name = String(b.name || body.brand_name || 'the brand');
  const palette = String(b.palette || 'the brand colours');
  const tone = String(b.tone || 'warm, direct, specific');
  const preferred = String(b.preferred || 'plain, concrete product language');
  const banned = String(b.banned || 'transform, liquid gold, last chance');
  const claims = String(b.claims || 'no claims were supplied, so make none');
  return [
    `Brand: ${name}.`,
    `Colour palette ONLY: ${palette}.`,
    `Voice: ${tone}. Prefer: ${preferred}.`,
    `NEVER use: ${banned}.`,
    `Verifiable claims available: ${claims}.`,
  ].join('\n');
}

async function landingPage(body, env) {
  const region = String(body.region || body.market || 'IN');
  const channel = String(body.channel || 'landing');
  const systemPrompt = [
    `You are a senior D2C conversion copywriter AND front-end developer.`,
    'Output ONE complete, production-ready, single-file HTML document, from <!doctype html> to </html>, with all CSS inline in a <style> block and no external dependencies (no CDNs, no web fonts, no <script>). Return ONLY the HTML, no commentary, no markdown fences.',
    'MOBILE-FIRST: design for a 360px phone, fluid clamp() type, wrapping flex/grid, tap targets at least 44px, a sticky bottom CTA bar on mobile, images max-width 100%.',
    'BRAND RULES (strict):',
    brandBlock(body),
    'No em or en dashes anywhere (use commas, colons or plain hyphens). No medical claims. The brand speaks as "we".',
    `Currency and links must match the ${region} market. Only use offers or prices given in the brief; invent no discount codes and no product names.`,
    'REQUIRED SECTIONS in order: announcement bar (only if an offer exists); header wordmark; hero (headline, sub, primary CTA, product-image placeholder box); trust strip from the supplied claims only; 3 benefit blocks; product/offer block; short FAQ (3 questions); final CTA; footer; sticky mobile CTA bar.',
  ].join('\n');
  const userMessage = [
    `Channel intent: ${channel}. Market: ${region}.`,
    `Hero headline: ${body.hero || '(write a strong, specific one)'}`,
    `Sub-headline: ${body.sub || '(write a supporting line)'}`,
    `Offer / mechanic: ${body.offer || '(no explicit discount: sell on the claims and invent no offer)'}`,
    body.notes ? `Extra notes: ${body.notes}` : '',
    body.prompt ? `Free-text brief: ${body.prompt}` : '',
    'Return the complete HTML document now.',
  ].filter(Boolean).join('\n');
  const html = await gemini(env, systemPrompt, userMessage, { maxTokens: 8192 });
  return json({ ok: true, text: html.replace(/^\s*```(?:html)?\s*/i, '').replace(/```\s*$/, '').trim() });
}

async function autofill(body, env) {
  const surface = String(body.surface || 'lp-mailer').toLowerCase();
  const systemPrompt = [
    'You write the copy for a D2C landing-page builder form. Answer with ONE JSON object and nothing else.',
    'Keys: hero, sub, offer, notes. Values are strings. hero is the headline (max 60 chars), sub is one supporting line (max 110), offer is the mechanic or empty string, notes are extra direction for the page (max 200).',
    'No em or en dashes. Invent no prices or discount codes unless the brief gives them.',
    brandBlock(body),
  ].join('\n');
  const userMessage = [
    `Surface: ${surface}. Market: ${body.market || body.region || 'IN'}.`,
    `Brief: ${String(body.prompt || '').slice(0, 1600) || '(no brief supplied: write a generic but specific hero for the brand)'}`,
  ].join('\n');
  const raw = await gemini(env, systemPrompt, userMessage, { jsonMode: true, maxTokens: 800 });
  // The page parses d.text as JSON, so hand back a JSON string.
  let parsed = null;
  try { parsed = JSON.parse(raw); } catch { parsed = null; }
  const text = parsed ? JSON.stringify(parsed) : raw;
  return json({ ok: true, text });
}

async function brain(action, body, env) {
  if (action === 'agents') {
    return json({ ok: true, agents: [{ id: 'jarvis', name: 'Lifecycle assistant', persona: 'brand-aware lifecycle copy assistant' }] });
  }
  if (action === 'tts') {
    // No free text-to-speech provider is wired up. Say so plainly.
    return json({ ok: false, error: 'tts_unavailable', message: 'Voice replies need a text-to-speech provider and none is free on this deployment. Text replies still work.' }, 501);
  }
  if (action === 'agent-public' || action === 'agent-chat') {
    const message = String(body.message || body.prompt || '').slice(0, 4000);
    if (!message) return json({ ok: false, error: 'empty_message' }, 400);
    const systemPrompt = [
      `You are ${body.agentName || 'the brand concierge'} on ${body.brand || 'the brand'}'s own website.`,
      'Answer in two or three short sentences, in the brand voice, about what the brand sells. If you do not know something, say so instead of inventing it.',
      'No em or en dashes.',
      brandBlock(body),
    ].join('\n');
    const reply = await gemini(env, systemPrompt, message, { maxTokens: 600 });
    return json({ ok: true, reply });
  }
  return json({ ok: false, error: 'action_not_ported', message: `The ${action || '(none)'} action has not been ported to the Worker yet.`, ported: ['agent-public', 'agent-chat', 'agents', 'tts'] }, 501);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method !== 'POST') return json({ ok: false, error: 'POST only' }, 405);

    let body = {};
    try { body = await request.json(); } catch { body = {}; }

    try {
      if (url.pathname === '/api/ai/generate') {
        const mode = String(body.mode || '').toLowerCase();
        if (mode === 'landing_page') return await landingPage(body, env);
        if (mode === 'autofill') return await autofill(body, env);
        return json({ ok: false, error: 'mode_not_ported', message: `mode ${mode || '(none)'} has not been ported yet.`, ported: ['landing_page', 'autofill'] }, 501);
      }
      if (url.pathname === '/api/brain') {
        return await brain(String(url.searchParams.get('action') || body.action || ''), body, env);
      }
      return json({ ok: false, error: 'not_found', path: url.pathname }, 404);
    } catch (e) {
      const missingKey = e && e.code === 'no_key';
      return json({ ok: false, error: missingKey ? 'no_key' : 'upstream_failed', message: String(e && e.message || e) }, missingKey ? 503 : 502);
    }
  },
};
