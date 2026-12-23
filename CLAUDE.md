# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Lifecycle OS — Project Memory

## ⭐ Google sign-in returns to this domain, free (2026-11-21)
Google's OAuth branding check flagged `<ref>.supabase.co` (the Supabase callback) as an unauthorised domain, and a
Supabase custom auth domain is paid. `auth.js` `googleIdTokenSetup` / `startGoogleIdToken` / `completeGoogleIdToken`:
on an origin public-config lists (`supabase.google = {client_id, origins}` from env `GOOGLE_SIGNIN_CLIENT_ID` +
`GOOGLE_SIGNIN_ORIGINS`; each origin's `<origin>/` must be a redirect URI on that Google client) the press goes straight
to `accounts.google.com/o/oauth2/v2/auth` with `response_type=id_token`, a random `state` and the SHA-256 of a random
nonce (raw nonce + state kept in sessionStorage, 15 min); the reply `#id_token=..&state=..` is taken out of the address
first, the state must match this tab, then `signInWithIdToken({provider:'google', token, nonce: raw})` and Supabase
verifies signature, audience and nonce. Elsewhere (previews, no config, no `crypto.subtle` = not a secure context) the
Supabase redirect is unchanged. Gated by `tests/google-idtoken-own-domain.spec.js` (11, 5 mutations caught). Once live
and proven, `dypkppctdbmsiqclnhzx.supabase.co` can leave the Google client's authorised domains.

## ⭐ An abandoned import must not take sign-in down (2026-11-21)
Production Google sign-in answered Supabase's `500 "Error creating flow state"`: the free-plan database was 1,582 MB
(quota 500 MB) and Supabase had made it READ-ONLY, so GoTrue could not write a sign-in. 1,313 MB was
`brand_catalog_import_queue`: 1.5M rows from 16 abandoned import runs (Nykaa, The Times of India). A starting run
cleared only older runs of ITS OWN market name, never their `<market>~other` lists. The operator approved emptying the
queue (268 MB after). Now `dbQueue.clear('workspace')` removes every older run's rows for the workspace, every market
and every `~other` list, when a run starts (one import per workspace at a time, the chain token). Gated in
`tests/catalog-import-always-complete.spec.js` ("a new import removes EVERY older run's queue rows", mutation-checked;
another workspace's rows untouched). Still true: one run with no cap can itself pass 500 MB on a free plan.

## ⭐ The assistant's built-in kit: retrieval, memory, MCP, evaluation; social posts for a brand with no product (2026-11-27)
The operator, with five slides (MCP tool-calling agents, RAG, multi-agent orchestration, an assistant with memory, an
evaluation pipeline): "All this must be there by default, built in", and on /brain (Nik Bakers) "still all assets not as
per top quality". The tool loop (`brand-llm.js`) and the agent team (`marketing-agents.js`) existed; the rest did not.
- **Retrieval** (`api/_shared/assistant-kit.js` `corpus` / `retrieve`): the brand's own record lines, catalogue, site
  pages (`kb_knowledge`) and campaign library cut into passages (sentence ends, ~90 words) and RANKED: by meaning
  (OpenAI `/v1/embeddings`, only with the WORKSPACE's own OpenAI key) else BM25 over words; `ranked_by` and `note` say
  which. Passages are the source's own text with source and URL; nothing is paraphrased. `search_knowledge_base` is this
  now (it returned any row sharing any word, unranked).
- **Memory** (`memories` / `remember` / `forget`, table `assistant_memory`, migration `20261127200000`, NOT applied):
  per workspace and VERIFIED person, `shared` rows read by every member's assistant; the model's final action may carry
  `remember[]` (no second call) and there is a `remember` tool; a key, password, card-length number or marker is never
  kept. No table / device brand: the memory travels with the request and the page keeps it per brand
  (`lifecycle.assistant.memory.<brand id>`); the answer says where it lives.
- **Every chat turn** (`_chat`): the relevant memories and the top 5 passages go into the system prompt before any tool;
  the answer carries `memory {storage, used, kept}` and `retrieval {ranked_by, sources}`.
- **MCP** (`api/_shared/mcp-server.js`, `brain.js ?action=mcp`, still 12/12): JSON-RPC 2.0 over POST (initialize, ping,
  tools/list, tools/call; a notification is 202). A signed-in member only; ONLY the `READ` allowlist (no tool that
  writes, generates or calls a model); the client's `brand` / `workspace*` / `__*` arguments are dropped; results cut
  at 20,000 characters.
- **Evaluation** (`api/_shared/ai-eval.js`, `?action=assistant-kit&op=eval-run|eval-list`, metered
  `analytics.narrative`): a test set from the record's own claims / offerings / tagline / products; retrieval hits in
  the top 5; an answer written from the passages (fast tier) whose every FIGURE must appear in them (checked in code);
  a second model judges grounded and relevant 0-5 (null when it does not answer); runs kept in `ai_eval_runs` and
  compared with the last (a drop of 0.1 rate / 0.5 score is a regression). No stated fact = `nothing_to_evaluate`.
- **/kicksgpt**: "Memory and checks" (what it remembers, Keep, forget, Run evaluation, the MCP address); a line under
  each answer says how many passages were read, how they were ranked and what was remembered.
- **Social posts** (`social-assets.js`): no product photo = the brand's own picture, else the build's generated brand
  scene (labelled), never a marker while a picture is held; the slot's cohort button ("Order again", "Come back") is
  not put on a public post (the business's default button, "Visit <brand>" for "Learn more"); a brand with one tag
  gets tags from the list its own line states ("breads, cakes, cookies"); the Reel caption is not the feed caption.
- Gated by `tests/assistant-kit.spec.js` (8 executed). Not built: embeddings on the platform's money (policy is Bedrock
  only), MCP tools that write, memory extracted without the model saying so, evaluation of mailers / pages / ads
  (their contracts and grounding checks stand).

## ⭐ Audit follow-up: heal is a draft, sends are bound to their approval, Stories post (2026-11-21)
The operator: "complete all issues fixing" (the items the 2026-11-12 audit left open).
- **Heal** (`smart-brain-plan.republishOrphan`): a send whose approved campaign row is gone is stored as `preview` with
  `recovered_draft {by:'heal'}`, never as approved; the /lp link resolves, nothing schedules until a person approves it.
- **What ships is what was approved** (`dispatch-core.campaignRevision` / `revisionOf`): `enqueue` and Paid launch's
  `sourceAds` refuse (409 `approved_assets_missing` / `approved_revision_changed`) a named campaign that is a recovered
  draft or whose saved assets differ from `approved_digest`; a campaign approved before digests is not judged.
- **Repeated copy** (`api/_shared/copy-repeats.js`, root copy byte-identical): the same subject, mail headline or Meta
  text on two built sends of one market within 7 days is FOUND and said (review strip `[data-rs-repeat]`, ZIP manifest
  `repeated_copy`); copy is never rewritten.
- **Contracts** `ad.youtube.video|static`, `ad.pinterest.static|video` (routed by creative type). asset-specs holds no
  paid-ad numbers for either, so only its organic title / description numbers are used, advisory.
- **Instagram Story** channel `instagram_story` (Meta's content-publishing page, read 2026-11-21: a `media_type: STORIES`
  container with `image_url` or `video_url`, then `media_publish`; no caption is sent); `calendar-autopost.ROUTES.instagram_stories`.
- **Standalone generators** (`generate-finish.decisionOf`): every asset mode of `/api/ai/generate` carries `decision`
  {state provisional|evidenced, evidence, note}; with no send on the request it is provisional and says so.
- Gated by `approved-send-integrity` (9), `copy-repeats` (4), `instagram-story` (3).
- **Still open, with why**: the KB bucket migration `20261112063000` is NOT applied (the database connector refused this
  session); a stored observation table and results joined to asset revisions both need a new column / table applied
  there; X and Threads have no adapter (each needs its own OAuth app and documented endpoints; X's API is paid);
  LinkedIn image posts (the byte upload is not on the current docs page); a brand's sent mailers have no source to read.

## ⭐ Futuristic Web Design & 3D Web: Brand Motion Studios prompt pack, 10-part anatomy, 5 cinematic moves, new-section skill (2026-11-17)
The operator: "implement all learnings for website development from these attached files" (*Futuristic Web Design Using AI* & *The 3D Prompt Pack: 15 Prompts for Real-Time 3D Websites*, Brand Motion Studios).
- **Prompt pack & reusable drawers**: `prompts.md` in root with 6 drawers (Start, Build, Fix, Assets, Finish, Going further) covering the 5-part prompt structure (Context, Task, Details, Reference, Done when), Google Flow asset generation formulas, and 15 real-time 3D master prompts.
- **Recipe card skill**: `.claude/skills/new-section/SKILL.md` (Appendix D) enforcing the 6-step section builder procedure (Design section read, content intake, component isolation, 390/768/1440px checks, consistent section spacing, 3-line summary).
- **10-part website anatomy**: Nav -> Hero -> Social proof -> Features/products -> Story/how it works -> Testimonials -> Pricing -> FAQ -> Final CTA -> Footer. Every section has a 1-line purpose, draws only from stated facts (zero fabrication).
- **5-colour palette & design rules**: Background, Text, Primary, Accent (reserved for buttons & highlights ONLY), Muted. Small uniform corner radii (10-14px). Spacing scale consistent between sections (`clamp(48px, 8vw, 88px)`). Four snapped font roles (14 label, 16 body, 24 heading, 40 display). Mobile first (390px phone perfection, min 44px touch targets, mobile drawer nav).
- **5 cinematic moves & the golden rule**: Slow video hero, Scroll-linked motion, Pinned section, Parallax depth, Live 3D object. Rule: "A slow video hero plus max 1 or 2 cinematic moves, never all five." Motion is quick, played once, and nothing important waits on it. Full graceful degradation under `prefers-reduced-motion: reduce` and mobile screens (<768px).
- **Working contact form & lead capture**: Supabase `public.leads` table with RLS (`supabase/migrations/20261117000000_leads_table.sql`). Server handler `api/_shared/leads.js` routed via `api/public-config.js` (`?action=leads`) and rewritten at `/api/leads`. Client-side validation (RFC-compliant email, required fields), honeypot spam bot trap (`_gotcha`), and accessible inline success/error UI (`lp-craft.js`).
- **Real-time 3D & URL parameters**: `storefront-3d.html` enhanced with standard URL parameters: `?embed` (hides chrome, full-bleed 3D viewport), `?preset=N` (switches light/dark/holo variants), `?tour` (smooth automated camera orbit). 3D canvases lazy loaded via `IntersectionObserver`.
- Gated by `tests/brand-motion-website-development.spec.js`, `tests/landing-page-craft.spec.js`, `tests/landing-page-structure.spec.js`.

## ⭐ LinkedIn posts on the brand's company page; which platforms post and sync (2026-11-12)
The operator: "ensure all platforms like milled, klaviyo, webengage, meta, google, linkedin, tiktok, etc for brands
posting are integrated and syncable". `api/_shared/adapters/linkedin-adapter.js` (read 2026-11-12 on
learn.microsoft.com/en-us/linkedin: authorization-code-flow, posts-api, images-api, versioning,
organization-access-control-by-role): OAuth at `https://www.linkedin.com/oauth/v2/authorization` / `/accessToken`
(client id and secret in the form body, space-separated scopes), env `LINKEDIN_CLIENT_ID` / `LINKEDIN_CLIENT_SECRET`,
write switch `LINKEDIN_ALLOW_WRITES`. Channel `linkedin_post`: POST `/rest/posts` (`Linkedin-Version` 202610, override
`LINKEDIN_API_VERSION`; `X-Restli-Protocol-Version: 2.0.0`) as a TEXT post by `urn:li:organization:{id}` with the link
in the words; the URN comes back in `x-restli-id`. `listPosts` (author FINDER) and `validateCredentials`
(`organizationAcls`) are the sync reads. NOT sent: an article card (its thumbnail requirement was not stated) and an
image post (`image_init` is `verified:false`: the byte upload is described only on the older Assets page). No refresh
call (partners only): the operator signs in again after 60 days. No commentary limit is stated on the page, so none is
enforced. Wired into `registry.js`, `oauth-core`, the `linkedin` connection (page id field), `calendar-autopost.ROUTES`
(Social Media OS and Smart Brain's Schedule tab) and /finish-setup. Gated by `tests/linkedin-adapter.spec.js` (3, a fake
API that throws on undocumented calls). **Still not posting platforms here**: Milled (an archive of other brands' mail,
no posting API, robots.txt disallows reading), X and Threads (no adapter), WebEngage email (`supported:false`), Klaviyo
email from Smart Brain (needs a list and sender: sent from Publishing).
## ⭐ A Smart Brain day in full: schedule, detail page, every day's ZIP, an aligned grid, the menu order (2026-11-12)
The operator, on production /brain: "improve the asset view ... too congested and ensure perfect level alignment",
"open detailed page must open detail page with all assets for that day", "cant see scheduled sending and publishing of
assets on the respective platforms ... for each day", "download all must download all assets for all days generated",
"start from the current date till atleast next 7 dates ... show options for generations", "social media stories and
posts, banners, other assets still missing", "no continuous refresh of page", "unable to select india alone", and the
menu order (brand, competitive benchmarking, live brand assets, compiled features, each asset, data analysis).
- **Schedule** (`api/_shared/brain-publish.js`, `brain.js ?action=dispatch-slot` GET status / POST schedule, still
  12/12): `plan()` gives one row per asset of a send (email -> `klaviyo_email`, SMS -> `klaviyo_sms`, each social post
  -> `calendar-autopost.ROUTES`, else `NO_ROUTE`'s sentence): where it goes, when (the slot's date at 09:30 for mail,
  the platform's hour for a post, in the brand's own zone), the connection (`registry.connectionProviderFor`: Meta is
  `meta_ads`) and the state read from `dispatch_jobs` (`asset_ref` `brain:<slot>`, key `autopost:brain:<slot>:<row>`).
  Paid ads, on-site assets and display banners are `manual` with why (a budget is a decision; no store connection
  writes a theme); the landing page is `live` once approved. `schedule()` queues only an APPROVED send's `ready` rows
  through `dispatch.enqueue` (mode `schedule`), so every job passes preflight and the three switches. A video post with
  no hosted file is `needs_media`, never queued. /brain: a "Schedule" group and a 📅 chip per row.
- **Detail page**: `openDetailPage` is every asset of every send of that DATE (mailers, landing pages, ads, social,
  messages, on-site, banners), one card each on a grid; a built send not opened yet is read (`sbLoadSaved`, the saved
  bundle), an unbuilt one is named; "Download the day" is one file. Above the credits pill (it sat on Close).
- **Download all (.zip)** reads every built send in view first (`rsBuilt`), one at a time, then zips; the index links
  social, message, on-site and banner files too. It zipped only the sends opened in the tab.
- **Asset view**: each kind is a CSS grid of cards (`.pvgroup-*`; newspaper columns before, so nothing shared a line);
  an ad's copy, storyboard and the remake prompts fold under `details.pvmore`. Row chips: Social, On-site, Banners, Schedule.
- **Period**: the Agentic card carries the Duration chips (default Next 7 days from today); the run already used them.
- **No refresh under work**: `brand-context.js` reloads for another tab's brand change at most once a minute and never
  while something is `aria-busy` (it says so with a Reload button); `auth.js` does not reload for a new service worker
  while something is running. Two tabs could reload each other in turn.
- **Markets**: `[data-region-own]` (on `#mktfilter`) is excluded from region-context's legacy bridge, which clicked the
  rail's market back on in the plan filter after the viewer unticked it.
- **Menu**: Brand, Competitive Benchmarking, Live Brand Assets (the Knowledge Base group), Plan & Compile, Create Each
  Asset, Publish & Analyse, Assistants, Settings.
- **Main was red after #444** (merged before CI): a brand with no page got display banners that then BLOCKED. With no
  page no display ad is built (the gap is said); a responsive ad with no description is not built.
- Gated by `tests/brain-day-publish.spec.js` (3 executed) and router-brain's `dispatch-slot`. Not built: fetching a
  brand's live mailers from Milled (its robots.txt disallows it), Instagram Stories publishing (no adapter channel),
  de-duplicating copy across days.
## ⭐ Approved sends gain new asset kinds on view; on-site and display assets; the Why table (2026-11-12)
The operator, on production /brain (Lenskart, an APPROVED slot): "dont see the social media posts in smart brain
still", "add any more assets if required as per industry standards", "also fix the broken UI", "also fix INP issue".
- **Why no social posts**: an approved / final slot replays its SAVED campaign (what was approved is what ships), and
  those were saved before social posts existed. `smart-brain-plan.topUpSavedCampaign()` (preview's approved branch):
  a kind missing from the saved campaign is made from the saved copy and the slot, no model, and named in
  `assets_added_on_view`; the mail, pages and ads it was approved with are byte for byte unchanged.
- **New kinds, every build** (`api/_shared/site-assets.js`, `attachSiteAssets` after social posts; in
  ASSET_BUILD_VERSION): `assets.onsite` (announcement bar <= 90 characters, home-page banner, pop-up with "Not now";
  links `utm_medium=onsite`), `assets.display_banners` (300x250, 336x280, 728x90, 970x250, 300x600, 160x600, 320x50,
  320x100; a headline that fits the size WHOLE or no banner; `utm_medium=display`) and `assets.google_display` (1-5 short
  headlines <= 30, one long <= 90, descriptions). Sizes and limits read 2026-11-12 on support.google.com/google-ads
  answers 1722096 and 7005917; a description's and the business name's limits are not on that page, so 90 / 25 only
  warn. Written for everyone, like social posts: the store's own sentences, name and price, tagline, claims; never the
  cohort's line. Grounds through `sectionGround`, text through `textOn`; a button is chosen to stand 1.5:1 off the
  ground it sits ON (the pop-up's button sits on the card, not the band). Checked in `checkAssetContracts`
  (`onsite.*`, `display.banner`, `display.google.responsive`: no page to open BLOCKS).
- **/brain**: groups "On-site" and "Display ads" (a pane each: the asset in a frame, Copy, Download .html, Data); the ZIP
  carries social `.txt`, on-site and banner `.html`.
- **Why these?**: theme.css makes every table `table-layout:fixed`, so the label column (`width:1%`) was 13 px wide and
  "Cohort" drew over "Engaged": that table is `table-layout:auto`. `viewDecision` answers the press first (a line,
  then the panel on the next frame; it held the page 343 ms with a large preview open).
- Gated by `tests/site-assets.spec.js` (5 executed: a store, a publisher, a bare name, a near-black brand, every banner
  drawn and measured in Chromium, the top-up, the preview and the Why panel; 4 mutations caught).
## ⭐ Claude thinks inside max_tokens: every Claude call leaves room for it (2026-11-12)
The operator: "check for any issues anywhere". Main, CI, the production deployment and every page (28 addresses at 1280
and 390, signed out) were clean; production's runtime errors were all model calls. Most are account matters (Bedrock key
401 "security token invalid", OpenAI / Gemini / Grok / OpenRouter / Groq out of quota or credit). One was ours: every
marketing-team review answered "claude-haiku-5-5: no usable text HTTP 200". Haiku 5.5, Sonnet 5.5 and Opus 5.5 think
when the request does not say otherwise, thinking is billed inside `max_tokens`, and a 700-token reviewer spent all of it
thinking. `llm.claudeThinkingRoom(model, maxTokens, tier, policyEffort)` (Anthropic and the Bedrock Messages path):
the caller's `maxTokens` is the room for the ANSWER; Haiku 5.5 on the fast tier is sent `thinking: disabled`; every other
thinking model gets `max_tokens` raised (4,000 at low effort, else 8,000) with effort low on the fast tier and medium on
the standard tier (Sonnet 5.5 defaults to high; the copy call's short-time path timed out in 22 s); premium keeps the
model's own default; the operator's platform effort wins; Opus 4.8 / 4.7 and claude-3 are sent as before.
`reference-intel.visionAnthropic` named a retired model with a temperature current models refuse: it asks the chain's
own model the same way. `/calendar` and `/ad-campaigns` (the names the pages are spoken of by) answered 404: both are
rewrites now beside `/plan` and `/ads`. Gated in `llm-provider-chain` (a fake API that spends max_tokens on thinking
first; mutation-checked). Not ours, left: the `url.parse()` DEP0169 warning comes from the runtime, no file here calls it.
## ⭐ Social posts are an asset of every send, one per platform (2026-11-11)
The operator: "For asset generation, also add assets like social media posts ... individually for Instagram, Meta,
LinkedIn, and other platforms also to be included, like TikTok". `api/_shared/social-assets.js` `build()` on every
Smart Brain build (`attachSocialPosts`, after tracking, before music): `campaign.assets.social_posts`, ONE organic post
each for instagram_feed, instagram_reels, facebook, linkedin, tiktok, x, pinterest, youtube_shorts, threads.
- **Written for everyone**: a post on the brand's page is public, so it uses only the store's own sentences about the
  product (product-story), its name and price (with compare-at), an article's headline and standfirst, the brand's
  tagline / claims / offering names. The ADS' text is cohort-addressed ("It has been a while") and is never used. No
  model call (the copy call's time is the mail's, page's and ads').
- **Each platform's shape**: limits READ from `social-core.PLATFORM_SPECS` (whole lines dropped from the end, never
  cut); Instagram and TikTok captions carry no link ("<cta>: link in bio."), the others carry the slot's page with
  `utm_medium=social` (never the paid medium); Pinterest and Shorts have a title; hashtags only from words the record
  states (brand, product type, range, industry, a publisher's sections), the platform's range as a ceiling, never padded.
  Picture = the product's own photo (no photo = the marker on the post and in `data_gaps`, nothing generated); video
  posts point at the send's Story video.
- **Checked** in `checkAssetContracts` (`social.<key>` via `SA.check`: over the limit, a marker, a title over its
  limit BLOCK; a link in an Instagram / TikTok caption warns). In ASSET_BUILD_VERSION.
- **/brain**: a "Social posts" group, one pane per platform (the post as it reads, characters used of the limit, Copy,
  Download .txt, Data .json). Not auto-posted from Smart Brain: approving and posting on the calendar is Social Media
  OS (`calendar-autopost`), which this does not replace.
- Gated by `tests/social-post-assets.spec.js` (5 executed: a store, a publisher with and without an article, a bare
  name, all 40 presets, the preview in Chromium; the Instagram-link mutation caught). `brain-downloads` changed on
  purpose (a .txt download; Chromium stops answering more than ten script-started downloads in a moment, so they are spaced).
## ⭐ Every asset type reviewed by building it; a publisher's inventory is its articles; no browser voice (2026-11-11)
The operator: "ensure all assets generations are reviewed and rated ... emailers, landing pages, ads, music like jingles,
brand theme songs etc everything - ensure for all brands", "check and fix any issues in brand setups ... media brands
etc with no catalog as such but data inventories of articles", "ensure no robotic voices or sounds". One send per brand
kind (Nykaa with a catalogue row and compare-at, Lenskart coded names, The Times of India, a bakery) built through the
shipped builders, every mail / page / ad rendered in Chromium and read, then a sweep of all 40 presets x 3 objectives.
- **Names**: `mailer-format.shortName()` (the range without its code, without the size the store appends) is what a
  subject, a mail / page headline, an ad headline and "Why <name>" say; the body, card and buy box keep the store's
  name. An ad's copy says `displayName` (no model code). The preheader is the store's first reason, else the price.
- **One discount on a page**: where the store states a compare-at, that saving is the one shown (`_offerPct` is 0);
  the planner's offer depth shows only with no compare-at. The mail's sub line carries "price, was compare".
- **The store's sentences**: `productLine()` keeps a sentence whole or does not use it (it took the name's words out:
  "dark sponge filled with ganache"); a storage line ("Keep refrigerated ...") is `how`, never a reason
  (`product-story.isStorage`), is asked as "How do I store it?", and never leads a video ad. A line under the mail's
  headline is not listed again as a benefit. Landing-page section numbers count across the page (`main` counter).
- **Lyrics** (`brand-music.lyricsFor`, root copy byte-identical): no size sung, a site's SEO title (separators, a list
  of capitalised topics) is not a tagline, a claim the tagline says is not sung under it, the product is named once,
  a publisher's sections are a verse, name-only brands sing the name over a wordless phrase, and the structure names no
  verse the lyrics lack. Most presets state no tagline or claim, so their lyrics are the name: nothing is invented.
- **Articles as inventory** (`catalog-import.js`): a record that STATES a publisher (declared `business_model`
  news_media / market_data, an industry of news / publishing words, or offerings that are sections; never the brand's
  NAME: `asset-playbooks.businessModel` reads "Big Market" as market data) sets `st.inventory = 'articles'`. Then news /
  article / story / post sitemaps are the inventory (topic, tag, author, video ones are not), a Google News sitemap's
  `<news:title>` entries are filed as rows with NO page request (title, date, section from the path, keywords, image;
  `raw.declared: 'sitemap:news'`, source stays `sitemap_jsonld`), plain article sitemaps are read page by page
  (JSON-LD Article, as before), `LIMITS.maxArticles` 400 per market (said), no Shopify feed probe, an article states no
  price gap, and the coverage speaks of articles. A slot whose hero is an article (`offering_kind: 'story'`, carried on
  the hero; `services.isStoryEntry`): subject and headline are the article's own headline, the standfirst is the line
  under it (once), ads lead with it, the page says "More from <brand>" and no "Why <headline>", the track is the anthem.
- **Voice**: the Story video preview no longer speaks with `speechSynthesis` (a synthetic voice; added 2026-11-09). It
  plays the slot's music; the voiceover is the recorded one in the MP4 (`story-voice.js`: ElevenLabs, Gemini TTS).
- A phone under 360px: the mail headline is at most 24px (the luxe theme pushed the button 6px off an iPhone SE's
  first screen; `asset-devices` picks its theme by today's date and failed on main that day).
- Gated by `tests/asset-review-all-types.spec.js` (7 executed; 3 mutations caught) and `story-voice-preview` (rewritten).
  Note: this container's Playwright expects browser build 1248; `/opt/pw-browsers` has 1243 (symlinked for the run).
## ⭐ The copy gets the time it needs: no build falls to template for lack of time (2026-11-09)
Production /brain (Nykaa), the preview at "Still working 50 s" and the Agentic run at 93 s: the team's Opus calls all
answered (~20 s), then the copy call (one JSON for mail + landing + every ad) had a FIXED 20 s attempt, Opus could not
write it in that, and every other provider was out of credit / refused (OpenAI, Gemini, Groq daily cap, Grok, Ollama,
OpenRouter 402, DeepSeek and Bedrock keys refused, the keyless 1-per-45 s), so the build shipped template copy at 100 s.
`smart-brain-plan.copyTiming(timeLeft)` reads the request deadline (`time-budget.js`, 100 s on brain/calendar): the
attempt = time left minus a 6 s render reserve (20-80 s), premium (Opus) when >= `COPY_PREMIUM_MIN_MS` (45 s) is left,
else standard (Sonnet), none under 8 s (template assets built and said). `planUntil()` closes the planning window
early enough to leave the copy `COPY_NEED_MS` (55 s) + the reserve; `marketing-agents` skips a maker with < 4 s left
(said, never cut off); the copy review and rewrite are bounded by the deadline too. Gated by
`tests/copy-time-budget.spec.js` (5 executed in a request scope with a deadline; the fixed-20 s mutation caught).
Note: `live-keyless-and-placements` fails in a container with ambient `AWS_*` / `ANTHROPIC_BASE_URL` (Bedrock becomes
configured); it passes with them unset, on main and on this change.
## ⭐ Why to buy it, in every asset, in the store's own words (2026-11-08)
The operator, after a simulation of every asset for four brands: "ads are still awful - landing pages also very basic -
no information on why to buy those products ... no wow factor", then "even update for mailers". The store's own
description (what it is, what it does, what is in it, how to use it) reached the landing page once and no ad, list or
answer. `api/_shared/product-story.js` `story(product)` sorts the description's OWN sentences (HTML read as text,
store boilerplate like shipping/returns/click left out, an attribute list is not a sentence: `mailer-format.isProse`
judged before a stop is added) into `what`, `benefits`, `inside`, `how`, `specs`; `faq(st, name)` answers "How do I use
it?" / "What is it made of?" / size (only when the name does not state it) with those sentences. Nothing is paraphrased
or invented. `services.productFacts` carries `story` (its `description` is cleaned of markup: a Shopify body_html printed
`<p>` in the mail). Used by: every ad (`buildAdAssets`: static leads with the first reason + price, video with the second,
script = reason, product + price, how to use, button; RSA descriptions are the reasons; TikTok caption; overlay proof),
the template mail (`buildEmailAsset`: what it is + how to use, the product's reasons before the brand's claims), the four
variants (`templateEmailCopy`: reasons in "What you get", how to use as the second paragraph, B headed by a short reason),
the landing pages (`templateEmailCopy.landing`: reasons as Why bullets, FAQ; listicle B's reasons; `lpHtml` details add
"How to use" / "What is in it" when the FAQ does not say them; the lede is not the hero sub again; no empty details
heading), statics (`attachStaticCreative`: headline = the name without its trailing size; short reasons tick first).
A product with no description builds as before. In ASSET_BUILD_VERSION. Gated by `tests/product-story-assets.spec.js`
(4 executed; mutations on the ad and mail wiring caught). Same day (PR #436): a `[DATA REQUIRED ...]` marker stored in
`claims` / `tagline` (35 of 40 starter templates) is a gap (`brand-runtime.withoutMarkerFacts`), landing B differs from
A with no tagline, footers read "a reader of The Times of India" (`mailer-format.memberPhrase`), no sub line equal to
its headline (`tests/asset-simulation-fixes.spec.js`).
## ⭐ Landing pages: four text sizes, a big headline on a phone, the ad's promise under it (2026-11-08)
The operator, with a carousel of website tips (kill the AI look; a big first screen, real prices, reviews, one button;
"only 4 text sizes"; the phone check: buttons 44px, text 16px, nothing wider than the screen, the main button visible
without scrolling) and "research on linkedin and other blogger platforms ... and learn". Measured on our landing pages
in Chromium at 390 and 1280: buttons, width and the button above the fold already passed; the line under the headline
was 12px on a phone, pages used 7-8 text sizes, and a theme's phone headline was 22-24px. Fixed: `lp-craft.snapFont` maps
every px size to four roles (label 14, body 16, heading 24, display 40; `TYPE_STEPS`); the phone hero line is 16px; the
headline is always the display size (`lpThemeCss`: desktop >= 36 -> 40, phone `clamp(26px, 8vw x theme scale, 36px)`,
`overflow-wrap:anywhere`), section titles the heading size. **Message match** (the one rule every landing page source
agreed on: the page repeats the promise of the ad that sent the visitor): on the template path the hero line is the
product reason the static ad led with (A) or the video ad led with (B), and the Why list holds the others
(`templateEmailCopy.landing.hero_sub`). LinkedIn posts cannot be read from here; the blogs read are vendor guides with
no controlled study, so only rules that decide no fact were taken. Gated in `tests/product-story-assets.spec.js` (phone
checklist + message match, mutation-checked); `landing-page-craft`'s step assertion changed on purpose.
## ⭐ Landing pages: the name letter by letter, a curtain, a phone gallery, hours and address (2026-11-09)
The operator: "complete each and every thing" (the slide items not yet built). `lp-craft.MOTION_SCRIPT` + `motionCss()`
on every `lpHtml` page: the hero headline revealed letter by letter ONCE on load (each letter in its word's box, so a
word never breaks; the heading keeps its text as aria-label; transform only, never colour or opacity), a curtain
(clip-path) on the hero picture, and on a phone the other products (3+) as a horizontal scroll-snap gallery inside
their own row (`.others.gallery`; the page never gets wider). No script or reduced motion = the plain page; nothing is
hidden until scrolled. Hours and address (`_visitSec`) print ONLY what the record states (`hours`, `locations` on the
record or brand_data), as written; none stated = no section. Gated by `tests/lp-motion-visit.spec.js` (4 executed;
the no-script mutation caught).
## ⭐ A scene through OpenAI too, a competitor's layout remixed, bulk review on /brain, static ads fitted (2026-11-02)
Three more gaps against usefastlane.ai and a quality pass on the static ad.
- **Scene, second rung** (`api/ai/image.js` `tryOpenaiEdit`, `mode:'scene'` only): after Gemini, OpenAI's image EDIT,
  read 2026-11-02 at developers.openai.com/api/reference/resources/images/methods/edit: POST `/v1/images/edits` JSON
  `{model, prompt, images:[{image_url: <data URL of the product's own photo>}], size (1024x1024/1536x1024/1024x1536),
  quality, n:1, output_format:'png'}` (no `input_fidelity`: the page says to omit it for gpt-image-2), answer
  `data[0].b64_json`. Default model `gpt-image-2` (`OPENAI_IMAGE_EDIT_MODEL`); the page says gpt-image-1 was shut down
  2026-10-23, so it is not offered. Keys: the workspace's OWN OpenAI key first, then the platform's (`OPENAI_API_KEY`,
  `_2`, `_3`); a refused key moves to the next. Same guards (https photo, `assertPublicUrl` each hop, PNG/JPEG/WebP,
  4 MB, the "keep packaging, label, every printed word" line). `noteLlm` records provider, model and whose key
  (`own`), the answer says `scene_key: own|platform`. No Gemini and no OpenAI key = 501 `scene_needs_input_image_model`
  naming both; a text-only provider is never asked. Gated in `tests/scene-remix.spec.js` (6 mutations caught).
- **Remix a competitor's layout** (`api/_shared/layout-remix.js` on POST
  `/api/public-config?action=video-render&op=remix-layout` {workspace_id, market, ad:{competitor, ad_id, image},
  headline, cta}; the Chromium function, still 12/12). Only STRUCTURE is taken, MEASURED from the ad's image: fetched by
  `code-video.fetchImage` (public hosts every hop, images only, capped), decoded on a canvas in the shipped Chromium
  (the page loads nothing else), cut into a 12-column grid; each cell is ground (one colour >= 90%), text (two colours,
  or the antialiased line between them) or photo. `measureLayout()` (pure, no model) reads bands, halves, a ring, a
  small photo on a ground, stacked panels (offer), a corner sticker, a scrim over the photo, and maps to the nearest
  `static-ad.js` template + side (`seed`) + ratio. The remix is the brand's OWN static: its first catalogue product with
  its own photo (`ad-angle-lab.heroWithPhoto`), its words (the lead brief's hook, else tagline), its price/compare-at
  only as the store states them, its claims, its theme (`asset-themes.pick`) and palette. `remix_of` {competitor, ad_id,
  image, structure_taken{template, ratio, product_at, type_at, type_on, offer_panel, text_density, photo_share},
  measured, not_taken: "their words, claims, offer, prices, photographs and colours"}. Signed in, a member (brand read
  through RLS as the caller), the `video` rate limit, writes nothing. No image / unreadable / one flat colour / no
  product photo (marker) = 422 with a sentence. `ad-angle-lab` reports carry `report.ads` (image ads read, longest
  running first, <= 12, no copy); /ad-campaigns Winning angles has "Remix a competitor's layout" with a "Remix this
  layout" control per ad (sandboxed srcdoc frame, what was taken and not taken). Measured over static-ad's own output
  in another palette: 164 of 168 (8 themes x 3 ratios x 7 templates) come back as themselves; the 4 that do not are a
  near-opaque scrim read as a band (bold 4:5/9:16, luxe 9:16) and a 9:16 band taller than 42% read as a stacked split.
  Gated by `tests/layout-remix.spec.js` (8 mutations caught).
- **Review strip on /brain** (`smart-brain.html` `#reviewstrip`): "Show built assets" loads, one preview at a time
  (`smart-brain-preview`, reusing `PREVIEW_CACHE`), the built sends in view (at most 24) and shows each send's mailer
  and variants, statics, videos (poster or a tile) and landing pages as thumbnails (sandboxed frames, no scripts). A
  send's assets are approved or rejected TOGETHER (the server locks a send): Approve = `generateEntry` ->
  `smart-brain-approve`, Reject = `smart-brain-reject` with the in-page prompt; "Approve all shown" sends ONE request
  per send, sequential, progress "n of N", a refusal (brand_changed, catalogue_excluded, anything) shown on that send
  in the server's own words, the rest go on. Tokens only; the thumbnails scroll inside their row at 390 (the card has
  `min-width:0`: without it the grid column grew to the thumbnails' width and the page ran 418 px off a phone). Gated by
  `tests/brain-review-strip.spec.js` (7 mutations caught).
- **Static ad quality pass** (`scripts/lib/static-ad.js` `fitHeadline` / `headlineLines`): every template x 1:1, 4:5,
  9:16 (with the Meta safe zone), 1.91:1, all 8 themes, for Brewfold, the 65-character tea company, Pale Oak and
  Onyxline, drawn in Chromium and measured. Found 25 defects: 19 headlines cut by the 4-line clamp (the long tagline lost half its
  words; Brewfold's split/bold and type/bold too) and 6 single words wider than their box (poster/bold/playful/luxe
  type, luxe framed). The headline size is now the theme's, made smaller only as far as its words need (every word
  fits the box width; the line fits 4 lines at a conservative glyph width, wider for capitals, heavy weights and open
  tracking; floor 2.6cqw, then the clamp allows up to 6 lines). No contrast, outside-the-frame, on-the-photo-without-a-
  ground or unstated-price defect was found. Gated by `tests/static-ad-quality.spec.js` (4 mutations caught; a compare-at
  drawn with no price is held by two layers, so one mutation alone is not seen). static-raster draws the same page, so
  its PNGs carry the fix.
## ⭐ Scheduled jobs call the vercel.app address: Cloudflare challenges GitHub's runners (2026-11-07)
Revenue Alerts, Hourly Data Analysis and the Daily Intelligence Sync failed every run in under a second: the custom
domain `lifecycle-os.anchit-tandon.com` is behind Cloudflare (`server: cloudflare`), which answers GitHub Actions'
requests with a 403 managed challenge ("Just a moment..."). The workflows now call
`https://lifecycle-os-anchit-ai-hustle.vercel.app` (override: repo secret `SCHEDULER_BASE_URL`; `APP_BASE_URL` is no
longer read), and `vercel.json`'s vercel.app host redirects are `/:path((?!api/).*)`: pages still go to the custom
domain, `/api/` is answered on the address asked. `scripts/cloudrun-server.js` reads `:name(regex)` sources as
path-to-regexp does. Gated in `tests/cloudrun-server.spec.js` (mutation-checked). If Cloudflare also challenges
Vercel's own egress, self-calls (`self-url.js`) can be pointed at the same address with `SELF_BASE_URL`.
## ⭐ Ads ranked by cost per result, winning ads spawn variations, ad history read during setup (2026-11-02)
Three more gaps against usefastlane.ai, plus a quality pass on the Ad history card. Gated by
`tests/ad-performance-variations.spec.js` (9 executed: the shipped reader over the fake Meta and Google APIs, the
/connections card at 1280 + 390 and the setup run in Chromium; 16 mutations caught).
- **Cost per result** (`api/_shared/ad-performance.js`, pure): per ad, the platform's OWN figure (`reported`: Meta's
  cost_per_conversion, kept only when Meta returned exactly one action value) else spend / results as returned
  (`computed`); results reported as 0 is "spent with no result reported", never infinity; a missing figure is null with
  its reason ("results not returned"). Ranked per platform AND currency (never pooled), lower is better, a median and a
  cheaper / dearer verdict only from 3+ ads that carry it. `winnersFor()` is what everything else reads: cost per result
  where 3+ ads carry it, else click-through rate above the brand's own median, and it says which (`basis`) and why.
  Google Ads now selects `metrics.conversions` (listed among ad_group_ad's selectable metrics, read 2026-11-02, already
  used by ad-insights-core); the fake answers a metric only when the query selects it (`opts.googleAdRows`).
- **Where it shows**: `op=status` gains `performance` {ranking, winners}; /connections "Ranked by cost per result"
  (rank, cost, "as reported" / "spend / results", spend, results, against your median; the unrated counted by reason;
  platforms judged by CTR listed as such); creative-evidence's OWN ADS block names each platform's basis (WORKED = the
  cheapest results where it can, else CTR, with the reason it is not cost per result); Winning angles' control cites the
  ad that beat its own median by the most, as a share of that median (`ad-performance.lead`), in the words of its basis.
- **Variations** (`api/_shared/ad-variations.js` on `brain.js ?action=ad-history&op=variations`, POST, owner/editor via
  `assertCanWrite`, metered `ads.copy_matrix`: MODEL_FEATURE entries may name an op third, so status/list/import stay
  free): only of a WINNER (else `409 not_a_winner` with where it stands; an ad whose copy the platform did not return is
  `409 no_copy`). One llm.js call closed by output-contract `ad-history.variations`; then in code: the source's hook
  pattern (`ad-angle-lab.hookPattern` of the opening) or the draft is dropped, the platform's limits READ from
  asset-contracts (Meta 125 / 40) or dropped (a headline over its limit is blanked, never cut), copy-grounding against
  the record plus the source ad's own copy, no dashes, no repeat of the source. No model = the brand's own lines (the
  source's own opening with each claim, ad-angle-lab template lines in that pattern), `by: 'brand_lines'`, never padded
  (the gap says how many). Each carries `variation_of` {ad id, platform, basis, value, median, currency, figures} and a
  `brief` Paid launch takes; "Launch these, step by step" on the card writes `lifecycle.launch.briefs` like Winning angles.
- **Setup** (`onboarding.html` `setupAdHistory`, a new `ads` row after the context pack): a connected Meta / Google Ads
  account is imported and the row says per platform how many ads and the brand's own median (cost per result, else CTR,
  else too few); none connected = one sentence + a link to Connections; a device brand = one sentence; a refusal is
  said; it never stops the run. Tests that listed the run's rows changed on purpose: `brand-setup-end-to-end`,
  `brand-change-current-context` (device: `ads` skipped; account: its 503 is said, the run goes on).
- **Found by running it, fixed**: the card printed a cost per result with no currency (every other money cell had one);
  the video rows of "What your ads are made of" were labelled "Opening" on a phone (now "Format"); long ad names and
  URLs in a cell could widen the table (cells wrap anywhere). In the setup run, a step that THREW (a read missing a
  field) left its row "running" with its clock going for ever: a running row now says it stopped and why.
- **Review of #413 (Cursor Bugbot), four findings, all real, each executed and mutation-checked**: (1) the meter
  reads `op` from the QUERY and the handler read query OR body, so `op:'variations'` in the body ran the model
  unmetered: the handler reads the query too and refuses a body op that differs (`400 op_in_query`); (2) a Google
  winner was offered "Make variations" though Google's copy is not read: winners and ranked rows carry `has_copy` /
  `no_copy_reason` and the card shows the reason instead of the button; (3) status (1,000 unordered), variations (500
  newest) and evidence (300 newest) judged different slices, so a ranked winner could be "not a winner": all three use
  `judgedRows()` (`order=last_seen.desc,ad_id.asc&limit=1000`); (4) `adFigures` printed only a REPORTED cost per result,
  so a winner ranked on spend / results showed none: it prints the ranking's figure, labelled "worked out: spend /
  results, as the platform reported them".
- Gate entries added on purpose: `router-brain` (`ad-history op=variations` metered, describe titles take an optional
  `title`), `prompt-output-contracts` and `brand-content-invariant` (`ad-history` driven over seeded own ads),
  `social-gateway-executed` (Google's query and row now carry conversions).
## ⭐ The platform's model is Claude Opus 5.5 on Bedrock, on the operator's money, then each person's own (2026-11-09)
The operator: "claude opus 5.5 from aws bedrock only with my personal credits ... till they are exhausted for all users
initially and then gradually with usage nudge each user to use their own api keys - keep a notification alert".
`api/_shared/platform-model-policy.js`: `PLATFORM_LLM_ONLY=bedrock` makes `llm.providerOrder()` `['bedrock']` at every
tier (no free tier, no keyless, no other paid provider) and the platform's Bedrock key asks `BEDROCK_TEXT_MODEL_MAX`
(default `anthropic.claude-opus-5-5`) only. A person's own keys are untouched and come first for them (a Bedrock key of
their own keeps its normal chain). Every answer on the platform's Bedrock key is recorded in `platform_model_usage`
(migration `20261108200000`, service role only: day x user x model, tokens Bedrock reported, USD priced from
`PLATFORM_BEDROCK_PRICE_IN/_OUT` else Anthropic's list price labelled an ESTIMATE). `PLATFORM_BEDROCK_BUDGET_USD`: when
the recorded total reaches it (read once a minute, plus this instance's own spend since) the platform order is `[]` for
everyone; no budget = no cap. Nudge: `?action=credits&op=model-nudge` (signed in) = `nudgeFor()`: none under 10 platform
runs or with an own model connected; tip 10, suggest 50, strong 200 or the budget 80% used, required when used up;
`credits.js` renders one in-flow line (`#lc-model-nudge`, tokens only, moved below the floating credit pill) with
"Connect my model" -> /ai-models and the models a person may already pay for (Claude, ChatGPT, Gemini sign-in, Bedrock,
OpenRouter, Hugging Face, Grok, with which plans include API use); dismissed per level for a week, "required" per session.
**Spread across as many people as possible** (same day, the operator: "optimise ... per user ... max unique user
satiability"): (1) prompt caching: every Bedrock Messages call sends its system prompt as one block with `cache_control:
ephemeral` (Opus 5.5 caches from 512 tokens; a hit costs 0.05x input, a write 1.25x), and usage keeps
`cache_write_tokens` / `cache_read_tokens` so the spend is priced at those rates; (2) effort `low` on the fast tier
(`output_config.effort`, Opus 5.5 default medium; `PLATFORM_BEDROCK_EFFORT` overrides); (3) `callerGate()`: a call with
no signed-in person (cron, prebuild queue) does not use the platform key (`PLATFORM_BACKGROUND_LLM=on` allows it), so
the 90-day prebuild saves template copy and the slot a person OPENS is rebuilt with the model (preview's existing
template-fallback heal); (4) each person's share per UTC day, `PLATFORM_USER_DAILY_USD` (default $2 when a budget is
set, `off` none) and an optional lifetime `PLATFORM_USER_TOTAL_USD`; past it their calls skip the platform key and the
nudge is `required` ("resets 00:00 UTC"); `platform_usage_for_user` returns `today_usd` (migration `20261108203000`);
(5) `llm.platformLean()`: on the platform's money with no own key, Smart Brain runs without the maker/reviewer team
pairs (`PLATFORM_TEAM=full` keeps them). Not shown on /ai-models or /connections. While Bedrock refuses the account (model access / SCP), switching the policy
on means every platform run falls to template copy. Gated by `tests/platform-model-policy.spec.js` (mutation-checked).
## ⭐ An approved calendar post goes out on its day, on the brand's OWN linked account (2026-11-08)
The operator: "ensure that the complete flow for auto posting as per the calendar based on the platform also is
integrated based on the user account linked to the respective social media platform". Before: Social Media OS saved
posts (`social-core.persistPosts` -> `social_posts_generated`), Approve only set `status`, `push_status` stayed
`not_integrated_phase_2`, and the only push module (`social-push-core.js`) read the PLATFORM's env tokens. The queue,
the workspace OAuth connections and the verified organic channels existed, unjoined; nothing drained the queue on time.
- **`api/_shared/calendar-autopost.js`** is the join. `?action=social-approve` (signed in, after `setStatus`) calls
  `scheduleSocialPost(auth, ws, id, {brand})`: post key -> `ROUTES` (facebook -> `facebook_page_feed`, instagram_feed,
  instagram_reels -> `instagram_reel`, tiktok -> `tiktok_video_post`, pinterest -> `pinterest_pin`, youtube_shorts ->
  `youtube_video_upload`, always private); the workspace's OWN connection (`getConnectionAsService`, never another
  brand's, never an env token); not connected / `needs_reauth` = skipped with the Connect/Reconnect step in words;
  Instagram Stories, LinkedIn, X, Threads, blog = `NO_ROUTE` sentence (no adapter publishes them). One
  `dispatch.enqueue` per platform, `mode:'schedule'`, `scheduled_for` = the post's date at
  `PLATFORM_SPECS.best_time_utc` read as LOCAL time in the brand's home zone (`brand-locale.localeFor().timeZone`,
  `localToUtc`; no zone = UTC, said), idempotency key `autopost:social:<post>:<channel>` (approve twice = one job).
  A declaration the platform needs (TikTok `brand_content_toggle`/`privacy_level`, YouTube made-for-kids /
  synthetic media) comes only from the brand's connection `config`; absent = the adapter's marker, preflight blocks.
- **Drained on time**: `.github/workflows/dispatch-drain.yml` every 15 minutes POSTs the CRON_SECRET-protected
  `?action=dispatch-drain` on the vercel.app address (no third Vercel cron). Every job still passes preflight and the
  three switches; a switch off = `blocked` with `would_request`.
- **Status back on the post**: `dispatch-core.runJob` calls `reconcilePost()` for `asset_ref` `social:<id>`:
  `payload.autopost.channels[]` per channel (queued / succeeded / blocked / failed), `push_status` scheduled /
  posted / partly_posted / withheld / failed / not_connected / no_channel, `status:'posted'` when every scheduled
  channel went out. /social shows it per card; /publishing lists the jobs.
- Smart Brain slots are NOT auto-posted: their ads are paid and go through Paid launch (a budget is a decision).
- Gated by `tests/calendar-autopost.spec.js` (5 executed over the fake platforms; 7 mutations caught: idempotency,
  connection check, schedule mode, zone, reconcile, reauth, draft) and two `router-brain` social-approve cases.

## ⭐ A template's offerings belong only to the template itself (2026-11-03)
Production /brain for "The Times of India" built ads for "Marathon training plan (multi-week)", an offering of the TOI
Health & Fitness TEMPLATE on the same host. A template's offerings were handed to any record whose `brand_data.template`
named it and whose website shared the host. `api/_shared/template-offerings.js` (server) and the twins in
`brand-catalog.js` / `brand-demo.js`: the record must be the template's brand (same slug, same website host AND path; a rename keeps it). A copy of another template's offering stored on the record (same name + same source line) is dropped; one
the brand typed itself is kept. A stored slot naming another template's offering (only templates the record names or
that share its host) gets `slotTemplateVerdict`: preview/approve treat it like a foreign-catalogue slot (rebuilt with the
`offerings` marker / 409), Daily Sync archives it with the reason. Gated by `tests/template-offerings.spec.js` (planner +
brand-catalog.js in Chromium over the real preset files; both match rules mutation-checked).

## ⭐ A brand that is not a shop is not written to as one (2026-11-03)
Production /brain for The Times of India (news, no model answering, so the TEMPLATE path), called "atrocious": "Thank
you for your first order with The Times of India", a Meta video text cut to "General news coverage from", "General news
coverage from The Times of India. The Times of India.", every ad headed by the brand's name, the subject "The Times of
India for you: India News, Latest News, Breaking News", a script with "Explore the collection" / "Made to enjoy every
day" / "Read today now", a storyboard asking to film "[DATA REQUIRED ...]", and a Story end card with an empty lower half.
- **Who the send speaks to** is `asset-playbooks.audienceWords(brand)` by business model (customer / reader / member /
  participant / client: thanks line, "regular <many>", footer "a <brand> <one>", the offerings row label, the
  activation headline). `services.audienceLine`/`headlineFor`, the template mail footer, `calendar-trigger` footers,
  `mail-templates` "Shop by" row and `review-recovery` read it. Commerce wording is unchanged.
- **A site SEO title is not a tagline**: `isSiteTitle()` (| or bullet separators, 3+ short comma/dash segments that
  repeat a word or are all capitalised search phrases, an "Official Site" segment; a real tricolon is kept).
  `buildCampaign` builds from a copy of the brand without it and puts the record back; no subject, headline or ad
  prints it. With no usable tagline a non-commerce subject is "<brand>: <headline>".
- **Ads (services.js)**: a brand line that already names the brand is not followed by the name again; `_after` takes
  off only the name it APPENDED (it split on every occurrence and cut the claim); a field never names the brand twice
  (`_afterOnce`); a non-commerce brand with no product is headed by the send's own line; the script is the opening
  line, a line the brand states (claim, else its named offerings) and the button, the brand named once, no "now"
  after a button that says now/today, and no "Made to enjoy every day" for ANY brand (no record made it); the
  storyboard of a slot with no product shows the brand's world, never a marker.
- **Story end card** (`scripts/lib/story-ad.js`, left-aligned / editorial): the stack is centred in the 9:16 frame.
- Gated by `tests/non-commerce-asset-copy.spec.js` (7 executed: TOI + Economic Times presets and one brand per model,
  `tests/lib/sweep-brands.js` `MODEL_BRANDS` (market data, subscription, events, services) beside the commerce
  `BRANDS`, x 6 objectives; reader-facing text from `tests/lib/reader-text.js`; the end card measured in Chromium;
  10 mutations, each caught).

## ⭐ Four gaps against usefastlane.ai, closed: the designed static ships, per ratio, per angle, and ad history is counted (2026-11-02)
- **Paid launch sends the designed static** (`api/_shared/static-raster.js` on POST `/api/public-config?action=video-render&op=static-png`
  {workspace_id, campaign_id}, still 12/12): every static ad's `creative.static_html` is drawn in the shipped Chromium
  (render-browser.js, one browser and one context, a page per ad, at most 12), its photos fetched by `code-video.fetchImage`
  (public hosts, every hop, images only, capped), Google Fonts only, everything else aborted; the `.ad` element is a PNG
  hosted by the service role at `brand-assets/<workspace_id>/<sha256>.png` and recorded as `creative.static_png_url`
  (+ `static_png` with the page's hash, so an unchanged page is not drawn twice). Owner/editor only (assertCanWrite), the
  campaign read with the workspace on the query, the `video` rate limit. A photo that cannot be fetched = NO PNG (never a
  broken picture), said. `paid-launch-core.imageChoice()` prefers an https `static_png_url`, else the photo; each ad carries
  `image_source` (`designed_static` | `photo`) and the plan's notes say which it sends. /publishing's Paid launch draws the
  statics before planning a campaign launch (a refusal is not a failure; the notes say).
- **One static per ratio**: `attachStaticCreative` renders the same theme/template/words at 1:1, 4:5, 9:16 into
  `creative.static_by_ratio`; `static-ad.safeZoneFor(platform)` READS the 9:16 safe zone from asset-specs (Meta story_reel
  top 250 / bottom 420 px, TikTok in_feed right 120 / bottom 480; unknown platform = both), and a 9:16 frame lays the
  template out inside it (its own container, at the ratio nearest the zone's shape; the bands are the brand ground, no
  copy). Paid launch still sends ONE image: a per-placement asset field on Meta was not confirmed.
- **Winning angles draw statics** (`ad-angle-lab.staticsFor`): one per (brief, hook), every brief's first hook before any
  second, at most 12, from the FIRST catalogue product with its own https photo (`heroWithPhoto`, through
  brand-catalog-server, said as such), theme/template from `asset-themes.pick`, price/compare-at only as the store states
  them, benefits = the brand's own claims; each brief gets `creative.static_html`; no photo = no statics + the marker in
  `gaps`. The /ad-campaigns tab shows them (sandboxed srcdoc frames).
- **Ad history is counted** (`api/_shared/ad-patterns.js`): per platform (never pooled), openings by ad-angle-lab's
  `hookPattern`, and with / without video where the platform returned the format; every share a count ("3 of 6"), a median
  CTR only from 3+ rated ads (else `null` + reason); copy or format not returned counted apart. On `ad-history` status
  (`patterns`), the /connections Ad history card ("What your ads are made of"), and creative-evidence's OWN ADS block.
- Gated by `paid-launch-executed` (2 new: the real PNG drawn in Chromium, decoded by pngjs, hosted in the fake's new
  Storage route, and the fake Meta creative's recorded `picture`), `asset-themes-ads` (three ratios, one design; every word
  of every 9:16 frame inside the zone, measured), `ad-angle-lab` (statics), `ad-history-executed` + `ad-history-page`
  (patterns). `tests/lib/fake-supabase.js` now models a service-role Storage upload; `fake-social-platforms.js` keeps a
  creative's `picture`.

## ⭐ Claude through Amazon Bedrock is the Messages endpoint, for Claude 4.7 and later (2026-11-02)
`llm.js` `_bedrock`: a model id with no `:` version (`anthropic.claude-opus-5-5`, from `bedrockModelId('claude-opus-5-5')`)
goes to Claude in Amazon Bedrock, `https://bedrock-mantle.{region}.api.aws/anthropic/v1/messages` (first-party body,
`anthropic-version`, a Bedrock API key in `x-api-key`, SigV4 signed for `bedrock-mantle`); an ARN-versioned id
(`anthropic.claude-3-...:0`, `us.anthropic...:0`) stays on InvokeModel. Read 2026-11-02:
platform.claude.com/docs/en/build-with-claude/claude-in-amazon-bedrock. With no Anthropic key the Anthropic slot asks
Bedrock's own chain (`modelsFor('bedrock')`: premium `BEDROCK_TEXT_MODEL_MAX` else Opus 5.5 then Opus 4.8; standard
Sonnet 5 then Opus 4.8; fast Haiku 4.5) and the Bedrock slot is not tried again with the same key. `BEDROCK_REGION` now
outranks `AWS_REGION` (on Vercel that is the function's own region). `providerSays` redacts `ABSK` keys.
Production env (sensitive): `BEDROCK_API_KEY`, plus `BEDROCK_REGION=us-east-1` and the three `BEDROCK_TEXT_MODEL*` =
`anthropic.claude-opus-5-5`. Measured with the operator's key on 2026-11-02: it authenticates in us-east-1, but every Claude
model answers "not available for this account" (Opus 5.5, 5, 4.8, Sonnet 5, Haiku 4.5), and InvokeModel is refused by an
explicit deny on `bedrock:CallWithBearerToken` in the AWS Organization's service control policy. The account owner must enable
Claude model access in the Bedrock console (and lift that SCP for InvokeModel); no code change is needed after that.
Gated in `llm-provider-chain` (x-api-key only, one call, model map, redaction; mutation-checked) and `unified-credits-bedrock-deepseek`.

## ⭐ Hugging Face is the person's own model: paste a token or Sign in with Hugging Face (2026-11-01)
The "not built yet" from 2026-10-24 is built. A `huggingface` AI connection on /ai-models and /connections
(`workspace-connections-core` PROVIDERS, `env_default ''`: there is NO platform key and it is in no platform
order, so it runs only for a workspace that connected it). Read 2026-11-01, cited in code: docs/hub/oauth,
huggingface.co/.well-known/openid-configuration, docs/inference-providers (index, tasks/chat-completion, pricing).
- **Paste**: a fine-grained token with "Make calls to Inference Providers" (the card links Hugging Face's own
  token page; the one box knows `hf_`). **Sign in** (`ai-account-signin.js` SIGNIN.huggingface, kind
  `huggingface`): `https://huggingface.co/oauth/authorize` with PKCE S256, scope `openid profile inference-api`,
  back to the bare page address (redirect URIs match exactly); the code is exchanged on the SERVER at
  `/oauth/token` (`op=ai-signin-exchange`, after the write check), Basic auth when the app has a secret, else
  the client id in the body (a documented public app). Env the operator sets: `HF_OAUTH_CLIENT_ID`
  (+ `HF_OAUTH_CLIENT_SECRET`), redirect URIs `/ai-models` and `/connections`; until set the card offers only
  the token and says why. A granted scope without `inference-api` is refused with a sentence.
- **Kept encrypted, never returned**: hidden secret fields `hf_oauth_access` / `_refresh` / `_expires_at`.
  `secret_groups` (new registry key, applied in `saveConnection`): a pasted token and a sign-in replace each
  other, so the one saved last is used. At call time `hfAccessFor()` renews an ended token with the refresh
  token, caches it to expiry and WRITES the renewal back (a rotated refresh token is kept); a sign-in that
  cannot be renewed leaves Hugging Face unconnected for that request and Test says "sign in again".
- **llm.js** provider `huggingface`: OpenAI-compatible `https://router.huggingface.co/v1/chat/completions`,
  Bearer = the workspace's token only (never an env var), default model `openai/gpt-oss-120b` (the docs'
  example; the card's Model field takes any Hub id with `:provider` / `:fastest` / `:cheapest`), usage read
  from `usage.prompt_tokens/completion_tokens`, in `OWN_KEY_PRIORITY` after OpenRouter for unranked use, the
  person's ranked order first. Recorded as own (no credits). `FIX_PAGES.huggingface` (tokens, billing);
  `providerSays` now redacts `hf_` tokens; a refused sign-in Test says to sign in again, not to make a key.
- **Not confirmed by the docs, so not assumed**: whether an authorization-code grant returns a refresh token,
  and an access token's lifetime (HF's own JS client comments `refresh_token` out). A refresh token is kept
  when one comes back and `expires_in` honoured when given; with neither, the token is used until refused.
- Gated by `tests/huggingface-signin.spec.js` (11 executed over a fake Hugging Face that throws on any
  undocumented URL; the page in Chromium). `ai-account-signin`'s "documented flows" list changed on purpose.
  Note: `model-fallback-cascade` fails 4 tests in a container that has ambient `AWS_*` keys (Bedrock becomes
  configured); it passes with them unset, on this change and before it.

## ⭐ Paid launch on Meta video, Google Ads, TikTok Ads and Pinterest (2026-11-01)
`paid-launch-core.js` now plans for four platforms (`PLATFORMS`, each with its unit and write switch); `built` is
COMPUTED from the adapter's endpoint table (`unconfirmedOps()` over `A.launchOps(kinds)`), never typed. Each adapter
has a pure `paidRequest(kind, spec)` (the exact request, shown when withheld) + `createPaidObject` / `updatePaidObject`.
- **Meta video**: the ad's own rendered MP4 (`creative.video.url`, https, `assertPublicUrl` at plan) -> POST
  `/act_{id}/advideos {file_url}` -> GET `/{video}?fields=status` until `video_status` ready (4 reads a run,
  `PAID_LAUNCH_VIDEO_POLL_MS`); still processing = the run stops `building` and the next run READS again, never
  uploads twice; error/expired = failed, the next run uploads again. Creative = `object_story_spec.video_data`
  {video_id, image_url = the ad's own photo, message, title, call_to_action}. No MP4 = the ad is left out, said.
- **Google Ads (built)**: Search only, ONE campaign per ad group (a budget belongs to a campaign): campaignBudgets ->
  campaigns (PAUSED, SEARCH, manualCpc, `containsEuPoliticalAdvertising`) -> campaignCriteria (location) -> adGroups
  (PAUSED) -> adGroupAds (RSA PAUSED, lines over 30/90 dropped never cut). Money in micros, split exactly. A country is
  a geo target constant id the operator STATES per market (never guessed); the EU political declaration is stated or
  the plan blocks. Go-live: ads, ad groups, campaigns ENABLED (`updateMask: status`). A budget change is withheld
  (`budget_update` verified:false: the REST mask spelling for amountMicros was not confirmed). API default v24.
- **TikTok Ads, Pinterest (planned, every step withheld)**: TikTok's reference portal answered a script shell only;
  its fields come from the SDK (default ENABLE), so all launch ops are verified:false. Pinterest's ad group (daily
  budget_type value, PAUSED at creation) and ad (PAUSED) are unconfirmed; because campaign create IS verified, a
  chain with ANY unconfirmed op is withheld at its FIRST step so no half structure is left. Every step shows its
  request; nothing reaches the platform (the fakes throw).
- Gated in `tests/paid-launch-executed.spec.js` (20) over stateful fakes (`opts.metaAccount` videos,
  `opts.googleAccount`) and `tests/paid-launch-page.spec.js` (platform choice at 1280 + 390); 8 mutations caught.

## ⭐ The brand's own past ads are read and become evidence (2026-11-01)
Creative evidence briefed the writer with the brand's own EMAIL campaigns and competitor ads; its own paid ads were
never read. `api/_shared/ad-history.js` on `brain.js ?action=ad-history&op=import|list|status` (signed in; import =
owner/editor via `assertCanWrite`, POST only; list/status = members; still 12/12), migration
`20261101120000_brand_ad_history.sql` (`brand_ad_history` unique on workspace+provider+ad_id, `brand_ad_history_runs`;
members read via `is_brand_member`, service role writes, anon nothing). Daily refresh on the EXISTING cron
(`step('ad_history')`, `refreshDue`, least recently imported first).
- **Meta**: new endpoint `account_ads_list` (GET `/act_{id}/ads`, read on developers.facebook.com that day: the edge's
  Reading section, the Ad node's fields, the AdCreative's fields) + `ad_insights` at level=ad with `time_range`, both
  paged by Meta's own cursor (`readAdHistory`, 20 pages each, `complete:false` said). Copy as returned (creative
  body/title, else `object_story_spec.link_data`/`video_data`); a video is its id (no URL is returned). ctr stored as a
  RATIO (Meta reports a percentage). `conversions` / `cost_per_conversion` / `purchase_roas` taken only when Meta
  returned exactly ONE action value (summing action types counts one purchase twice). Default window 180 days.
- **Google Ads**: the verified searchStream reader, LAST_30_DAYS only (the only ranges confirmed), copy not read
  (null), said in the run's note. **TikTok Ads** (report endpoint unverified) and **Pinterest** (analytics needs ad ids,
  no verified ads-list) are listed as not read, with why, and never called.
- Every metric the platform did not return is null, never 0; re-import upserts and keeps `first_seen`; every store
  query names the workspace checked through RLS first.
- **Evidence**: `creative-evidence.ownAdsFrom` / the brief's OWN ADS block: the metric is stated (click-through rate,
  clicks / impressions as the platform reported it), the median is this brand's own PER PLATFORM, fewer than three
  rated ads on a platform = no median and no winner; WORKED / TIRING print only the platform's own figures and the copy
  pattern. Never imported = no block at all. Smart Brain's `buildCampaign` stamps `entry.__ownAds` (non-enumerable,
  `evidenceAds`, cached 10 min); Winning angles' control brief gains `own_ad_evidence` (the brand's own ad furthest
  above its median, with figures; its copy is unchanged).
- **/connections**: an "Ad history" card: per platform count, last import, why not; Import now; a table of ads with
  "not returned" for an absent figure; stacks under 720px; a device brand gets one sentence.
- Gated by `tests/ad-history-executed.spec.js` (9, over the fake Meta / Google APIs, which throw on undocumented
  calls; 11 mutations caught) and `tests/ad-history-page.spec.js` (Chromium at 1280 and 390). router-brain has its entry.

## ⭐ A static ad can lead with its offer, as Fastlane's do (2026-11-01)
The operator, with Fastlane's "first 3 statics" for a tea brand (photo, headline on a brand band, $99.99 struck beside
$34.99, ticked benefits): "for quality comparison and sanity". `scripts/lib/static-ad.js` gains a seventh template,
`offer`: the photo, the headline on the brand's ground, then a panel with the price (the STORE's compare-at struck
when it states one) beside up to three of the brand's OWN claims (verbatim, <= 40 chars, a longer one left out, never
cut), ticked, and the button. No price and no claims = the band template. `attachStaticCreative` passes `compare`
(from `heroProduct.compare_at`) and `benefits` (the record's claims), and a stated discount puts the A ad on `offer`.
Gated by `tests/static-ad-offer.spec.js`. Same day, the operator: "fix them all completely": **a scene with the real
pack**, opt-in per ad (/brain "Put this pack in a scene", `sbMakeScene`): `image.js` `mode:'scene'` reads the ad's own
catalogue photo (`creative.scene_source`, https, `assertPublicUrl` each hop, PNG/JPEG/WebP, 4 MB) and sends it to Gemini
as `inlineData` with "keep packaging, label, every printed word"; ONLY Gemini (an input-image model) is asked, no Gemini
key = 501 sentence, no photo / private address = 422, nothing drawn and no pack invented. The default ad keeps the real
photo; the scene is labelled "check the pack and its label". Gated by `tests/scene-remix.spec.js`. Also deleted in
production (Mac CLI): Nik Bakers' 144 banner rows (no price) and the one leftover phone auth user (owned nothing).

## ⭐ A Test always reaches the provider; a catalogue holds products, not pictures (2026-10-31)
The operator: "still some issue in model and key connection - ensure simplest mode ... perfect and easy usage", then
"check for issues in brand setup for catalog - compare completely with usefastlane.ai" (Fastlane: one link -> product,
palette, tone, ad history; no catalogue screen; you approve). Production logs + `last_check_note`, read via the Mac's CLI:
- **A new key was never sent**: after a key failed, llm.js paused that provider 10 min (keyed by key; Bedrock by its access
  key id, so a new SECRET stayed paused), and Test obeyed the pause: "The call failed (no status)." `overrides.fresh`
  (connection Test only) skips every cool-down and slow-demotion; a key that answers clears its key-wide pause and the
  answering model's (`clearCool`, never another model at its daily cap). `checkFailure()` says what happened with the
  provider's own words, what to do and `FIX_PAGES[provider]` (keys / billing); stored as `last_check_note` (+ fix).
  /ai-models: each card says Working / Not working + "Fix it on <provider>"; one Test per card at a time (`runCheck`);
  the quick box ignores a second Enter/click. Gated by `tests/connection-test-fresh.spec.js` (mutation-checked).
- **Banner headlines became products**: `rowFromPage`'s image-alt fallback (a page with no product data) filed a bakery's
  slide headlines, "Bread 1", "Good food strip desktop", logos, each with a made-up `#anchor`, and carried hard-coded
  "nik baker" filters. Now general rules: no slide/carousel picture, no sentence (>5 words or | : ! ?), no layout word, no
  numbered picture, no site name; layout suffixes ("... home", "... m") are stripped, desktop/phone copies count once; no
  brand is named. Gated by `tests/catalog-gallery-rows.spec.js` over that page's own <img> tags.
- **"Pages declare no product" was a geo-redirect**: Lenskart's /en-sa/ and /en-ae/ product URLs answer, from India, with
  the India home page. A market with its own folder whose product URL lands outside it is now a geo-redirect (stopped after
  5, "sent to the IN store"). Gated in `catalog-import-always-complete` (fixture `geoHome`).
- **Coverage is one line first**: products per market by country name and why a market has none (sent away / pages state no
  product data / not read yet); the full report folds under "How it was read" (/connections and onboarding).

## ⭐ What only the owner can do has an agent: /finish-setup (2026-10-31)
`.claude/commands/finish-setup.md`, run in a Claude session on the owner's own Mac: (1) the refused model keys, one
row per card with what the refusal means and the page to fix it, proven by Test on /ai-models; (2) the OAuth apps
for Meta, Google Ads, YouTube, TikTok, Pinterest, Klaviyo with the exact env names `oauth-core` reads and the
redirect URI, moved to Vercel by `pbpaste | vercel env add ... --sensitive` so no secret enters a chat; (3)
`scripts/history-rewrite.sh` (git-filter-repo on a fresh mirror, dry run by default, `--push` needs typed REWRITE).
Same day, migration `20261031030000`: only a Google account can be created (trigger on auth.users), and The Times
of India's record keeps only IN.

## ⭐ When every connected model fails, the platform's models answer (2026-10-31)
Production: all 8 models on the operator's account were refused by their providers (401/403/402/429) and every build fell to
template copy, because a workspace with any own key used ONLY its own models; the platform's (incl. the free one) were never
tried though "Use platform models as fallback" was on. The operator chose "fall back to platform models": `llm.js` now appends
the platform order AFTER the own models when `overrides.fallback === true` (the AI Models switch, default on); with it off the
17 Oct rule stands (own models only). Answers from the platform are recorded as the platform's (`own: 0`), never free.
Also: Bedrock's Test now passes its AWS key pair and region (it never called AWS: "Connection did not answer"); every failed
Test names the provider's own reason; the Test/Save button keeps its label while working. Gated in `llm-provider-chain`.

## ⭐ Music unblocked, global country selector, connector sign-in cards & master spec (2026-10-30)
The operator: "first take fresh pull from github. song creatrion still not working - ensure changes are pushed to git and deployed on vercel. also ensure all countries selection works everywhere - currently issues - ensure correct countries showing. also for shopify, meta ads etc, signin to connect not there? for data, assets history etc everything".
- **Music composition unblocked (`api/brain.js`, `music-client.js`)**: `music-compose` and `music-job` were erroneously classified under the `WRITES` regex that blocked demo/evaluating visitors with `409 no_active_brand`. Music composition is an open studio tool that has a procedural code synthesizer (`third-eye-synth`) and free tier generation that composes music for any prompt and brand without requiring pre-configured server workspaces. `music-client.js` now also carries active `workspace_id` and brand context when available.
- **Universal country selection (`region-context.js`, `onboarding.html`)**: `region-context.js` previously defined only 7 hardcoded `NAMES` (IN, GLOBAL, EU, AU, ME, GB), causing all other countries (US, DE, FR, JP, CA, SG, etc.) to display as raw 2-letter codes. Added `fullCountryName(code)` leveraging `Intl.DisplayNames(['en'], { type: 'region' })` across `label()`, `name()`, and `optionHtml()`. Exposed `window.RegionContext.allCountries()` and added a searchable `<datalist>` to Step 5 of `onboarding.html` so users can select any of the 249 ISO-3166-1 countries with automatic currency derivation.
- **Platform connections sign-in & sync (`brand-connections.html`)**: Added primary "Sign in to Connect" buttons across Shopify, Meta Ads, Google Ads, TikTok Ads, and Klaviyo with explicit capability declarations for live catalog, order history, customer segments, ad spend, and creative assets. Replaced dead "No sign-in button is shown" notes with actionable connect pathways and direct credential guidance.
- **Master specification completed (`docs/lifecycle-os-master-spec.md`)**: Full unabridged specification consolidating the truncated brief with explicit, testable Given/When/Then acceptance criteria across brand intelligence, creative production contracts, multi-country scoping, platform connections, and financial integrity.
- Gated by `tests/third-eye-music.spec.js`, `tests/market-codes.spec.js`, `tests/oauth-adapters.spec.js`.

## ⭐ Elaya's landing-page-design skill, as a skill and on every generated landing page (2026-10-27)
The operator: "There is an Elaya skill on GitHub for landing page designs. Check and recreate that too".
`github.com/elayadesign/ai-design-skills` (MIT; one skill, `landing-page-design`: intake, page structure, layout
A-D, conversion copy, SEO, then a visual system: type scale, spacing, radius, motion, states, ship list, a tagline
reveal). Recreated as `.claude/commands/landing-page-design.md` (credited, `/landing-page` points to it); where it
disagrees with this repo the repo wins, each place marked **(adapted)**: no invented names/testimonials/numbers (it
asks for believable invented ones), the brand's own typefaces (not Geist/Manrope/Poppins), no dark grounds (its
#000/#181818 palette), no grey hero text gradient, no hidden-until-scrolled sections.
- `api/_shared/lp-craft.js` applies the rules that decide no fact to every `smart-brain-plan.lpHtml` page:
  `finish()` adds `noindex` (A7), a skip link + one `<main id="main">` (B10), one motion curve
  `cubic-bezier(0.22,1,0.36,1)` with hover / `scale(.98)` active / focus ring states (B7/B9), `text-wrap`
  balance/pretty, the hero TEXT COLUMN capped at 680px (capping the h1 alone pulled it off the eyebrow), and
  `snapTypeScale()` (every px font size to the Tailwind step at or below; `<style id="ds">` and brand-fonts untouched).
- **B11 tagline reveal**: the brand's OWN tagline (>= 4 words, 24-160 chars; never a claim: a claim has one home) in
  48px (36 on a phone) after the benefits; each word muted until it crosses a line 40% up the screen, lit in reading
  order, once (one IntersectionObserver). The muted tone is a COLOUR 3:1 off the ground (AA large text, `mutedTone`),
  applied only after the script runs; full with no script or reduced motion. With a reveal the hero sub line is not the
  tagline again. "Learn more" on the page reads "Visit <brand>" (A5). `ASSET_BUILD_VERSION` hashes lp-craft.js.
- Gated by `tests/landing-page-craft.spec.js` (6 executed, built through the shipped builder and scrolled in
  Chromium; mutations caught: no script, all words at once, no snap, Learn more, tagline twice, no skip link).

## ⭐ Connected models run in the order the person ranked them; Ollama Cloud works (2026-10-26)
The operator: "maybe model usage is still not working as per connected", "check if model usage based on connected
accounts are being used or not as per the priority order". Production logs: every build fell to template copy. The
person's own keys were all tried and all refused (Bedrock 403, OpenAI no credits, Gemini sign-in "insufficient
authentication scopes", Grok spending limit, Groq invalid key: account problems, theirs to fix), and Ollama, the one
left, was OUR bug: the saved base URL ended in `/api/chat` and calls went to `/api/chat/v1/chat/completions` (404).
- `llm.js`: with own keys, the order the person set on AI Models (`ov.order`) comes FIRST; `OWN_KEY_PRIORITY` only
  places connected models they did not rank (it used to replace their order entirely).
- `workspace-connections-core.js`: `ollamaRoot()`/`ollamaBase()` strip `/api/chat`, `/api/generate`, `/v1/...`,
  `/api` before adding `/v1` (docs.ollama.com: `https://ollama.com/v1`; env `OLLAMA_BASE_URL` too); a `model` field on
  the connection, else `ollamaModels()` reads the server's own `<root>/api/tags` (largest first, no embeddings, 3,
  cached 10 min, behind `assertPublicUrl`). Test on a card quotes the provider's own sentence (`providerSays`, keys
  redacted) and tells a Gemini sign-in missing the scope to sign in again.
- Gated in `tests/model-fallback-cascade.spec.js` (ranked order, unranked after it, Ollama URL + tags; the order fix
  mutation-checked). The old "quality order wins over the workspace order" case changed on purpose.

## ⭐ A send is made by a marketing TEAM: shared context, maker/reviewer pairs, work sent back (2026-10-26)
The operator, with "The Claude B2B Marketing Department" (a shared marketing context and ten departments of five
maker/reviewer pairs): "the best and most accurate output can only be achieved when a team of such agents works
together - check if the implementation is like that", then "yes, so then rectify and correct what you should build".
It was not: a send was ONE strategy call + ONE copy call writing every asset, then code checks; nothing went back.
- **`api/_shared/marketing-agents.js`** + `smart-brain-plan.teamContext()`: the SHARED CONTEXT (company, customers,
  offer, brand with numbered CLAIMS, goals, evidence) is built once from the brand's own record, catalogue, cohort and
  history, and every agent reads the same text. Pairs: Strategy (Marketing Strategist -> Marketing Priorities Reviewer)
  and Positioning & Messaging (Messaging Architect -> Objection & Message Consistency Reviewer) side by side, then the
  Creative Brief Writer -> Brief Reviewer, then the two copy directions -> Content Quality Reviewer (message consistency
  across mail, landing page, ads). A reviewer answers pass/revise with field, problem, fix; revise = ONE rewrite with
  the reasons (never a loop; a failed rewrite keeps the first draft). Makers on the premium tier, reviewers on fast;
  every prompt ends with its output requirement. The code gates after (grounding, proof, brand guard, compliance,
  contracts, contrast) keep the last word.
- Bounded by the build: plan pairs by `TEAM_PLAN_MS` (45 s from build start), copy review by `TEAM_REVIEW_BY_MS`
  (70 s); no time left = the step is skipped and said. Not on the keyless floor (one answer per 30 s) and off with
  `MARKETING_TEAM=off`: both keep the single strategy call. A maker answering the wrong shape is recorded failed and
  the single strategist fills in.
- Recorded as `campaign.team` {context, strategy, messaging, briefs, verdicts, members}; /brain shows "Made by the
  marketing team" (`teamHTML`). `marketing-team.js` ROSTER = all 50 roles of the picture with what does each here
  (agent pair, code check, page, skill, or nothing with the reason: B2B roles like lead routing, sales handoff,
  win-loss); the "Agent team" tab on /marketing-team (`#roster`). Gated by `tests/marketing-agents-team.spec.js`
  (scripted model per role; no rewrite / no team / copy not briefed mutations each caught).

## ⭐ Complete themes and templates per brand, per send: mail, static ad, video, landing page (2026-10-26)
The operator: "why does every brand mailer, video and ad have only one common structure and layout - ensure complete unique
personalisation in each and every generation for each brand", then "no complete different templates, themes everything".
asset-style.js only flipped a few switches inside ONE template per asset. Now `api/_shared/asset-themes.js` chooses two
things separately for every asset of every send:
- **THEME** (8: editorial, bold, soft, minimal, luxe, poster, playful, magazine): type case/weight/tracking/scale, corners,
  button shape (solid/pill/outline/block/link), card + price treatment, dividers, eyebrow, image framing, header, footer,
  ground, density. A theme brings NO colour: grounds and text stay the brand palette through sectionGround/textOn/
  readableAsText (AA, never dark-neutral). A measured design system keeps its own type and buttons.
- **TEMPLATE** (structure): mail stack/poster/split/magazine/catalogue/spotlight (`mail-templates.js`), text mail
  letter/memo/numbered, static ad overlay/split/framed/type/sticker/band (`scripts/lib/static-ad.js`, `creative.static_html`,
  shown and downloaded on /brain), video lower/title/split/editorial/frame (`story-ad.js` ALL.look, validated in
  storyDataFrom so code-video round-trips; motion-ad `spec.look`), landing classic/immersive/split/editorial (`lpHtml`, a
  theme `<style>` after the brand `:root`, which never changes). A template the data cannot fill falls back (`fallback()`).
- **Per brand**: `affinity(brand)` ranks themes from its business model, industry words, voice tone, heading face, primary
  saturation and its site's button radius/case, a brand hash breaking ties; the top four are its family (every reason kept).
  **Per send**: `pick(entry, kind, name, {take})` walks a weighted schedule by day, market, cohort and asset: neighbours
  differ, the four mail variants differ, the same slot rebuilt is identical, a regenerate (`__take`) moves it. `entry.__design`
  pins one. Recorded as `campaign.design` / `ad.creative.design` / `ad.look` {theme, template, why}; outer elements carry
  `data-theme` / `data-template`. ASSET_BUILD_VERSION hashes asset-themes, mail-templates and static-ad.
- Gated by `tests/asset-themes-mail.spec.js`, `asset-themes-ads.spec.js`, `asset-themes-video-lp.spec.js` (Chromium: brands get
  different families, sends rotate templates and themes, rendered structure differs, AA measured, no dark ground; forcing one
  template or theme fails them). Changed on purpose: `competitor-mail-study` and `brain-preview-parwah` pin the stack template
  they measure, `asset-style` (immersive hero on an opaque panel, media-bottom), `asset-rating-pass` (eyebrow aligns with the
  headline either way), `brain-downloads` (the static creative frame).

## ⭐ A video FILE made in code with no key; the music sketch is a new take every press (2026-10-26)
The operator: "Ensure videos are also created if no hugging face key is also provided. Figure out how to generate the
videos using code, do proper competitive benchmarking" (`docs/code-video-benchmark.md`: Remotion, HyperFrames-style,
editly, Creatomate, HF ZeroGPU), then, on /brain's Music for Nik Bakers: "The same song is returned every time".
- **Code video** (`api/_shared/code-video.js` on `public-config.js?action=video-render`, still 12/12): the Story video
  is drawn as a pure `frame(t)` (`story-ad.js` `window.__story`, `__STORY_RENDER` stops self-play) in headless Chromium
  and encoded by WebCodecs + Mediabunny 1.62.1 (MPL-2.0; its browser bundle is read by path and traced in vercel.json):
  H.264/MP4 where the browser encodes it (`@sparticuz/chromium`), else VP9/WebM; silent (no AAC encoder in Chromium).
  The page is REBUILT from `storyDataFrom()` (validated kinds, http(s) images, moves, <= 30 s, hex palette, clean fonts),
  served at `https://render.invalid/` (secure context); only Mediabunny and the story's own photos are answered, each
  fetched server-side behind `assertPublicUrl` per redirect hop, images only, 8 MB. 24 fps, bitrate fitted to 4 MB, a
  1080p/720p/540p ladder that projects the total after one second of frames, else `too_slow` with a sentence. POST,
  this site's pages or a signed-in account, `rateCheck('video')`. /brain: "MP4 video with music and voiceover (made in
  code)"; a keyless `video-generate` answer carries `story_html` + the route. Gated by `tests/code-video.spec.js` (the
  file decoded again with Mediabunny's reader and its pixels read).
- **Sound + human touch** (the operator: "background music with human voiceovers", "ensure complete human touch" with the
  Kill the AI Tell card): `soundFor()` = a music bed (the slot's composed track as `music_b64`, else music-synth from the
  slot's `music_prompt`) + `story-voice.js` speaking ONLY the ad's own words per scene (each said once, no marker/URL),
  own ElevenLabs (stability 0.38, style 0.3, previous_text/next_text) -> own Gemini TTS (Interactions,
  `gemini-3.8-flash-tts`, voice-note style) -> the platform's keys only for a signed-in caller, metered `audio.tts`
  (released if the voice fails). Mixed in the page (OfflineAudioContext: voice at its scene, music ducked, room tone,
  fades, -1 dBFS); AAC via `@mediabunny/aac-encoder` (FFmpeg AAC in WASM, traced in vercel.json) in the MP4, Opus in
  the WebM. No keyless voice exists (Pollinations' `openai-audio` is gone, 404): music only, said in
  `X-Video-Voice-Note`; `/tts` now tries Gemini TTS then ElevenLabs, else 501 so the browser voice speaks. The frame:
  handheld drift + a reframe at 1.4 s, phone-camera light (-1/3 stop, warm/cool, window spill), a fixed plain grain;
  text never moves. Gated by `tests/code-video-sound.spec.js` (the voice heard at its scene by Goertzel, ducked bed,
  fades; AAC in the production MP4; the human touch in pixels; 8 mutations caught) and
  `tests/code-video-music-fundamentals.spec.js` (every changed function branch by branch).
- **Music sketch** (`music-synth.js`): seeded by brief + TAKE; style words are WHOLE words weighted by length, the
  brief's own genre line read first (an instrument list never outvotes it; every Brand Music genre maps to a band); `MusicClient.compose` sends a new take every press
  (`b.take` -> `music-compose` -> `renderBytes({take})`); the brief's genre words pick a band (`STYLES`: electronic,
  acoustic, lo-fi, cinematic, rock, pop: waves, drums, swing, a melody motif), else the take picks one; 5-60 s (an 8 s
  brief was 15 s). Providers stop `SKETCH_RESERVE_MS` early so the sketch lands inside the deadline (it did not, on
  main too), and Lyria is bounded by it (it waited 100 s). Sign in with Google now asks `cloud-platform` +
  `generative-language.retriever` (the Gemini OAuth guide's example); an old token's 403 "insufficient authentication
  scopes" says to sign in again. /brain's sale brief read a FRACTION discount as "0% off": 0.15 is 15% and a "0% off"
  line is no offer (`musicOfferText`). Platform Lyria needs a paid `GEMINI_API_KEY` (free tier limit 0). Gated in
  `brand-music` (takes, bands, short length, offer, scope) and `music-create-track` (two presses, two takes, two tracks).

## ⭐ Music is planned and made by The Third Eye's own Music Studio pipeline (2026-10-26)
The operator: "still that same output is only being generated - use the exact same system as being used in music studio
in the the-third-eye repo". Production has no music key (only a free-tier `GEMINI_API_KEY`, which Lyria refuses, and
`GROQ_API_KEY`), so every press fell to the code sketch. The Third Eye's Vercel project has `ELEVENLABS_API_KEY`,
`REPLICATE_API_TOKEN` and `HF_API_TOKEN`; this project needs the operator to set the first two (never copied from here).
- **`api/_shared/third-eye-music/`** is The Third Eye's `frontend/src/lib/music` (agents, knowledge, structures,
  normalize, synth, types), types stripped by `node:module` and nothing else changed except `knowledge.js`'s genre lookup
  (marked LIFECYCLE: whole words; as substrings "d&b" matched "ad bed" and acoustic briefs became Drum and Bass at 168).
  `llm-cascade.js` sends its agents to this app's `llm.js` (resolved at call time). `index.js` is the glue:
  `inputFrom(brief)` reads a brand-music brief back into its MusicInput (the brand's own lyrics = its "manual" mode, so
  the Lyricist writes only when there are none), `plan()` = `planSong` (Musicologist -> Beat-smith + Lyricist ->
  Conductor) bounded by `MUSIC_PLAN_MS` (default 30 s, else its own fallbacks; `planned_by` says which), a reference
  artist never reaches a model, `elevenPrompt`/`clipSecondsFor` from its elevenlabs.ts, `huggingFaceMusic` (its
  `api-inference.huggingface.co/models/<model>` call, refusal said; runs ONLY when `HF_MUSIC_MODEL` names a model the
  operator deployed, since no Inference Provider serves its default musicgen-small: Codex #367), `synthWav` (its `renderWav` seeded
  `description|prompt`, plus the press's take).
- **`music-compose.js`**: Lyria takes the brand brief as before; the plan is made once, lazily, before ElevenLabs
  (`elevenPrompt(plan)`), Replicate (Conductor tags + lyrics for ACE-Step, the Beat-smith prompt for MusicGen /
  stable-audio-open), Hugging Face (`HF_API_TOKEN` + `HF_MUSIC_MODEL`, platform only, after Replicate), then The Third Eye's synth (model
  `third-eye-synth`, up to its 60 s clip). Answers carry `plan` {by, prompt, tags, lyrics, genre, bpm, key, moods}.
  music-synth.js stays the Story video's own bed.
- Gated by `tests/third-eye-music.spec.js` (7 executed with a scripted model; byte parity with The Third Eye's synth
  when that repo is beside this one; 5 mutations caught). `brand-music`, `router-brain` (music cases: the file's stub
  model refuses there, `llmMode.refuse`), `code-video-music-fundamentals` and `prompt-output-contracts` (the agents are
  exempt by name: their prompts close on their own JSON keys) changed on purpose.

## ⭐ Kill the AI Tell: a skill, and real Seedance renders on Higgsfield (2026-10-25)
The operator, with a "Kill the AI Tell" card (make Higgsfield & Seedance stop looking like AI): "Integrate everything
mentioned". The first cut (#361) put the rules into EVERY image and video prompt the app writes; the operator: "Still
using the wrong approach", then chose "1+2": (1) the card as a skill, (2) the app rendering real videos through
Higgsfield / Seedance with the rules. Now:
- **The skill** `.claude/commands/kill-the-ai-tell.md` holds the whole card: the tells, the lighting rules, the bans,
  the opening 3 seconds, the packshot case, the two compact `<render_rules>` blocks (byte-equal to
  `api/_shared/render-rules.js` `COMPACT` / `COMPACT_PACKSHOT`, asserted), the quick-fix re-prompts, the common drift,
  "does not pick your hook". `/ad-creative` and `/creative-brief` send the reader there.
- **The generic prompts carry none of it**: `image-prompt.buildPreamble` / `compactGuard` (the guard ordering and the
  packaging / brand-kind bans stay: a safety fix, not a render rule), `image.js` (one quality line), Pollo, Veo, Sora,
  the motion and story briefs, the social video prompt and /brain's panel are as before #361.
- **Seedance 2.0 on Higgsfield** (`video-core.js`, docs.higgsfield.ai read 2026-10-25): `Authorization: Key
  <key id>:<secret>`; POST `https://api.higgsfield.ai/bytedance/seedance-2.0/image-to-video` {image_url = the
  product's own photo, prompt, duration 4-15, resolution} or `/text-to-video` {prompt, duration, resolution,
  aspect_ratio}; `Idempotency-Key` per submit; GET `/requests/{id}/status` -> queued | in_progress | completed
  (`video.url`, kept 7 days) | failed | nsfw | canceled (failed/nsfw not charged); refusals in words (401 key, 403
  balance, 404 model, 423/503, 429 queue). `higgsfieldRequest` is the ONE place the rules are added (packshot block
  over a photo, scene block otherwise). The old `cloud.higgsfield.ai/v1/text2video` + `hf-api-key` rung was never
  documented and is gone.
- **The key is the person's**: a `higgsfield` media connection on /connections (key id + secret, both secret; Test =
  POST `/estimate/bytedance/seedance-2.0/text-to-video`, spends nothing); `mediaKeysFor` now carries `api_secret`. It
  runs FIRST in `generateVideo`, free generation or not, recorded as own (no app credits). The platform pair
  `HIGGSFIELD_API_KEY` + `HIGGSFIELD_API_SECRET` (both needed) is only a paid-cascade rung with free generation off,
  never tried after the person's own key refused.
- **/brain**: each video ad has "Render with Seedance (Higgsfield)" (`sbRenderSeedance`): the first shot's photo and
  move go to `?action=video-generate` with `provider:'higgsfield'` (Higgsfield only: no key = "Connect Higgsfield on
  Connections", no other provider, never the platform's pair; an ad with no product photo sends nothing), the job is polled at `video-status` and the MP4 plays in the card.
- Gated by `tests/higgsfield-seedance.spec.js` (10 executed over a fake Higgsfield API that throws on anything
  undocumented, incl. the button in Chromium; 6 mutations caught) and `tests/render-rules.spec.js` (the skill holds the
  card; no generic prompt carries the rules). `image-prompt-subject`, `pollo-video` (Veo) and
  `model-fallback-cascade` (host) changed on purpose.

## ⭐ A model key is the person's: it follows them to every brand they own (2026-10-25)
The operator, on /ai-models for a newly added brand (Nik Bakers, every card "Not connected"): "ensure that once a user
syncs a model it stays synced and signed in until user removes or unlinks". Keys were saved per brand workspace, so a new
or switched brand had none. Now (`workspace-connections-core.js` `personalRows` / `effectiveConnections` /
`effectiveRow`): an AI or media connection (`PERSONAL_CATEGORIES` ai, media; never a platform connection like Klaviyo
or Meta) saved on ANY brand the caller OWNS is used and listed on every other brand they own (`shared_from`, the page
says "Connected on your account ... until you remove it"); this brand's own key wins; read as the caller (RLS), so no
one else's key follows anyone. Save on a brand that shows it updates it where it is saved (never a keyless row that would
hide it); Remove there is "Unlink from my account" and deletes it where it is saved. A brand with no model order uses the
person's most recently set one. Nothing deletes a connection except the person (a refused Google refresh leaves it
saved). Gated in `tests/workspace-connections.spec.js` (section 5, mutation-checked).

## ⭐ Music composes with every model a key reaches, as The Third Eye does (2026-10-25)
The operator: "The music creation is not working correctly. Ensure it works as perfectly as in Third Eye". Production had
`FREE_GENERATION` on (unset = on) and only `GEMINI_API_KEY` for music: free generation SKIPPED ElevenLabs outright and a
free-tier Gemini key refuses Lyria, so every track was the code sketch. Free generation is the keyless FLOOR; it never
skips a model a key reaches now. `music-compose.js` is The Third Eye's chain (`frontend/src/app/api/tools/music/route.ts`,
read 2026-10-25), after Lyria: ElevenLabs Music (`model_id` `music_v2_5`, the docs' current value; a bad_prompt rewrite
tried once; a key id instead of the sk_ secret is said) -> Replicate (`lucataco/ace-step` {tags, lyrics, duration <= 240}
sings a brief with lyrics, `meta/musicgen` {stereo-large, mp3} plays an instrumental, `stable-audio-open` pinned behind
it; a 401/402/429 is account-wide and stops that account; `Prefer: wait` then polled in the request) -> the sketch (free generation on only; else 501/502 with every refusal).
Third Eye's Hugging Face rung is NOT ported: no Inference Provider hosts MusicGen (`inferenceProviderMapping` empty for every
size, read 2026-10-25). Every key the workspace connected (Gemini, ElevenLabs, Replicate) is tried before ANY of the
platform's; every Replicate call and the job download are bounded by the deadline. The workspace's OWN keys first: `elevenlabs`, `replicate` are media connections on /connections (Test
reads the account, spends nothing), recorded as own answers; a media key lets a LOW wallet run only music and video
(`workspaceHasOwnModels(feature)`), never a text run. A job id is HMAC-signed over source, prediction and user with a
PRIVATE secret (JWT secret, connection key, cron secret or service key); with none, no job is issued and music-job is 503. A Replicate track still rendering is `202 {job}`;
`?action=music-job&id=own|platform:<id>` (GET, signed in, refused for an unattributed browser) answers 202 until done,
then streams the audio, fetched only from `*.replicate.delivery`. `music-client.js` (`MusicClient.compose`) is the one
page client (Music Studio and /brain's Compose): it polls the job and labels what made the track. `partsOf()` reads the
brief's genre/mood/tempo/instruments and lyrics back into ACE-Step's fields. `MUSIC_WAIT_MS` bounds the in-request wait
(default 100 s of the 120 s function). Env the operator sets for platform music (values never here):
`ELEVENLABS_API_KEY` (sk_, paid plan), `REPLICATE_API_TOKEN`; the-third-eye's Vercel project has both. Suno has no public API (Open in Suno stays). Gated by `tests/brand-music.spec.js` ("the Third Eye chain"),
`tests/music-create-track.spec.js` (the job polled in Chromium) and `router-brain` (music-compose cases + `music-job`);
the key-skip and delivery-host rules mutation-checked. `router-brain`'s "free generation on" case changed on purpose.

## ⭐ Brand music: Lyria first, for a product, a sale or the brand; scored into the Story video (2026-10-25)
The operator: "integrate the music studio feature from the Third Eye Jarvis agent repo ... to create music for brands
in particular ... particular products, particular sales, anything. Also add music creation in the smart brain", with a
Gemini-made product video (Veo-style shots, ~-14 LUFS produced music) as the bar: "output needs to match this quality
as on Gemini". Read The Third Eye (`frontend/src/lib/music`: four agents musicologist -> beat-smith + lyricist ->
conductor, a genre knowledge base, structures per genre family, one rich model prompt; ElevenLabs -> Replicate -> HF ->
code synth). Built here, brand-grounded and in code:
- **`api/_shared/brand-music.js`** (UMD; root `/brand-music.js` byte-identical): `plan({brand, purpose, genre, mood,
  seconds, vocals, language, product, offer, lyrics, market})`. Purposes product / sale / launch / jingle / anthem /
  sonic_logo / ad_bed / reel_loop / film set the job, length, energy and ending; the genre is the operator's pick else
  one read off the industry (`BY_INDUSTRY`); LYRICS only from the brand's own words (name, tagline, claims, the
  product's display name, an offer only as the operator typed it), a banned phrase drops its line, no dashes; the
  prompt names genre, tempo, instruments, production, structure and ends ruling out an artist's voice or song.
- **`api/_shared/music-compose.js`**: Lyria through the Gemini API's Interactions endpoint (POST
  `/v1beta/interactions` {model, input text + up to 10 images}, `steps[].content[]` audio base64 + sung text;
  `lyria-3-clip-preview` <= 30 s, `lyria-3.5` beyond; no free tier: $0.04 / $0.08, read 2026-10-25). Order: the
  WORKSPACE'S OWN Gemini connection (key, or Sign in with Google bearer + project; recorded as own, no credits) ->
  the platform `GEMINI_API_KEY` (`LYRIA_PLATFORM=off` stops it) -> ElevenLabs when free generation is off -> the
  code synth, labelled `sketch`. Every refusal is said. `?action=music-compose` answers the audio with
  `X-Music-Provider / -Model / -Quality / -Sung / -Note`. The product photo goes to Lyria as image input
  (`assertPublicUrl`, 3 MB, image types only).
- **/music** (Music Studio): what it is for, a product from the brand's own catalogue, the offer in the operator's
  words, genre, mood, length 5-180 s, vocals + language + editable lyrics, the brief; Generate here / Open in Suno.
- **Smart Brain**: every build carries `campaign.assets.music` (sale when the slot has an offer, else the hero product,
  else the anthem; as long as the Story video; hero photo as image input); /brain's preview has a 🎵 Music kind with
  the editable brief and Compose; the composed track is posted to every Story video frame of the send
  (`lifecycle-story-track` message, the Blob itself: a sandboxed frame cannot read the parent's blob: URL), which
  plays it, fades the last 0.8 s and RECORDS it into "Save as video" (MediaStreamDestination track). `ASSET_BUILD_VERSION`
  hashes brand-music.js.
- Gated by `tests/brand-music.spec.js` (5 executed: planner, the Lyria request over a fake Interactions API, refusal
  chain, buildCampaign, the Story video saved WITH an audio track, read from the file's own track list; 3 mutations caught) and a Lyria
  case in `router-brain`. Not built: Third Eye's LLM agents (the plan is code from the record), the daily music queue,
  stored tracks (a track lives in the tab until downloaded).
- **Veo on the workspace's own Gemini connection** (same day, "quality top-notch for all assets"): `video-core`
  `ownGeminiAuth()` runs Veo 3.1 after an own Pollo key and before free generation / platform rungs (key as `?key=`,
  or Sign in with Google's bearer + `x-goog-user-project`), recorded as own; a job's status is read with the same
  credential, and a platform job falls back to the platform key on 403/404. Gated in `tests/pollo-video.spec.js`.

## ⭐ Pollo AI: a workspace's own key animates the product's own photo (2026-10-25)
The operator, with Pollo's menus (URL to Video Ads, Photo to Video Ads, Product Video) and a key: "try to understand how
pollo_ai creates these videos". Read docs.pollo.ai (2026-10-25): one key in `x-api-key`; POST
`https://pollo.ai/api/platform/v1/generation/kling-ai/kling-v2-5-turbo/video` with `input` {image (first frame, http(s)
URL), prompt <=1500, duration 5|10, mode std} or {prompt, aspectRatio 16:9|9:16|1:1, duration}; GET
`/v1/generation/{taskId}/status` -> generations[0] {status waiting|processing|succeed|failed, url, cover, failMsg};
`/v1/credit/balance`; outputs kept 14 days. Its product videos are a product PHOTO run through an image-to-video model.
Built: Pollo is a `media` connection on /connections (`workspace-connections-core` PROVIDERS id `pollo`; Test reads the
credit balance, spends nothing), the key the person saves in THEIR workspace, never a platform env var (the operator's
rule). `mediaKeysFor(req)` resolves it like `llmOverridesFor`. `video-core.generateVideo` tries it FIRST, free generation
or not (own spend, as an own image key): the first http(s) photo the caller sent is the first frame, else text-to-video;
recorded as the workspace's own answer (no app credits). A refusal is said beside the code-rendered creative
(`provider_error`). Only Kling 2.5 Turbo's request was confirmed field by field, so no other Pollo model is offered.
Not built: Pollo's agent/ad recipes (not in its public docs), the webhook (polling is used). Gated by
`tests/pollo-video.spec.js` (6 executed over a fake Pollo API; the own-key-first rule mutation-checked).
**What Pollo does, applied to our own free Story video** (the operator, after: "no credits left - understand how it
creates videos is what I said"; pollo.ai answers automated reads with a bot challenge, so its method was read in
independent walkthroughs: a product link or photo + an angle -> extracted title/description/images -> script variants ->
a storyboard of opening / product showcase / closing impression -> one SHORT literal motion prompt per shot ("slow
push-in", a pan, "a light sweep across a packshot"), ~5 s clips, calm motion -> several versions, 15 s examples). In
`scripts/lib/story-ad.js`: every photographed shot gets ONE camera move from `MOVES` (push-in, pan right, pull-out, pan
left, rise; eased, never the same twice in a row; the end card is still), each product shot a light sweep, and a SHORT
cut (`SHORT_SECONDS` 15: hook, at most two products, end card; never a line the long cut lacks) beside the full one,
switchable and saved on its own (`#cut`). `story_brief.scenes[].motion` / `cuts.short` carry each move in words a video
model takes. `ASSET_BUILD_VERSION` now hashes story-ad.js and motion-ad.js (saved bundles kept the old video before).
Not taken: avatars, voiceover, music (none is recordable from the browser canvas or free), script formats needing facts
the record does not state (problem/solution, before/after). Gated in `tests/story-video-ad.spec.js` (moves mutation-checked).

## ⭐ Asset review: mailers, landing pages, Story video, a grouped preview (2026-10-24)
The operator: "review each asset's creation logic and rate asset wise ... mailers and landing pages are atrocious",
then "proper video ads up to 30 s ... keep [the transitional] variant too" and "too cumbersome to view all the output".
Rendered a Lenskart-shaped build (no industry, claims or legal sender, as production holds it) and fixed at source:
- **Titles**: `mailer-format.dedupeTitle()` drops an exactly repeated leading phrase of 2+ words ("Bausch & Lomb Lacelle
  Bausch & Lomb Lacelle ..."), at the catalogue read (`brand-catalog-server.fromRow`) and on stored slots at build.
- **Text mailers** list the slot's products (name to its own page, price, View) in words, no photographs; one CTA
  before the list; a price-only subline is dropped; the footer does not print the brand name twice.
- **Text + Visual**: a name over 32 characters is the product's line under the picture, not spaced capitals; the
  brand-led variant is the headline on the brand's ground with every product pictured (only when 2+ products have
  their own photo, `ownPhotoCount`), not the product-led mail again.
- **Landing pages** (both paths through `lpHtml`): logo in the header linked to the website, hero button on the band
  at 3:1 (WCAG 1.4.11) else the surface, the mail's own opening line under the headline, cards with price and View to
  the product's OWN page (no guessed `/products/<handle>`), B = a collection page (2+ pictured products), footer with
  the website, two-column cards on phones.
- **Story video** (`scripts/lib/story-ad.js`, `creative.story_html` / `story_brief`): hook, each product with its
  price, the ad's own lines, end card, at most 30 s; drawn on a canvas and saved as MP4/WebM in the browser; a photo
  host with no CORS is said, nothing blank is saved. The transitional creative stays. Gated by `story-video-ad`.
- **/brain preview** grouped by kind (Mailers / Landing pages / Ads / Messages / Why / Data, with counts, plus All),
  one kind at a time, items in columns. Tests that measure every asset press All.
- `onboarding` step-1 list keeps an open delete panel and its typed text across a redraw (CI race).
- **Long-form landing page** (the operator, with a tea brand's landing pages + reusable-section library: "implement it for any
  brand"): offer bar (a stated offer, the shipping promise) → hero (button, trust pills) → numbered reasons with the
  product's own photos → the details (size, servings, type, the store's description) → a buy box (price against the
  compare-at with the saving, per serving from stated servings, pack line, CTA, service checklist) → other products →
  reviews (approved/site only) → About <brand> (its own description) → FAQ → closing button → legal footer + sticky
  bar. Every section only from stated facts (no rating, countdown, stock, gift or study is supplied); each claim has
  ONE home (service promises: bar + checklist; others: reasons + pills). Story scenes go through unit-words.
  Gated by `landing-page-structure`.

## ⭐ /brain: a slot planned now is built, never refused for an older stored row (2026-10-24)
Production /brain (Lenskart): every View and Generate all answered `brand_changed` ("0 generated, 8 failed") right
after a Daily Sync that said "no material changes". Stored rows kept an earlier record fingerprint (their in-place
refresh did not land, and a failed write was not reported), getPlan filtered them out and served the freshly planned
slots under the SAME ids, and preview/approve then judged the stale row. `adoptCurrentSlot()`: when the request carries
the slot stamped with the CURRENT fingerprint and the stored row is writable, the row is re-planned in place with it and
the build goes on; an approved/final row and a slot still stamped for the old record stay refused. A sync write that
does not land is a `not_saved` change, never "no material changes". The page throws the server's `message` (it showed
"did not explain why") and re-plans once on `brand_changed`. Also: the Launch headline no longer reads "Meet Your New
New Arrivals", a brief sentence written to the operator ("Our next Campaign ... speaks to ... customers in IN") is never
the hero sub-copy, the Bestseller sub-copy no longer prints an explanation to the customer, an unmeasured cohort says
"size not measured" (not "0 profiles"), objectives say the product's display name, the working tile moves off a page's
own progress line, /brain has a jump bar and a back-to-top button, and Platform Connections is its own rail item beside
AI Models & Routing. Gated in `catalog-identity-generation` (mutation-checked) and `cta-activity`.

## ⭐ Landing page format follows the audience, from a landing-page benchmark (2026-10-25)
The operator: "do complete benchmarking on platforms where you can see competitor mailers, ads etc like pagedeck".
Read: Pagedeck's published analyses of pages behind long-running paid ads (robots allows), recorded with sources in
`data/benchmarks/landing-reference.json` (rules: message match, one goal, offer above the fold, proof at the doubt,
a buy box that does the arithmetic; formats by traffic temperature). NOT read: milled.com (robots disallows ClaudeBot,
ai-train=no), Meta's Ad Library page (refused here; competitor ads stay on ci_ads + Apify in ad-angle-lab); mail stays
on Really Good Emails (`mail-reference.json`). Built: `smart-brain-plan.landingFormat()` - variant A is the direct
offer; variant B is a LISTICLE for a cold or lapsed cohort (`COOL_COHORT`) when the brand states 3+ non-service
reasons (`listicleReasons`: the copy's why-bullets + the record's claims, never padded), headline "N reasons to come
back to / choose <brand>", the product card after reason one, a button after each reason, the buy box last; else the
collection page with 2+ pictured products, else direct offer. `lp.format` records it. Not built: advertorial (needs a
problem/mechanism story the record does not state, and FTC disclosure) and quiz. Gated in
`tests/landing-page-structure.spec.js`.

## ⭐ A review mail rates in one tap, and every rater is offered the public review (2026-10-24)
From a tea brand's "star rating widget with redirection logic" sample, WITHOUT its gating (1-3 stars kept private, 4-5
sent to Trustpilot): review gating is prohibited by the FTC's 16 CFR 465 (review suppression), Trustpilot and Google.
`review-recovery.reviewMailerHtml` shows five star links (when `selfBaseUrl()` and the brand's workspace uuid exist,
else its one button) to `/review` = `public-config.js?action=review-page` (`api/_shared/review-feedback.js`, still
12/12): the brand's tokens, the rating set and changeable, a line, what fell short, order again, follow-up; POST
`?action=review-feedback` (rate-limited per instance) stores through the service role into `brand_review_feedback`
(migration `20261024230000`; members read via `is_brand_member`; no email or phone stored, only the order ref and a
hashed address) and 303s to the thank-you page. The public review link (`brand_data.review_url`, else the product's
own page `#reviews`) is on BOTH pages at EVERY rating. Gated by `tests/review-feedback.spec.js`.

## ⭐ Gemini: Sign in with Google; a key saves with nothing set on the host (2026-10-24)
The operator: "signin must completely integrate the signin to use the model - not just open key creation page",
"google sign in or whatever signin mode that model accepts", and "if you save to my vercel, users will raise problems -
save it only in the user's login area".
- **Keys need no host setting**: with no `CONNECTION_SECRET_KEY`, `workspace-connections-core.encryptionKey()` derives
  the AES key by HKDF (own label) from `SUPABASE_JWT_SECRET`. The key a person saves stays in THEIR workspace's
  encrypted row. Rotating the JWT secret makes saved keys unreadable (entered again).
- **Gemini card: Sign in with Google** (`ai-account-signin.js` SIGNIN.gemini, kind `google`): OAuth 2.0 web-server
  flow with PKCE, scope `cloud-platform` (ai.google.dev/gemini-api/docs/oauth), back to the bare page address
  (Google matches it exactly); the server exchanges the code with the platform's Google client, keeps the REFRESH token
  encrypted (hidden registry field `google_refresh_token`), finds the person's project (Cloud Resource Manager; the card's
  `project` field wins), switches on the Generative Language API there (Service Usage) or says it could not. At run
  time `llmOverridesFor` mints an access token (`googleAccessToken`, cached to expiry) and llm.js calls Gemini with
  `Authorization: Bearer` + `x-goog-user-project`, counted as the workspace's own (no credits). Needs the platform's
  Google OAuth client: `GOOGLE_AI_OAUTH_CLIENT_ID` / `_SECRET` (Web client, Generative Language API enabled, redirect
  URIs `/ai-models` and `/connections`); until set, the card shows the AI Studio key page and says why. Google requires
  app verification for the sensitive scope beyond 100 users. Claude, ChatGPT and Grok still accept only a key for a
  hosted app. Gated in `tests/ai-account-signin.spec.js` (10 executed incl. the Google round trip in Chromium).

## ⭐ Every asset and every brand-setup field swept across every parameter; sign in with OpenRouter (2026-10-24)
The operator: "test every asset generation logic and brand setup logic too for every parameter and context", then
"while user is using his keys for the AI models also allow him to sign in directly with that AI model".
- **Asset sweep** (`tests/asset-sweep-every-parameter.spec.js` over `tests/lib/sweep-brands.js`: 12 brand kinds x
  every market they serve x 13 cohorts on the template path, plus a good and an ADVERSARIAL scripted model x offers;
  ~500 builds). Found on the TEMPLATE path and fixed at source: `attachUnitWords` walked `platform_ready` blind (an
  ad's `copy` there IS the ad object), spelling a kept "250g" into a 32-character Google headline / Meta text past 125
  (now `finishAd()` for both, limit-aware); an RSA with 0-1 descriptions for a brand with no tagline/claims (filled
  with name + action sentences, as headlines are); an EMPTY push body when the title said the line; the product (or a
  catalogue-less brand) named twice in one Meta text / audience line; the preheader repeating the tagline the subject
  carried; "The The ... team"; an SMS for a name with an em dash blocked as unnamed (contract compares dash-folded);
  a landing page whose buttons go to "#" passed its contract (now a data-gap BLOCK). The adversarial model got no
  invented claim, marker, tag, other brand, wrong currency or dash into any asset.
- **Brand-setup sweep** (server `brand-workspace-core` AND the device twin in `brand-context.js`, parity-tested in
  `tests/onboarding-without-backend.spec.js` section 6): one region row per market ("IN"/"IND"/"india", "GB"/"UK"),
  ISO-4217 currency or none, `httpUrl` refuses another scheme ("ftp://x" was "https://ftp//x"), slugs fold accents
  ("cafe-noir", "orsted-aeble-strasse"), font family/stack carry no markup, quotes, braces or semicolons
  (`cleanFamily`/`cleanStack`), voice fields are words (no "[object Object]"), palette extra names carry no tags.
- **Sign in with OpenRouter** (`api/_shared/ai-account-signin.js`, op `ai-signin-exchange` on
  `?action=connections`, `/connections` card button): OAuth PKCE exactly as OpenRouter documents it
  (openrouter.ai/docs/use-cases/oauth-pkce): verifier + state in the browser's sessionStorage, the one-time code
  exchanged SERVER-side at `POST https://openrouter.ai/api/v1/auth/keys` only after the workspace write check, the
  key saved through `saveConnection` (encrypted, never returned). No app registration, no env var. OpenAI, Anthropic
  and Gemini say why there is no sign-in (none for third-party apps / Google verification for a web app). Claude, ChatGPT, Gemini and Grok
  cards send the person to THAT provider's own sign-in page to make a key on their account (`PROVIDER_SIGNIN`; the
  operator: "each respective model signup not openrouter"): OpenAI's "Sign in with ChatGPT" (developers.openai.com/siwc)
  gives a HOSTED app a client ID only through a limited trial and documents plan usage only for loopback open-source
  tools; Anthropic's terms bar third-party Claude sign-in; Gemini OAuth bills the app's own project; xAI has none. The
  OpenRouter connection keeps an optional `model` field `buildOverrides` uses unless the routing names its own. Not built
  yet: Hugging Face (documented OAuth with an `inference-api` scope, needs a new llm.js provider + token refresh).
  Gated by `tests/ai-account-signin.spec.js` (5 executed, incl. the redirect and return in Chromium).

## ⭐ The Android and iOS apps are the live site in platform chrome (2026-10-24)
The operator: "ensure everything updated in both the web and mweb site ... and the ios and android apps". Both apps are
Capacitor shells whose `server.url` is `https://lifecycle-os.anchit-tandon.com` (`capacitor.config.json`,
`mobile/capacitor.config.json`), so every production deploy updates web, mobile web and both apps at once: no store
release is needed for a change to the app's pages. What the native side itself carried was wrong: the Android launch
screen was Capacitor's template logo, the launch/offline page (`mobile-shell/index.html` = `mobile/www/index.html`) was
a near-black ground with "KNICKGASM" (a tenant's name in platform chrome), and the iOS build kept Capacitor's template
icon. `ios/` stays out of git (generated by `npx cap add ios` in `.github/workflows/mobile-builds.yml`; Swift in the
repo trips code scanning). `scripts/build-platform-mark.js` renders from the one mark: 11 Android splash PNGs, and the
iOS 1024 app icon (opaque, PNG colour type 2: the App Store refuses an alpha channel) and launch image under
`assets/lifecycle-os/ios/`, which the workflow copies over every template image (`IOS_ASSETS`) before `xcodebuild`;
all on `SPLASH_GROUND` (#FFFFFF). The shell page is the stacked lockup on that surface. A push to main touching
`android/`, `mobile-shell/` or the workflow republishes the APK and unsigned IPA to the `mobile-latest` release. Gated in `tests/platform-identity.spec.js` (the old shell fails it). Building and signing the store binaries
needs Android Studio / Xcode on the operator's machine (`npm run mobile:android`, `npm run mobile:ios:open`: `scripts/ios-prepare.js` adds the iOS platform when missing, applies the images and syncs); the bundle id
`com.knickgasm.lifecycleos` was left as it is, since changing it makes a new app in both stores.

## ⭐ The Owner's Desk: seven agency jobs from the owner's own files (2026-10-23)
The operator, with seven "run your business like a $10K/month agency" prompts (lock in your brand, a launch in one
prompt, fix your worst ad, mine your reviews, the money X-ray, the what-if model, the monthly CEO report): "match with
this". `/owner-desk` (rail: Plan -> Owner's Desk), `api/_shared/owner-desk.js` (UMD; root `/owner-desk.js`
byte-identical) does EVERY number in code from CSVs kept in this browser per brand (Shopify order export: an order's
Total once, else its lines; expenses: category else vendor; Google/Meta ad report; reviews); a figure the files cannot
give is null with a QUESTION ("no expenses for 2026-10, so its margin is not worked out"), never a guess.
`owner-desk-server.js` on brain.js `launch-concepts` (`launch.concepts`), `ad-fix` (`ads.fix`), `review-mine`
(`reviews.mine`), `launch-visuals` (signed in, no model): concepts and replacement ads held to copy-grounding and
Google's own 30/90 (read from asset-contracts, dropped never cut); a review quote is a review's own words BY NUMBER and
never a negative one; a reply only to a negative review and never promising a refund/discount/gift; a fix only for a
complaint theme code counted. Worst ad = most spend above the account's own median cost per conversion. Scenarios
(price +10%, ads -20%, an upsell) ranked by profit, each with the assumption it rests on and how far it can be wrong.
The report has one versioned layout (`owner-report.v1`). The style lock (`brand_data.style_lock`: photo style, five-word
personality, three rules) rides `brand-runtime.brandBlock` and `image-prompt.buildPreamble`. Gated by
`tests/owner-desk.spec.js` (11 executed incl. the page at 1280 and 390; 6 mutations caught).
Also this day: Delete brand and every other confirm/prompt are in-page (`auth.js` `LifecycleDialog`); `window.prompt`
returned null at once under remote debugging and Delete did nothing (`tests/in-page-dialogs.spec.js`).

## ⭐ SMS, WhatsApp and push are real assets; the standalone generator finishes what it returns (2026-10-23)
Nothing in the app wrote an SMS, a WhatsApp message or a push notification, and `/api/ai/generate` returned the model's
answer with only a dash scrub (audit D9). `api/_shared/messaging-assets.js` is the ONE builder (Smart Brain and
generate.js both call `build()`); `api/_shared/generate-finish.js` is Smart Brain's finishing passes for generate.js.
- **Planned only where stated**: `channelsOf(brand)` reads `channels` / `messaging_channels` (top level or brand_data,
  words like "SMS", "push notifications" accepted; hoisted by `normalizeBrand`, carried by `carriedBrand`). services.js
  `BUILT_CHANNELS` + `plannedChannels(base, brand)` at every planner (CalendarIntelligenceService, replenishment,
  strategy and offering plans); scenario variants keep owned messaging. A brand that states nothing: plan, copy prompt
  and build byte-for-byte as before (no `messaging` key in the copy contract, no `assets.messages`).
- **Built** (`campaign.assets.messages`, both paths): the model's line (same copy call: `copyOutputSpec` gains
  `messaging` only for a slot that plans it) else the brand's own lines (`headlineFor`, `audienceLine`, `defaultCta`,
  tagline, claims). The BUILDER adds the sender (brand name first), the slot's own page (`slotLinks().pdp`) and the
  opt-out ("Reply STOP to opt out."). An SMS line is CHOSEN so the text fits one GSM-7 part (3GPP TS 23.038/23.040:
  160 / 153, UCS-2 70 / 67), never cut. WhatsApp is the approved-template shape (name, MARKETING, language from the
  market's locale, HEADER/BODY/FOOTER opt-out/one URL button, no `{{1}}`). Push: title, body, deep link. No page on
  record: no link and no marker in the message, the gap (and a missing legal sender) in `data_gaps`. Grounded
  (`copy-grounding` reads `copy.messaging`), scrubbed, unit-words (an SMS keeps a symbol when words add a part),
  UTM on WhatsApp/push links only (an SMS link's length is the message's), compliance-linted, contract-checked.
- **Contracts** `sms.message`, `whatsapp.message`, `push.notification` (limits in `asset-specs.MESSAGING`, each with its
  source): BLOCK on no opt-out, no sender (CTIA / PECR), a marker or unfilled tag, a non-https link; length WARNS (SMS
  parts; WhatsApp numbers recorded unverified; push has no single limit, so none is invented).
- **generate.js** modes `sms` / `whatsapp` / `push` (credit keys `messaging.*`, 3 each); no model = the template message,
  `provider: 'template'`. Every asset mode now ADDS `contract_check`, `compliance_check`, `copy_grounding`, `data_gaps`,
  `finish` (never removes a field): landing_page loses base64 rasters, `{{tags}}`, markers and unbacked-claim sentences,
  `href="#"` goes to the brand's website (else the link becomes text, gap recorded); mailer_full is finished per string
  and each variant judged (`variant_checks`); an ad autofill's `text` is the finished fields as JSON. Briefs, concepts
  and chat are scrubbed only (a brief may name a gap for the operator).
- Found on the way: `brand-runtime.scrubForBrand` stripped a leading "The"/"A"/"And" from EVERY line of a brand with a
  banned list ("The ward ledger" -> "ward ledger"); the seam tidy now runs only when a phrase was actually cut.
- /brain shows each message as its own pane (a phone bubble, tokens only): Copy (plain text), Download (.txt), Data (.json).
- Gated by `tests/channel-generators.spec.js` (9 executed: planners, template + scripted-model builds, generate.js
  through the router harness, the preview in Chromium; 8 mutations caught) plus new entries in
  `prompt-output-contracts` and `brand-content-invariant`. Not done: a connected SMS/WhatsApp/push PROVIDER as a
  "states the channel" signal (only the record is read), sending (no adapter), and the ZIP / Download all bundle.

## ⭐ A measurement is written as a person says it, for any brand (2026-10-21)
The operator: "the letter W ... means watts, so basically 100 watts, it shouldn't say 100 W ... It could be based on
any brand ... any other spectrum". A store's spec line ("100W", "20000mAh", "500ml", "25°C") reached copy, the
claims list and the prompts operators paste into ChatGPT / Gemini as a symbol. `api/_shared/unit-words.js` (UMD):
`spellUnits` / `spellUnitsHtml` expand only symbols UNAMBIGUOUS after a number ("100 watts"; before a noun the
attributive "100-watt charger"; metre/litre per the brand's home market, -er for US), never inside a URL, attribute,
style, script, Outlook `[if mso]` block, model code ("VC5158W", "#100W"), "5G", "2 in 1", "4K", "1080p"; m, s, h, A,
L, in are deliberately left to the model. `RULE` rides every prompt through `brand-runtime.brandBlock` (claims are
listed there in words too) and `output-contract.block` (`Units:` line, every kind but element; both copies identical).
Enforced on finished copy: `smart-brain-plan.attachUnitWords` (every reader-facing string of email incl. variants and
the header comment, landing pages, ads incl. overlay / motion words / placements, `platform_ready`; an ad field keeps
its symbol only when the words would break the platform limit, listed in `campaign.unit_words.kept_for_limit`), and
`brand-runtime.scrubForBrand` / `scrubHtmlForBrand` (generate.js, pipeline, landing page builder, agents). The
compliance gate matches an approved claim in either form (`claimRegex` alternation). `ASSET_BUILD_VERSION` hashes
unit-words.js. Gated by `tests/unit-words.spec.js` (7 executed, template and scripted-model builds; 6 mutations caught).

## ⭐ /brain downloads open as the asset, from disk (2026-10-20)
The operator: "Check the downloaded output of all files in the smart brain - issues: images not loading, icons not
loading, html codes loading instead of output". In `smart-brain.html`: an ad's Download saved `JSON.stringify(ad)` as
text/html under a .html name (a wall of code, its `motion_html` half-parsed into broken `<img src=\"...\">`); Download
all pasted every full document and that JSON into one page; a protocol-relative `//host/logo.png` does not load from
file://; the ZIP index said "KNICKGASM Campaign Calendar" in tenant zero's hexes for every brand. Now: `sbAdDocHTML()`
renders each ad as a page (the photo with its overlay, or the playable motion creative in a frame, plus its copy table;
never JSON or a prompt) and its data is a separate `.json` download; `sbPortable()` gives `//` links https and fills
`{{landing_page_url}}` with the hosted /lp page; `sbBundleHTML()` puts each asset in its own auto-sized `<iframe
srcdoc>`; the ZIP carries `ad_<platform>_<type>.html` beside each `.json`, and its index takes the ACTIVE brand's name
and computed tokens (`sbDocColors()`: a file opened from disk cannot read CSS variables). Gated by
`tests/brain-downloads.spec.js` (3 executed: every download saved and opened via file://, every image incl. inside
frames loaded, no code; 4 mutations caught).

## ⭐ The marketing team: ten departments, every step tied to the feature that does it (2026-10-20)
The operator, with "The Ultimate GPT-6 Astra Marketing Team" (10 departments x 4 steps; the LinkedIn post's 80 prompts
are comment-gated, so the screenshot is the spec): "ensure each step ... is followed and integrated appropriately ...
for our smart brain and other features too. Don't limit to Astra 6". `api/_shared/marketing-team.js` (UMD; root
`/marketing-team.js` byte-identical) holds the 40 steps plus the steps the platform does beyond them (52), each with
`where` (pages, every one resolved against vercel.json by the test), `status` built | partial (with the gap in a
sentence: keyword volumes need an unconnected source, LinkedIn ads/analytics, influencer database, lead capture, long-form
articles) and `per_slot`. Never mark a step built that the code does not do.
- **Every Smart Brain build** (`marketing-team-server.applyToCampaign`, after the assets are final, before the contracts):
  UTM tags on every link to the brand's OWN hosts (website, region stores, offerings; `brand-coherence.sameBrand`) in the
  mail, its variants, its text and the landing pages (`utm_campaign` = date-market-objective; never a marker,
  placeholder, mailto, unsubscribe or an already-tagged link); landing pages forward the visitor's incoming UTMs
  (`data-utm-forward`); every ad gets `destination_url` (Google `final_url`) from `slotLinks().pdp`, or the marker;
  `measurement` (KPI, baseline = median click rate of the brand's own campaigns on the slot, target 10% above it
  LABELLED a planning target, read date; no history = marker, no target); `test_plan` (the A/B pair, sample per variant
  for a 20% lift at 95%/80%, "directional" when the cohort is too small); `seoHead` (meta description CHOSEN 50-160 from
  the brand's own lines, Open Graph, schema.org Organization) then `seoCheck` per landing page; `departments` (one row
  per per-slot step, done or gap with why). /brain shows it under "Checks and how this was made".
- **/marketing-team** (rail: Marketing Team): the ten departments; a technical SEO + answer-engine audit of the
  website on the brand's RECORD (`?action=marketing-team&op=site-audit`, signed in, never a URL the request names);
  an A/B significance calculator (two-proportion z-test) and sample-size tool; a UTM builder.
- Gated by `tests/marketing-team.spec.js` (10 executed: registry vs the screenshot, routes, UTM, the maths against
  hand-computed values, a real build, the audit over a fixture site, the page at 1280 + 390; 4 mutations caught) and
  router-brain's `marketing-team` entry. `ASSET_BUILD_VERSION` hashes both new modules.

## ⭐ Origin testing of production: nobody reads or writes a workspace they are not in (2026-10-20)
The operator: "Check and fix all current issues on live with the origin testing". A Chromium + curl sweep of
https://lifecycle-os.anchit-tandon.com found, all fixed at source:
- **An anonymous GET of `/api/calendar?action=smart-brain-plan` returned the live brand's plan**, and naming any
  `workspace_id` read that workspace: `workspace-scope.resolve()` gave every userless request the OLDEST workspace and
  honoured any named one. Now a named workspace is honoured only for its owner or a member (`isMemberOf`, cached,
  `invalidate()` clears) or the scheduler (`schedulerRequest()`: CRON_SECRET as bearer / `?cron_secret=` / `?secret=`);
  a request in flight that is not the scheduler gets null. Routers re-derive the scope from the user `requireUser()`
  VERIFIED (`forVerifiedUser`), since `resolve()` reads the JWT `sub` unverified. calendar.js answers an unsigned
  request `workspace_unresolved` (no entries) and a non-member `403 not_a_member`; brain.js carries only the resolved
  workspace on query and body. `SmartBrainDbAdapter.workspace()` falls back to the oldest only for the scheduler.
- **Anonymous writes**: agent-upsert and friends wrote into the live workspace; `config` POST, `analyze`'s persist /
  logRun and a manual `os-run-daily-job` wrote unscoped rows. `mayWriteUnscoped()` (verified user or scheduler) gates
  them with `401 sign_in_required`. brain-core's LinkedDb uses the service key only when `mayUseServiceRole()` allows it
  (no request, a verified user, a granted website-agent scope, the scheduler), else the anon key under RLS.
- **library / kb answered 500**: ordered `smart_campaigns` by `started_at`, a column it never had (`sent_at`).
  A PostgREST 42501 / 401 / 403 is `403 store_permission_refused`, never "the database is paused".
- **The built-in agent with no model spoke canned tenant-zero sales copy** ("2-4 weeks of a daily pair ... forty
  cents"): gone for every brand; it says no model answered (503 `no_provider`).
- `/ad-campaigns` shows the device plan / a status line, not a failure frame, when signed out; `/agent` no longer
  speaks its greeting on load. Gated by `tests/live-origin-fixes.spec.js` plus new cases in `router-brain`,
  `router-calendar`, `router-kb`, `agents-review`, `contact-fatigue-executed`; each fix mutation-checked.

## ⭐ Credits follow the usage of the provider that made the work (2026-10-20)
The operator: "Ensure credit system is built perfectly and syncs to the respective-selected-platform usage for credits
correctly and accurately". Before this, every run cost its flat catalogue price; a run made partly with the workspace's
own keys cost the full price; nothing recorded which provider or model made it or what it used.
- **Read off the provider's own response** (`llm.js reportedUsage`): OpenAI-compatible `usage.prompt_tokens/
  completion_tokens`; Anthropic `usage.input_tokens` + `cache_creation_input_tokens` + `cache_read_input_tokens`,
  `output_tokens`; Gemini `usageMetadata.promptTokenCount`, `candidatesTokenCount` + `thoughtsTokenCount`. A count
  the provider did not send is null, never estimated. `callLLM` answers carry `usage`; `image.js` records each
  picture (`kind:'image'`, provider, model). `request-scope.noteLlm` keeps one row per answer (provider, model, own or
  platform key, counts; 200 per request) and `llmUsage()` groups them and computes `platform_share`: by TOKENS when
  every answer was text with both counts, else by ANSWERS (a token and a picture are not one unit).
- **The charge** (`credits-core.platformBill`): all platform = the catalogue price (unchanged); part own keys = the
  platform's share, rounded UP, never above the price (note on the receipt: "charged N of M"); all own keys = 0, now
  SETTLED at zero (not released) so the ledger keeps which of its own providers made it; a run with no recorded answer
  (template, voice, track) = the price, no usage invented. Every spend row's `meta.usage` = basis, share, charged,
  full_price, by_provider. `op=ledger` returns `usage` only (a payment row's meta never leaves); `op=usage` adds
  `by_provider` (`providerUsage()`: per provider x key, models, answers, tokens, `tokens_complete`, pictures, credits
  attributed by platform answers, `saved_by_own_keys`, `runs_without_usage`). `/credits` shows "By model provider"
  and each ledger row names its providers.
- Gated by `tests/credits-platform-usage.spec.js` (11 executed: the shipped llm.js over each provider's response
  shape, the meter over the fake ledger, the router, image.js over a fake Pollinations, `/credits` in Chromium at
  1280 + 390); 11 mutations, each caught. Model calls that do not go through llm.js / image.js (video, voice, music)
  are charged their price and record no provider usage.

## ⭐ Paid launch: account sync, a budget split, the build step by step, live as its own press (2026-10-20)
The operator: "pipeline must be built for direct platform updation with account sync and complete step by step asset
updation like budget allotment everything". The Meta adapter could create a campaign, an ad set and an ad, but nothing
chained them (a meta_ad job made a creative with no ad set: an ad set is a budget and targeting decision nobody made).
`api/_shared/paid-launch-core.js` on `brain.js ?action=paid-launch&op=status|accounts|sync|syncs|plan|list|get|run|
go-live|pause|budget` (still 12/12), the "Paid launch" tab on `/publishing` (`?tab=launch`), "Launch on Meta, step by
step" on Winning angles (briefs + test-plan shares via sessionStorage), migration `20261020103000_paid_launches.sql`
(`paid_launches`, `paid_account_syncs`; members read, service role writes).
- **Sync**: campaigns and ad sets (status, daily/lifetime budget) paged by Meta's `after` cursor, 7-day spend per ad
  set (insights level=adset); a value Meta did not return is null. The account currency comes from Meta here.
- **Plan** (no platform call): from a Smart Brain campaign (its Meta IMAGE ads, one ad set per market; video is said,
  not sent: video upload is not built) or Winning angles briefs (one ad set per brief). The operator's total daily budget
  is split by the test plan's rule (control 20%, the rest by share/signal, 10% floor; else equal) into the currency's
  SMALLEST unit by Meta's own offset table (`OFFSET_1`/`OFFSET_100`, read on developers.facebook.com: "minimum
  denomination level, such as cents for USD"); the split adds up exactly (largest remainder); a currency not in the
  table is a marker. Traffic only (OUTCOME_TRAFFIC / LINK_CLICKS / IMPRESSIONS: no pixel needed). Each ad is checked
  against `asset-contracts` and `compliance-lint`; no https image or landing page, a DATA REQUIRED marker in the copy,
  EU countries without `dsa_payor`/`dsa_beneficiary`, no Page id, no budget: BLOCKS the build.
- **Build**: one runner per launch (a lease CLAIMED by a conditional PATCH, `or=(run_token.is.null,run_started_at.lt.)`);
  steps in order campaign (`is_adset_budget_sharing_enabled:false`, `special_ad_categories`) -> each ad set with its
  `daily_budget` -> creative (`object_story_spec.page_id` + `link_data`) -> ad, every one PAUSED; the platform's id is
  saved after EACH step, so a re-run resumes and never creates an object twice; a refused step stops the run. Behind the
  three switches: one off = the step is `withheld` with its exact (token-redacted) request, nothing sent.
- **Live** (owner/editor, two presses on the page): ads, then ad sets, then the campaign ACTIVE (nothing serves until the
  last); `approved_by` is the SESSION's user. **Budget**: a new total re-split by the same shares, written per ad set;
  a cut below Meta's floor (10% above what the set already spent, as the last sync read) is refused before any call.
- Every new Meta call is a row in the adapter's endpoint table with the doc page it was read on (2026-10-20).
  Google Ads / TikTok Ads / Pinterest are listed as not built, with the reason (their create calls are unconfirmed).
- Gated by `tests/paid-launch-executed.spec.js` (12, over the stateful fake ad account in `fake-social-platforms.js`
  `opts.metaAccount`, which enforces the documented rules) and `tests/paid-launch-page.spec.js` (Chromium, 1280 + 390);
  10 mutations (ACTIVE at creation, no lease, no resume, approver from the body, inexact split, no floor check, the
  offset table, no DSA check, live order reversed, one-press live), each caught. `router-brain` has its entry.

## ⭐ Only Google sign-in: the Vercel login wall is off (2026-10-20)
The operator: "Is it asking for sign in with Vercel? Only sign in with Google should be required." Every
`*.vercel.app` address of this project (deployment URLs, `lifecycle-os-anchit-ai-hustle.vercel.app`) answered with
Vercel's own SSO page, because the project had Standard Protection (`ssoProtection: all_except_custom_domains`).
It is now OFF (set through the Vercel connector: `ssoProtection: null`); those addresses open the app, which forwards
to `lifecycle-os.anchit-tandon.com`. The app's own sign-in is unchanged: Supabase Auth, Google provider only in the
browser, client `608774819914-…apps.googleusercontent.com`, callback `https://dypkppctdbmsiqclnhzx.supabase.co/auth/v1/callback`,
checked live (the button lands on Google's sign-in page with that client and callback). Still the operator's to do
in the dashboards (no connector reaches them): the Supabase project's Email provider is ON server-side (turn it off
so only Google can create an account), and the Google client secret can only be proven by a real sign-in.
Because that provider is on and sign-ups are open, anyone with the public anon key could create an email-and-password
account, and `verifyCaller()` / `data-analysis-core.authorize()` admitted it (they refused only phone and non-Google
OAuth accounts). Both now admit ONLY `oauthProvider(user) === 'google'` (`provider_refused: 'email'`, its own sentence).
`tests/lib/fake-supabase.js addUser()` and `router-harness`'s session user carry `app_metadata.provider: 'google'`,
as every real admitted user does. Gated in `google-only-signin` ("is a principal"; both gates mutation-checked).
`self-url.js`'s bypass header stays harmless with protection off.

## ⭐ A mail about one product, as a person reads it (2026-10-18)
The operator, with production /brain (Lenskart, IN): "broken alignment still and atrocious quality of all content".
Production was still on the commit before #303 (no deployment of its merge existed), but the shipped code had
the same defects in a single-product send: the model code as eyebrow and B subline, the store's attribute list
glued onto a body sentence, the hero printed again as the only card, two identical buttons with nothing between
them, and the base template mail in Arial under the subject repeated as headline.
- `mailer-format.displayName()` (the range, never the code: "John Jacobs JJ S16881" -> "John Jacobs") and
  `isProse()` (a sentence vs an attribute list). The showcase's eyebrow says the display name; an attribute-list
  description is a centred caption `[data-mail-caption]` under the picture, a sentence stays in the body; the
  subline is the price (and tagline); the hero leaves the grid only when it has its own photo (pool never falls
  back to all products); the closing button prints only when a grid or strip stands between it and the first.
- The base template mail (`services.buildEmailAsset`): `headlineFor()` as headline, the brand font linked
  (`fontsHref`), product name + caption + price under the picture. The text proof block no longer touches the
  sign-off. Gated in `tests/competitor-mail-study.spec.js` ("a mail about one product", 8 mutations caught).
- Main CI 807 failed on `llm-provider-chain` "its 402 is a rate limit": a real 30 s Retry-After honoured twice
  ran past 60 s. The test uses a 1 s Retry-After and a short `LLM_KEYLESS_GAP_MS`; `resetProviderCooldowns()`
  also resets the keyless turn queue (it leaked a 30 s wait between tests).

## ⭐ Mailers are shaped by what the brand's competitors' emails are made of, for every brand (2026-10-18)
The operator: "atrocious mailer quality - do competitive research properly using the competitive benchmarking feature
... create the best quality assets for the selected brand" (Lenskart), then "general ... for any and every brand".
Measured on Lenskart (its own site + 665 catalogue rows through the shipped readers): the Text + Visual mail was headed
by a model code ("Back for you: Vincent Chase VC 5158/P"), one line of copy, the hero printed again in 140px
thumbnails, and set in Arial. Gated by `tests/competitor-mail-study.spec.js` (8 executed; 9 mutations, each caught).
- **`api/_shared/competitor-mail-study.js`**: `measureInPage` measures an email AS RENDERED (Chromium, 640px): picture
  before the first button, full-width hero, headline words, buttons (solid/outline, verbs), products side by side,
  service strip, shop-by row, split block, offer. `studyFor(brand, {workspaceId})` reads the competitive benchmarking
  feature's own captured mail (`brand_competitors` x `ci_emails`, by name or sending domain; static `analyse` on the
  request path) when there are 3+, else the shipped REFERENCE set `data/benchmarks/mail-reference.json` (56 real emails
  from Really Good Emails - Warby Parker, Oakley, Ray-Ban, Sunglass Hut, ASICS, CULTURE, Stumptown ... - measurements,
  subject, sender and URL only, never their HTML), matched by WHOLE words of the brand's industry/offerings ("team" is
  not "tea"; "eyewear" is not "wear"). Rebuild with `node scripts/build-mail-reference.js` (network + Chromium).
- **Where it is used**: Smart Brain `buildCampaign` attaches the study (non-enumerable `entry.__mailStudy`), the copy
  prompt gets `briefLines()` (subject/headline lengths, never a model/SKU code, the competitors' button verbs, shape
  only - never their words, offers or claims), the renderer gets `layoutFor()`, the campaign carries `mail_study`
  (basis, sources) and /brain's checks say which emails shaped it.
- **The showcase** (`calendar-trigger.renderTextVariant` style `visual`, every caller): headline above a full-width
  picture (95% of the studied mail put a picture before the first button), subline, solid button (+ outline only to
  another page), body, "More to see" grid of the OTHER products 2 (or 3) across, each card the product's own photo,
  name, the store's own description line (`mailer-format.productLine`: the description without the name, codes or
  "at <store>"), price and its own page; a strip of the brand's own claims and a shop-by row of its offerings with
  pages, each only when the category uses it and the record can fill it; closing button; footer. Cards are
  `[data-mail-card]`, square pictures on a phone.
- **Copy**: `services.isModelCode/productKind/sayableProduct/headlineFor` - a subject says "Lenskart sunglasses", not the
  code; the template headline is a five-word line from the objective ("Take another look at sunglasses").
- **Fonts**: `brand-runtime.realFamily()` - a Next.js hashed family (`__Plus_Jakarta_Sans_7aabe8`) is the real one
  (its `_Fallback_` alias dropped) in the reader, the stacks and `fontsHref`, so the mail links and sets the brand font.
- Tests changed on purpose: `asset-rating-pass` and `brain-preview-parwah` (cards are `[data-mail-card]`, two across).

## ⭐ Winning angles: competitor ads that keep running -> angles + hook bank -> briefs + test plan (2026-10-18)
The operator, with a workflow seen elsewhere (competitor patterns from the Meta Ad Library -> angles + 20-hook bank ->
brief stack + test plan): "take your learnings ... keep it free to the max extent possible in execution but dont show
that to the users". `api/_shared/ad-angle-lab.js` on `brain.js ?action=ad-angle-lab` (POST, metered `ads.copy_matrix`,
refused for an unattributed browser like every generator), the "Winning angles" tab on `/ad-campaigns`.
- **Sources, no new scraper**: the workspace's own `ci_ads` and `competitor-core.fetchMetaAds` per competitor (Apify's
  free plan with `APIFY_TOKEN`, else a library link per competitor). Competitors: named on the call, else the brand
  record's own (`deriveFromBrandRecord`). None read: angles come from the brand's own claims, labelled `basis: own`.
- **Longevity is the signal**: every pattern is weighted by the days its ads have run (start date, else first
  sighting; 30+ days = long-running, capped at 180). Hook patterns are classified from each ad's own first line in
  code (`hookPattern`); formats, awareness, personas and pains from `ci-enrich` tags when present. No model here.
- **Angles**: competitor pain clusters (else hook patterns), ranked by signal share; each is answered by one of the
  brand's OWN claims - the model picks it by NUMBER (it cannot invent one), else word overlap, else a different
  unused claim flagged `answer_basis: 'unmatched'`. Never "predicted lift": the rank is the competitor signal, said so.
- **Hook bank**: ONE model call (the shared free-first waterfall; output-contract JSON), held by `copy-grounding`
  (a claim word the brand does not back drops the hook), unique across the bank, <=4 per angle, <=125 chars, never
  padded to 20; no model -> hooks built from the brand's own lines. **Briefs**: one per angle + a control (the
  brand as it speaks today), within Meta's limits, the format its competitor ads run, `defaultCta`. **Test plan**: the
  control keeps 20%, the rest by signal share with a 10% floor; amounts only with a stated daily budget, else the marker.
- **Not shown to the user**: which model or service did the work (`_by` is removed by the route; the page never
  renders a provider). Gated by `tests/ad-angle-lab.spec.js` (7 executed, incl. the tab in Chromium at 1280 and 390;
  4 mutations caught) plus entries in `router-brain`, `prompt-output-contracts` and `brand-content-invariant`.

## ⭐ A brand with no catalogue gets its picture on every build, the /brain View build too (2026-10-18)
The operator: "brands without catalog are not being able to generate appropriate visuals in the marketing assets".
Measured on the shipped builder: a brand with no catalogue and no imagery of its own shipped 0 pictures across 4 mail
variants, 2 landing pages and 8 ads. The generated brand scene (`brand-imagery.js`: the brand's world in its palette,
no product, no text, labelled `generated_imagery`) was made only when `withCreatives` was asked, and `previewEntry`
(View) asks for none. Now every build that writes copy makes it: `sceneFor(brand, {quick, budgetMs})` (View: the free
keyless scene, at most 25 s; a full build may ask a keyed provider first), ONE scene per brand kept per instance
(`_sceneCache`, keyed by the brand's deterministic scene URL), and the offline rebuild (noLLM) only `peekScene()`s,
never waits. A brand with its own site imagery uses it and asks the host nothing; a host that is down gives no picture,
never a broken one; the product-photo gap is still said in `data_gaps`. Gated by `tests/brand-scene-every-build.spec.js`
(4 executed, `global.fetch` playing the free host, the visual mail rendered in Chromium; 3 mutations caught).
`asset-audit-honest-output` resets the cache before its one-request assertion (changed on purpose).

## ⭐ /brain calendar toolbar on a phone: no touching chips, space under the buttons (2026-10-18)
The operator, with a phone screenshot of production /brain: "Fix overlap issue". `smart-brain.html` showed the region
and catalogue filter rows with `host.style.display = ''`, which also removed their inline `display:flex`: the chips
fell into text flow with no gap ("Plans" ran into "Sections"). Both now set `'flex'`; the header block (title +
Generate / Approve / Download all) has `margin-bottom:14px`, so a single-market brand's duration row (the region row
hidden) no longer sits flush under the buttons. Never clear an inline `display` with `''` on an element whose layout
lives in that same inline style. Gated by `tests/brain-toolbar-phone.spec.js` (6 executed: one and two markets x
390 / 375 / 1280; 3 mutations, each caught).

## ⭐ Mailer body copy is justified; a saved bundle from other renderer code is rebuilt (2026-10-17)
The operator, with a screenshot of production /brain (Parwah): "alignment must be justified in mailers". Gated by
`tests/mailer-justified.spec.js` (3 executed; 5 mutations, each caught).
- **Justified**: `mailer-format.JUSTIFY` (`text-align:justify;text-justify:inter-word`) on every body paragraph
  (`[data-mail-body]`, and the subline `[data-ds="body"]`) in the shared variants (`calendar-trigger.renderTextVariant`:
  pure / editorial / visual / founder), the model-path fallback `emailHtml` and the template mailer (services). A line
  before a `<br>` and a paragraph's last line stay at the start edge, so a benefit list is not stretched; headings,
  buttons and the footer keep their own alignment. The fallback mailer's "Why this changes everything" is "What you get".
- **Why the screenshot still showed #276's defects** (invented benefits, a `#0000EE` divider): the saved bundle carried
  `build_version: '2026-10-17.mailer-layout'`, a hand-kept string nobody bumped after #276, so it was replayed.
  `ASSET_BUILD_VERSION` is now `src.<sha256 of smart-brain-plan.js, calendar-trigger.js, mailer-format.js,
  copy-grounding.js, brand-runtime.js, lib/smart-brain/services.js>`: any change to that code rebuilds saved bundles
  on view and in the prebuild queue. The cost is that a deploy touching those files re-queues the prebuild.

## ⭐ A keyless deployment writes real copy; every ad says what each placement shows (2026-10-17)
The operator: "complete all listed" (the open items after #277). A LIVE Smart Brain build with no key (the keyless
floor, `text.pollinations.ai`) always fell to template copy. Gated by `tests/live-keyless-and-placements.spec.js`
(6 executed; 9 mutations, each caught).
- **One answer per 30 s per address** (its own 402). A build sent strategy + two copy directions 600 ms apart, each
  up to 3 tiers x 2 rounds. `llm.js`: keyless calls in this process QUEUE (`keylessTurn`, gap `LLM_KEYLESS_GAP_MS`,
  default 30 s), a short Retry-After is honoured once, and with nothing but the keyless floor (`keylessOnly()`, env +
  workspace keys) the call gets a 90 s budget / 55 s attempt. Smart Brain then makes ONE call: no optional brief,
  one direction (B = A), one tier, one round.
- **It is a reasoning model** (gpt-oss-20b) with a 1,500-token default: reasoning used every token, the answer was 53
  characters (`finish: length`). It is sent `max_tokens` (max(4000, maxTokens+2000), cap 8000) and
  `reasoning_effort: 'low'` (measured: complete JSON, 15-25 s).
- **Measured live after the fix**: coffee and news briefs answered in 19-26 s; copy names the product.
- **Grounding** now holds Google headlines and the Meta headline (a dropped Meta headline falls to the template's);
  `reliable / rigorous / accurate / unbiased / independent / freshness / authoritative` are claim words ("Trusted News
  Source", "Fast, Reliable Reporting" were live answers). `productFactsBrief` uses the slot's own hero (title, price,
  type) when no catalogue row matches (it said "none on record" and the copy never named the product).
- **Placements** (`attachPlacementCopy`, from `asset-specs.ADS`): every Meta ad lists feed_square / feed_portrait
  (its copy), story_reel (an on-screen line CHOSEN <= the headline limit from the ad's and brand's own lines, never
  cut, + the safe zone), carousel only with >= 2 products that have their own photo; TikTok in_feed (caption +
  on-screen line + safe zone). /brain shows them as "Placements".
- **Information brands**: with no offering on the slot and no product page, a news / market-data / subscription
  brand's buttons go to the first offering on its record with a URL; `lpHtml` links where the mailer links
  (`slotLinks`) for every brand but tenant zero - no guessed `/products/<handle>` path, no dead `#` when the record
  has a store or website.

## ⭐ Asset rating pass: one invented line no longer costs the whole model answer (2026-10-17)
The operator: "rate the quality of each asset being generated by each feature after testing for any brand". Four
brands (coffee store with catalogue, app, news publisher, bare name) through Smart Brain (template path and a scripted
model) and the trigger mailer, every asset rendered in Chromium. Gated by `tests/asset-rating-pass.spec.js` (4,
executed; 7 mutations, each caught).
- **The brand guard threw away whole answers**: one landing bullet "Award-winning service" (compliance BLOCK) sent the
  mailer, landing page and every ad to the template. `groundModelCopy()` now runs `copy-grounding` BEFORE the guard
  (after scrub + proof gate), so only the unbacked line goes; the guard still rejects what grounding does not remove
  (another brand's name, a block it cannot drop). Dropped lines are recorded once, not once per direction.
- **Model-path Google RSA** kept only the model's 3 headlines / 2 descriptions: the model's lines lead, then the
  template's own brand lines, up to 15 / 4, a line over Google's limit (`asset-contracts.slotLimit`) left out, never cut.
- **Mailer**: a benefit the body already states is not listed again under "What you get" (`groundList(..., said)`);
  product card names hold two lines (19px x 2) and the note one, so cards in a row are equal.
- **Landing page**: "Also from" photo and initial tile share one 4:3 picture area (a duplicate `.other img` 1:1 rule
  was overridden); the image-less hero's eyebrow is centred (`margin:0 auto`); the offerings card has a visible border
  and ground. A test of card height alone cannot see this: grid rows stretch cards, so the PICTURE area is measured.

## ⭐ /brain previews: why 72 s, and why the Parwah mailer looked broken (2026-10-17)
The operator, with two screenshots of production /brain (Parwah): "why so long ... the mailers seem broken now ... ensure
top quality". Gated by `tests/brain-preview-parwah.spec.js` (5, executed; each fix mutation-checked) and a new case in
`tests/llm-provider-chain.spec.js`.
- **72 s per preview** (Vercel runtime logs, one Parwah slot): the keyless provider timed out (12 s, 20 s), a Gemini key
  with no quota timed out (16 s), and only then Cloudflare answered; every later call of the same build paid it again,
  and the same slot was built TWICE concurrently (a second press while building). `llm.js` now moves a provider that
  just timed out or asked to wait (`markSlow`, 2 min / its retry-after) to the END of the order: still tried, never
  first. `previewEntry` keeps one in-flight build per slot (`PREVIEW_INFLIGHT`), and the page reuses its own pending
  request. The wait line says "up to a minute", not "10-30 s".
- **The blue divider** was `#0000EE`, the browser's unstyled-link colour, read off the site as the brand accent
  (brand-render took the body-link colour when the site declared no accent). The reader skips UA link colours;
  `brand-runtime.paletteOf` (and services/motion-ad) treat a stored `#0000EE`/`#551A8B`/`#EE0000` accent as unset.
- **Invented benefits** ("Essential nutrients / High-quality ingredients / Scientific research") came from the copy
  prompt itself ("visceral sensory benefits", "formulation", EXACTLY 3). The prompt now asks for up to 3 facts the
  brand states, and `copy-grounding.js` holds every model answer to the brand's own words before rendering: a sentence
  or benefit using a claim word (nutrients, quality, scientific, proven, natural, best ...) the record and catalogue do
  not contain is DROPPED (never rewritten), benefits refill from the brand's own claims, `campaign.copy_grounding` says
  what went. The brand guard still rejects whole answers first.
- **Product cards**: a product with no photo wore the brand's promo banner (the hero picture fallback); a card uses only
  the product's own photos, and cards in a row are the same size (140px square, a plain initial tile when one has no
  photo). The price is `greenText` (was the accent as text, ~2:1).
- **The plan table**: the offering planner set every evergreen slot's objective to the offering's job ("Drive the reader
  to buy this product.") whatever the cohort; `cohortJob()` gives Nurture / Engaged / At Risk / Winback their own job.
  Old rows' "Chosen to drive Drive" is tidied on display; channel keys read as words ("Landing page", wrapping between
  words only - a no-wrap chip widened the table past its card, which clipped the date column); an unmeasured cohort reads
  "size not measured", not "0 profiles".
- **Template path, from the asset judgement**: `services.audienceLine()` tells the reader why the mail reaches them now
  (true by the cohort's own definition, nothing about the product); Meta opens with it, TikTok's caption is its own
  line, the video's first frame is its first sentence; Google RSAs get up to 15 headlines from the brand's own names and
  action, and no description under three words; a landing page with no other product lists the brand's named offerings.

## ⭐ The 20 website essentials, each checked on what ships (2026-10-17)
The operator, with a "20 things you MUST have when building a website" checklist: "Ensure all 20 points are
implemented". Gated by `tests/site-essentials.spec.js` (13 executed; consent, honeypot and single-CTA mutations caught).
- **1-2** privacy (new `#cookies` section + "Change my cookie choice") and terms (rewritten: account, credits incl.
  the gift and own-key exemption, content responsibility, acceptable use incl. CAN-SPAM/GDPR, connected platforms,
  availability, liability, contact). **3** no key pattern / service-role JWT / real private key in any served file.
  **4** HSTS on `/(.*)`, no `http://` subresource. **5 + 19** `auth.js` consent bar (`#lc-consent`, in flow after the
  rail/notice, never over a control): Vercel Web Analytics AND Speed Insights load ONLY after "Allow analytics"
  (`lifecycle.consent.v1`), never on "Essential only" or under Global Privacy Control; the 9 static Speed Insights
  tags are gone. **Enable Web Analytics + Speed Insights in the Vercel dashboard** or the scripts 404.
  **6-8** every page has title, 60-160-char description, og:image, favicon (`diff-version`/`_sbtest` exempt by
  name); tenant-zero brand pages use the brand's own logo as icon; `/favicon.ico` redirects to the mark.
  **9** robots names the sitemap; every sitemap URL is allowed. **10** no `<img>` without alt (markup + rendered).
  **11-12** images a page uses < 300 KB, `/assets` images cached, unused `image.png` in `.vercelignore`, home page
  light with no blocking script. **13/14** contrast and mobile are owned by their existing gates. **15** `404.html`
  (noindex, tokens, one button home). **16** every internal link in pages and the menu resolves. **17** `auth.js`
  field check (blur, words beside the field, aria-invalid/describedby; a web address may be a bare domain; a form
  with a bad field is not sent). **18** the public website assistant refuses a filled honeypot (`#vah-hp`), more
  than 2 links and a repeated question within a minute, before any database or model call. **20** the home page's
  one primary CTA moved into the first screen.

## ⭐ Own model keys cost no credits; mailers read on phones, tablets and Safari (2026-10-17)
The operator: a workspace that connects its own keys "should be exempted", and "test and fix any issues" on phones,
tablets and Safari.
- **Credits**: `request-scope.noteLlm('ok', {own})` records whether each answer came from the workspace's OWN key
  (llm.js `_success`: `ovKeys[provider]`; image.js: `ownImg`). `credits-core.meter()`: a run whose every answer was
  its own keys is RELEASED (receipt `charged:0, own_keys:true`); a workspace with own models whose wallet cannot
  cover the hold runs with no hold (`deferredGate`) and is charged after only for work the platform made; if the
  wallet cannot pay that, the metered wrapper answers 402 instead of the result. A workspace without own keys is
  unchanged. Gated in `credits-meter-executed` (own keys) and `llm-provider-chain` (the scope records `own`).
- **Mailers on devices** (`mailer-format.mobile()`, applied by `fluid()` and the model-path mailer): the four
  variants had NO viewport meta (a phone laid them out 980px wide, copy at ~40%); the card's second `style=` was
  dropped (merged now); `img[data-mail-hero]` is capped (46vw on a phone, 320px on a tablet, cropped) so the button is
  on the first screen; the text mailer no longer prints its button twice; "a Arya" -> `MF.article()`; labels under
  12px raised (variant eyebrows, card notes, "Also from", landing-page eyebrows and tables). `team.html` composer
  fits a phone on its side. Gated by `tests/asset-devices.spec.js`, run on WebKit by the iphone-se / iphone-12 /
  ipad projects in CI and on Chromium at the same sizes by desktop-1280 (WebKit cannot be downloaded here).

## ⭐ Every asset says only what the brand states, for brands with and without data (2026-10-17, audit)
The operator: *"rate each functionality and feature and output asset ... test everything thoroughly ... fix all the
issues"*. Campaigns built for four kinds of brand (own catalogue, an app with no catalogue, a news publisher, a bare
name) through the template and model paths, every asset rendered in Chromium. Found and fixed at source:
- `lpHtml` carried three blocks of agency copy about no brand ("Why ordinary solutions fall short", "Connected in three
  seamless steps", a "Performance benchmarked across channels" table marked SELECTED/ACTIVE) on EVERY page (#260): gone.
  The top bar no longer prints the market code; a store's raw tag list ("af1,gaming,aesthetic") is never the category;
  the hero button takes the surface when the accent does not stand off the band (< 1.5:1).
- Template landing B (`services.buildLandingPageAsset`) printed one brand's claims ("works seamlessly offline",
  "privacy and consent at the core") for every brand; both variants, `lpHtml` and the template mailer fell back to
  invented claims and FAQ answers ("100% authentic from <brand>'s verified collection"). Only the record's own claims
  now; no FAQ without facts; the planner's rationale is never the page's subhead; no "<market> Edition".
- No product named: ads and the template subject spoke the `[DATA REQUIRED ...]` marker. They speak for the brand now
  (name, tagline, claims, its named offerings); the gap stays in `data_gaps`. Meta headline <= 40 / primary <= 125,
  TikTok caption <= 100 by CHOOSING a shorter line the brand has, never cutting; Google RSA lost "IN Edit" and tag
  lists, gained the tagline and offering names. `services.defaultCta()` fits the business (`asset-playbooks.
  businessModel`): Shop now / Start reading / See the research / Start now / Book your place / Get in touch, and
  "Learn more" with no product.
- Model-path mailer: no "<Brand> Studio Spotlight" eyebrow, benefits headed "What you get" (was "The Transformation"),
  one P.S., no second button to the same page. Video ads: a scene with no photo is centred under the brand's name.
Gated by `tests/asset-audit-honest-output.spec.js` (6 executed; all 6 fail on the code before).

## ⭐ The output first, then the checks; one hero per mailer (2026-10-17)
The operator, on /brain (Parwah): *"dont need so much information to be shown before - first the user priorities need to be
addressed always which is the required output they are looking for"*. `smart-brain.html renderPreview`: the action bar, then
the assets (each pane: download/copy, the asset, THEN its prompt buttons); "Copy by", the compliance panel, the template-fallback
reason and the agent trace are ONE `<details class="pvchecks">` after the assets (opened when something blocks). Above the
assets only what changes a decision, in one line (`.pvlead`): a blocking finding, or copy from the template. The regex
"Revenue & Quality 96/100 · Benchmark verified" badge is gone (a score nobody measured). Shared mailer
(`calendar-trigger.renderTextVariant`): a real hero photo is followed by its headline on the card, not by a second colour hero
block; the line under the wordmark is the tagline only when it is <= 70 characters (no market code, no spaced capitals).
`output-reasoning`: "Chosen to drive Drive the reader ..." fixed. Copy brief: describe the product only with the brand's own
words (no pure/natural/locally sourced/best... it does not state). Gated by `tests/output-first-preview.spec.js`
(mutation-checked).

## ⭐ Credits can be bought with Razorpay (India, INR), one-time orders (2026-10-25)
`api/_shared/razorpay-credits.js` on `credits-core.js` (`?action=credits&op=rzp-order|rzp-verify|rzp-callback|rzp-webhook`,
still 12/12), `Credits.buy()` in `credits.js`, `credits.html` (#paid/#unpaid return), migration
`20261024200000_razorpay_payment_once.sql`. A pack opens Razorpay only when its price (credit_pack_prices /
CREDIT_PACK_PRICES) is INR and ≥ ₹1; the amount is the server's alone. No new column: `credit_orders.provider =
'razorpay'`, `provider_ref` = Razorpay's order id while pending, the payment id once paid (credit_fulfil_order writes
p_ref over it), so lookups match either; the migration's unique index on razorpay provider_ref is the backstop, the
code works without it. Verify/callback: constant-time HMAC(order|payment, KEY_SECRET), then GET /v1/payments for the
same order + amount + INR + captured (authorized is captured), then the existing compare-and-set grant; the webhook
trusts its own signature over the raw body (raw-body.js) and is idempotent through the same grant. Callback and
webhook are decided from the QUERY before the session check and before req.body is touched. Razorpay 401 = calm 500
logging only status + code; other refusals 502. Redirect mode (`redirect: true` + callback_url) because phones block
the bank popup; the callback answers a RELATIVE `303 /credits#paid|#unpaid`. Env: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET,
RAZORPAY_WEBHOOK_SECRET. Gated by `tests/razorpay-credits-executed.spec.js` (router over fake-supabase + a modelled
Razorpay API) and `tests/razorpay-credits-page.spec.js` (Chromium, stubbed checkout.js). Production has NO pack price
yet, so Razorpay shows nowhere until an operator sets INR prices; none was invented here.
Checked live 2026-10-25: `op=prices` answers `razorpay:false` and every pack unpriced (no RAZORPAY_* and no
CREDIT_PACK_PRICES on the Vercel project), so "payment not working" is configuration, not code; keys are the
operator's to set. Same day, /credits on a phone: every table stacks (a cell = its column's label + value, under
720px, `labelCells()`), the ledger note lists one provider per line; gated in `credits-platform-usage` (390px: no
text cell under a third of its table; mutation-checked).

## ⭐ The agent goes on the brand's own website; /agent, /assets and /music fixed from production (2026-10-14)
- **/agent answered "the database is unreachable"** while credits loaded from the same project. Vercel's log:
  `column smart_products.active does not exist` - the buyer agent, the KB and the legacy slot engine filtered on a
  column no migration made (live columns read from information_schema), and `brain.js storeDown()` read every
  PostgREST refusal as a paused project. The filter is gone; a 400/404 is `store_schema_mismatch` ("the database
  answered, but ... asked it for something it does not have"); `tests/lib/fake-supabase.js` now answers an unknown
  column on a table in `LIVE_COLUMNS` with 400 42703, as PostgREST does (add a table there when a mismatch is
  found, from the live schema, never invented). Gated by `tests/agents-review.spec.js` section 10.
- **Website agent** (the operator: "export the agent and set it up on their official website"; chose "brand's
  credits, daily cap"): `api/_shared/agent-embed.js` on `brain.js ?action=agent-public` (a visitor; no session)
  and `?action=agent-embed&op=settings` (owner/editor). A reply answers only when the page's Origin is the
  record's website by `brand-coherence.sameBrand()` (or this deployment's own pages), for an agent of THAT
  workspace (or the built-in `agent_brand`), under `brand_data.agent_embed.daily_cap` (default 300, counted
  from today's `website-agent` holds), 20/min per address per instance; it is metered as `assistant.chat` on
  the workspace OWNER's wallet for that workspace (hold, settle, release on failure); an empty wallet is a polite
  "resting" sentence. `/agent` "Put this agent on your website" writes the `<script src=".../agent-widget.js"
  data-brand data-agent data-name data-primary data-on-primary data-accent data-greeting>` line and edits the
  limit; `agent-widget.js` wears those colours and the host page's type (no tenant-zero hex left), and uses the
  browser voice on a brand site. Gated by `tests/agent-embed-executed.spec.js` (router over the fake project,
  mutation-checked) and `tests/agent-embed-page.spec.js` (Chromium: the panel, and the line on a brand page).
- **/assets "51 not listed" with every tab at 0**: rows of THIS workspace made for an earlier version of the
  record (or saved before rows named one) are counted apart and listed on "Show the N from earlier versions",
  each marked Earlier version; another workspace's rows stay out with their own sentence. Gated in
  `tests/brand-change-current-context.spec.js` (mutation-checked).
- **/music could not create**: a Create a track panel writes an editable brief from the active brand's record;
  Generate here = ElevenLabs Music `POST /v1/music` (documented: prompt <= 4100 chars, music_length_ms
  3000-600000, model_id music_v1, force_instrumental) on `?action=music-compose`, metered `audio.music`
  (40 credits/track, new catalog key), needs `ELEVENLABS_API_KEY`; Open in Suno copies the brief and opens
  suno.com/create (Suno has no public API: invite-only partner programme). Gated by
  `tests/music-create-track.spec.js` and router-brain's music-compose entry.
- **Asset sales quality (first pass of the audit)**: a video ad's on-screen text was its own storyboard
  ("HOOK: extreme close-up ..., 0-2s") - it is the ad's hook, its copy sentence by sentence and the product;
  the end-card button label is derived for its fill (`--on-lava`, was 2.16:1); the landing page no longer prints
  the planner's rationale, "IN edit" or the campaign id, and its card/sticky bar use tokens; template mail and
  ads say the brand's own tagline/claims instead of "chosen for you" / "The <brand> edit" / "X is here".
  Gated by `tests/generation-quality.spec.js` (video copy + label contrast, mutation-checked). Still open from
  the audit: the real catalogue photo on every static ad and the template email/LP, CTA label vs link, product
  facts (price) in the copy brief, per-placement copy, mobile email breakpoint.

## ⭐ A self-call goes to an address that answers; a market given up from one place is read again from another (2026-10-13)
Production, after the move to bom1: Lenskart's import said "It is continuing by itself" while nothing moved, IN stayed
"STOPPED ... sent to the US store", and Continue import looked dead. Two causes, both fixed at source:
- **Every background chain called `https://${VERCEL_URL}`** (catalogue import, context pack, prebuild queue, the cron's
  kick). The project HAD Vercel Standard Protection (`ssoProtection: all_except_custom_domains`; off since 2026-10-20) and Vercel's docs say
  VERCEL_URL "cannot be used in conjunction with Standard Deployment Protection": the self-call met the protection page
  and the next step never ran. `api/_shared/self-url.js` `selfBaseUrl()` = SELF_BASE_URL, else the host the CURRENT
  request arrived on (not a generated *.vercel.app), else `VERCEL_PROJECT_PRODUCTION_URL` on production, else
  VERCEL_URL; `selfHeaders()` adds `x-vercel-protection-bypass` when `VERCEL_AUTOMATION_BYPASS_SECRET` exists. A chained
  step inherits its parent's address, so a chain stays on the custom domain (and on the current deployment). Gated by
  `tests/self-url.spec.js` (executed: the helper in a real request scope, the catalogue chain's own `fireNext()`).
- **A geo-redirected market was given up for the whole RUN** (`m.blocked`, `done`), so a run started from Washington never
  re-read IN after the functions moved to Mumbai. `m.blocked_from` records where (a reader's host, else the server
  region); a step from anywhere else re-reads it and says so ("IN is read again: ... when reading from iad1 ..., and this
  step reads from bom1 ..."). A run with a blocked market keeps its cursor; ONE rule says whether it can continue from
  here (`catalog-import.resumable(cursor)`), used by the device import, the account import, catalog-status and the
  daily refresh. Gated in `tests/catalog-import-always-complete.spec.js` (IN blocked from iad1, re-read in full from bom1).
- **The page**: a "continuing by itself" import that stops moving is taken over and driven from the page while it is
  open (`keepGoing`), and Continue import answered `409 import_continuing` follows the import instead of a failure frame.
- **/brain**: the catalogue opens in a pop-up (`#catDialog`, "View catalogue") and is read only when opened
  (`tests/brain-catalogue-and-wizard-step.spec.js`); the rolling calendar wraps every cell in its own column, shows the
  objective and reason in full and stacks the actions (`tests/brain-plan-table-readable.spec.js`, measured at
  1280/1440/1600, mutation-checked); the CTA "Working" line floats at the foot for a control inside a table.

## ⭐ Brand setup is shown live in plain words, every CTA shows it is working, functions run in Mumbai (2026-10-13)
The operator: *"test each step ... live simulation of ongoing step for user transparency ... humanly engaging content"*,
*"ensure all cta's start running the processes instantly ... buffering or live simulation ... for every function"*, and
the Lenskart import again reading "IN: 0 of 5,995 (sent to the US store) ... this server reads from iad1".
- **`vercel.json` `"regions": ["bom1"]`**: every function ran in iad1 (Washington), so an Indian store geo-redirected
  every IN page to /en-us/. Mumbai is beside the brands' markets and nearer the database (ap-northeast-2). Not a
  location pretence: the request really leaves from there. Non-Indian geo-locked markets still need `readers/`.
- **Setup run** (`onboarding.html`): each row has a live line (`[data-setup-live]`, elapsed via `[data-setup-clock]`,
  pack stages in words: `PACK_STAGE_WORDS`, import counts while it continues) and copy written for a person (no
  `(s)`, no markers, no codes: "Found X on site ... Not on your site yet: a logo and ..."). A PARSED read (the site
  refused the browser) now fills EMPTY fields from what the stylesheet declares (`adoptParsedRead()`: colours only
  with no conflict, declared/strong type, and the proposed home market into an empty market list, each recorded as
  `site-parse`), so the catalogue has a market and the run still brings the products in. A value someone chose is
  never replaced.
- **`auth.js` activity layer** (`showCtaActivity`): a press (click/submit) that sends a request to our own `/api/`
  marks that control `aria-busy` at once, puts a live "Working · N s" line beside it (re-found by id, or floated, when
  the page re-renders the control), draws a bar along the top, and clears when the answer arrives. It SHOWS work and never intercepts a press:
  swallowing a second press broke tab rows and quick re-presses in CI (a page that must not run twice disables
  its own control). Requests no press started (polls, boot reads) show nothing. Tokens only, reduced motion.
- Gated by `tests/brand-setup-end-to-end.spec.js` (the shipped brand router + rendered reader over a fixture site, the
  wizard in Chromium, both the rendered and the parsed path, ends on a saved, ACTIVE brand with its products under its
  home market) and `tests/cta-activity.spec.js` (the server's answer HELD, so the in-between state is observed).
  Tests whose copy changed on purpose: `brand-change-current-context`, `onboarding-import-save`.

## ⭐ A new brand set up from its site is SAVED; a starter card never paints unread colours (2026-10-13)
Production, a Google account with no brand: "Set up from my website" then Import catalog for delichic.co.in answered
"Nothing was imported ... could not be saved" and no row was ever written. The router refused the save ("Brand name is
required": a parsed read only PROPOSES the name) and `save(true)` swallowed the sentence; Review still said "Saved as a
draft". Now `fillEmptyName()` fills an EMPTY name from the read of the brand's own site (source recorded, a typed name
never replaced), `saveBeforeImport()` shows the server's own sentence (or "no name yet" before sending), a busy save is
waited for instead of read as a refusal, and Review says when nothing was saved. Gated by
`tests/onboarding-import-save.spec.js` (shipped router over the fake project, the wizard in Chromium; fails on the old
wizard). Starter gallery: 14 cards painted this app's neutral `#2B2B2B` placeholder as four "brand" swatches (Nike,
Netflix, McDonald's...). A role nobody read is drawn EMPTY (`data-unread`, chip "Colours not read yet"); and a logo or
icon colour measured on a site the brand owns that is not its consumer site (jobs.netflix.com, bmwgroup.com,
jobs.newbalance.com) is kept as the primary ONLY (`palette_source: 'identity'`, chip "Logo colour only",
`preset.identity_from`), never that page's surface, text, accent or type. `brand-presets`, `preset-consumer-sites`,
`preset-harvest` changed on purpose.

## ⭐ Readers in each country: a market a store geo-redirects is read FROM that country (2026-10-12) — read `readers/README.md`
Lenskart's IN / AE / SA / TH stores send a US server to `/en-us/`, so those markets read 0. The operator chose
"readers in each country": a small server that RUNS there fetches that market's pages. Not pretending a location
(the request really comes from there); the standing rule holds - no cookie, Accept-Language, X-Forwarded-For or proxy.
- **`readers/`** (no dependencies, Node >= 20): `lib/handler.js` `createReader()`, as a Vercel project with Root
  Directory `readers` (`api/read.js`, `api/health.js`; `vercel.json` has NO region - `vercel deploy --regions bom1`)
  or `server.js` on a VM (systemd + GCE commands in the README; Saudi `me-central2` and the Thailand region name are
  marked "confirm"). `POST /api/read {url, accept, ts}` + `X-Reader-Signature: hex(HMAC-SHA256(READER_SECRET, ts+"\n"+url))`;
  401 for no/short secret, bad signature (constant time), |skew| > 120 s; 400 for a non-public target on ANY hop
  (`lib/ssrf.js` = a copy of `assertPublicUrl`, parity-tested, socket pinned to the checked address); redirects by
  hand (5), body cut at 8 MB (3 MB on Vercel: 4.5 MB response cap), 25 s; sends only Host / User-Agent (the
  importer's, asserted equal) / Accept. `GET /api/health` fetches nothing.
- **Importer**: `CATALOG_READERS` (JSON market -> reader base URL) + `CATALOG_READER_SECRET` (the HMAC key, never sent
  or logged); `api/_shared/catalog-reader-client.js`. In `catalog-import.getTextOnce` every request of that market's
  `step()` goes through its reader; scope + SSRF guard re-checked on every hop it reports; robots, pacing, geo-redirect
  detection, currency and "filed under the store it came from" unchanged. Coverage: "IN: read from a server in IN
  (reader <host>)", the line "IN: 567 of 600 (read from a server in IN)"; a reader down / refusing / unconfigured is a
  sentence and the market falls back to the direct read (with the old geo sentence); a reader the store STILL
  redirects is named ("did not treat the reader's requests as coming from IN"). `scripts/market-probe.js` asks the
  reader too (`read_from`). Gated by `tests/catalog-readers.spec.js` (executed; location modelled by the CONNECTION -
  the fixture stores' second "IN entrance" socket, reached only via createReader's code-level `hooks.dial`).
- **Not done**: nothing deployed, no cloud resource created, no env var set; the Thailand GCP region is unconfirmed.

## ⭐ Every feature runs for the markets the operator ticks; a generator runs ONCE PER MARKET (2026-10-12)
The operator: *"ensure user has option to select which all regions he is running which feature for as it must be based on
the respective selected region or regions."* One selection, the shared one (`RegionContext.selection`, per brand per
viewer, default = the HOME market), drives every wired page; markets come only from the brand's record
(`RegionContext.options()`), none = `[DATA REQUIRED BEFORE LAUNCH: home market, <brand>]`. Gated by
`tests/region-selection-every-feature.spec.js` (executed in Chromium: a device brand with IN home / US / UK, the
operator ticks IN + US on each page; requests recorded with `page.route`; 10 mutations, each restoring one defect, all
caught: a list in one call, the selection ignored, an unselected market shown, every run given the first code, the
Studio's chips not shared, a single record/run where there should be one per market).
- **`region-context.js`**: `marketsFor({defaultAll})` = the markets a feature runs for (a view that aggregates passes
  `defaultAll`: every market until the viewer chooses; `data-region-default="all"` on the control paints that).
  `fanOut(fn, {markets, progress, label})` runs `fn(code, localeOf(code), i)` ONCE PER MARKET, one after another, never
  a list in one call; a throw marks that market failed and the next still runs; `progress` gets one row per market
  (`[data-market-progress]`, `data-state` waiting/running/done/failed, `.rgn-progress` in theme.css, tokens only).
  `data-region-multi="each"` is the GENERATOR form of the shared control ("Runs once for each market you tick"). The
  `single` form and `RegionContext.region` (the rail's one market) are unchanged: a selection never changes `region`.
- **Generators, one request per ticked market, each output labelled with its market**: `/calendar` (Generate plan:
  `markets:[one]` per POST, plans merged, summary names each), `/brain` Agentic Generation (a control in the card,
  `agenticMarkets()`, one `agentic-run` per market, one report section `[data-agentic-market]` each; the Region filter
  and the card control are the same selection), `/landing-pages` (one page per market, each saved and listed under it;
  autofill writes the form once, for the first market), `/ad-campaigns` (Google/Meta/TikTok "Generate copy" = one
  `create_brief` per market, drafts listed `[data-ai-market]`; Save = one campaign record per market, a non-first
  market taking its own AI draft; a model's autofill never sets the market), `/retention-playbook` (Run Agentic Sync,
  one run per market). The Studio keeps its own chips, which ARE the shared selection both ways (`_studioShareSelection`
  / `_studioFollowSelection`); it already built one mailer and one prompt pair per market, and its brief call now
  carries `markets:[primary]`, never the list. Server routes are unchanged: each still takes one market
  (`409 market_not_served` stands).
- **Views, exactly the ticked markets**: `/ad-campaigns` plan (a Market column, `[data-ad-row-market]`), `/rfm`
  dashboard and `/knowledge-base` (aggregate: every market until narrowed; KB tiles one per market, an upload is tagged
  with a market only when exactly one is ticked), `/retention-playbook` plan, Smart Brain's plan filter and
  `/revenue-by-region` (both from 2026-10-11).
- Tests changed on purpose: `brand-regions` (calendar / retention / dashboard / KB / landing-pages controls are the
  shared control now; a brand with no regions shows the `home market` marker), `region-revenue-page` (the agentic run
  runs once per selected market instead of taking the first).
- **Left unwired, with the reason**: `data-analysis.html` and `data-engine.html` (every widget is computed for ONE
  market's dataset - the shipped export or a labelled demo - and stays a one-market tab; the multi-market comparison is
  `/revenue-by-region`); `research.html` (a reader: one full study per market, tabbed; its benchmark table follows the
  study tab); `kicksgpt.html`, `landing-page-agent.html` (one conversation / one page, a one-market select); the ad
  page's manual one-off modal (`#dm-market`, one dated entry); onboarding / connections / brand catalogue (setup, owned
  by other branches); `dashboard.html`'s assumed ₹83 USD rate (as recorded on 2026-10-11) now sums whichever markets
  are ticked, exactly as it summed "All" before.
## ⭐ Onboarding sets a brand up in ONE run, shown step by step; the steps are for view and edit (2026-10-11)
The operator, on the six step buttons: *"no point in allowing the user to choose step by step as such - that should be
for view and edit; keep a step by step transient animation for user to be able to see transparently step by step what is
happening and he should directly get the most correct way to end"*. `onboarding.html` `setUpFromWebsite()`: "Set up from
my website" is the primary control; it runs the read, then reveals Brand -> Colour schema -> Typography -> Voice in the
wizard's order (one row each in `#setupRun` `[data-setup-run]`, states running/done/needs-you/partial/skipped/failed,
lit on the step row as `.step-pip.run`, no animation under reduced motion), then the catalogue import (every regional
store), the context pack, a draft save, and LANDS ON REVIEW (`go(6)`). Each row says what it found and where, and offers
"View and edit" for its step; the step row is labelled "View and edit any step". Nothing new is decided: a rendered read
applies as before (the person's values kept), a parsed read only proposes and its row says "needs you", and a brand's own
existing colours / type are reported as KEPT, never as read from the site. "Read my site" stays as the read-only control.
Gated by `tests/brand-change-current-context.spec.js` ("Set up from my website", both paths): rows in order, each shown
running one by one, landing on step 6, View and edit opening its step; mutation-checked (no landing on Review, no staged
reveal).
## ⭐ Revenue by region, several markets at once, from the brand's OWN orders (2026-10-11)
The operator: *"As a founder, I would look at revenue and sales of each region. This app must support that. Multiple
region selection must be allowed too."* `/revenue-by-region` (rail: Data Analysis -> Revenue by Region, `da-revenue`),
`api/_shared/region-revenue.js` (pure UMD aggregation; the browser loads the byte-identical root `/region-revenue.js`),
`api/_shared/region-revenue-server.js` on `brain.js ?action=region-revenue&op=read|fx-save|fx-delete` (still 12/12),
migration `20261011045000_brand_fx_rates.sql`. Gated by `tests/region-revenue-executed.spec.js` (over the fake
PostgREST, which now models `smart_orders`/`shopify_orders`/`brand_fx_rates` RLS and the editor-only write policy) and
`tests/region-revenue-page.spec.js` (Chromium); 10 mutations, each restoring one defect, all caught.
- **Sources, per region, never two in one region**: `shopify_orders` (store orders; region = the shipping country when it
  is one of the brand's markets), else `smart_orders` (each states its market), else tenant zero's bundled export through
  `ownsBundledExport(workspace)` only. Read AS THE CALLER (`restAs`, RLS), workspace named on every query, paged to an
  EMPTY page (max_rows), newest first with a stated window when the 200k ceiling is hit. A device brand computes the same
  figures in the browser from an order export imported on the page (LCStore, deleted with the brand). No source = the
  marker for THAT region (`[DATA REQUIRED BEFORE LAUNCH: order history, <brand>, <REGION>]`), never 0, never another
  region's number; an order no market claims is counted as unattributed and said; a table that fails to read is said.
- **Every figure carries `source`, `window`, `basis`.** Gross = order totals as stated; net/refunds/discounts/units only
  when EVERY order in the window states them (else null with "stated on n of m"); customers only when named; new vs
  returning from that market's own orders; previous period only when the orders read reach its start; a trend bucket
  before the first order read is unknown (null), not zero. The export keeps each figure's own window (monthly series
  sliced to whole months; summary/top products = the export's whole window).
- **Currency honesty**: each region in its own currency; a region whose orders are in two currencies shows each, never a
  sum. `totals()` gives per-currency subtotals; ONE combined total only when every currency has an ENTERED rate to the
  base (`brand_fx_rates`: dated, `entered_by`, editors write, members read; device: LCStore) - no inverse, no chain, no
  fetched or assumed rate. Otherwise `combined_reason` names the missing pairs.
- **Multi-select is a VIEW concept** (`RegionContext.selection` / `setSelection` / `onSelection` / `mountMulti`,
  `[data-region-multi]`, persisted per brand per viewer, default = home, "All markets" = every region on the record,
  refuses an empty set). It NEVER changes `RegionContext.region`, so a generator is never fed a list; the shared control
  in `single` mode says "builds for one market at a time". Smart Brain's plan filter now reads/writes the shared selection
  (only when the viewer chose one; its own default stays "all") and its agentic run states the ONE market it takes.
- Left as found, with the reason: `dashboard.html` (RFM Draft 1) converts uploaded USD to INR at a typed ₹83 - an
  assumed rate; changing its default breaks the India-brand locale sweep, so it is a separate task. Pages owned by other
  branches (brand catalogue, onboarding, connections) take the control by adding `<div data-region-multi>`; not wired here.
## ⭐ A brand set up or changed uses ONLY its current context: one site, one record, one fingerprint (2026-10-11)
The operator: *"ensure if any brand is set up or changed, then it only uses the updated context and correct brand
specific ... schema and assets"*, *"if anywhere one url is being referenced in the brand, the same url only must be
referenced"*, *"each brand must have its own unique and real brand identity"*. Live: the only workspace was renamed
Mamaearth -> DelhiChic -> Deli Chic -> Lenskart (lenskart.com) keeping a delichic.co.in catalogue read off nike.in.
Gated by `tests/brand-change-current-context.spec.js` (13, executed: the brand router over `brand-save-fake`, the /lp
resolver + route, the review library, the context pack, the KB router, /assets, two tabs and the wizard in Chromium;
25 mutations, each restoring one defect, all caught).
- **ONE fingerprint**: `brandIdentity()` moved to `api/_shared/brand-identity.js` (Smart Brain imports it; the
  BRAND-IDENTITY block is byte for byte in `brand-context.js`, its SHA-256 written out and checked against Node's).
  Shells carry `identity`. `/lp/:id` serves a stored page only for the version it was made for, else **410** with
  `staleSentence()` (row kept; unstamped = made before, same answer). Mirror rows (`ads_generated.copy`,
  `landing_pages_generated.payload`, `mailers_generated.reasoning`) and the Studio / landing / ad libraries carry it;
  `LCStore` keys are `key::<id>::<fingerprint>` (an earlier version's state is kept, never listed) and pre-scoping
  state is inherited by TENANT ZERO only; /assets lists only this workspace's rows of this version, says how many it
  did not, and its copied prompt is the active brand's record (it was tenant zero's six literals).
- **ONE site rule where values are WRITTEN** (BRAND-COHERENCE block, both copies): a store URL TYPED on another site
  is `409 url_off_site` (the sentence offers "make <domain> the website" / "start a new brand"); a logo or icon is a
  FILE and stays judged by the page it was found on. Every value READ from another site (catalogue, tagline, logo,
  icon, legal entity, social, imagery, assets, claims, design system, region stores, asset hosts) is
  `setAsideForeign()`-ed into `brand_data.coherence.set_aside` (kept, never applied, history carried across saves a
  form never saw); a set-aside catalogue still excludes its rows. A record ESTABLISHED at its site (its name read
  from it, or fitting its host) is never re-pointed or renamed into another brand (`409 brand_change_refused`; the
  wizard offers only "start a new brand"); a second record of the same site is `409 brand_exists` (server and
  device). "Make <domain> the website" stays for a record whose name was never that site's (a mixed record's repair).
- **Where values are USED**: `brand-runtime.coherentForGeneration` is `COHERENCE.forGeneration` now (the device shell
  uses it too) and also withholds colours, type families and a measured design system read from another site; the
  shell paints the withheld record (`withheld` lists what). Reviews read from another site are passed over, and a
  review scan of an earlier website is not an answer about this one (`site:<domain>` in the scan note). A context pack
  about another site or name is reported (`hidden`, the sentence) and never applied (`409 brand_changed`). The KB
  guardrail's Phase 1 and 2 read the workspace's OWN vocabulary (tenant zero keeps its lists; none = skipped, said).
- **Presets** are labelled demos (`brand_data.template.demo`); one applied to a brand with its own website copies
  nothing, and preset-origin values under another website BLOCK (`template:*`). **"Set up from my website"** runs the
  rendered read (platform, robots, sitemaps), the catalogue import from the same site and the context pack, in order,
  each step said; on a device it says the server steps were not run. Another tab switching the brand repaints and
  reloads every open page (brand setup exempt).
- Tests changed on purpose: `brand-record-coherence` (a save sets the live mix aside; an established Nike is not
  offered "make mamaearth.in the website"; a preset copies nothing onto a brand with a website), `brand-scoped-state`
  (inheritance is tenant zero's), `router-calendar` (a served page carries the fingerprint), `brand-guide-upload` and
  `brand-theme-every-page` (the template / history they seed is this brand's), `prompt-output-contracts` (the KB page
  for a news brand is news, not a sneaker studio: the guardrail now drops the latter).
- Known limits: the Studio's history before this lived under the unscoped `vhd_logs` and is no longer listed; device
  side keys (`.catalog.`/`.pack.`) are judged by the coherence verdict, not the fingerprint; agent, TeleSuite and
  social rows were not re-judged here.

## ⭐ Competitor discovery works for every brand, from what the brand ITSELF publishes (2026-10-11)
Production, /competitor-benchmarking#discover, "Deli Chic" (IN): "Find & add new brands" answered "Nothing added.
[DATA REQUIRED BEFORE LAUNCH: brand industry or offerings, ...]" and Seed added nothing: `discoveryBrief()` refused
unless `industry`/`offerings[].kind` was set, and NOTHING fills `industry` (Read my site proposes none, on purpose).
So it worked for no onboarded brand. Gated by `tests/competitor-discovery-every-brand.spec.js` (executed: the
shipped api/competitor.js over the fake project with `brand_workspace_save`, a scripted llm.js recording every
prompt, the page in Chromium; mutation-checked).
- **The brief** (`competitor-universe.js`), in order: declared industry; offerings; the brand's own
  self-description (the tagline, or `brand_extraction.applied.tagline|description`) when its source page is on the
  brand's OWN website by the coherence rule's `sameBrand()` (a typed / document / pre-origin value is the record's
  own; a preset or placeholder is not; another site's words never count, override or not); product types + a few
  titles of its OWN live catalogue rows (`catalogIdentity`/`catalogRowForeign`, `stale_at` rows out); the context
  pack's verbatim page descriptions (`kb_knowledge`, `added_by=brand-context-pack`) on its own domain. Quoted as
  "How the company describes itself on its own site: <quote> (<url>)", never paraphrased into an industry; the
  output-contract block still closes the prompt. Refused with the marker only when NONE exists (`needs:'industry'`).
  With no industry a found row has NO category and its evidence names what the search was based on.
- **The page**: on `needs:'industry'` an inline "What does <active brand> sell?" field saves `{id, industry}` through
  `BrandContext.api('save')` (a partial save keeps every other field and its owner; the server claims `industry` as
  `user`; a device brand also records `field_origin(s).industry`), then reruns discovery. Signed out / unreachable
  says so before sending (`LifecycleStatus.decide`); a device brand gets one "Kept on this device" sentence.
- **A renamed workspace**: `brand_competitors.brand_identity` (migration `20261011030000`, written, not applied) =
  `competitorIdentity()` ('ci1:' + hash of the website's registrable domain + folded name). Rows of another identity,
  or with none (saved before), are HIDDEN from list / benchmark / export, never deleted; `hidden: {count, note}` says
  how many and why. Seed and discovery run fresh; a company the current brand names takes its old row back,
  re-stamped (`restored`). A database without the column shows every row and says so (`identity_check`).
## ⭐ A catalogue import finishes BY ITSELF, and never calls nothing "complete" (2026-10-11)
The operator: *"ensure that import catalog always imports the complete catalog correctly"*. Live records: Nykaa (not
Shopify, region stored "IND") read 0, stuck at "feed page 1" behind a 429, "21 products declared"; Lenskart read "21
URLs, 21 pages that declare no product ... Complete" (and on another run 450 of 2,430, waiting for Continue import).
This container cannot reach either site, so fixtures model the documented shapes (`bigmarket.example`,
`lensshop.example`, `emptyshop.example` in `tests/lib/catalog-fixture-stores.js`); gated by
`tests/catalog-import-always-complete.spec.js` (executed; 27 mutations, each restoring one defect).
- **Root causes, each fixed in `catalog-import.js`**: (1) with NO platform declared the Shopify feed was the route and
  its 429 stopped the run - now it is PROBED once, no retries, and anything but a page of products moves to the
  sitemaps; (2) a `<urlset>` whose `<loc>`s are child SITEMAPS (`*.xml`, `*.xml.gz`, `*.txt`, "sitemap" in the path)
  was read as pages - the "21" on both stores; it is an index now (`sitemapKind`, `looksLikeSitemap`, text sitemaps
  read, a 200 HTML page at a sitemap URL is said to be "not a sitemap"); (3) sitemaps were one pass (60 per run, depth
  3, a 429 child dropped, a child of a product index untyped, `product_cat-*` counted as products) - now a resumable
  queue on the cursor (`enumerateSitemaps`), depth 6, 3,000 per import, Retry-After waited or the child kept at the
  head, children inherit "product", the total is "so far" until every sitemap is read; a sitemap on the brand's own
  registrable domain or a `sameBrand` sibling is read (no second domain comparison); (4) a read of 0 products said
  "Complete" - it says NOT COMPLETE and what it reached (`coverage.empty`); (5) region "IND" filed rows under "ind",
  which no generator looks up: `canonRegion()` (brand-locale's FAMILY/COUNTRY) or `400 region_unknown`, and a complete
  run stales rows under the old spelling (`staleAliasRegions`, device twin in brand-context.js).
- **Client-rendered pages**: a schema.org Product inside the page's own `__NEXT_DATA__` / `type="application/json"`
  is read as JSON-LD; a plain object is taken only when it states title, price, ISO currency and an http image AND
  its title is the page's title (`embeddedProduct`); an application shell is counted and said (`script_rendered`).
  render-browser is NOT used per product (a fresh browser per read; thousands of products do not fit a function).
- **It continues by itself** (`chainAfter` / `fireNext` / `chainStep` / `continueWorkspace`): after a step that moved,
  the account path fires `POST /api/public-config?action=brand&op=catalog-chain` (CRON_SECRET only, constant time) at
  `SELF_BASE_URL`/`VERCEL_URL`, the prebuild queue's 3 s handoff; the row's `catalog_import.chain.token` is CLAIMED
  by a conditional PATCH so a duplicate fire runs nothing; no progress, a Retry-After > 80 s (`resume_after`, honoured
  by the daily refresh) or 400 steps ends it with a sentence; Continue import during a live chain is `409
  import_continuing`. No self URL/secret, or a device brand: `drive:true`, and the page runs the steps
  (onboarding `keepGoing`, /connections). Pages show "X of Y products read, continuing"; an earlier import's coverage
  is shown only as labelled history; a failure is said once (no toast over the panel). Still 12/12, still two crons.
- **What the probe found on the REAL stores, same day (runs 38111611525 Lenskart, 38111613094 Nykaa), fixed and
  modelled (`lensworld.example`, `beautymart.example`)**: (1) an IN import read EVERY locale's product sitemap and
  filed `/en-us/` pages in USD under IN ("412 of 13,566") - a market now reads only its own subtree: hreflang
  alternates (`localePrefixes`) and locale-shaped first segments (`/en-us/`, `/ar-sa/`) belong to their own country
  (`foreignLocale`); another market's product sitemaps are read only to COUNT them ("/en-us/ is the US store: N
  products ..., not read for IN"); a row priced in another currency than the market's (`marketCurrency`, the one
  country table) is not filed. (2) Blog sitemaps typed "product" by a SUBSTRING ("product-reviews"): typing is by the
  WORDS of the path (`sitemapClass`: blog/reviews/category/pages... make it non-product, never read; product/products
  types it; children inherit), and product sitemaps are read FIRST. (3) 1,297 "unreachable" pages were throttling: a
  no-answer/403/5xx is retried, parallelism halves (ceiling = one below the level that failed), the read backs off; a
  page is unreachable only after three tries one at a time; a store refusing even one at a time stops the step as
  `throttled` (60 s wait, the chain waits it); 404/410 are stale sitemap entries, counted apart. (4) "300,639 mores":
  the cap is a stated LIMIT of 20,000 product URLs per market per import (the cursor carries the URL list on the
  row: measured ~4.3 MB at 20,000 URLs; 340,639 would be ~73 MB per step, so it was not raised). A sitemap that is XML
  but not `<urlset>`/`<sitemapindex>` is named by its root element; the urlset test reads the whole body.
- **EVERY regional store, each under its own market (operator, same day: "All locations of that brand must be shown.
  All different websites for different regions must be scraped and considered")**: `rowsFromStore` now runs
  `stepAll()`: `discoverMarkets()` reads what the site publishes - hreflang alternates (same host or a `sameBrand`
  regional domain: brand.co.uk beside brand.com), locale-shaped sitemap paths (robots + the root sitemap), the
  record's own `regions[].store_url` - one store per market (/en-sa/ and /ar-sa/ are one market, read once, the other
  named), unknown countries named not read; then each market is a `step()` under ONE run id (a multi cursor walks
  them; a market that must wait does not hold up the others). Every row is filed under the market of the store it
  came from, in that store's currency; merges go market by market (`mergeByMarket`, device twin in brand-context.js),
  and a market's completion stales only ITS unseen rows. Coverage opens "IN: x of y · US: ... · AE: ..." then each
  market's own sentences; `catalog_source.markets`, `coverage.markets`, `live_by_market`. The wizard ADDS markets the
  record lacks to `regions` (code, currency, store_url, `source: "site read: ..."`, new `source` field in
  `normalizeRegions` server + device) through the ordinary save, never touching an existing row; /catalog's market
  chips filter. **Geo-redirect** (the Lenskart re-run: a US runner's requests for IN pages were 302'd to /en-us/ in
  USD): what comes back is filed under the market whose store it is (US), never the asked one; after
  `LIMITS.geoRedirectsToStop` (5) the asked market is given up for the run, said once with where this server reads
  from (`VERCEL_REGION`, else "outside IN as far as this server can tell") and that 404s there may be
  location-dependent. No cookie, header or proxy ever pretends a location.
- **The re-run on the real stores (runs 38115336341, 38115338157), fixed**: (A) Lenskart's India store at the root was
  MISSING from the market list (a root hreflang naming another country took the root) - the root is always a market:
  the one asked for (else the brand's home), unless the site gives that market a store of its own (/en-gb/), and a root
  hreflang naming another country is said, not obeyed; a geo-redirected market stays in the line ("IN: 0 of 5,995
  (sent to the US store from here)"). (B) STORE CHOICE THE SITE OFFERS: when a geo-redirect lands on a page whose OWN
  hreflang names this market's address for the same product (`?country=in`, a locale path), that address is used -
  only when robots.txt allows it and it answers with this market's page and currency - learned once
  (`learnSelector`/`withSelector`) and said; no cookie, Accept-Language, X-Forwarded-For or proxy, ever. If the site
  offers none, the honest sentence and the CSV route stand. (C) NO CAP: the product URL queue is a table,
  `brand_catalog_import_queue` (migration `20261011054000`; unique (workspace, run, market, url); service-role writes,
  members read; the workspace on every query - `dbQueue`), so the cursor is a pointer; untyped sitemaps' URLs wait under
  `<market>~other` until the walk knows; a finished run's rows are deleted. A device (no table) keeps the stated
  20,000 limit. (D) THROTTLING as a polite steady rate: a robots.txt `Crawl-delay` is the rate from the first request
  (one at a time); else after throttling at one-at-a-time a learned gap (1 s doubling to `LIMITS.maxRateMs` 4 s) that
  is kept across steps; a page is written off only when the store answers others at that rate; the step stops as
  `throttled` only when even the slowest rate is refused; every partial import says how long the rest takes at the
  measured rate ("about N pages a minute ... take about N days") and is never called complete early.
- **Probe**: `.github/workflows/catalog-probe.yml` (workflow_dispatch only, `contents: read`, inputs via env) runs
  `scripts/catalog-probe.js` - the shipped `rowsFromStore`, no database - and uploads coverage, sample rows and the
  sitemap tree. Dispatch it for lenskart.com / nykaa.com to confirm the modelled shapes.

## ⭐ A catalogue import reads THIS brand's store, and records where it read (2026-10-10)
Production's only workspace, "DelhiChic" (website delichic.co.in), had one region IN with `store_url`
https://www.nike.in and Nike's hosts in `asset_hosts`. The import took "the IN store URL on the brand's own record",
filed 734 of Nike's products, and recorded `catalog_source.url = https://delichic.co.in` (rowsFromStore returned the
URL ASKED for as `base`). Correcting the store on screen did not help: the server read the SAVED regions, Continue
import resumed nike.in's cursor, and "612 products in this workspace" counted Nike's rows. Gated by
`tests/catalog-store-identity.spec.js` over `tests/fixtures/live-delhichic.js` (executed; mutation-checked).
- **Import** (`catalog-import.js` `ownScope()` / `regionalBase()` / `cursorProblem()`): a region store_url, hreflang
  alternate or asset host is used only when `brand-coherence.sameBrand()` says it is the website's brand (no second
  domain comparison); a store on another site is not read and the coverage says so in a sentence. A record's
  store_url replaces the URL given only when that URL IS the website. No website: as before.
- **Where it read**: `rowsFromStore` returns `base` = the store actually read and `start` = the URL asked for;
  `catalog_source.url` is the base, `catalog_import.url` the start (what Continue resumes), `.base` beside it.
- **A cursor is a place in ONE source**: Continue import (account, device, daily refresh) discards a cursor for
  another URL (the box's URL is sent) or on another brand's site, starts again, and says why in the coverage.
- **Coherence**: `regions[].store_url` on another domain BLOCKS; an asset host BLOCKS when it is the same brand as
  another foreign site on the record (a store, a read page); a CDN under another name with none beside it still warns.
- **Counts**: `productTally()` / `deviceProductTally()` judge each live row as generators do; `products` is the
  brand's OWN count (readiness too), `products_excluded` + `_domains` beside it; the wizard says both, saves before
  every import, and never prefills the import box with a store on another site.
## ⭐ The Mailer Studio is the active brand's, and its first prompt asks for an EMAIL (2026-10-10)
Production, /studio, "Deli Chic" (orange #ffa517, near-black accent, Poppins, a chicken / cold-cuts brand): the
canvas wore tenant zero's red/purple and a serif face, the copy said "LIMITED TIME", the only prompt said "this is a
PHOTOGRAPH, not an email" with "Aesop / Kinfolk / Glossier", "chalk linen" and tenant zero's four hexes, and the
Final Output hero was a generated photo of SNEAKERS. Gated by `tests/studio-brand-mail-prompt.spec.js` (all 11
archetypes x 2 variants measured with computed styles, the canvas's own draw calls recorded, the clipboard read back
for every Open/Copy button) and `tests/image-prompt-subject.spec.js` (the Studio's request body, then the shipped
`api/ai/image.js` with every provider recorded). 18 mutations, each restoring one defect, all caught ("subject after
  the preamble" is masked while the preamble also names the product, so it is caught with both layers restored).
- **Palette/fonts**: `_archSyncBrand()` takes EVERY value from the brand (a typography slot with a family and no stack
  became tenant zero's Montserrat/Georgia); `_studioPal()` hands hex values to the canvas (`drawLayout`) and the
  viewer windows, which cannot read CSS custom properties. Tenant zero's literals only with NO brand at all.
  `_ARCH_*_TEXT` = brand colours AS TEXT (AA-derived); `_ARCH_GOLD_BAND` = the accent through the ground rule (a
  near-black accent is a control colour, never a section). `_archEnforceAA()` re-derives any inline text colour under
  AA against its declared ground (touches only `color:`, never copy, never mso-* rules).
- **Context**: the Studio reads the FULL record (`_activeBrand()`, via `BrandContext.api('get')`) - the shell has no
  industry, claims or legal sender. The "Enhance" brief, the scrub (it REPLACED banned words with "premium daily
  ritual"), the canvas urgency lines ("Ends Sunday"), the pull quote and `collectionUrl()` slugs were another
  brand's; urgency is written only when the brief states it.
- **Prompts**: `buildEmailAssetPrompt()` is the ASSET prompt (opens "DELIVERABLE: Return ONE complete, self-contained
  HTML email (table layout, inline CSS, 600px, images-off safe)", closes "Return only the HTML document. Not an image,
  not a screenshot, not a mockup, not a plan.") and is what every Open ChatGPT/Claude/Gemini button copies;
  `buildHeroPhotoPrompt()` is the ELEMENT prompt ("Hero photo (image) - goes INSIDE the email"), names the selected
  product and its catalogue photo, and is '' with no product. `getMasterSystemPrompt()` is the asset prompt.
- **Images**: the hero is the product's REAL catalogue photo when it has one; nothing is generated without a product.
  `api/ai/image.js` takes `product {title, category, image_url}` + `require_product` (422 marker, no provider call)
  and puts the SUBJECT first: Pollinations keeps 1,500 characters and the brand preamble alone is that long.

## ⭐ Every prompt ends with its OUTPUT REQUIREMENT, and the caller parses by the same spec (2026-10-11)
The operator: *"ENSURE PROMPT QUALITY FOR AI CLEARLY DEFINES THE OUTPUT REQUIREMENT AND FORMAT TOO"*.
`api/_shared/output-contract.js` (UMD; the browser loads the byte-identical root `/output-contract.js`) renders
ONE block from a spec `{id, kind: asset|element|data|reply, format: json|html|text|markdown|sections, returns,
schema|shape, lines, forbid, missing, brand, region}`: the deliverable, how to mark a missing fact
(`[DATA REQUIRED BEFORE LAUNCH: <field>, <brand>, <region>]`), what not to return, then the format and its keys
LAST (the asset-prompt rule: a long prompt closes by pinning the container). The SAME spec parses (`parse`) and
checks (`validate`, never rewrites) the answer; character limits are READ via `asset-contracts.slotLimit()`.
Gated by `tests/prompt-output-contracts.spec.js` (executed: every generator the routers declare driven through the
shipped routers with the scripted llm.js recording every prompt, then driven again with the model ANSWERING each
prompt in its own contract's shape; modules no router reaches called directly; every file that calls a model listed;
the Studio, asset library, Ad Campaigns and Landing Pages copy prompts in Chromium; 9 mutations caught).
- **A JSON request is in JSON response mode exactly when its block says JSON**, and vice versa (the judge checks both).
- **Never test a model answer with `out.ok`**: `callLLM` answers `{ text, provider, model }`. kb.js's ingest and daily
  digest and ingest-guardrail's Phase 2 tested `out.ok`, so every summary failed, every digest was empty and the
  guardrail kept every item as "LLM unavailable"; tests passed because stubs answered `{ ok: true }`. The harness's
  contract answers carry no `ok` now. kb-files parsed the answer OBJECT (every summary empty); lifecycle-mailer-build's
  `writeCopy` read an undeclared `entry` (every call threw before the model).
- **Prompt vs parser mismatches fixed**: suggested_prompts asked for a top-level JSON ARRAY in JSON-object mode;
  create_brief's system asked for "clear sections", its user message for "no section headers"; autofill briefed Meta
  primary text 60-180 and TikTok captions 140 (contracts: 125, 100); the master mailer prompt and the Studio email
  prompt asked for subject lines "before the HTML" AND "only the HTML" (sections now / inside the HTML); the master
  prompt told the model to "assume the most on-brand detail" (now the marker); generate.js returned an lp-* autofill's
  JSON as "[object Object]" once parsed (found by the contract pass).
- Element prompts to an IMAGE model (`buildElementPrompt`, the Studio hero prompt) end with a one-line `OUTPUT:` -
  a multi-line block is text an image model may paint. Exempt by name in the gate: the pipeline images stage, tts,
  video-generate.

## ⭐ Another brand's catalogue never reaches generation (2026-10-10)
Production, /brain, the brand "Mamaearth" (IN): Smart Brain's mailers said "Uncompromising Chicken Black Pepper
Salami", "100% premium chicken, no pork" - Deli Chic's products. The live record (`tests/fixtures/live-mixed-brand.js`)
carries a catalogue imported from delichic.co.in; `brand-coherence.js` called it a BLOCKING conflict, but only at
activation, and every planner and writer read the workspace's rows as this brand's products. Gated by
`tests/catalog-identity-generation.spec.js` (executed: the shipped calendar router over the fake project with the
scripted model recording every prompt, the browser in Chromium; 25 mutations, each restoring one leak, all caught).
- **One rule, the coherence rule's own verdict**: `catalogIdentity(record)` / `catalogRowForeign(row, verdict)` live
  INSIDE the BRAND-COHERENCE block (byte-identical in `brand-context.js`). A `catalog_source` conflict that blocks and
  is not in `brand_data.coherence.accepted` excludes the catalogue; `allowed` = the website's domain, the catalogue's
  when not excluded, and any KEPT catalogue domain; a row is judged by `source_url`/`product_url`, a row with no page
  follows its catalogue. Never write a second domain comparison.
- **Enforced at**: `brand-catalog-server` `resolve()` (rows judged; no brand on the call reads the workspace record)
  and `productsFor()` (a full record's verdict wins over a thinner pinned scope); `smart-brain-plan`
  `_resolveBrandOfferings` (offerings read off the catalogue or on another site dropped), `buildCampaign`
  (`scrubForeignProducts`: hero -> `[DATA REQUIRED BEFORE LAUNCH: product catalogue, <brand>, <market>]`, CTA/why/
  analysis rebuilt, `catalog_excluded` + `data_gaps`), the strategy plan note (names the domain), preview (a stale
  slot is rebuilt with the marker and nothing saved is replayed or stored), approve (`409 catalogue_excluded`), Daily
  Sync (writable stale slots ARCHIVED with change_log `catalogue_excluded`; approved ones are the reviewer's, hidden
  by getPlan's existing own-offerings filter); `brain-agent.deviceChat`; `brand-runtime.carriedBrand` carries the kept
  ids; shells carry `catalog_identity` (server `shellPayload`, device `shellPayloadFor`); browser
  `BrandContext.catalogForGeneration` (brand-catalog.js, agent.html, telesuite.html use it), BrandCatalog's account
  path, `carry()` sends `catalog_source` + kept ids from the FULL device record (the shell had neither), smart-brain
  console's kept plan (`foreignSlot`).
- **"Clear that" on a catalogue conflict removes the products** on a device brand (`BrandContext.device.clearCatalog`);
  an account brand's rows stay in the table but are never used (each is judged by its own page); a re-import replaces them.
- Known limits: agent.html / telesuite.html swaps are one-token and not driven by the gate (phone sign-in is gone); a
  Shopify row whose product_url is on `*.myshopify.com` under a custom-domain website reads as another site (the same
  answer the coherence rule gives its catalog_source).

## ⭐ Sign-in is GOOGLE ONLY, and the mobile number + PIN sign-in is switched OFF (2026-10-10) — read `docs/google-signin.md`
The owner's words: *"No signin with mobile number - only Google signin pls"*. This SUPERSEDES the PIN-only
section below (2026-10-09) and every mobile-number section after it (2026-09-28 … 2026-10-03), which are
kept as the record. Gated by `tests/google-only-signin.spec.js` (executed: the shipped handlers in Node with
`global.fetch` throwing on anything unrouted; all 55 pages that load `auth.js` in Chromium, three states).
- **The browser**: the rail chip and the brand gate's button read **Sign in with Google** and call one
  function, `beginGoogleSignIn()` - restored from `6192ec5`/`df425b1`/`282bfe7` with everything it had: it
  waits for the boot to decide, refuses `unconfigured`/`unreachable`/`sdk` with the standing bar's own
  sentence naming the host (**no press ever navigates to a host that is down**), reads
  `/auth/v1/settings` and refuses `external.google === false` (`provider-off`) with the dashboard steps,
  then `signInWithOAuth({provider:'google', options:{redirectTo: <origin>/, queryParams:{prompt:
  'select_account'}}})` with `lc-return-to` restoring the page after the Site-URL bounce. The client
  persists the session (PKCE); `apiToken()` is the Google JWT, sent only as `Authorization` on
  same-origin `/api/`. There is no panel, no phone or PIN input, no `LifecycleAuth.mobile`.
- **A phone session left in a browser is ENDED on boot** (`endLegacyPhoneSession()`): the session and the
  device-account map are removed, a server/Supabase phone session is revoked (`op=signout`, best effort),
  and one accent-rule sentence says so (bar + rail note, `data-kind="phone-ended"`). Its token is sent on
  nothing else. **Its device brands are never deleted**: `lifecycle.brand.device.workspaces.<phone id>`
  stays put AND is copied (with its `.catalog.`/`.pack.` side keys) into the unscoped key the signed-out
  wizard reads - that namespace was localStorage behind a 4-digit PIN whose hash sat beside it, so the copy
  exposes nothing a person at the keyboard could not already read. Signed in with Google, the per-account
  namespace is the Supabase user id, and onboarding OFFERS the account's AND the unscoped rows for sync
  (`BrandContext.device.syncable()`), never uploading unasked.
- **The server**: `?action=auth&op=enter` answers **410 `pin_signin_removed`** for every method before any
  database, rate limit or GoTrue call; `op=status` is `{mode:'google', pin_signin:false}`; `op=me` 401;
  `op=signout(_all)` revokes what it can and answers 200. `verifyCaller()` refuses a token of the PIN shape
  (a LIVE Neon session, the 2026-09-30 `mode:'device'` principal, a forgery) **exactly like no token**,
  before any lookup, and refuses a Supabase PHONE account's JWT and any OAuth provider but Google; a Google
  account is admitted. `verifyToken()` never admits anything. So nothing downstream ever sees
  `provider:'mobile-pin'` or `mode:'device'`: those branches (credits' phone rules, TeleSuite's device
  store, brand-runtime's carried brand) are unreachable and left in place; `CREDITS_COMP_PHONES` is moot and
  harmless; the three operator emails stay comp through their Google sign-in. `sessionCheckable()` (the open
  extract path) now asks only whether the Supabase project answers.
- **`supabase/config.toml`**: `[auth.external.google]` back, the redirect allowlist back, phone provider OFF
  (`[auth.sms] enable_signup = false`), email sign-up off, and `[auth] enable_signup = TRUE` - that switch
  governs every provider, and with it off GoTrue refuses to create the user a FIRST Google sign-in brings.
- **Signed out stays fully usable**, unchanged: production points at a PAUSED project, so until it answers
  the app is the `unreachable` signed-out state - every page opens, brands save to the device, the bar names
  the host, the chip says why and does not navigate. What production needs is in `docs/google-signin.md`
  (project reachable, Google provider on with a Web OAuth client, Site URL + `/**` allowlist).
- **Retired whole, the reason in each header**: `pin-only-signin`, `mobile-pin-signin`,
  `supabase-phone-accounts`. **Retired in part** (the phone/device cases; the rest kept): `phone-signin-features`,
  `phone-signin-everywhere`, `agents-executed`, `agents-review`, `agents-pages`, `catalog-provenance`,
  `brand-guide-upload`, `rendered-read-wizard`. **Re-pointed at Google**: `signed-out-actions` (its third
  state is a Google session against the shipped routers), `read-site-after-signin` (the wizard's decision
  equals the server's answer, incl. a leftover phone session = signed out), `standalone-no-database` (a
  device token is refused, no model reached), `onboarding-without-backend`, `signin-config`,
  `nav-rail-everywhere`, `no-native-dialogs`, `brand-gate-signin`, `signed-out-usable`. Mutation-verified:
  a PIN panel restored (on press, or on every page), `op=enter` re-accepted, and a PIN-shaped token
  re-admitted as a principal each fail `google-only-signin`.

## ⭐ The Supabase GitHub integration's migration check, and why four files were renamed (2026-10-10)
"Supabase Preview" (the Supabase GitHub integration on project `dypkppctdbmsiqclnhzx`, working directory
`.`, production branch `main`) failed on every push to main with *"Remote migration versions not found in
local migrations directory."* The files and the live history agreed version for version and name for
name, and CLI 2.119 found nothing wrong. **The integration runs an OLDER CLI** (reproduced with 2.10.0
against a PGlite copy of the live history): it orders local files by NAME, where `_` sorts after every
digit, and the remote history by VERSION, so a date-only file beside a 14-digit file of the SAME DAY lands
at a different position on each side. It named exactly `20260609`, `20260610`, `20260703`, `20260719`.
Those four files are `…000000_` now, and the live `supabase_migrations.schema_migrations` rows were updated
to the same versions (history only, no schema change). Both CLIs then agree: two migrations pending,
`20261009230000` and `20261010002000`. Gated by `tests/migration-versions.spec.js` ("no date-only migration
shares its date with another migration", mutation-checked). Self-hosted ledgers key by file name, so a
self-hosted database that applied the old names would see the four renamed files as new.

## ⭐ Brand X's output carries brand X's context, and nobody else's (2026-10-10)
The operator, non-negotiable: *"Ensure respective brand and content context match always"*. Gated by
`tests/brand-content-invariant.spec.js` (executed) over `tests/lib/brand-invariant-fixtures.js`: three
synthetic brands with unmistakable tokens (Quillforth Gazette, IN news, INR; Brambleweld Larder, UK food,
GBP; Ozzlewick, a name and nothing else), tenant zero's tokens DERIVED from its record and built catalogue.
- **One gate, every generator, through the shipped routers**: brain.js, calendar.js, generate.js (every
  mode), the five pipeline stages, public-config, competitor, kb - in a DEVICE world (carried brand) and an
  ACCOUNT world (fake-supabase workspace + its own `brand_catalog_products`), the asset generators also with
  every model DOWN (template paths). The scripted `llm.js` records every PROMPT, so a prompt is judged like
  an output: no other brand's token, the brand's own name/palette/type/claims/legal sender where it has
  them, a DATA REQUIRED marker where it has none, the HOME market never 'US'. Also: a signed-in account with
  NO workspace, the `/lp/:id` page an approval serves, and every app page in Chromium with the brand active.
  Every generator the routers DECLARE (MODEL_FEATURE, `_CAL_FEATURE`, GENERATES, MODE_FEATURE, the pipeline
  directory) is in the table or in `EXEMPT` with a reason, so a new one without coverage fails.
- **What it found, all fixed at the source**: generate.js's eight system prompts were written AS tenant
  zero (name, hexes, fonts, banned list, a tea brand's sensory scenes, invented examples to copy) and a
  custom brand only got a block prepended - rewritten from `brand-runtime.promptFacts()`; the buyer agent,
  team copilot, analyst, console, agentic strategist/reviewer/ideation, V1 calendar strategist, quality loop,
  feature/platform agents and KicksGPT's domain + voice lines all named tenant zero; `getBrandKit()` was
  tenant zero's kit for every caller and `scrubBannedPhrases` swapped its vocabulary into others' copy;
  copy-framework beats glossed for sneakers went into every brief (`briefBeats()`); `?action=smart-brain-
  generate-slot` built the raw request entry as tenant zero and preview/approve trusted an inline entry's
  `brand`/`workspace_id` (service-role catalogue read of ANY workspace) - `scopeInlineEntry()`; the trigger
  mailer's variants carried no brand (tenant zero's name, store, palette, legal sender) and printed '$' for
  every market but UK; the lifecycle programme (tenant zero's lanes, table and store) was planned/listed/
  built for every brand - refused with a marker now, as are the legacy slot engine (`brain-generate`) and a
  lifecycle `entry_id` on mailer-assets; social's placeholder SVG, the motion ad, `design-system.resolve`,
  `brandPal`, review-recovery and the template mailer/LP all fell back to tenant zero's hexes or families
  (`NEUTRAL_PALETTE`/`NEUTRAL_FONTS`, `fontStacks()`, `paletteOf()`); `carriedBrand()` dropped
  `legal_entity`; the brand block had no legal sender; `resolve()` answered TENANT ZERO for a signed-in
  person with no workspace / an unreadable row (unresolved placeholder now); `scopedBrand()` read the
  unresolved placeholder and a carried record as "no brand" (`namesBrand()`); agentic runs planned US+UK for
  an India-only brand; logo/domain/platform-agents/revenue-os ignored a device brand; an inline entry with
  no market was built for "all" (home market now); the playbook hub showed tenant zero's growth narrative.
- **Two harness defects hid half of it**: `router-harness` re-parsed `req.body` on every read (@vercel/node
  memoises), so generate.js's `req.body.__brand` vanished and every generate.js prompt in every test was
  tenant zero's; and a probe whose crash printed nothing read as "clean" - assert the run happened.
- **Mutations: 34, each restoring one leak; 30 caught.** Three of the 30 slipped through the first round
  because the gate was too kind: an inline slot carried NO brand, so building the raw entry still wore the
  request's brand (the slot now carries tenant zero's own record, as a stale tab or a hostile caller could);
  nothing read the brand block's legal-sender line (the pipeline's copy stage must brief it); a placeholder
  with no brand fell to the scoped one (both layers mutated together now). The four still uncaught are second
  layers no route reaches today, said here so nobody takes them as proven: `services.entryBrand()` (every
  route stamps the entry's brand first), `design-system.resolve()` head/body (read only beside a measured
  design system), `brandPal()`'s primary and accent (painted only beside approved reviews) and the feature
  agent's analyst/critic (tenant zero only). After #177 a brand with no market is REFUSED an agentic run or a
  V1 plan with the marker; the gate allows that refusal for that brand alone.
- **Left as found, on purpose**: `tokens()`'s no-palette fallback (#6A33D8, a Montserrat head) is
  CONTRACT.md's recorded decision, shared with the browser port and the theme baselines (redacted in the gate,
  named); `daily-calendar` 500s on main (`smart-brain-plan.horizonCoverage` never existed here); the
  `X-KNICKGASM-LP` header / download name; `scenario-model.sanitizeBrand`'s tenant-zero substitutions.

## ⭐ A brand's knowledge documents are its own, at their own address (2026-10-10)
Production, a phone sign-in with "Deli Chic" active: /knowledge-base's Brand Knowledge Base cards linked
tenant zero's `knowledge/brand/0N-*.md`, and auth.js wrote each into an about:blank window in tenant zero's
fonts and hexes ("KNICKGASM - Brand Foundation", a Mumbai sneaker studio), while the shell's rename put
"Deli Chic" on the box above it. Gated by `tests/brand-docs-per-brand.spec.js` (executed, mutation-verified).
- **One viewer, real routes**: `/kb/brand` and `/kb/brand/<foundation|catalog|cohorts|offers|creative|market>`
  (vercel.json rewrites onto `brand-doc.html`; `/doc?md=/docs/<file>.md` for a platform doc, `/doc?local=<key>`
  for markdown a page generated). "Save as PDF" is `window.print()` on that address, with print CSS.
- **Built from the ACTIVE brand's record** by `brand-knowledge.js` (UMD; `build()` runs in Node too): full
  record via `BrandContext.api('get')` (device or account), its catalogue, its context pack (DESIGN.md + the
  site's own declared descriptions), else `[DATA REQUIRED BEFORE LAUNCH: <field>, <brand>]`. Tenant zero
  alone keeps its shipped markdown. The platform's rules are READ, not re-typed: public
  `?action=brand&op=platform-rules` (`api/_shared/brand-knowledge-rules.js`) walks `rfm-core.segmentFor()`,
  `services.objectiveFor()` (now exported), `calendar-guardrails.offerFor()` and `asset-contracts.list()`.
- **No URL-less window anywhere**: auth.js no longer writes documents; it retargets a `.md` link's href
  (knowledge/brand file -> its route, /docs file -> the viewer) and `__mdToPdf` opens `/doc?local=`.
- **Tokens only**: the viewer and the box carry no hex (system colours before a brand paints); the document
  body is `data-no-brand-swap` and `data-no-motion` (a scroll-reveal heading printed blank). Research's
  `.rtab.on`/Tailwind colours were tenant zero's literals for every brand; they are `--brand-*` now. /research holds its built (tenant-zero) block invisible until the
  active brand's block replaces it (it flashed tenant zero's study and competitors before).
- **Tenant zero is the server's answer** (`BrandContext.isTenantZero`: `owns_shipped`), never a slug: a device
  brand made from the KNICKGASM template gets built documents, not the shipped files. The same rule gates
  `growth-book/brands/*` (tenant zero's competitor studies, held invisible until decided; another brand sees
  its own record's competitor set or `[DATA REQUIRED BEFORE LAUNCH: competitor set, <brand>]`) and the
  written feature audit (`/doc?md=/docs/feature-audit-2026-07-12.md` refuses for any other brand).
- Left as found (another page's audit): knowledge-base.html's Meta/Google/TikTok tabs deep-link tenant zero's
  ad libraries (`KNICKGASM_DOMAINS`); `tokensFor()` defaults `--brand-font-head` to Montserrat for a brand
  with no heading face (the viewer avoids it).
## ⭐ A catalogue import reads the WHOLE store, says what it did not get, and resumes (2026-10-10)
The operator: *"catalog fetching? How to fix that for each brand and ensure everything fetched"*.
`api/_shared/catalog-import.js` (routes, rows, coverage, cursor, merge, daily refresh) behind
`brand-workspace-core.rowsFromStore()` / `readCatalogSource()` / `importCatalog()` / `deviceCatalogImport()`, migration
`20261010002000_catalog_import_merge.sql` (`brand_catalog_merge()`), gated by `tests/catalog-import-complete.spec.js`
(17, executed: real stores on 127.0.0.1 in `tests/lib/catalog-fixture-stores.js`, reached through the shipped paths; 22
  mutations, each restoring one defect, fail it; the
SQL run on PGlite). Still 12/12 functions, still two crons.
- **Measured first, through the shipped paths** (before -> after): Shopify 2,600 products 2,499 -> 2,600 (a `page <= 10`
  cap), variants 0 -> 7,800, images 2,600 -> 7,800, currency none -> USD, device kept 2,000 -> 2,600, the generators saw
  **500** -> 2,600 (`brand-catalog-server MAX_ROWS = 500`, one read ordered by title, and PostgREST's `max_rows` 1,000
  behind it); Shopify with the feed off, 60 in its sitemap: 1 -> 60; WooCommerce, 300 in gzipped child sitemaps: 2 -> 300;
  a UK store under `/en-gb/`: 40 rows filed under UK **at US prices** -> GBP from the UK store; robots.txt disallowing 5 of
  40: 2 read and **a disallowed page fetched** -> 35 read, none fetched; a slow store of 150: 1 -> 150 across resumable
  steps; a store answering 429 + Retry-After: 0 ("no usable product rows") -> 600.
- **The root of most of it: the default page fetcher refused anything that was not text/html**, and robots.txt and
  sitemaps went through it whenever no fetcher was injected - i.e. in production. Every robots.txt read as absent (the
  crawler whose user agent says it respects robots.txt fetched disallowed pages) and every XML sitemap read as absent.
  Every test injected its own fetcher, which is why none saw it. `site-crawl.defaultAssetFetch` reads them now (gzip
  included), and robots is RFC 9309 everywhere (`parseRobots`/`robotsAllows`: groups, Allow, `*`, `$`, longest match;
  `Disallow: /` honoured; a robots.txt that answers 5xx or not at all is "disallow everything" and nothing is read).
- **Routes, chosen on purpose.** Shopify's `/products.json` (the one feed this repo already called) at limit=250 until an
  EMPTY page (a short page is not the end: Shopify pages by position and drops products off the online store), skipped
  when the store declares another platform. Otherwise the site's own sitemaps (robots `Sitemap:` else `/sitemap.xml`,
  index -> children, `.xml.gz`), then each product page's JSON-LD `Product` / `ProductGroup.hasVariant` / `Offer` /
  `AggregateOffer` (or OpenGraph product tags). Crawl only when there is no sitemap. No new platform endpoint: WooCommerce's
  Store API, BigCommerce's storefront GraphQL and the rest are not called.
- **Each market from its own store**: `regions[].store_url` for that market, else the start page's own `hreflang`
  alternate, else the URL given - and the coverage says which. Currency is the store's declared `Shopify.currency.active`
  on that market's page or the JSON-LD `priceCurrency`; the feed carries none, and none is ever assumed.
- **Coverage in sentences, on every import**: "Found X of the Y products the site declares in <its product sitemaps>",
  the source per product (feed / sitemap JSON-LD / crawl), what was skipped and why (robots with examples, off-scope, no
  product declared, no title, unreachable, duplicates, the stated 20,000-per-market cap), what the store did not state
  (`[DATA REQUIRED BEFORE LAUNCH: price|product image|currency, <product>, <REGION>]`, never a number), the Retry-After
  waits, and `PARTIAL: ... at feed page N / URL n of N. Continue import resumes exactly there`.
- **Resumable on the existing row, never a new function.** One call reads until its budget (55 s interactive) and returns
  a cursor; the account path keeps it in `brand_workspaces.catalog_import` (not in the columns every brand read selects),
  a phone sign-in's device keeps it beside its catalogue. Continue import (`op=catalog-import {continue:true}`) resumes,
  and the EXISTING daily cron (`/api/brain?action=cron` step `catalog_refresh`) continues a partial import first, then
  re-reads the store read longest ago (> 20 h) - service role, workspace named on every write; a CSV/JSON catalogue is
  never touched. A 429/503 waits what Retry-After asks; one longer than the step stops it with the cursor.
- **Upsert, never a duplicate, never a silent delete.** `brand_catalog_merge()` matches (workspace, region, handle, sku)
  with NULL equal to NULL (the table's unique key let a sku-less row be inserted twice) under an advisory lock, stamps the
  run, and only when a run has read its WHOLE source marks the rows of the same source family it did not see
  `stale_at` (kept; a returning product comes back to life; a CSV row is never staled by a store run). State and
  `catalog_source` are written in the same transaction - the row's update policy is OWNER-only, so an editor's import
  used to record nothing about its source (a 204 with zero rows). The device merge (`BrandContext.device.mergeCatalog`) is
  its twin; a Chromium test diffs the two. New columns: `image_urls`, `variants`, `source_url`, `last_seen_run`,
  `last_seen_at`, `stale_at`, `updated_at`. A database without the migration falls back to the old atomic replace for a
  one-call import and says so; a partial one is refused with that sentence.
- **The rows reach the generators**: `brand-catalog-server.workspaceRows` pages to an empty page (live rows only, every
  image in `imgs`), `MAX_ROWS` 20,000; `productCount` / `catalog-status` page too (a single read said 1,000 for every
  larger catalogue). Provenance rules there were not changed (another branch owns them).
- **What the operator sees**: the onboarding catalogue step and `/connections` render the coverage sentences in the
  accent rule (an ordinary state, not a failure frame) and a **Continue import** button while partial; `op=catalog-status`.
- Known limits, said: one row per product (variants inside it); JSON-LD `category` only as a string; a sitemap that
  does not name its product children is read whole and the coverage says it declares no product total; a device keeps at
  most 10,000 rows (a browser holds a bounded amount); the context pack's catalogue stage takes ONE step and leaves the
  rest to Continue import / the daily refresh.

## ⭐ A brand record describes ONE brand (2026-10-10)
The operator: *"check each current brand context information - all messed up and mixed up"*. The only brand in
the live project was **named Mamaearth, slugged food-for-thought, website https://www.nike.in**, with its social
profiles, imagery, app icon and legal entity read from mamaearth.in and its catalogue imported from delichic.co.in
(`tests/fixtures/live-mixed-brand.js`, rebuilt from read-only SELECTs; nothing was written to the project). Every
field had a source; nothing compared them. `api/_shared/brand-coherence.js` `brandCoherence(record)`, ported byte
for byte into `brand-context.js` (`BrandContext.coherence`), gated by `tests/brand-record-coherence.spec.js` (37,
executed: the rule, text + output parity in Chromium, the shipped `handle()` over `tests/lib/fake-supabase.js`
with `brand_workspace_save` modelled from its migration, the wizard on the device AND account paths; 24 mutations).
- **The rule.** The IDENTITY SOURCE is the website's registrable domain (the preset harvester's ownership rule:
  same domain, same label under another suffix - nike.in/nike.com - or a corporate sibling; one suffix list, asserted
  equal). A value is attributed by the page it was read from (`field_origins[f].url`, `brand_extraction.applied[f]
  .source_url` when it still says the current value, `social[].source_url`, `imagery[].page`, `brand_assets[].found_on`,
  `catalog_source.url`); a value only HOSTED somewhere (CDN, social platform) is judged by its page. Another domain:
  IDENTITY fields (name, tagline, logo, icon, social, legal entity, imagery, assets, claims, catalogue, a brand book
  that names another site, a template's website/logo under another name) BLOCK activation; design values, home
  market, asset hosts, a typed name that matches nothing in the domain and a slug made from an earlier name WARN.
  No website + two sources = every sourced value is a conflict; no website is chosen. A typed value is the
  person's (a read record beside it is history); a site value accepted with "Use your site's" is STILL that site's.
- **Where it runs.** Save (never refused; the response carries `coherence`), the brand list (`coherence` badge on
  every row, server `shellPayload` and device `shellPayloadFor`, so device brands are checked on load), the wizard
  (step 1 in `#cohSlot` when anything disagrees, always on review) and activation: `activateChecked()` / the device
  `activate` answer `409 coherence_blocked` naming each field unless `coherence_override.reason` is given, then
  record `{at, by, reason, conflicts}` in `brand_data.coherence.overrides`. The first workspace a save auto-activates
  is not checked (the person has seen nothing yet). Repairs: Keep this (recorded in `brand_data.coherence.accepted`),
  Clear that (only that source's items; palette/type return to the wizard's own placeholder, origin `default`),
  "This brand is <domain>", "Clear everything from <domain>", "Use <slug>". Nothing is resolved for the person.
- **Every path that mixed a record, found by driving the wizard, and its fix:**
  (1) **Read my site on another domain** kept the typed website and let the read replace every machine-owned field
  (the live record: nike.in website + mamaearth.in read) - now the read waits: "make <domain> the website, then read
  it", "start a new brand from it" or cancel, and the old domain's values are listed; `brand_extraction.source` now
  names the latest read, not the first. (2) **"Onboard another brand"** copied the record on screen and cleared four
  fields - the new brand inherited social, imagery, legal entity, regions, read record and catalogue source; it is a
  blank record now (`blankBrand()`/`startNewBrand()`). (3) **A gallery preset on an existing brand** kept the id and
  overwrote name, website, logo, regions, assets AND slug - on an existing brand a preset is design only; on a new one
  the record says which template (`brand_data.template`). (4) **The preset's slug** rode into every brand built from
  it (the KNICKGASM preset's included) - a slug follows the NAME on create and is never taken from a body, server
  (`slugFor`) and device alike; an update keeps it unless asked for the slug the current name makes. This also
  closes **device rows synced into an account** (sync sends the row's slug). (5) **A brand book of another brand**
  filled untyped name/website/legal entity - Apply asks first when the book names a website on another domain (a name alone that differs is applied and WARNS - a typed variant is not a mix), and records
  `brand_document.describes`. (6) **A name typed after a read** stays the person's and a re-read keeps it; it WARNS
  when it matches nothing in the website. (7) **"user" from an earlier read**: accepting a site value marks it
  `user`, and the rule still attributes it to that site. (8) **Two tabs** editing two brands: executed, NOT a mixing
  path (each save is id-scoped; the stale-tab case was #143's). Also: the wizard's boot never loaded
  `catalog_source`/`asset_hosts`, so it could not see where a catalogue came from.
- **The shipped brands, audited** (41 presets, tenant zero, 40 observations; the audit is the spec's last block):
  no preset holds another brand's name, claims, voice, legal entity, store, offering, social or region; every
  observation was read from the preset's own site. Found and fixed at source: tenant zero's **Shopify URL scheme**
  (`/products/{handle}`, `/collections/{slug}`) on Apple, The Economic Times, The Times of India and TOI Health &
  Fitness (`build-brand-presets.js` region() states it only with `shopify:true`; `normalizeRegions` no longer
  invents it for every brand, server and device; nothing reads a pattern). Kept, explained in the spec: Apple's
  `cdn-apple.com` asset host, "TOI" in TOI Health & Fitness. Brand CDNs under another name (muscache, etimg,
  flixcart, toiimg...) are judged by the page their logo was found on.
- Left as found, scope of other branches: generated OUTPUT carrying only the active brand
  (`claude/brand-context-invariant`) and catalogue import (`claude/catalog-fetch-complete`); clearing a catalogue
  source does not delete imported products (re-import replaces them).

## [SUPERSEDED 2026-10-10: Google is the only sign-in, see the top section] Sign-in is a mobile number and a 4-digit PIN ONLY (2026-10-09) — read `docs/mobile-pin-signin.md`
The owner's words: *"only keep PIN option, that too only 4-digit - this is for all projects"*. The Google
sign-in restored on 2026-10-05 (#161, #163, #165) is REMOVED from `auth.js` (no `signInWithOAuth`, no
OAuth callback handling, the Supabase client is anonymous again), `brand-context.js`, `supabase/config.toml`
(no `[auth.external.*]`, email sign-up off), `.env.example` and `selfhost/`. A leftover `sb-*-auth-token`
is deleted on boot. Server: `requireUser()`, `data-analysis-core.authorize()` and the broker's `op=me`
refuse a GoTrue user whose provider is OAuth (`mobile-auth-supabase.oauthProvider()`, read from the
verified record only). Each PIN try is CLAIMED before it is checked in all three stores (Neon one
`update ... returning`, Supabase `mobile_pin_attempt`, the device store) and no answer names the
account holder before the PIN is right. Gated by `tests/pin-only-signin.spec.js` (each guard
mutation-verified). Never re-add an OAuth or email/password sign-in here.

## ⭐ Every app page uses a phone's screen, at every size and both orientations (2026-10-10)
The operator: *"Fix device space usage issues per all dimensions for mobiles"*. Measured first, in Chromium
with device emulation (isMobile, touch, DPR 2), over every app page that loads auth.js (54) at 320x568,
360x740, 375x667, 390x844, 412x915, 430x932, landscape 667x375 / 844x390, tablets 768x1024 / 820x1180 /
1024x768, signed out against a paused backend and as a phone sign-in with The Times of India preset.
Gated by `tests/mobile-space-every-page.spec.js` over `tests/lib/mobile-space-harness.js` (executed; one
test per page, parallel; plus the onboarding wizard's six steps, the Smart Brain plan with a row expanded,
the Studio's brief and products steps, and the rail drawer + ? panel opened at every phone size).
- **What is measured, all from layout and the loaded CSSOM**: page overflow; a box past the viewport edge no
  ancestor scrolls; text that SPILLS out of a box that fits (a long host name in a failure line made
  /all-in-one 381px wide at 320 - the box's rect looked fine, only scrollWidth showed it); text clipped with
  no ellipsis; chrome (fixed bars + stuck sticky headers) as a share of the HEIGHT - phone <= 30%,
  landscape <= 40%, tablet <= 20%; a rule that applies and sets >= 60vh with no svh/dvh partner; inputs under
  16px (iOS zooms the page); sticky content under the phone bar; safe-area insets on viewport-fit=cover pages
  (emulated with CDP `Emulation.setSafeAreaInsetsOverride` - Chromium applies it with or without cover, so
  only those pages get it); the drawer / dialog inside the viewport and scrolling inside itself. All ZERO.
  Tap targets under 44x44, text under 12px and a gutter wider than 24/40/48px are RATCHETED per page
  (`tests/mobile-space-baseline/`, counted once per distinct element, slack max(2, 5%) each way because CI's
  fonts wrap differently): they may not rise, and a page that improves must lower its file. Each page also
  asserts it measured a real number of elements, text runs, targets and CSS rules.
- **Shared layers, layout and sizing only (no colour, no family)**: `theme.css` "Mobile space layer" -
  on `pointer: coarse` every button/select/summary/role control is min-height 44 (!important: pages set
  SMALLER min-heights on control classes) and min-width 44 (NOT !important: the Studio's
  `.btn-row .btn{min-width:110px}` was squeezed until its labels were cut - the gate's text-clipped check
  found it), links dressed as buttons/pills/chips and checkbox labels too, inputs `max(16px,1em)`; up to
  1024px a table's direct parent scrolls it and every ancestor of a table may shrink below it
  (`:has(table){min-width:0}` - one table inside `repeat(4,1fr)` made Smart Brain 1730px wide at 320),
  pre/img/video/iframe/canvas capped at 100%, prose and code wrap anywhere (`break-word` in cells, where
  `anywhere` would crush the column); `body{min-height:100svh}`. `auth.js`: the signed-out notice was 334px
  of a 568px screen and sticky - it is now clamped to two lines with More/Less up to 1024px (and on any
  screen under 520px tall), not sticky there, and its layout lives in one stylesheet (an inline
  declaration outranks every media query); the burger 44x44, the phone wordmark a 44px link with 12px
  type; the rail `height: 100vh; height: 100dvh`; the ? chip draws its 20px circle inside a 44px target on
  touch; the ? panel `max-height` in dvh. `credits.js`: the pill rides inside the phone bar instead of
  hanging 4px below it. `analysis-registry.js`: crumbs are 44px targets on touch.
- **Per page, where the defect was the page's**: grids with `1fr` / `minmax(320px,1fr)` tracks that a wide
  child held open (`minmax(0,1fr)`, `minmax(min(320px,100%),1fr)`), tab rows and KPI rows that did not wrap
  or scroll, chat composers (agent, kicksgpt, team) compacted and the toggles put beside the input on a
  short screen, a sticky toolbar under the phone bar, `66vh`/`100vh` stages with an svh/dvh line after
  them (the CSSOM keeps the last valid declaration, so the vh line stays only as the fallback), the
  Studio's Agentic pill moved off the phone bar where it sat on top of the credit pill.
- **Found by running it**: Chromium now reports `display:-webkit-box` + line-clamp as `flow-root`, and a
  clamped box's scrollWidth can exceed its width by a few px: a clamp is not a clip. Ratchet counts per
  ELEMENT drifted 10% between two runs on the same tree (rows that arrive while the page is measured);
  counting each distinct selector once per page made them stable. Two Playwright processes in one worktree
  share `test-results/` and each wipes the other's traces (ENOENT on close) - run one at a time.

## ⭐ The design system: one surface contract, read before styling any page (2026-10-05) — read `design/lifecycle-os/CONTRACT.md`
The operator, on `/studio` with a red-primary brand (red bands, black panels, near-black cards in dark grey
text): *"create a design schema for lifecycle os"*. `design/lifecycle-os/` holds it: `CONTRACT.md` (surface →
token → derivation), `tokens.json`, `DESIGN.md` (google design.md alpha, linted by `npm run check:designmd`),
`BRAND-SCHEMA.md`; assets under `assets/lifecycle-os/` (logo set rendered from the mark, 62-icon stroke sprite
replacing UI emoji, 6 token-drawn illustrations); every kit component live at `/design-system`. Gated by
`tests/design-system.spec.js` (executed: the sheet rendered under six palettes, every text run measured
against the PIXELS behind it; a seeded sweep of 4,000 random valid palettes through `tokens()`; 12 of 14
mutations caught, the two missed recorded in the PR).
- **A page picks a ROLE, never a colour.** Grounds `--vh-bg/--vh-panel/--vh-panel-2`, a brand section only
  via `.vh-band` (`sectionGround()`: a near-black primary falls to the surface), brand colour as text only via
  a `*-text` token, text on a fill via its `on-*` token. No colour literal in a component rule.
- **NEW derived tokens** (server `contractTokens()` + device `contractTokensFor()`, parity-tested):
  `--brand-surface-sunken` (was a cool-grey `#f5f5f5` on every brand's surface), `--brand-band`/
  `-on-band`/`-band-accent`, `--brand-{ok,warn,err}-text`, `--brand-focus`. `--vh-accent` is defined at last
  (29 call sites read it undefined; the signed-out notice fell back to tenant zero's purple for every brand).
- **Found by the sweep, not by reading**: text tokens were tuned against the surface the RAW primary read
  worse on, so a near-white primary on a tinted page left its text at 4.28:1 on the page itself
  (`readableOnSurfaces()` holds both surfaces); and `textOn()` walked one way, returning a failing white on a
  mid-tone band (947 of 4,000 palettes; it walks both ways now, 4.5 floor where 4.9 is unreachable).
- **The rail's own styles are on tokens**: it painted the active row in tenant zero's red for every brand and
  the phone bar near-black under near-black text. Inline components take `--vh-lift-1`: a lift-2 shadow on
  the text below it measured 4.4:1. Light-only by design; no dark theme.
- The Design System artifact is generated from these files: `node scripts/build-design-system.js --artifact <dir>`.

## ⭐ CI runs on main after every auto-merge, and a red main opens ONE issue (2026-10-05)
`auto-merge.yml` merges with GITHUB_TOKEN, and a push made with GITHUB_TOKEN starts NO workflow run, so CI
never ran on main for an auto-merge: 13bf5f4 (#141), 7ac473b (#144) and dba59c8 (#143) had zero check runs,
and #142's conflict resolution broke main and production unseen until #154. Each PR's CI ran on its merge
ref, built against main as it was when THAT run started; several PRs landing within minutes put a
combination on main that no run had seen. Gated by `tests/workflows-guarantees.spec.js` (31, executed;
16 mutations each caught).
- **The dispatch.** After its merges the job dispatches `ci.yml` on main ONCE (`workflow_dispatch`, one of
  the two events GITHUB_TOKEN may still raise; `ref` only - ci.yml declares no inputs and the API refuses
  an undeclared one), with `actions: write`, the one scope added. A refused dispatch FAILS the job and says
  how to run CI by hand: nothing else tests main.
- **No loop, no double deploy.** The dispatched run's completion reaches `auto-merge.yml` (job `if` needs
  `event == 'pull_request'`, and the script refuses any other `CI_EVENT` before an API call: a run on main
  cannot vouch for a PR) and `deploy-guarantee.yml` (path 1 needs `event == 'push'`; it deliberately ignores
  the dispatched run, since auto-merge already fired the hook and a second firing is one more of the team's
  100 deploys a day). It is a TEST of main, not a deploy trigger.
- **One run per main, the newest.** CI runs on main share a concurrency group and the newer cancels the
  older (main's HEAD contains it); every PR run keeps a group of its own, so PRs are unchanged. Runs on main
  therefore never finish out of order.
- **`main-state` (a job in ci.yml, not a workflow_run listener - the dispatched run is already link three
  of a chain GitHub caps at three)** runs after every other job on main (`!cancelled()`, push or dispatch):
  red opens or retitles ONE issue `Main is red at <sha>` (its own bot's, never a person's) naming each
  failing job with its link; green closes it. Bookkeeping never turns a green main red.
- **Tested by a MODEL of GitHub, checked first against GitHub's own docs** (`tests/lib/actions-model.js`:
  the expression language and the trigger rules incl. the GITHUB_TOKEN guard, run over the docs' own
  examples), so job `if:`s are EVALUATED, never grepped. The fake `gh` holds each write to the job's own
  `permissions:` (scopes from GitHub's endpoint-permission data). The chain test turns the merge script's
  real API calls into the events GitHub would emit and asserts which workflows and jobs follow. `yaml`
  (YAML 1.2, as GitHub reads `on:`) is a devDependency now.
- `workflow_run` reads the DEFAULT branch's file, so the PR that changes auto-merge.yml is merged by the
  old version; the dispatch starts with the next merge. `sync-main.yml` (final-product -> main) has the
  same gap, but no `final-product` branch exists.

## ⭐ Market, currency, time zone and locale come from the brand's HOME market (2026-10-10)
An Indian brand (Deli Chic) pressed Run Agentic Flow on /brain and read "Running agentic flow - Premium,
US": `agenticMarket()` fell to a literal `'US'` and knew four markets. The same habit sat in ~60 places.
`api/_shared/brand-locale.js` (server) and `region-context.js` (`localeOf`/`money`/`num`/`marker`, browser)
hold ONE country table (currency, zone, dial code) and a typed symbol table (Node and Chromium ICU disagree
on symbols); a parity test holds them equal. Gated by `tests/brand-locale-defaults.spec.js` (executed).
- **No literal market anywhere**: a market is asked, else the brand's home (`homeRegion`, `RC.home`), else
  `[DATA REQUIRED BEFORE LAUNCH: home market, <brand>]` - never padded with ", all". agentic-run,
  mailer-assets, competitor benchmark, lifecycle-generate answer `409 market_required` / `market_not_served`.
- **Money in the market's own currency** (`₹1,00,000` in en-IN); no `$` fallback in regionFacts, feasibility
  badges, budgets or KPI strips. The three "Sample metrics" strips (invented dollar figures) are gone.
- Send times are 09:30 in the brand's own zone (`utcHourOf`), festivals come from `market-moments.js`
  (tenant zero's list only for tenant zero), and the /brain MODE card says Local / Demo Mode on a device.
- Every market control (Studio chips, landing agent, KicksGPT, research rail rows) is built from
  `RegionContext.options()` and opens on home. `UNDECLARED` (#168's strategy calendar) is a state, not a country.

## ⭐ One contact ledger, one fatigue policy, every channel (2026-10-04) — read `docs/publishing-and-deliverability.md` ("Contact fatigue")
The operator's roadmap: *"if a user received an SMS at 10:00 AM, the Algorithmic Calendar must automatically
suppress scheduled marketing emails or WhatsApp messages for 48 hours."* `api/_shared/contact-fatigue.js` (the
policy and the judge, no I/O) + `contact-ledger.js` (storage) + `20261004093700_contact_ledger_fatigue.sql`, gated
by `tests/contact-fatigue-executed.spec.js` (19, executed over the fake PostgREST, which now models this table's
dedupe index, CHECKs and service-role-only grant; 28 mutations, each restoring one defect, fail it or a router spec). The SQL itself was applied and probed on PostgreSQL 16.4
(PGlite, scratchpad): every constraint, grant and policy behaved as declared.
- **The cap was computed in four places and they disagreed.** cohort-engine `FREQUENCY` (and anything not
  literally `promotional` got the ABSOLUTE cap, so a re-engagement broadcast was allowed a third send);
  services.js hard-coded `{2,3}` and counted a slot only if it CARRIED A DISCOUNT, so a cohort could be planned
  daily with every slot SAFE (spec §10: caps apply to promotional AND lifecycle marketing); scenario-model's
  `SEGMENT_SEND_CEILING: 4`, one above the absolute cap (`best` scheduled Champions 4/week); the mailer calendar
  had no cap at all (cadence up to 7/week); and the V1 plan reset its cadence on Mondays, so Fri-Sat-Sun +
  Mon-Tue-Wed was six in a rolling week. All read the policy now: one `planCaps()` pass, the spec's statuses,
  and the V1 / mailer-calendar rows carry the rolling cap they never had.
- **Defaults, stated in code, editable per brand within the spec** (`contact_fatigue_rules`, `op=rules-save`):
  preferred 2 / absolute 3 marketing touches per person per rolling 7 days ACROSS channels (a brand may tighten,
  never loosen - normalised on every READ too, so a hand-written row cannot either); promotional held to the
  preferred cap, triggered-lifecycle to the absolute; transactional never counted, never held, never starts a
  cool-down; after a promotional SMS/WhatsApp no promotional email/WhatsApp/SMS for 48 h; quiet hours 21:00-08:00
  (TCPA's window) in the recipient's zone for SMS/WhatsApp/push, only when the region is known - a multi-zone
  region (US) is quiet if any zone is; unknown is said. `event_map` is EMPTY: no ESP's event vocabulary is
  assumed; a brand names which of its events are sends.
- **Enforced in two places.** Dispatch preflight: ONE new check, `contact_fatigue` - a held-back recipient BLOCKS
  (overridable, recorded) with how many, why and when they clear; unavailable / no history / platform-resolved
  audience WARNS, never passes; quiet hours are judged even with no history. The planners: every Smart Brain slot
  (both paths), mailer-calendar row and V1 row carries `frequency_cap`; Smart Brain and the mailer calendar also
  carry `eligibility` (ledger + the plan's own earlier sends), and `planned_recipients` is the ELIGIBLE count or
  null - the console printed `planned_recipients||0`, i.e. "→ 0 recipients" for a count nobody measured.
  Daily sync patches a stored slot's contact state without dropping its prebuilt assets.
- **The ledger is fed only by what reached a person**: a dispatch the platform accepted (scheduled -> at its
  send time; a Klaviyo campaign only CREATED, a dry run, a refusal, a trigger with no stated `message_channel`
  record nothing) and ingested ESP events (idempotent on `(workspace, source, source_ref, subject_key)`).
  Hashes only; a profile id that is an address/number is hashed as one; a long digit id becomes `h:<sha>`.
- **Found by running it.** A gate input is a request BODY (`Object.assign({workspaceId}, b)`), so a check that
  read the ledger for `i.workspaceId` would have answered "did brand X contact this address?" to anyone naming X.
  The check reads NO store; dispatch (after `assertCanWrite`) and the router (`evaluateForCaller`: membership via
  RLS first) hand it the verdict, and a posted `contact_fatigue` is dropped. And `CONTACT_HASH_SALT ||
  workspaceId` made the salt the SAME for every workspace once the env var was set: mixed in now (unchanged when
  unset). Profile ids are namespaced by ESP: the same id from two platforms is two people.
- **Device mode** (production: no database): the ledger is "unavailable (this deployment has no workspace
  database configured)", never 0; rules a device brand edits are KEPT beside it (`LCStore`, deleted with the
  brand) and carried by `brand-context.js` on every brain/calendar POST; `op=evaluate` judges the history a
  request carries. Known limits: the Smart Brain cohort has no member list until the ESP profile feed (B3), so
  a slot is judged on the ledger's people tagged with its cohort plus its size (or `partial` with no size);
  WebEngage dumps are not yet mapped into the ledger (needs the brand's `event_map`).
- **Review round (Codex, three P1s, each reproduced by a failing test first).** (1) A person was read by their
  DIRECT identifiers only, so with an address tied to a number by an older row and the SMS keyed by the number
  alone, the email went out inside the cool-down. `load()` follows the identifiers the ledger links (rows holding
  a known identifier add the ones they carry) to `LINK_HOPS` 4 rounds / `LINK_KEYS` 600 identifiers, over a link
  look-back 90 days longer than the touch look-back; older rows only LINK, never count; a walk the bound stopped
  says `links_incomplete` and the gate WARNS. (2) A carried `contact_ledger: {touches: []}` REPLACED the store, so
  any member could turn a cool-down block into "no send history" with no override: with a store this request may
  read, carried rows only ADD (a carried copy of a stored touch counts once). (3) calendar.js's smartBrain router
  honours a caller-named `workspace_id` (pre-existing posture), and the plan read that workspace's ledger and rules
  with the SERVICE ROLE - another brand's contact-derived eligibility for an anonymous browser or a member of
  another workspace. `contextFor()` asks `requestMayRead()` before any query: no request in scope (a worker) or the
  scheduler's bearer, else a verified MEMBER (RLS, as the caller); anyone else gets "Eligibility unchecked" and no
  ledger or rules query at all.

## ⭐ A brand's product photos come from ITS catalogue, in every page (2026-10-05)
A momos brand's Google ads were composed over tenant zero's sneaker photos: `ad-campaigns.html` did not
load `brand-catalog.js` and fetched `/data/catalog/products_*` for every brand. Gated by
`tests/catalog-provenance.spec.js` (executed, mutation-verified).
- **`brand-catalog.js` is the only browser code that fetches `/data/catalog/`, and only for tenant zero.**
  A device brand reads the catalogue kept beside it (`BrandContext.deviceCatalog`); before this the
  resolver asked the server, which keeps no rows for a device brand, so an import never reached a page.
  `describe()` is the caption, `marker()` the gap, `storeBase()`/`productUrl()` the brand's own store.
- **Tenant zero is the SERVER's answer, never a slug.** `owns_shipped` is stamped on every brand payload
  (`ownsShipped()` = `ownsBundledExport`, the oldest workspace). A slug is owner-writable and the KNICKGASM
  preset hands it to anyone (it survives a rename): a device brand owns no shipped material, it owns what
  it imports. Server side, a workspace record that only claims the slug is undecided (`null`).
- No photo of the brand's product → its own ground + `[DATA REQUIRED BEFORE LAUNCH: product image, <brand>,
  <region>]` on the creative, its label and its `data_gaps`; no AI backdrop (an invented product image).
- **Every page is swept** (follow-up, 2026-10-10): auth.js injects `brand-catalog.js` everywhere; each
  page with a brand layer is loaded under a device brand with no catalogue and one with its own, and
  any request for `/data/catalog/`, a tenant-zero store host or CDN photo fails it. A page with no brand
  layer is listed BY NAME with its reason. Tenant-zero-only images use `data-shipped-src` (painted by
  brand-context for tenant zero only); storefront-3d renders another brand's OWN rows or the marker;
  smart-brain links come from the brand's store or say `region store URL` is missing.
- `data/catalog/products_in.json` (committed in abb2bcc) is NOT read by either resolver: the shipped
  regions are us/uk/global only.

## ⭐ A deterministic compliance gate runs before anything is published (2026-10-04)
`api/_shared/compliance-lint.js`, gated by `tests/compliance-gate.spec.js` (23 tests, executed, 25
mutations each caught). Rule PACKS keyed by jurisdiction x sector, selected from the ACTIVE brand's
own record: sector from `compliance.sectors` (or `brand_data.compliance.sectors`) else the record's
`industry` (supplement / food / health / beauty); jurisdiction from the asset's MARKET (US, UK; a
GLOBAL or unstated market gets every shipped pack). Packs: `generic` (the brand's `voice.banned`,
objective superlatives, guaranteed outcomes, unbacked deadline/stock lines, clinical claims and
claim-shaped statistics not in the approved list), `us.ftc` (16 CFR 255.5 endorsement disclosure),
`us.fda-ftc.health` (disease claims 21 CFR 101.93(g) / 21 U.S.C. 321(g)(1)(B); the 101.93(c)
disclaimer VERBATIM, linked by asterisk or adjacent; FTC Health Products Compliance Guidance; 16 CFR
255.2(b)), `uk.cap` (CAP 2.1/2.3), `uk.cap15` (15.1.1 + the GB NHC Register, 15.6.2, 15.6.6, Reg
1924/2006 Art 10(3)), `uk.cap12` (12.1, 12.2, 12.11). Every rule cites its source + URL in `SOURCES`.
- **Wired in three places, no parallel gate**: `checkAssetContracts(campaign, entry)` (findings join
  `contract_check`, summary at `contract_check.compliance`, rendered by `smart-brain.html`
  `complianceHTML`); `preflight-core` check `compliance` (BLOCK), and `dispatch-core.enqueue` refuses a
  compliance override with no reason (`override_reason_required`); the copy brief (`copyPrompt`,
  `pipeline-core.briefing`) is built from the SAME context, so writer and checker agree.
- **Approved claims carry their citation**: `claims` strings are approved but uncited (fine for a
  commercial claim, never for a clinical one); `approved_claims: [{text, citation:{source,url},
  register?, regions?}]` is the cited library. Match is word for word; a claim scoped to US is not
  approved in the UK. Missing: `[DATA REQUIRED BEFORE LAUNCH: approved claim + citation, <claim>, <brand>]`.
- **The brand, approved claims and offer come from the SERVER**: brain.js passes `req.__brand` and
  strips `approved_claims`/`offer` from the body, or a request could pick its own rule pack.
- **Never rewrites copy**; the disclaimer is OFFERED (`finding.offer`). Unknown sector, a regulated
  brand in a market with no pack (IN), copy that is not English, no brand at all: WARN, never pass.
- **Found by running it**: JS `\b` is ASCII, so "best" matched inside "bestätigt" (Unicode boundaries
  now); a phrase matched across two table cells ("insomnia" + "Cures"); the disclaimer's own "treat,
  cure, or prevent any disease" read as a disease claim (masked); "Not just a tea: it cures anxiety"
  read as negated (negation is the clause's last three words); news-style "fell 2%" / "India's largest
  bank" would have blocked a publisher (statistics are claim-SHAPED only; possessive superlatives WARN).
- Known limits, said: English lexicon only; phrase not meaning; no green-claims or Indian (ASCI) pack;
  a testimonial block with the author on its own line (no dash) is not read as an endorsement.
- **Seven review findings on #138, fixed after it merged (each an executed test that failed first,
  20 mutations caught)**: approved claims dedupe only WITHIN one region scope (a UK register entry
  had inherited a US study; a GLOBAL send accepts only market-wide approvals); a stated sector or
  industry nothing recognises is `compliance.sector_unrecognised` WARN naming it (an industry the gate
  KNOWS has no sector pack, sneakers/news/software…, is `sector_basis: no-regulated-sector` with its
  basis; fintech/alcohol/CBD are deliberately not on that list); a guaranteed outcome blocks even when
  "approved" and is never briefed as usable; dispatch lints only as THIS workspace's brand
  (`dispatch-core.trustedBrand`: `resolve()` answers tenant zero on a failed read), else UNCHECKED and
  blocked at the queue; the offer is read server-side from the `smart_generated_campaigns` row the job
  names (`campaign_id`, workspace-scoped; the builder stamps `campaign.offer`), never the body; a
  recorded offer backs only what it says (`deadlineAgainst`/`stockAgainst`, from an injectable `now`:
  the slot's send date, a job's schedule); `alt_text` and every `asset-specs` copy field are linted.
- **Three more on #144, fixed after it merged (20 mutations caught)**: ONE matching word classified a
  whole industry, so "CBD e-commerce", "Alcohol retail", "Financial technology" read as no regulated
  sector. Regulated words no pack covers (`UNSUPPORTED_SECTORS`: cannabis/CBD, alcohol, gambling,
  tobacco/vape, firearms, crypto/financial) are read FIRST and named in the WARN; `no-regulated-sector`
  needs EVERY word of the industry known (`SAFE_SECTOR_WORD` / `QUALIFIER_WORD`). The server-side offer
  lookup never ran in the product: `/publishing` sends the asset under `asset`, so `dispatchSpec` now
  names `campaign_id` (from the asset's own, or the `campaign_<hash>_email` id it is minted under),
  `dispatch-core.campaignRefOf` reads it from `spec.asset` too (two disagreeing campaigns back nothing),
  and the preflight route reads the same offer as the queue (`selection.offer` shows what the lines were
  measured against); proven by driving `publishing.html` in Chromium into the shipped `enqueue`. Found
  in self-review: a schedule already PAST measured "today only" from that past date and went out now;
  `readAt()` uses the schedule only when it is still ahead. And a disclosure is scoped to the SURFACE it
  ships on: each email variant, each RSA headline/description, each subject alternative is its own;
  metadata (`meta_description`, `og_*`, alt text, `first_comment`) never discloses for anything else;
  companions that ship together (caption + hashtags, subject + preheader + body) still do.

## ⭐ Replenishment triggers are MEASURED from the brand's own orders, never assumed (2026-10-04)
`api/_shared/replenishment-model.js` + `SmartBrainDbAdapter.orderHistory()` / `replenishmentEntries()` in
`lib/smart-brain/services.js` + `cohort-engine.triggerEligibility()`, gated by `tests/replenishment-model.spec.js`
(26 executed; 23 mutations each fail it). The roadmap's example assumed "1.5 cups/day": a consumption rate or a
pack size is a product fact, so neither is ever used.
- **Per (market, product)**: the empirical inter-purchase interval (median/p25/p75/n) from customers who bought
  it twice; SKU first, its product type when the SKU is thin. `MIN_REPEAT_CUSTOMERS = 30` (one number for every
  estimate) or the product reports `insufficient_history` WITH its count. Same-day orders are one occasion.
  Never pooled across markets (closed source-of-truth).
- **Per customer**: empirical-Bayes shrinkage on log intervals, `w(k) = tau2 / (tau2 + sigma2/k)`; `tau2 = 0`
  means customers do not differ and everyone gets the median. Quantity only when the line STATES it and a seeded
  bootstrap CI of the ratio excludes 1 (proportional only when it contains the mean quantity; otherwise the
  measured ratio). Trigger at the p25-equivalent point; past p75 a customer is LAPSING - reactivation's job.
- **The backtest decides** (last 26 weeks held out): the model ships only if its MAE improvement CI is above 0
  and its hit-rate is not lower; otherwise the baseline (product median for everyone) ships and says why. On the
  bundled export: `tau2 = 0`, MAE 217.9 vs baseline 217.5 days, hit-rate 0.317 vs 0.318 -> **baseline**.
- **Whose orders**: the workspace's own `smart_orders`; tenant zero's `data/matrixify` export ONLY through
  `ownsBundledExport()`, never for a request carrying a person with no workspace, never on the non-tenant-zero
  planner branch (`allowBundled:false`). No orders = `[DATA REQUIRED BEFORE LAUNCH: order history, this brand]`.
  That export is SAMPLE data (every email on example.com - detected from the file) and ends 2025-03-30, so as of
  today 0 customers are due and 3,570 have lapsed; the insight line says exactly that.
- **Planner**: weekly slots per market x {`Replenishment due: second order` -> `second-order activation`,
  `... repeat` -> `replenishment`}; audience = due customers passing the same engagement tiers and
  `frequencyCheck` (no send history = unchecked, never "inside the cap"), never widened to a floor; evidence on
  `entry.replenishment`; the same `enforceFrequencyCap` pass (now a named export). `predictions`/`contacts` on the
  analysis are non-enumerable: no customer list on the wire.
- Left as found, on purpose: `lifecycle-cohorts.COHORTS` (a new key changes the UK planner's default rotation);
  the copywriter is not briefed with the interval (generator files are other PRs'); per-contact `sends_7d` is the
  cap input until the omnichannel fatigue ledger lands.
- **Four review findings on #135, fixed in the follow-up, each reproduced by an executed test first (14 mutations):**
  (a) a bucket was market|week|cohort, so customers due for DIFFERENT products shared one slot and got the first
  product's creative: one product group per slot now (`cohort.slot_key` keeps same-day ids apart past the 32-char
  slug), `audience.last_bought` maps every recipient to their own SKU, and a customer due for two groups in one
  week gets ONE send (`same_week_other_product`). (b) `smart_orders` was one unordered `limit=20000` read: it is
  paged newest-first now, and a ceiling that IS hit drops the partial oldest day and says `orders before X were not
  read`. (c)+(d) eligibility read `smart_users` (no engagement fields) and the offering planner read no contacts
  at all: both read the workspace's own `subscriber_engagement_scores` (`engagementContacts()`), joined by profile
  id = customer id or the same `hashEmail()` that wrote `email_hash`; suppressed contacts are excluded.
- **Three more on #141, same discipline (15 mutations).** PostgREST answers at most `max_rows` (1,000 in
  `supabase/config.toml`) whatever `limit` asks, so "a short page is the end" read every table as 1,000 rows:
  `selectPaged()` advances by the rows RECEIVED and stops only on an EMPTY page; a failed page throws and becomes a
  stated window (`read_error`), never "complete"; `ownData()` reads orders once through it; and
  `tests/lib/fake-supabase.js` now ENFORCES `max_rows` from that file and sends `Content-Range`, because a fake
  that honours any limit is how this passed. Engagement rows per customer (one per provider, plus email-hash
  matches) merge through `cohort-engine.mergeContactEvidence()` - any bounce/complaint/suppression excludes, sends
  sum, newest engagement wins - the same in either row order. And the BUILT campaign carries each recipient's SKU:
  `audience.personalisation.values` keyed by `hashProfileId()` (never a raw id), the email's hero slot is
  `{{ replenishment_product_title|default:'<group hero>' }}`.

## ⭐ The Social Integration Gateway: view and update, draft first (2026-10-04)
`api/_shared/social-gateway-core.js` on `brain.js ?action=social-gateway&op=status|read|inbox|underperformance|
flags|thresholds|thresholds-save|regen-approve|flag-dismiss|live-approve` (still 12/12, still two crons), the
"Social gateway" tab on `/publishing`. Adapters: `meta-adapter.js` (extended: Instagram + Facebook Page comments,
mentions, insights, Page feed, ad insights, activation), `tiktok-adapter.js` (`tiktok` organic + `tiktok_ads`),
`pinterest-adapter.js`, `youtube-adapter.js`, and `google-ads-adapter.js` (gained an ad-metrics reader). Gated by
`tests/social-gateway-executed.spec.js` (33) + `tests/social-gateway-console.spec.js` (4, the page driven over the
shipped core) over `tests/lib/fake-social-platforms.js`, which answers exactly the documented endpoints and THROWS
on anything else.
- **Every call is a row in the adapter's `endpointTable`** with its doc URL; `callEndpoint()` is the one door.
  `verified:false` REFUSES with the exact request, whatever the switches say, and the hub counts it. Unverified
  today: all of TikTok Ads (only the SDK was readable; its default status is ENABLE), Pinterest `ad_create` (PAUSED
  is confirmed for campaigns only) and `campaign_update` (the docs conflict). Google ROAS is not read (the field
  was not confirmed); YouTube and Pinterest webhooks are refused (no signature scheme confirmed).
- **The third switch is per platform now**: `META_/TIKTOK_/PINTEREST_/YOUTUBE_/GOOGLE_ADS_ALLOW_WRITES=1`, beside
  `LIVE_CONNECTORS` and the brand's toggle (`publishAllowance` → `platform_writes_off`). A READ needs only
  `LIVE_CONNECTORS`. A write that needs a read first (TikTok `creator_info`, YouTube's media bytes) asks
  `writeRefusal()` BEFORE the read, so a withheld write shows the write, and nothing leaves.
- **Paid is created PAUSED / DISABLE / private**; going live is its own `<platform>_live_approval` job, and
  dispatch-core stamps `approved_by` from the SESSION (a request's own claim is overwritten). YouTube activation
  re-sends every writable status field, because `videos.update` deletes what it omits.
- **Tokens never leave**: `would_request` URLs are redacted (`access_token`, `appsecret_proof`), and that was a
  real leak into `dispatch_jobs.result` before this. Refresh rides the existing daily cron
  (`refreshDueTokens({withinDays:7})`): a refusal marks `needs_reauth` (and `ensureFreshToken` then refuses), a
  platform that did not answer is retried.
- **Webhooks**: verified over the raw bytes, recorded once per event id (`social_inbound_events` unique on
  provider + event id), routed only to the ONE workspace whose connection names the account, logged to
  `platform_sync_log`. Migration `20261004150000_social_gateway.sql`.
- **Underperformance** is below the brand's OWN median per platform (3+ creatives, else said) or below an
  operator's OWN threshold; an absent metric is never a zero; units are never mixed across platforms. A flag
  OFFERS a metered regeneration (`ads.generate` / `social.post`); approving records who and spends nothing.
- 21 mutations, each failing the spec (ACTIVE paid writes on three platforms, both signatures uncompared, a
  switch ignored, an unverified endpoint sent, the approver taken from the request, a duplicate re-processed,
  YouTube public, absent read as zero, a refused refresh left active, ...).
- Left as found: a Google Ads ad is turned on in Google Ads (no enable call confirmed).
- **Review of #132 (same day), each fix executed and mutation-checked (13):**
  - **Connect asks for what the operator chose.** It had sent no scopes, so the read-only `default_scopes`
    were the whole grant and every write channel was blocked at preflight. The hub ticks write
    CAPABILITIES (`registry.js` `CHANNEL_CAPABILITY`: post / comments / ads / send), and `oauth-start`
    requests the read defaults plus `requiredScopes()` of exactly those channels, intersected with what
    the adapter declares (`not_requested` names any gap).
  - **Recorded once is not processed once.** The receiver 500s a failed ingest so the platform retries,
    and the retry met the dedupe and got 200: the event was lost. `social_inbound_events.status`
    (`received|processed|failed`, migration `20261004180000`): a redelivery of an unprocessed event
    RESUMES the ingest; only `processed` short-circuits.
  - Organic flags judge EVERY metric the operator set a threshold for (the median stays on one primary
    metric). The console sends a comment read its `object_id`.
  - **Two migrations, one version - twice in a day, and no test noticed.** The CLI keys
    `schema_migrations` by the digits before the first `_`, so a shared version is ONE migration to it.
    `tests/migration-versions.spec.js` gates the SET of files: 14-digit versions (the 13 date-only files
    are a closed list - renaming an applied one re-applies it), unique even when padded to 14 digits,
    each a real UTC time no later than the newest commit. A new migration takes a version later than
    every one on main AT MERGE TIME, not at branch time.
  - A device phone sign-in at the connections router read its workspace through RLS, which throws:
    `connections_router_failed` (500) on every Connect and every /connections load. `list` answers
    nothing connected and why; every other op is `409 device_account` with the same sentence.

## ⭐ A brand's guidelines are uploaded, and every asset is a file OR a URL (2026-10-04) — read `docs/universal-brand-platform.md` ("Brand guidelines document")
The operator's words: *"ensure user can upload a document for the design schema to be followed too with
all details like logo file or url, etc - keep options for files and urls both where either are
required"*. `brand-document.js` (browser) + `onboarding.html` step 1 "Upload my brand guidelines" +
`brand-context.js` (`BrandContext.files`, `.provenance`) + `api/_shared/brand-document-fetch.js` on
`?action=brand&op=document-fetch` (still 12/12) + migration `20261004120000_brand_document_origin.sql`.
Gated by `tests/brand-guide-upload.spec.js` (15, Chromium, documents built byte by byte in
`tests/brand-guide-fixtures.js`) and `tests/brand-document-origin-sql.spec.js` (6, the migration
EXECUTED on PGlite - real Postgres in WebAssembly, a devDependency).
- **Read in the browser, never paraphrased.** PDF via pdf.js 6.4.299's LEGACY build from jsdelivr (the
  same CDN the pages use; the modern 6.x build needs `Map.prototype.getOrInsertComputed`, which the test
  Chromium and many browsers lack, so `getOperatorList()` threw and no logo was lifted; CVE-2024-4367's
  font-eval path no longer exists in 5.0+, and the spec asserts the served bundles compile no string with
  `Function()`/`eval`; `isEvalSupported:false` is still passed for an older `window.pdfjsLib`), DOCX unzipped with the
  browser's own `DecompressionStream`, DESIGN.md (our own format), W3C DTCG / Style Dictionary / Tokens
  Studio / Figma-variables JSON, CSS custom properties + `@font-face`, SVG text + labelled swatches, and
  an image (no text layer: says so, offers it as the logo). Every value carries file or URL, page, line
  and the verbatim line. Vercel caps a request body at 4.5 MB and brand books are bigger, so a FILE is
  never uploaded to be parsed; only a LINKED document whose host sends no CORS goes through the server
  op, behind `assertPublicUrl` on EVERY hop (`redirect:'manual'`), capped at 4 MB, opened on the same rule
  as `extract` and nowhere else.
- **Zero fabrication, in the rules themselves.** A role takes a STATED screen value only: a hex, or an
  RGB triple (its notation). CMYK/Pantone-only colours are `print_only` - a conversion is offered labelled
  `DERIVED from CMYK …` and is never applied by Apply; Pantone gets no computed hex at all. A colour named
  in prose ("a soft grey colour") is `named_without_value` with the marker. A line that states a
  COMPONENT colour ("Buttons: background #1A6B3C") feeds the component, never a palette role - the first
  cut let "Buttons background" become the page surface. DESIGN.md tokens marked DERIVED (and `on-*` /
  `*-text`) are skipped, not taken as stated.
- **One order of origins, in three places** (SQL `brand_origin_rank()`, `brand-workspace-core
  ORIGIN_RANK`, `brand-context.js ORIGIN_RANK`): `user 50 > document 40 > site-render 30 > site-parse 20
  (= auto) > preset 10 > default 0`. The wizard keeps them per field in `brand_data.field_origins`
  (typing → `user`, captured before the wizard's own handler; an explicit choice between two sources →
  `user`). `saveWorkspace()` claims only `user`/unknown fields as typed and records the rest through
  `brand_fields_record_origin()`, which NEVER demotes; `brand_context_apply()` (the automatic door) now
  refuses every origin that outranks the site parser, by rank. A brand saved before origins existed has
  none recorded, so everything filled on it is treated as typed (conservative).
- **Apply / Revert.** Apply fills every field the document states except a typed one, lists each outcome
  (`applied`, `kept, you typed it` with a "Use the document's" button, `already this`, `added to yours`,
  `not in the document`), stores the logo the document puts beside the word "logo" and the guide itself
  as files, writes `brand_data.design_components` (DESIGN.md component shape: `button-primary`
  `{backgroundColor,textColor,rounded,padding,textTransform}`, `container.width`, `logo.clearSpace`,
  `rounded`, `spacing`, `rules` + a parallel `provenance`), and shows the hard rules: exact colours as
  tokens, AA text tokens `DERIVED from <exact>` with both ratios, a dark-neutral surface as a hard-rule
  conflict (never swapped). Revert restores the pre-apply snapshot and removes the files it added.
- **A later "Read my site" never overwrites a document value silently.** `docGuard()` runs FIRST in every
  `render()`: a document-owned field changed by anything but typing (a site Use, a preset) is restored and
  both values are shown side by side with a button each. It needs no edit to the site-read code, which
  another branch is rewriting.
- **File OR URL**: logo, app icon (`favicon_url`, now loaded and saved by the wizard), brand imagery,
  heading/body fonts (WOFF2/WOFF/TTF/OTF file, a font URL, or a Google Fonts link) and the guide itself.
  "Upload a file" is a LABEL around a hidden input (no dead click for the sweep); refusals are sentences
  (type, size, < 32 px logo, non-square icon, a file the browser cannot load as a font). An uploaded SVG is
  sanitised (scripts, `foreignObject`, `on*`, `javascript:`/external hrefs removed) and only ever shown as
  `<img>`. A DELIVERY asset (logo, icon, fonts, imagery) is HOSTED for an account with a reachable
  project (`brand-assets` bucket, PUBLIC read, `<workspace_id>/<sha256>.<ext>`, editor-scoped writes) and
  otherwise kept in IndexedDB (localStorage caps ~5 MB) under `deviceKey()` - another person on the
  browser sees none, deleting the brand deletes them, and a file chosen before the brand had an id moves
  to it on first save (`files.adopt`). **The brand book itself is private and is never hosted**, for any
  account: `files.host()` refuses every slot but the delivery ones (review, 2026-10-04 - the first cut
  sent the whole PDF into the public bucket). Deleting an account brand removes its `brand-assets/<ws>/`
  objects FIRST (the delete policy needs the row) and refuses rather than orphan public files.
- **Review round 1, each reproduced by an executed test first and mutation-verified**: the brand book
  in the public bucket (above); `op=document-fetch` buffered the whole body before checking the cap, so a
  host omitting or falsifying Content-Length could exhaust the function - it now streams, cancels at
  4 MB, and has one 25 s deadline; a typed value the document repeated flipped to `document` (equal is
  unchanged now); `voice.no_em_dashes` was untracked, so unticking it was not the operator's.
- **Review round 2 (Codex + the coordinator's own review), executed tests that failed first, mutation-
  verified**: a self-hosted font now reaches every asset (`typography[slot].src` → `brand-runtime.
  fontFaces()`, which `design-system.resolve()` adds to the faces the rendered read found, so the mailer,
  `/lp/:id` and the fallback landing page all declare `@font-face`); a `brand-assets` LISTING that does
  not answer stops the delete (only "Bucket not found" means nothing to orphan); Apply is all or
  nothing (a device-store refusal part-way restores the snapshot and removes the kept files); a logo or
  icon URL that does not load puts the previous value back; the browser streams a CORS download and
  cancels it at the cap. **`op=document-fetch` is not a fetch proxy**: production opens it without an
  account, and `/api/public-config` answers `Access-Control-Allow-Origin: *`, so as first shipped any
  caller could GET any public URL through it. Now POST only (405 sentence), no CORS on that op on any
  path (the wildcard is removed before anything runs), and on the OPEN path a page of THIS deployment
  only (`samePageRequest()`: Origin, else Referer, host === the request's host; the device-principal
  rule still checks presence only) plus the open rendered read's limiter (`brand-render.rateCheck`, its
  own `document` budget: 6 per address, 40 per instance, per 10 minutes, 429 sentence). Merging #128:
  `field_origins` (this reader's records) and `field_origin` (the rendered read's map) are written
  together and read by both sides; a filled field with no recorded origin is the person's on every
  path; an automatic source never demotes a document value, the person's own pick does.
- **Precedence is decided where the value is WRITTEN (Codex #1 on #127, migration
  `20261004160000_brand_context_apply_by_origin.sql`, then `20261004170000_brand_workspace_save.sql`).** The save PATCHed every carried field and only
  then asked whose each was: a stale tab applying a brand book wrote the document's tagline over the one
  another tab had just TYPED, and the record then said a person typed it. A first fix split the save into
  claim / PATCH / apply, and review of #143 found what splitting cost: a claim committed before a write
  that then FAILED; the wizard's placeholders (origin `default`) still riding the PATCH over another tab's
  document value; the design rules judging the INCOMING palette, not the one that would be stored. Now
  it is one decision and one statement: `saveExisting()` reads the row and who owns each field, builds
  the EFFECTIVE row (typed values; another source's value only where it ranks at least as high as the
  owner; the row's own value everywhere else, placeholders included), runs `buildRow()`'s design rules on
  THAT, and `brand_workspace_save()` writes it, claims the typed fields and records each applied origin
  in ONE transaction under the row lock - answering `stale` (decide again, 409 after four) if the row
  or any owner the decision rested on moved. Owner only, as the table's update policy. The automatic
  door `brand_context_apply()` also takes each value's ORIGIN (default `auto`, so the context pack and
  Suggest are unchanged) and runs under the lock; `voice.banned` opens only to a document or a template.
  Executed through the SHIPPED `saveWorkspace` over PostgREST modelled on PGlite with the trigger
  installed: the stale tab, three interleavings (a typed save, a typed colour against a placeholder, an
  owner recorded without a row change), an apply landing mid-save, a refused save claiming nothing, and
  the rules on the stored palette - each failed before, mutation-verified.
- **Never base64 in a generated asset.** `carry()` sends `pending_hosting:['logo'|'icon'|'font'|'image']`
  (names only) and drops a non-https `logo_url`; `brand-runtime` keeps `logo_url` https-only and prints
  `[DATA REQUIRED BEFORE LAUNCH: hosted logo URL, <brand>]`; the pipeline html stage's own renderer writes
  that marker in the header. Executed: the shipped html stage, every provider down, for a carried brand
  whose logo is on the device - no `;base64,`/`data:image`/`blob:` in the mailer.
- **Found by running it**: Playwright's `route.fulfill` answers a cross-origin read permissively, so the
  "host sends no CORS" case read the PDF directly and never reached the server op - modelled as the
  failure a browser sees (`route.abort`). A second account was invisible to the namespace test until the
  device user map held both people (auth.js rejects a session whose user is not on the device).
- **Known limits, said not hidden**: no OCR (a raster style sheet's colours are not tied to roles); a
  logo drawn as vector paths in a PDF is not lifted out; colour swatches DRAWN in a PDF are not read
  (pdf.js converts CMYK fills to RGB before the operator list, so a drawn value cannot be told from a
  derived one); the optional LLM structuring pass was not built (rule-based only); a pasted URL on a host
  the brand has not declared is said, not blocked; per-row product images on the catalogue step stay URL
  columns in the CSV/JSON; Brand Input (`brand.html`, the legacy brand kit) keeps its URL-only guide field.

## ⭐ Read my site RENDERS the site, and scores what WE generate against it (2026-10-04) — read `docs/universal-brand-platform.md`
The operator's words, with a screenshot of `/onboarding` → "Read my brand from my website": *"read my site
should actually be fetching the exact styling and branding of the website entered and apply that complete
accurately"*, then *"understand the end goal"*: everything this platform generates for a brand must look
like it came from the brand's own site, with proof. `op=extract` now opens the site in a headless Chromium
and measures it; the parser (`brand-extract.js`) runs beside it and is the LABELLED fallback
(`read.method: 'rendered' | 'parsed'`, `read.renderer: 'chromium' | 'unavailable' | 'blocked' |
'timeout'`). Still 12/12 functions. Gated by `tests/rendered-brand-read.spec.js`,
`tests/rendered-read-security.spec.js`, `tests/rendered-read-wizard.spec.js` (all executed).
- **Modules** (all `api/_shared/`): `render-browser.js` (one launcher: `@sparticuz/chromium` on serverless
  Linux, preinstalled/registry Chromium locally, says which), `render-net.js` (the browser's ONLY network),
  `render-capture.js` (measured BY ROLE on the rendered page, never by selector name), `brand-render.js`
  (the manifest; **`readRendered(url, { browser, viewports, maxPages, deadlineMs })` is the stable entry
  point** for other callers, e.g. a CI job with Playwright's own Chromium), `design-system.js` (manifest →
  `brand_data.design_system` + the ONE field patch the wizard and the regression both apply; what every
  renderer reads), `render-regression.js` (scores OUR renderers against the site).
- **The "site generator" is our real renderers**, not a throwaway clone: `smart-brain-plan.lpHtml` (served
  at `/lp/:id`), `calendar-trigger.renderTextVariant` (mailer) and `scripts/lib/motion-ad.js` (ad) consume
  buttons (default/hover/focus), heading scale, body copy, header + logo, product card, footer and section
  rhythm at desktop AND phone width. No design system on the record → byte-identical output, so the asset
  gates measure what they always measured. Shell: `--brand-radius-control` / `--brand-radius-card`.
- **Found by RUNNING it, none visible in the source**: (1) Chromium FOLLOWS A FULFILLED 3xx WITHOUT CALLING
  THE ROUTE HANDLER AGAIN - a canary on 127.0.0.1 took 3 connections from a page that only asked a public
  host for `/bounce`, and the browser opened its own background connections too. Redirects are followed in
  Node, hop by hop, each hop re-checked; the browser never sees a 3xx; a dead proxy (`127.0.0.1:9`,
  loopback not bypassed) is the floor. Canary now: 0. (2) With `--single-process` (required on Lambda)
  CLOSING A CONTEXT KILLS THE BROWSER - a fresh browser per read, pages closed, browser closed in `finally`.
  (3) `lpHtml` painted tenant zero's two font families for EVERY brand (`FONT_HEAD`/`FONT_BODY` literals).
  (4) `motion-ad.fontsOf()` put a typography OBJECT into CSS: every onboarded brand's video ad declared
  `--head:[object Object]`. (5) `applyTokens` never removed an optional token, so reverting left the
  previous brand's radius on `<html>`. (6) A regression that compares our output with the MANIFEST can
  never see a wrong manifest value (it is on both sides): the site side is the measurement kept immutable,
  and repair re-measures the live page. (7) A specimen at a different sub-pixel phase diffed 6-38% on a
  pixel-identical button; at the source's phase, 0%. (8) A page without a viewport meta is laid out at
  980px on a phone and its TEXT IS BOOSTED (a 36px heading measured 53.7px): said in `notes`.
  (9) `readableAsText()` walks one way, so on a mid-tone ground it can return a failing white:
  `textOnGround()` falls back to `textOn()`.
- **Colour roles keep the parser's model**: `primary` only from an IDENTITY signal (theme-color, manifest,
  a `--brand*` property AS COMPUTED on `:root` - runtime-set themes included - a chromatic header or logo
  fill as rendered); the rendered CTA is ACTION; a disagreement is a conflict, never resolved. A site whose
  only brand colour is its CTA gets that as primary with `from_role: 'action'`.
- **The score, defined in code**: tokens within tolerance (CIEDE2000 ≤ 2.3; sizes ±0.5px; letter-spacing
  ±0.1px; weight/case/family exact; padding ±1px; aspect ±0.03) + pixelmatch on specimens of OUR primary
  button and display heading (our computed styles, the site's text/width/ground/sub-pixel phase) vs the
  site's element screenshot. `mismatch = 0.7·tokens-off/tokens + 0.3·regions>3%/regions`, DONE ≤ 0.05.
  Exempt (listed, not counted): text DERIVED for AA, a dark-neutral section swapped by `sectionGround`.
  **Repair only RE-MEASURES the source** (computed → text-carrier → filled ancestor → ground); what every
  re-measure confirms is UNMATCHED with its value and reason. A pixel region over its limit sends every
  token of that component to be re-measured. **Email is token-only at the site's PHONE values**, a family
  counts only with a generic fallback, Outlook's dropped radius is said.
- **Applied completely, reversibly**: the wizard applies the whole patch except fields a person set -
  `brand_data.field_origin`, precedence `user > document > site-render > site-parse > preset` (compatible
  with the brand-guide upload branch); `claimedFields()` no longer claims a machine-set field. The panel:
  score per surface/component, side-by-side screenshots (site vs OUR landing page, mailer, ad), applied,
  KEPT, hard-rule decisions with both ratios, repairs, unmatched; one-click revert. Device, phone-device
  and server states all ride the existing save paths. A rendered extract also returns `design_md` through
  the context pack's own renderer (0 errors / 0 warnings on the official linter, measured).
- **Security**: GET/HEAD only; no WebSocket/EventSource/beacon/media; documents only on the brand's hosts
  and allowed by robots.txt; every subresource through `checkUrl` (assertPublicUrl's rules) with the socket
  PINNED to the checked address (DNS rebinding has nowhere to go); service workers blocked; no downloads,
  no permissions; byte/request budgets. Open path: 4 reads/address and 24/instance per 10 min, refusal in a
  sentence, voice forced off, no model reached (tested). `brand.extract` stays free (setup).
  `BRAND_RENDER=off` is the operator switch; the gate/parser specs use it and say why.
- **Measured**: function bundle ~116 MB traced (`@vercel/nft` + the `includeFiles` binary pack; gate 220 MB
  of Vercel's 250). `@sparticuz/chromium` 153 launches under playwright-core 1.63 in this container.
  `GET /api/brand?op=render-probe` renders a fixed shipped page (no fetch), cached 5 min per instance.
- **Two review rounds on #128, each finding reproduced by an executed test first and mutation-verified**
  (the security and data-loss half merged in #128 at `d720cb0`; the rest is its follow-up PR):
  ONE byte budget per read, taken chunk by chunk with every in-flight download aborted at the cap (ten
  concurrent 8 MB chunked streams against 4 MB: kept ≤ 4 MB, labelled partial); EVERY transport hop
  (1 + 5 redirects per route, and robots/start/manifest outside any route) charged to the request budget
  before its socket opens (the server counts ≤ 12 on a 12-connection read of ten five-hop images);
  robots.txt read for EVERY document origin before its first document (a cached promise per origin; no
  rules read = refused, never allow-all); a brand saved BEFORE `field_origin` existed keeps every non-empty
  value (no recorded origin = the person's), shown beside the site's value with "Use your site's"; the
  wizard's starting palette/type are origin `default`, a template's `preset`. Follow-up: the read is
  SCORED AS IT WILL BE APPLIED (the workspace on the server path, the bounded draft + origins the wizard
  carries otherwise; `regression.applied_as`); the regression compares the face each surface DREW (CDP
  `CSS.getPlatformFontsForNode`), which found two more defects on the spot - the email button's computed
  stack (`"Erica One", Georgia`) closed its own `style="..."` attribute and dropped family, size and
  radius in every mailer style, and the ad set its CTA in the body face; all four mailer styles read the
  design system and are scored; both full-page screenshots pinned (Playwright 1.63 trims `clip` to the
  full-page rect, measured); `engines.node` `24.x`, CI on Node 24 (`npm ci --engine-strict` and 458 specs
  run on 24.21.0 here).
- **The adopted reference items (2026-10-04), each executed and mutation-verified**: (A) ONE
  `render-stabilise.js` for the site AND our clone - Date/performance.now/Math.random pinned by an init
  script (clocks ADVANCE 1 ms per read, so a busy-wait still ends), network idle + fonts bounded, every
  animation/transition zeroed and the running ones finished or cancelled; a CTA running an infinite
  colour animation reads as its declared colour, and both sides report the same pinned clock. (B) each
  part is shot twice ~500 ms apart, on both sides; what changed is LIVE content and is masked. (C) TWO
  scores with their reasoning in code: STRUCTURAL (tokens; limit 0.95) and PERCEPTUAL (pixelmatch with
  text boxes and live pixels masked; 1 − worst region; limit 0.97); approval needs both; the panel shows
  both. (D) MONOTONIC repair: a set of re-measured values is kept only if the composite strictly improves,
  otherwise every value is put back and logged in `reverted` (a re-measure of a page that changed after
  it was read does not get kept). (E) FONT LEGAL GATE: a family and its source URLs are recorded and
  loaded BY REFERENCE to measure and preview; a generated email never carries a site's font files (no
  `@font-face`); a non-Google family is `<family> (brand font)` with its fallback stack, and the email's
  drawn fallback is listed EXEMPT with that reason. Consent overlays (fixed/sticky, named or worded as
  consent, or a known CMP container) are HIDDEN in the throwaway context, never clicked: no consent is
  given on anyone's behalf and a banner's colours never become the brand's. Measured while building it:
  the engine reports a drawn face by the FILE's own name, not the CSS alias (a brand font is recognised
  by the role's declared family), and pixelmatch's default threshold cannot see a dark hue shift
  (`#123456` vs `#0f5132` reads identical) - the structural ΔE channel is what catches colour.
  Rejected on purpose: frequency-ranked colour clustering, preset spacing buckets, an LLM patch step,
  a separate template builder, a TypeScript/Next.js restructure.
- **Review of #134 and the 40-brand harvest found eight more (2026-10-04)**, each a local fixture read
  through the shipped reader in `tests/rendered-read-defects.spec.js`, each mutation-verified:
  (1) a page whose CSP has no `'unsafe-inline'` in `style-src` REFUSES an injected `<style>` (the reader
  honours CSP), so an overlay was reported hidden while still painted: hiding and freezing now go through
  the CSSOM (`el.style.setProperty(..., 'important')`, which CSP does not govern), the stylesheet is
  verified with a probe, every hidden node is VERIFIED with `getComputedStyle` (or removed from the
  throwaway DOM), and one that could not be hidden is reported as such - the test reads the pixels of the
  screenshot. (2) the font legal gate excuses a drawn face only when it is the face the brand font's
  recorded FALLBACK stack draws on that engine (a probe span measured by CDP), never "any face".
  (3) every element inside a consent/cookie/CMP container (vendor ids incl. TrustArc, names, a dialog
  worded as consent) is excluded from EVERY role measurement in `render-capture.js`, hidden or not; a
  wrapper that holds `main`/`h1`/`nav` is never one. (4) a call to action must stand off the page:
  fill (or border) at least **1.5:1** non-text contrast against what is behind it - WCAG 1.4.11 asks 3:1
  where nothing else identifies a component, and pastel brand buttons lean on their label, so 1.5:1 is the
  floor below which a fill is a tint (a `#ecf0f4` tab at 1.15:1 was one brand's "primary CTA").
  (5) a numbered identity token SCALE (`--x-brand-25 ... -900`) gives the step rendered on the logo,
  header, CTA, links or headings (else the most-rendered step); an unrendered scale proposes nothing.
  (6) `readSite` threads `perRequestMs` and a separate `firstDocumentMs` to every hop, bounded by the
  deadline (the harvest gives the home page 30 s; six sites died at the 9 s default). (7) a Google Fonts
  family the site HOSTS ITSELF is recognised by name (`data/google-fonts/families.json`, 1908 names from
  google-font-metadata 6.0.8, MIT) and loadable by reference. (8) every face the visible text asks for
  that is declared and not loaded is loaded and CONFIRMED (`document.fonts.load` + `check`, bounded)
  before the page is measured. Then, from #140's own CI and review: the harvest's reader process DIED
  on a runner with no IPv6 route - `pinnedLookup` answered SYNCHRONOUSLY, so a connect that failed at
  once emitted its error on the socket before http listened (an unhandled `AggregateError`; over https a
  null-handle crash too, both reproduced locally). The lookup now always answers asynchronously, offers
  IPv4 first (exactly the addresses `checkUrl` approved), every socket error fails that one request with
  a sentence, and the read goes on (executed in a child process). A vendor selector on an app wrapper
  holding main/h1/nav is never hidden or excluded; a scale step is chosen by identity ROLE first, then
  scale order; the fallback face is keyed by SLOT; the face scan counts only text that renders.
- **Known limits, said not hidden**: our landing page carries the button's SHAPE at phone width and its
  desktop fill (a site whose CTA changes colour on phones is reported unmatched, tested); the landing page
  has no nav row to compare; `flagship-mailer.js`, `landing-page.js`, `ad-creative.js` (tenant-zero build
  scripts), the pipeline `html` stage and the Studio do not read the design system yet; the context pack's
  own extract stage still parses; a site's font files are hotlinked by our assets and need that host's
  CORS; local system fonts are what the SERVER's browser has.

## ⭐ The starter brands are read from their own RENDERED sites, or say why not (2026-10-04)
The operator, with a screenshot of `/onboarding`'s starter-brand gallery: *"styles need to be correct
for these too"*. 22 of 40 presets wore the grey placeholder, and several that HAD been read were wrong
(a red telecom as `#000000`, four type lines `system-ui`, a primary equal to its accent). Now every
preset is read by the platform's ONE rendered reader, `api/_shared/brand-render.js` `readSite()`
(headless Chromium, computed styles by element role, per-value page/role/selector/viewport, its own
SSRF + robots rules, its honest user agent, the visual regression of our renderers against the site).
`scripts/harvest-presets.js` only SCHEDULES reads (one browser per read in a child process, 3 at a
time, a per-site deadline plus a hard stop) and `scripts/lib/preset-observation.js` only MAPS the
manifest. `scripts/observe-preset-brands.js` - a second, older browser reader - is deleted: two
readers drift. Gated by `tests/preset-harvest.spec.js` (executed: fixture sites on 127.0.0.1 through
the real reader in Chromium, the real builder, the real gallery).
- **Runs on GitHub, not here; a PR only READS, a dispatch PUBLISHES (2026-10-04).** This container
  has no egress to brand hosts; GitHub's runners do. `.github/workflows/harvest-presets.yml` on a
  same-repo PR touching the harvester, mapping, builder, reader or itself reads every site and
  reports (run summary + `preset-harvest-<run id>` artifact: screenshots, our renderers' shots, the
  manifest and a report per brand) with a read-only token, failing only on a gate. It used to commit
  40 brands' data back onto the PR - #131, a document-fetch lockdown, got 5c06501 - and that bot push
  produced `action_required` runs. Only `workflow_dispatch` from the default branch publishes: a
  separate job (the only one with write scopes) commits the data onto `claude/harvest-presets-<run
  id>` and opens its own PR; dispatched elsewhere it reads and says why it did not publish. The data
  commit carries `[skip ci]`, so no run starts for it and auto-merge (which fires on CI completing)
  cannot land it: a human reviews, then pushes any commit to start CI. GitHub matches the marker ANYWHERE in the
  head commit message, so a human commit that quotes it skips CI too - this change's own first commit
  did, and started no run at all. Gated by
  `tests/harvest-workflow.spec.js`, which runs the publish script in a real clone of a real local
  remote and asserts which refs moved (mutation-verified seven ways). The first real dispatch found
  that `gh run download` refuses to overwrite a file that exists, so the read job's data is downloaded
  beside the tree and replaces observed/ and presets/ whole; the spec's fake gh refuses the same way.
- **A blocked read is an observation, not an empty one.** `renderer: rendered|blocked|timeout|
  unavailable` + the reason + `read_attempt`; no palette, type or logo. The preset keeps the neutral
  default and the card says one sentence (`<host> blocked an automated read on <date>.`). No stealth,
  no borrowed user agent, no colour from memory or a "brand colours" site. A failure of THIS
  environment (no browser, reader missing) is not a fact about a brand: nothing is written, the run
  fails. The builder refuses a palette from any read that did not render, even a file that carries one.
- **Every hex is measured or DERIVED from a measured one, labelled, exact value kept.** A dark site
  (`#121212` page) gets a white surface and a darkened ink, both `derived:true` with the exact
  values; a monochrome site keeps its black call to action as the primary (`from_role:'action'`);
  a site that renders no colour at all gets none. A brand's own web font is named and marked
  `loadable:false` - the card reads `<family> (brand font, shown in fallback)` and sets the name in
  the site's own fallback stack; only Google families are loaded.
- **Found by the first real harvest**: the reader's "brand colour" was, on three sites, a TINT of the
  page (the palest step of a token scale, `--hds-color-core-brand-25` = #f5f5ff; a pale tab; a pale
  chat pill), and one accent came off a cookie-consent button. The mapping passes over a colour under
  1.5:1 against the page or measured on a consent banner, takes the next one the site renders in the
  reader's own order, and records each `passed_over` with why; body copy measured white on a light
  page gives way to the heading/nav text the site renders before anything is derived.
- **What the read produced (run 37223429183, on the reader with #128 and #130)**: 21 of 40 sites
  rendered; 12 templates now carry the palette and families their site renders (airtel is
  `#d40000`, no longer `#000000`) and the 5 hand-verified palettes are kept; 4 rendered with no
  colour a preset can use (amazon, boat, samsung, spotify) and stay default with that reason; 14
  refused it (eight HTTP 403s, a Kasada, two Cloudflare and one AWS WAF challenge page, a robots.txt
  disallow, and a maintenance page the reader labels blocked) and 5 did not answer the reader's
  first-document request in time. Every one of those 23 says so on its card. An earlier run
  (37222438100, 14 minutes before) agreed on all 40 verdicts but Netflix (timeout there).
- **The card paints four NAMED roles** (primary/accent/surface/ink, `*` when derived) and its text is
  measured at AA in Chromium through every ancestor's opacity - the step fades in, and a measurement
  taken mid-fade reads 1:1.

## [SUPERSEDED 2026-10-10: Google is the only sign-in, see the top section] Signing in with a phone never turns a feature off (2026-10-03)
The operator's words, with a phone screenshot of production `/onboarding` after signing in with a
mobile number and PIN: *"All features must work even with signin by number and pin"* (earlier: *"not
working after signin"*). Production is DEVICE mode (no `DATABASE_URL`, Supabase paused). #115 made
the server admit a device token from a page; the PAGES and several handlers never caught up, so a
person who had just signed in met "Not available on a mobile-number account", 403/404/409 sentences,
or an empty plan. Gated by `tests/phone-signin-features.spec.js`, `tests/phone-signin-everywhere.spec.js`
and the device-session state of `tests/signed-out-actions.spec.js` — every one EXECUTED against the
shipped routers, every fix mutation-verified.
- **The rule: what the server would answer, never the account type.** A phone sign-in (either mode)
  is ON. OFF only for a visitor with no session (remedy: sign in with mobile + PIN) and for a device
  sign-in on a deployment that NOW keeps accounts in a database (its token is not in `app_sessions`;
  remedy: sign in again). `brand-context.js` `readSite()` / `serverActions()`; `onboarding.html`
  `actionsOff()`. Never tell a signed-in person to sign in.
- **The server READS, the device KEEPS.** Anything that was refused because it was *filed* in a
  workspace table is read by the server and handed back: `deviceCatalogImport()` (one reader,
  `readCatalogSource()`, shared with the account import), `devicePackStep()` (the SAME context-pack
  stages over a one-request `memoryStore`, the browser drives the queue and carries its row),
  TeleSuite (`restOf(ctx)` → `deviceStore`: every op is the same code over what the request carries,
  writes come back as `device`), the concierge (`deviceChat`, agents kept on the device), Smart Brain
  decisions (`calendar.js DEVICE_DECISIONS`: approve builds exactly as preview, nothing persisted).
  The browser keeps each beside the brand under the per-account namespace, so another person on the
  same browser sees none of it, and deleting the brand deletes them.
- **The device brand travels with every request.** `brand-context.js` carries `BrandContext.carry()`
  on every JSON POST to `/api/brain|calendar|ai/*` for a phone sign-in — the device twin of the
  `workspace_id` stamp. Without it Daily Sync planned for an UNRESOLVED brand and came back empty, and
  Generate plan failed `markets_required`. Pages no longer remember it call site by call site.
- **A page's FIRST request left signed out.** `auth.js` loads deferred and wraps `fetch` later, and a
  device brand's requests went out through `brand-context.js`'s captured native fetch: the stored
  phone token is attached there now (`deviceSend()`/`phoneToken()`).
- **A model of the server cannot find what the server does.** The sweep's device-session state used
  to answer every gated op "ok", so TeleSuite's 403, the concierge's 404, Smart Brain's 409 and two
  long-standing bugs for EVERY caller were invisible to it: `Credits.api('usage&days=30')`
  URL-encoded the whole string (the usage and ledger panels never loaded), and `ad-campaigns.html`
  read the plan from `/api/brain`, which has no `smart-brain-*` action. Run on the real routers that
  state reports 13 defects on main and 0 here.
- **Not opened, on purpose**: no token, a forged JWT, and a device token with no Origin still reach
  no model and read no store (`phone-signin-features` executes all three for every op it opened).
  The concierge for a phone sign-in does NOT use `chat()`: that prompt is tenant zero's (craft facts,
  guardrails), and running another brand's customers through it would put one company's claims in
  another's assistant. Data-analysis views answer a phone sign-in's honest "not connected" state,
  never the deployment's connectors, and a delivery test is not sent through the operator's channels.
- **Known limits, said not hidden**: a device catalogue is not yet carried to the GENERATORS
  (ads / landing pages / mailers render their DATA REQUIRED marker for product imagery); sending
  (dispatch) and platform connections need encrypted secrets a device does not hold; Smart Brain's
  plan-maintenance actions (heal, activate-scenario, recalibrate) still refuse — the console calls none.


## [SUPERSEDED 2026-10-10: Google is the only sign-in, see the top section] Phone accounts live in Supabase Auth (2026-10-03) — read `docs/mobile-pin-signin.md` ("Supabase mode")
The operator's words: "use supabase cli and remote host for supabase account creation", "All features must
work even with signin by number and pin" (and: the new project is `lifecycle-os`, never named after a tenant). A phone account in
Neon or the browser has no Supabase identity, so every RLS-gated feature refused it after a sign-in that had
visibly worked. Now `op=status` answers **`supabase` first** (SUPABASE_URL + a server key set AND
`GET /auth/v1/health` answers) > `server` (Neon) > `device` (unchanged, incl. #115's device principal); a
configured project that does not answer falls through and says so (`supabase:{reachable:false, host}`).
`api/_shared/mobile-auth-supabase.js` brokers every op in that mode (still 12/12 functions).
- **The PIN is never the GoTrue password.** GoTrue's minimum is 6, and 4 digits on the public password grant
  is 10,000 guesses for anyone with the anon key. Password = `"Pn1." + base64url(HMAC-SHA256(MOBILE_PIN_PEPPER,
  "lifecycle-os/mobile-pin/v1|" + E.164 + "|" + PIN))`, derived only on the server. No pepper (or < 32 chars):
  `enter` is refused 503 `pin_pepper_missing` before ANY request. Rotation via `MOBILE_PIN_PEPPER_PREVIOUS`.
- **Lockout before GoTrue, in one statement**: `mobile_pin_attempt()` reserves the try (and sets the lock) under
  the row lock, so 20 concurrent wrong PINs evaluate at most 5. **A grant refusal counts as a wrong PIN unless it
  is 429, 5xx/no answer or `phone_provider_disabled`** - whitelisting `invalid_credentials` instead would refund
  any code the service adds later (fail closed). Per-address budget: `mobile_pin_rate_hit()`, hashed address.
- **Trusted marker in `app_metadata`** (`lifecycle_account:'mobile-pin', phone_e164`), which only the service
  role writes; a marker in `user_metadata` is ignored (tested with a forger). `requireUser()` answers
  `{provider:'mobile-pin', mode:'supabase', phone}`, so credits keep the phone rules (unlisted: no wallet, no
  welcome grant; `CREDITS_COMP_PHONES`: one personal wallet keyed to the Supabase uid, free recharge; the
  operator emails unaffected), while `brand-runtime`/TeleSuite read its workspaces through RLS like any account.
  **Every GoTrue-verified principal is `mode:'supabase'` and never takes the meter's standalone bypass**, and a
  device-shaped token is refused while the project answers - otherwise "no DATABASE_URL" would run every phone
  account unmetered beside a live ledger.
- **Browser**: `lifecycle.auth.session` holds `{token, refresh_token, expires_at, mode:'supabase'}`;
  `apiToken()` = the access token; renewed a minute before expiry straight against
  `/auth/v1/token?grant_type=refresh_token` with the ANON key (per-IP limit = the person's address, not
  Vercel's), one renewal at a time across tabs; handed to supabase-js via `setSession()`; sign-out revokes via
  `POST /auth/v1/logout`. brand-context sends a VERIFIED Supabase phone session down the server path (brands
  saved to the account); unverified stays on the device; device rows are offered for sync, never uploaded.
- **Every endpoint is cited** (docs page + the Auth server's OpenAPI; `adminUserCreate` read in its source to
  confirm it ignores the sign-up switch). **Schema is CLI migrations**: `20260929173555_mobile_pin_supabase_accounts.sql`;
  duplicate/future version prefixes renamed so `supabase db push` accepts the set (measured from zero on a local
  Postgres 16). `supabase/config.toml`: `project_id = "lifecycle-os"`, public sign-ups off, Phone provider on.
  Runbook targets a NEW project `lifecycle-os` (`<project-ref>`); no remote was touched (no access token, egress
  blocks supabase hosts, the org has unpaid invoices).
- **The spec waits on events, never on the runner's clock (2026-10-04).** Two of its tests timed out in CI
  with a bare "Test timeout" - what Playwright prints for a NODE-side await, and here the error that failed
  first was lost with it: `finally` awaited `server.close()`, which keeps a socket the still-open page was
  using and serves it on keep-alive until it goes quiet. `stopApp()` ends every connection; every wait is
  bounded and names what it waited for (`within()`, `expect.poll` messages); op=status is HELD by the test
  and the PAGE clock is moved past the old 6-second release (`page.clock`), not slept towards; a fetch
  recorder in `wire()` says what the page sent at the moment it sent it. CI now uploads `test-results/`
  (traces) on failure - `--reporter=list` meant `tests/report/` was never written.
- Gated by `tests/supabase-phone-accounts.spec.js` (18 executed, incl. Chromium against the shipped handler)
  over `tests/supabase-auth-fake.js` (exactly the endpoints called; throws on anything else). 19 mutations of
  the security checks each fail it. The ten tests that were red on main at the time are fixed by #118's
  `claude/main-ci-green`, merged here; with it the meter is keyed on the principal (only a device principal is
  unmetered), which a Supabase-verified user never is.
- **Follow-up after #119 (fourth round):** `reachable` (the project answers - always probed) is kept apart
  from `offerable` (also has a browser-visible key); a device principal exists ONLY when no ledger answers at
  all (auth health OR the ledger's own `credit_prices` read), so a live project with no public key can no longer
  run leftover device tokens unmetered; a Neon session is still admitted (metered) when supabase mode is not
  offered. The boot gate withholds a stored device token (also from `apiToken()`) until `init()` DECIDES - no
  6-second release. Agents harness device worlds model the paused ledger. 36 tests.
- **Second and third review rounds (32 tests): ONE session state shared by every tab.** The stored record carries
  `state` (`verified`/`unverified`) and every transition is written there first and applied from it: another
  tab signing out ends the session here; another person signing in replaces it whole; an adopted renewal carries
  its verified state; a scheduled renewal that cannot be made marks it unverified (no dead token sent, brands on
  the device). A device account made while the project was down keeps working when it returns, sends no token
  the server refuses (pre-boot calls WAIT for the decision; the config and auth calls, which decide, never wait),
  and is offered the move (same number + PIN; device brands offered for sync). Server: a Supabase JWT is routed
  by the TOKEN (never to Neon's session table on one failed probe); `/api/public-config` publishes the one public
  key the broker accepts (never a server key) and no key means no supabase mode; and **the adoption path
  (`phone_exists`) reserves a lockout try first** - migration `20261003142200_mobile_pin_lockout_covers_adoption.sql`,
  measured: 30 concurrent pending attempts allow exactly 5. CI caught a test reading a save's status before
  the response finished; it now waits for the answer.
- **Review findings, both reproduced first** (25 tests then): a renewal that could not be MADE (host down, 429,
  5xx, no config, an unrecognised refusal) no longer ends the session - only the documented refusals
  (`refresh_token_not_found`/`_already_used`, `session_not_found`/`_expired`, `user_not_found`, `user_banned`)
  do; the session is kept unverified, said, retried, and re-verified when a retry succeeds. And two tabs no
  longer spend one single-use refresh token: the renewal runs under a Web Lock, re-reads storage inside it, holds
  the lock briefly after writing (another tab's process sees localStorage a moment later - measured: without the
  hold, 1 in 5 races still spent the token twice), and checks storage twice before believing a refusal.
## ⭐ Main was red for three days, and every cause was real (2026-10-03)
PR #115 (`e67304a`) and PR #116 (`05d0e42`) were merged with failing CI; production deployed anyway.
52 Playwright tests and the brand-isolation build step were red. None was flaky:
- **The meter keyed on the PROCESS, not the principal.** `credits-core.meter()`/`handle()` skipped
  metering when `standaloneMode()` - DATABASE_URL, the Neon phone-SESSION store, is unset. The
  credit ledger is the workspace Supabase project, so a caller whose Supabase JWT had just verified
  against a live project ran every paid feature free, and a server-mode phone account skipped the
  listed-number refusal. 45 credit tests failed because CI has no DATABASE_URL either. Only a
  device principal (which exists only when there is no DATABASE_URL) is unmetered now. `metered()`
  also returned early for any unmetered gate, dropping the device receipt (`charged: 0`) the
  standalone spec asserts.
- **Running a thing finds what blocking it hid.** Once a device session could complete the agentic
  run, every row of Smart Brain's "Assets by day" read `[object Object]` - the orchestrator put the
  cohort RECORD in a summary cell. `agentic-orchestrator.js` now emits its name.
- **A test aimed at the whole page caught the feature's own status line.** agents-pages looked for
  "saved on this device only" anywhere in the body; PR #115 made the rail SAY that
  (`#lnav-umode`, "Local / Demo Mode. ..."). The rail line is asserted on its own and excluded from
  the refusal check. A poll on the RESPONSE of a run with its own 15 s asset budget used a 15 s
  timeout; it now waits for the request to leave, then for the answer.
- **A harness that is not the server.** signed-out-actions answered brand-chat with a generic
  `{ok:true}` for a device session, and KicksGPT rightly said "answered without a reply". The
  harness reads `MODEL_FEATURE` from `api/brain.js` now instead of a hand-kept list.
- **A presets directory holds presets.** PR #116 wrote 40 `<slug>.observed.json` sidecars into
  `data/brands/presets/`; every reader there treats each `*.json` but `index.json` as a brand, so
  the isolation gate rendered 39 nameless brands from tenant zero's defaults (`assets · undefined`).
  They live in `data/brands/observed/`, and the gate refuses a non-brand file by name.
- **A real photograph is not a placeholder line's picture.** The same build dealt each home page's
  images out to placeholder catalogue rows in order ("Signature Blend 01" got a touch icon). The
  photographs stay in `brand_assets` with their page; placeholder rows stay image-free (tested).
- Local runs cannot download WebKit, so the 24 `studio.spec.js` tests on iphone-se/iphone-12/ipad
  run only in CI. Do not merge on red: the rule is every push and deployment green.

## [SUPERSEDED 2026-10-10: Google is the only sign-in, see the top section] Features run without DATABASE_URL (2026-09-30) — read `docs/mobile-pin-signin.md`, `docs/agents-status.md`
Production is device mode (`no_database_url`) with model keys and no Neon. Until this date
`LifecycleStatus.refusal()` blocked every server action for a device-mode sign-in, `apiToken()`
never sent the token, `verifyToken()` returned `no_database`, and the credit meter 503'd against
the paused ledger — so no feature ran. A well-shaped device token **from a page** (Origin/Referer)
is now a `mode:'device'` principal (`user.id` = `device:<hash>`, no phone from the body); features
run unmetered (*Local / Demo Mode*). Anonymous (no token), a forged JWT, and a token with no
Origin still do not reach a model. A deployment that HAS a database still refuses a token that
is not in `app_sessions`. TeleSuite still refuses a phone account. Gated by
`tests/standalone-no-database.spec.js`.

## [SUPERSEDED 2026-10-10: Google is the only sign-in, see the top section] Every agent answers a phone account, and only a listed number spends (2026-09-29) — read `docs/agents-status.md`
PR #112 (`48dfa26`, `3425ff7`) executed every agent action in three states and fixed what running them
found: a phone token fell through `workspace-scope.resolve()` as USERLESS and was scoped to the oldest
workspace, so KicksGPT answered a phone account as tenant zero; `brand-runtime.resolve()` threw for it and
fell back to tenant zero's record; the TeleSuite registry, brand-tools, the Agent Builder spec and jarvis got
the demo envelope, so the hub could not start signed out; every chat action got an envelope with no `reply`
and the pages printed "undefined"; `telesuite context()` threw restAs's 403 out as a 500; brain.js's catch
flattened a refusal, a store outage and a crash into one 500. A phone request now runs as the brand record
it CARRIED (`brand-runtime.carriedBrand()`, re-keyed to a `device:` id) or the unresolved placeholder.
- **`CREDITS_COMP_PHONES`, and why no migration.** A phone sign-up is free, unverified and unlimited, so a
  wallet per number is an unlimited faucet on the provider budget: an UNLISTED number is refused before any
  wallet row or welcome grant exists. A listed number (E.164 through `phone-rules.normPhone`, hashed, matched
  WHOLE - a prefix, a suffix or another country code is not it) holds one PERSONAL wallet and is metered on
  it; its recharge is `comp_account`, never a payment. `credit_wallets.user_id` has no foreign key and every
  ledger function takes `p_user uuid`, so a Neon `app_users.id` (a v4 uuid) is a valid owner as the schema
  stands; `workspace_id` IS a foreign key to `brand_workspaces`, so a phone wallet is always personal. The
  three operator emails (`COMP_ACCOUNT_HASHES`) are unchanged and their executed tests pass.
- **#112 merged 16 seconds after it was opened, before review or CI.** CI failed on it and on main
  (`contrast-rendered` onboarding, below). The review ran afterwards, as a reviewer who wanted defects,
  through the SHIPPED routers: every brain.js action (enumerated from its own case labels) x GET/POST x
  seven caller shapes, and every calendar.js smart-brain action, with a scripted `llm.js` and a fetch that
  throws on unclaimed hosts (`tests/agents-review.spec.js`, 20 tests: the first 19 all FAIL against main's
  sources, and 21 mutations - each restoring one defect - fail the test that names them).
- **An open model proxy on the router with the most of them.** The browser-attribution rule counted a
  header's PRESENCE, so a forged bearer or a device-mode token (the one the browser never sends) stepped
  past it; an anonymous POST with no Origin needed nothing at all. Both reached brand-chat, console-chat,
  team-chat, agent-analyze, access-narrative, agentic-run (26 model calls and a crawl of tenant zero's
  site), social-run-daily and a video provider. Now: a token attributes only if the backend did not refuse
  it, and a refused one gets its own 401 sentence; the 14 model actions (`MODEL_FEATURE` in brain.js) are
  metered at existing catalog keys - the meter refuses anonymous (401) and unlisted (403) before the
  handler - and gated again in the handler for a deployment whose meter is unconfigured. The scheduler's
  bearer is free. `requireUser()` is memoised per request, so four gates cost one verification.
- **"Only a listed number spends" was true for the credits router and nowhere else.** An unlisted phone
  account ran every brain agent unmetered, and generate.js too wherever `SUPABASE_SERVICE_ROLE_KEY` is
  unset (enforce's `optional` path). `credits-core.spenderRefusal()` applies the list in require-caller,
  brain.js and calendar.js whatever the meter's state.
- **A phone account touched tenant zero's rows, twice over.** `workspace-scope.resolve()` honoured a
  caller-named `workspace_id` before it asked whether the caller was a phone account (reads of another
  workspace's agents, calendar and campaigns; PATCHes of its social posts; `ownsBundledExport` true, so the
  bundled sales export reached the analyst). And `SmartBrainDbAdapter.workspace()` turned the router's
  correct `null` back into the OLDEST workspace one layer down - team-chat, agent-analyze and the whole
  smart-brain plan read tenant zero's products, campaigns and metrics with no injection at all. The #112
  test asserted `config.workspace_id === null` on a STUB, which is exactly the value the adapter then
  replaced: a stub stands in for the layer where the defect was. calendar.js never set `req.__brand`, so
  preview/approve stamped tenant zero's brand; preview/approve built a campaign from a CALLER-SUPPLIED
  entry for anyone; sync/feedback/approve wrote rows with no `workspace_id`. Now the oldest-workspace
  default is the scheduler's only (`requestHasUser()`), the adapter refuses an unstamped scoped row, a
  person with no workspace computes but never persists, approve/reject/feedback are `409 no_workspace`, and
  the built-catalogue fallback is `ownsBundledExport`'s alone.
- **A carried record could claim to be tenant zero.** Its slug was the client's, and tenant zero is
  recognised BY SLUG (`isTenantZeroBrand`, `planningBrand`, the assistant's name) - `slug:"knickgasm"`, which
  the KNICKGASM preset in the gallery carries, pinned the shipped catalogue. The slug is the device id now;
  typography, palette and catalog_source were arbitrary nested objects ("bounded" held for the strings beside
  them) and are one level of short scalars; offerings keep their `{kind,name,url}` records, which the first
  cut dropped as non-strings.
- **Public means for nobody.** jarvis and the Agent Builder spec, made public for a signed-out page, were
  answered as the DEFAULT workspace (scoping had already resolved it): tenant zero's storefront and name.
- **A `CRON_SECRET` of 64 hex characters has a phone token's shape** (`[A-Za-z0-9_-]{40,90}`), so the cron
  read as a phone account with no workspace. The scheduler's own bearer is excluded, constant-time.
- **CI's red on `5d2ad8c` was a real defect that looked like a flake.** The credit chip ("— cr") is appended
  ~1.5 s after the brand paints, and the page-wide contrast probe usually ran first. Its text was
  `--brand-primary-dark` - a hover shade nobody adjusted for text - on a 12% tint over the wizard's primary
  button: 1.76:1, and the FREE state 2.94:1. The chip paints its own surface now with the AA-adjusted text
  token; three deterministic cases WAIT for the chip, in the placeholder, free and paid states.
- **A store that does not answer is said as such.** With the agents metered, a paused ledger answered every
  listed account `502 credit_check_failed` whose message was a PostgREST URL; it is `503
  backend_unreachable` naming the host.
- **Recorded, not changed**: an anonymous SERVER-TO-SERVER caller can still WRITE through agent-upsert,
  analyze, calendar-generate, calendar-review, config, feedback, mvt, os-run-daily-job, social-approve and
  social-skip, and a caller-named `workspace_id` is still trusted for an anonymous caller - the ungated
  posture of 2026-09-28, now measured as writes and pinned by name. None of them reaches a model any more.
- **Production is `2b2a992`** (no deployment exists for #108 onward), in device mode (`no_database_url`),
  with four model-provider variables set and no `DATABASE_URL` or `CREDITS_COMP_PHONES`. On that commit the
  anonymous model routes above are open; they were not probed, because probing them spends the keys.
  `docs/agents-status.md` has every surface, what it needs, what production answered and what unblocks it.

## ⭐ An agent branch does not spend the team's deploy budget (2026-09-29)
`vercel.json` → `"git": { "deploymentEnabled": { "claude/**": false } }`, gated by
`tests/vercel-deploy-quota.spec.js` (4 tests, executed with the real `minimatch`). Vercel refused the
last two pushes to main, `d9ac6a7` (07:24 UTC) and `61e34fc` (09:05 UTC): *"Deployment rate limited -
retry in 24 hours"*. Nothing was wrong with either commit.
- **The cap is the TEAM's, not this project's.** Hobby allows 100 deployments per rolling day across
  every project in the team. Measured at 09:10 UTC: 95 READY in the previous 24 hours - lifecycle-os
  38, anchit-work-portfolio 22, parwah 17, airpane-ar-browser 6, anchor-autopilot 4, parwah-hq 4,
  predict-natural-disasters 4. Of this project's 38, 17 were production (main) and **21 were PREVIEWS,
  every one of a `claude/<something>` branch**. Once the cap is reached, production is refused for
  EVERY project in the team, not only for the one that spent it.
- **A preview spends exactly what production needs.** An agent branch is pushed many times (merges of
  main, fix-ups, review rounds) and each push was one of the 100. Nobody opened those previews: review
  happens on the diff and on CI.
- **The same cause blocked merges.** A rate-limited preview posts a FAILED Vercel status on the PR
  head, and `auto-merge.yml` refuses any PR with a failed commit status. A MISSING status blocks
  nothing - the script refuses only `failure`/`error` statuses and failed or pending check runs, and
  the happy-path case in `workflows-guarantees.spec.js` already merges a head that carries no Vercel
  status at all.
- **CI is the build check for a PR, not a preview.** `ci.yml` runs `npm run build` and the full
  Playwright suite on every PR. A preview proved only that Vercel could build the branch, which the
  production build of main proves again on merge.
- **Vercel reads `vercel.json` from the commit being deployed**, so an EXISTING agent branch keeps
  spending previews until its head carries this change (merge main into it). `main`, `final-product`,
  `snowflake-streamlit-app` and every human branch are untouched: a branch no key matches deploys.
- **A human who wants a preview of one agent branch** runs `vercel deploy` from that checkout (`/ship`
  without `prod`) or creates a deployment from the dashboard: `git.deploymentEnabled` governs only
  Git-triggered deployments. That spends one of the same 100, so it is a choice, not a default - as is
  the deploy hook `deploy-guarantee.yml` fires after an auto-merge once `VERCEL_DEPLOY_HOOK_URL` is set
  (no two of the window's 17 production deploys share a commit, so it added none then).
- **The test models Vercel, then checks the model.** It evaluates the rule under the documented
  semantics (exact names and minimatch globs; a branch several rules match deploys when at least one
  is true; an unmatched branch deploys), and first runs that evaluator over the docs' own examples, so
  a wrong model of Vercel cannot make the config look right. `claude/*` passes a text check and still
  deploys `claude/a/b`; the spec fails on it. It also asserts every other top-level key equals main's
  (the merge-base with `origin/main`), skipping when there is no `origin/main` (CI's shallow checkout)
  and retiring once main carries the rule, so a later rewrite is never pinned by it. Mutation-verified:
  removing the rule, narrowing it to `claude/*`, widening it to `**` and changing `buildCommand` each
  fail it. `minimatch` is a declared devDependency now; it was only present through `c8` and
  `@capacitor/cli`.

## ⭐ Every action works signed out, or says what needs sign-in, in ONE sentence (2026-09-29)
`tests/signed-out-actions.spec.js` + `auth.js` → `window.LifecycleStatus` (`refusal` / `decide` / `show`).
2026-08-30 proved every page OPENS signed out and 2026-09-15 proved the wizard's commands work on the
device; nobody had pressed the rest of the product's buttons in the state the ordinary visitor is in.
The sweep drives every visible control on every page that loads auth.js (50 pages, ~325 activations
per state after de-duplication by signature) in THREE states - a reachable backend with no session,
an unreachable one, and a mobile+PIN session kept on this device - with the Times of India preset
active from the device store, and classifies each activation: worked locally (a DOM change, a
download, a blob, a window, the clipboard, the device store), said what needs sign-in (`.vh-status`,
accent rule), or disabled with its reason. A dialog, a page error, a failure frame for the ordinary
state, a raw code, a 401 rendered as an error, a silent 401 or a dead click is a defect.
- **The same shape on nine pages**: the handler asked the server FIRST, the server answered 401
  `sign_in_required` exactly as it should, and the page painted it red - `calendar.html` did so ON
  LOAD (`autoPlanOnce` → `generatePlan`), so the first thing every signed-out visitor saw was
  *"Failed to generate the plan {"ok":false,"error":"sign_in_required"...}"*. Also `credits.html`
  (usage + ledger + the three period buttons), `brand-connections.html`, all five
  `data-analysis.html` tabs, `publishing.html`'s dispatch log, `telesuite.html`, `lifecycle-calendar`;
  `payments.html` printed `(sign_in_required)` inside a sentence. Being signed out is the most
  ordinary state there is, and a fault frame for it teaches people the frame means nothing.
- **One decision, before anything is sent, one sentence per state.** `LifecycleStatus.refusal(what,
  {metered})` reads the record auth.js already publishes and answers null (a verified server-mode
  session, the localhost preview, an undecided boot - the server judges) or an Error carrying the
  state's sentence: `signed-out`, `unreachable` (names the host), `unconfigured`, `device-session`
  (the server cannot verify an account that exists only in this browser; its token is never sent),
  `unverified-session`, `no-wallet` (a phone account asked for a metered feature - credits-core's own
  refusal, said before the request). Pages throw it from their request helper, so every existing
  `catch` → `LifecycleFailure.show()` renders the status line: `LifecycleFailure.html()` recognises an
  ordinary refusal - its own, or the server's `sign_in_required` / `credits_require_account` /
  `account_type_unsupported` - and hands it to `LifecycleStatus`. A 503 from a paused backend on a
  request that WAS made stays the failure frame; that is what the frame is for.
- **Decide after auth.js has decided.** `brand-connections.html` still opened red in the UNREACHABLE
  state only: its `load()` ran before the reachability probe had failed, `refusal()` saw `pending`,
  answered null, and the 503 came back as a frame. `decide()` awaits `LifecycleAuth.backendState()`
  (bounded by the gate's 8 s). A live host answers faster than a dead one fails, which is why the
  signed-out run passed and the unreachable one did not.
- **A dead click is a defect even when the box is empty**: Ask / Send / the Studio copilot's ➤ with
  nothing typed did nothing at all. "Type a question first." beside the box, in the accent rule.
- **Two pages threw on load under any brand but tenant zero**: `premium-experience.html`'s
  `renderMailer()` wrote to a rating badge the brand layer had already stripped, and
  `connector-3d.html`'s engine called `render()` back into a wrap `gateShipped` had replaced with the
  marker. A missing node is a state a render tolerates; a gated demo stops rendering.
- **The harness had to earn its verdicts**: a ticker mutates in two consecutive windows, a load-time
  settle in one - only the intersection is excluded, or the calendar's day chips (re-synced once by
  `region-context.js`) read as dead; a read 150 ms after a press sees "Generating…" and misses the
  frame the 401 then draws, so the read waits for the press's own API requests to settle; the credit
  pill's balance poll landing inside a click window is not that click's 401; `.chip`/`.tab` spans with
  no handler are badges, not controls; a `<select>` is an input whose value changing IS the outcome;
  blocked CDN globals (`Chart`, `Papa`, `JSZip`…) are stubbed so a page is measured on its own code.
- **Tests that asserted the frame for a request the page no longer makes moved to the state where it
  still does**: `error-presentation`'s ledger and TeleSuite cases drive the localhost preview (the
  2026-09-28 precedent). Mutation-verified: restoring the server-first calendar handler, the silent
  Ask, or a native `alert` each fails the sweep on that row.

## ⭐ Whose brand a bare /lp link wears, and what a gated block is exempt from (2026-09-29)
Four post-merge review findings on PRs #102/#103, each reproduced by an EXECUTED test first
(`tests/router-calendar.spec.js` over the harness, `tests/audit-pages.spec.js` driving
`scripts/audit-pages.js` as a module) and each mutation-verified.
- **The /lp/:id FALLBACK wore tenant zero's brand on another tenant's campaign.** An ordinary
  `/lp/<id>` link carries no `workspace_id` (that is how `smart-brain-plan.js` and `smart-brain.html`
  mint them), so `brandForWorkspace` was skipped and `buildFallbackLanding` fell through to its
  `defaultBrand()` door. Executing it found the defect one layer deeper: `SmartBrainDbAdapter`
  scoped the lookup to the DEFAULT workspace, so another tenant's PERSISTED page was never found
  either - every bare link fell to the fallback, and the fallback was tenant zero's. The id is the
  capability (the database already serves the row to `anon` by id for exactly this route), so it is
  now a **guarded point lookup across workspaces** (`anyWorkspace`, refused unless by id with
  `limit 1`), the row's own `workspace_id` rides `diag` and decides the brand, a calendar slot that
  advertises the id names it when no row exists yet, and with no record the page is **NEUTRAL** with
  a `[DATA REQUIRED BEFORE LAUNCH: brand and landing page, campaign <id>]` marker - system colours,
  nobody's palette. `buildFallbackLanding` no longer reaches for `defaultBrand()`; the shipped
  record is used only when the record itself is tenant zero's (the oldest workspace), and a link's
  `?workspace_id=` is ignored, because reading it would let any link name any brand. The fake
  PostgREST in the spec APPLIES the URL's filters, so a lookup carrying the wrong workspace finds
  nothing exactly as the real database would.
- **`force` is a boolean and a query string carries strings.** `!!(body.force || q.force)` read
  `?force=false` and `?force=0` as true and skipped `buildLifecycleMailer`'s retrieve-first path: two
  LLM calls and the persisted mailer overwritten, on a request that said not to. `1`/`true`/`yes`,
  any case, enable; nothing else does.
- **A gated block is exempt from the CHROME rules, not from the rules that apply everywhere.**
  `data-ms-built-for` / `data-shipped-for` blocks were stripped once, up front, before every text
  rule - so a fabricated rating, a banned phrase or a dash inside one was never inspected, though the
  owning tenant reads it and rule 2 says "everywhere". Two texts now: `text` (code stripped, nothing
  else) for the everywhere rules, `chrome` (gated blocks removed) for every `!isAsset` rule - the
  same split the page-level BRAND_ASSET classification already makes. 66 pages, still 0 blockers.
- **The balanced walk ran on RAW html and failed OPEN.** `<!-- <div data-shipped-for="x"> -->` (or
  the same in a script string) has no close, so the walk advanced to EOF and everything after it -
  blockers included - was skipped. Comments, scripts and styles are stripped in ONE left-to-right
  pass (three separate regex passes have an order-dependent hole either way round), the walk runs on
  the result, and an unbalanced gate now strips NOTHING and is reported as `gated-unbalanced`: a
  malformed gate earns no exemption. The comment tests assert the blocker AND the absence of that
  warning, because the fail-closed half alone would keep the blocker and add noise nobody reads.
- Left as found: the `X-KNICKGASM-LP` header and `knickgasm-lp-<id>.html` download name on the lp
  path are tenant-zero literals that predate this round; the router spec still asserts them by name.

## ⭐ The app chrome is Lifecycle OS's mark, never a tenant's - even in the tab (2026-09-29) — read `docs/platform-identity.md`
`assets/lifecycle-os-mark.svg` + `scripts/build-platform-mark.js`, gated by `tests/platform-identity.spec.js`
(8 tests, executed: 45 app pages rendered in Chromium under TWO brands, the manifest fetched, `sw.js` run
in a vm, every raster's pixels read). A screenshot of the browser tab showed tenant zero's logo. The app IS
the active brand in its palette, fonts, name and copy; it is NOT the brand in the tab, the touch icon, the
manifest, the share card, the rail wordmark or the launcher - those identify the TOOL, and every one of
them was `favicon.png` (tenant zero's mark). `brand-context.js` then wrote the active brand's
`favicon_url || logo_url` onto `<link rel=icon>` and REPLACED the rail mark with the brand's logo, so the
product had no mark of its own anywhere a person looks first.
- **Three kinds of mark, three sources.** PLATFORM chrome = the mark, always. The ACTIVE brand's logo =
  ITS record (`brand.logo_url`) in the brand slot beneath the wordmark (`.lnav-brandlogo`, written only by
  `brand-context.fillBrandSlot()`), else a monogram of its name - never another tenant's file. Tenant
  zero's OWN artefacts = the frozen `diff-version` snapshot, the only remaining referrer of `favicon.png`.
- **One SVG, every raster rendered from it** (no pure-Node rasteriser is installed; Chromium is, so the
  PNGs are committed - Vercel's build has no browser). Three shapes because three consumers crop
  differently: `any` (rounded, transparent corners), `fullbleed` (iOS paints transparent touch-icon
  pixels BLACK; a maskable icon is cropped to a circle), `glyph` (the Android adaptive foreground, inside
  the centre 66/108). The mark's three colours are neutral by the audit's OWN `lowSat` rule, now exported
  from `scripts/audit-pages.js` together with `BRAND_ASSET`, whose body became `main()` so a spec can
  import the classification instead of copying it.
- **The inline rail mark carries NO hex**: glyph in `currentColor`, tile in `--vh-panel-2`. The gate
  asserts its rendered stroke equals the wordmark's ink and is neither the brand's primary nor its accent,
  so a mark that re-colours itself per tenant fails.
- **Found by RUNNING it, not by reading it**: the SVG's comment said `--brand-*`, and `--` inside an XML
  comment makes the file malformed - every consumer decodes it as nothing, silently; only `img.decode()`
  in Chromium reported it. Two app pages are `meta refresh` stubs, and a harness with no rewrites measured
  a 404 body as "no icon at all" - it reads the deployment's exact rewrites from `vercel.json` now. And the
  harness's aborted cross-origin image loads tripped the slot's own broken-logo fallback (monogram +
  `data-brand-logo-failed`), hiding the URL under test: images are answered with a 1x1 PNG.
- **`sw.js` is asserted by executing its install handler** and reading the array it hands to
  `caches.addAll()`, not by a regex over the file. 59 root pages + 37 generated `reports/growth-book/
  playbook` pages carry the same identity block; 16 pages had no icon at all and got the browser default.

## ⭐ The money and send paths are EXECUTED, and four of them were wrong (2026-09-28)
`tests/lib/fake-supabase.js` + `credits-meter-executed`, `dispatch-queue-executed`,
`oauth-handshake-executed`, `deliverability-gate-executed` (57 tests). `coverage/UNTESTED.md` ranked
the queue, the vault, the meter and the gate among the worst load-bearing files: every test on them
was a pure-function test, and nothing ran a hold, a lease, a callback or a resolver. The modules now
run UNMODIFIED against an in-memory GoTrue + PostgREST that enforces the two facts their correctness
rests on instead of trusting the caller - the `dispatch_jobs (workspace_id, idempotency_key)` UNIQUE
INDEX answers a second insert with 23505, and RLS shows a user's token only its own workspaces - with
the ledger RPCs re-implemented from `20260809130000_credits.sql`, `global.fetch` throwing on any URL a
case did not route, and `dns.promises` a zone table controlled per name, code and retry count. Every
assertion is on what was held, settled, refused, leased, stored, redirected or scored; none reads
source, so the executed-tests ratchet is untouched (178, 45 files). Eleven mutations verified.
- **`?op=fulfil` could never be reached.** The operator confirms an off-platform payment with
  `CRON_SECRET`; the op sat below `requireUser()`, which verifies the bearer against `/auth/v1/user`,
  then compared the SAME bearer to the secret. No token satisfies both, so every real purchase (not
  comp, not `CREDITS_ALLOW_SELF_SERVE`) stayed `pending` for good. The case read as correct; only
  driving the router showed it. The operator branch now runs first, compared in constant time.
- **A sign-in could START on a deployment that could not store its result.** With no
  `CONNECTION_SECRET_KEY` the operator consented at Klaviyo, the code was exchanged, and
  `persistGrant()` threw 503 out of `handleCallback()` - OUTSIDE the router's try/catch - so a
  browser navigation ended on a JSON 500 with the code spent and the token dropped. `oauth-start`
  refuses 503 up front and writes no state; the callback re-checks BEFORE the exchange
  (`reason=vault_unavailable`); a throw in the callback is a redirect with a reason, never a body.
  And `safeReturnTo()` keeps a query on purpose, so `/publishing?tab=hub` landed on
  `tab=hub?oauth=connected` and the page could not say the connection had succeeded (`landing()`).
- **A PAUSED warmup never blocked.** The paused branch was nested INSIDE `status === 'active'`, so
  the send went out at exactly the moment the throttle had said stop. A DNS outage on the A lookup
  was reported as "No A record for <domain>" - a fact about us stated as a fact about the domain, the
  confusion the module's own header refuses. `resolveRecord()` promised to carry the system error and
  `doh.error || sys.error` dropped it every time. A Facebook caption was scored for lacking a subject
  and an unsubscribe link (bulk EMAIL law): `analyzeContent({ emailRules })`, default unchanged.
- **The fake is faithful where it matters and nowhere else.** A fake that accepted a second identical
  row would pass a queue that double-posts; one that answered every URL would pass a send that
  escaped the kill switch. Column defaults, `Prefer: count=exact` and `resolution=merge-duplicates`
  are modelled because the modules read them; nothing else is.
- Coverage (`npm run coverage`, both Chromium projects, `3f1de02` → this branch): credits-core
  417/736 → 761/766 lines, dispatch-core 169/543 → 539/543, oauth-core 174/515 → 557/557,
  deliverability-core 454/764 → 780/782, preflight-core 168/250 → 256/262,
  workspace-connections-core 877/1141 → 994/1152; combined 56.0% → 58.0% (`coverage/UNTESTED.md`).

## ⭐ The four ?action= routers are EXECUTED, and executing them found what reading never did (2026-09-28)
`tests/router-{brain,calendar,competitor,kb}.spec.js` over `tests/router-harness.js`. `api/brain.js`,
`api/calendar.js`, `api/competitor.js` and `api/kb.js` front almost every feature; until now no test
loaded three of them and only half of the fourth ran (`coverage/UNTESTED.md`: brain 0/1205, competitor
0/560, calendar 0/458, kb 431/862). Each spec requires the SHIPPED module - `credits.metered` and
`request-scope` wrappers included - and drives it over a real `http.Server` with the Vercel request
shape (the same drained-and-restored stream replica `meta-webhook-raw-body.spec.js` mirrors from
@vercel/node), so a request arrives the way an attacker's does. Measured with `npm run coverage`,
same command, same machine, clean `3f1de02` vs the same tree plus these specs and fixes: brain
310/1226 → 1220/1228, calendar 0/458 → 462/468, competitor 0/560 → 567/567, kb 431/862 → 850/862;
combined 57,631/102,459 (56.2%) → 60,699/102,478 (59.2%), 1738 tests, 0 failed.
- **Every action is enumerated from the router's own labels, and a table entry is mandatory.** A new
  `case` with no test fails the enumeration, and a floor on the count means a gutted enumeration cannot
  pass. Per action: the admitted request reaches its core with the arguments the router BUILT (the
  home market from the brand record, the workspace from the session, the caller's own token to a
  PostgREST store); where a gate exists, an anonymous request and a forged bearer are refused BEFORE
  the core, with no network call beyond the router's scoping lookups and no credit hold. `global.fetch`
  throws on any host the fake project does not claim, so a refusal that had already spent money shows
  up as an escaped call rather than a silent 401.
- **A stub on a name a module does not export intercepts nothing** (the 2026-09-15 finding, made
  structural): `Stubs.on()` refuses it. And a router that binds a dependency at LOAD time (brain.js
  binds `llm.js`; calendar.js destructures `lib/smart-brain/services.js` and binds the two modules
  that export the function itself) needs its cache entry swapped and the router re-required, or the
  stub is a key nobody reads.
- **Four defects, none visible in the source, each pinned by the test that found it:**
  `?action=lifecycle-build-mailer` answered **500 "q is not defined"** on every request without
  `force:true` (`q` was declared inside the `lifecycle-list` branch); the `/lp/:id` FALLBACK page never
  resolved the workspace's brand (`body` exists only inside `smartBrain()`/`lifecycle()`, and the
  ReferenceError was swallowed by a catch); `api/competitor.js` had **no OPTIONS branch**, so a
  cross-origin preflight for `?action=poll` RAN the IMAP poll; and `?action=snowflake-metrics`
  answered 501 with `ok:true` because `Object.assign({ ok:false }, out)` let the core's `ok` win.
  Against the pristine routers the specs fail on exactly those tests and nowhere else.
- **The ungated set is pinned by NAME.** 63 brain.js actions carry no caller gate: the only rule on
  them is browser attribution (an Origin with neither session nor `workspace_id` is refused or served
  demo data BEFORE the switch), so an anonymous non-browser caller with an explicit `workspace_id`
  - or none, which resolves to the DEFAULT workspace, tenant zero - reaches the core. Several of those
  cores reach a model or a paid provider (`console-chat`, `access-narrative`, `brand-chat`,
  `agent-chat`, `team-chat`, `agentic-run`, `generate`, `video-generate`, `mailer-assets`, `tts`,
  `calendar-scenarios`, `analysis-narrative`, `social-run-daily` POST). Each is PROVEN admitted for
  an anonymous server-to-server request, which is what makes the list a measurement: a gate added to
  one fails its admitted test and the pin shrinks; a NEW ungated action fails the pin and has to be
  argued for. Recorded here, not changed here - `agent-chat` is the buyer-facing widget and the
  cron/worker paths are userless by design, so the fix is a decision, not a one-liner.
- **The credit meter is not stubbed.** `calendar.js`'s metered actions prove, against the fake
  project, that an anonymous POST is refused with no hold, a session takes a hold that settles for the
  CATALOG price (the fake `credit_settle` echoes `p_actual`, so the receipt assertion is about the
  price list, not the fake), a 4xx from the generator RELEASES it, and the scheduler's bearer is free.
- **Two harness lessons.** The comment stripper used to enumerate the switch ate ~500 lines because
  `api/*.js` inside a `//` comment read as a block-comment opener (full-line `//` first, then
  `/* */`). And `workspace-scope`'s per-user preference cache survives a swapped network guard: a test
  that primes it and then pretends the user has no workspace must `invalidate()` or it reads a table
  the new guard never claimed and reports a 500.
- **The coverage tooling needs a git checkout** (`browser.js` uses `git ls-files`), so a copied tree
  cannot be measured; a clean baseline is taken in the worktree with the changed files reverted and
  the new specs moved out until Playwright has collected. And the scratchpad is SHARED between agent
  sessions on this repo: two runs writing one log name interleave, and the "exit=0" you read may be
  the other session's. Prefix scratch files with the task.
- Left as found, named so they are argued for rather than forgotten: brain.js's default "Unknown
  action" reply advertises 57 of the 89 actions it dispatches (the test asserts advertised ⊆ real);
  `mailer-assets` defaults `market` to the literal `'UK'` and competitor.js's `benchmark` to `'US'`
  (the 2026-09-15 home-market sweep missed both); `agent-sync` defaults to tenant zero's agent id.

## [SUPERSEDED 2026-10-10: Google is the only sign-in, see the top section] The one sign-in is a mobile number and a 4-digit PIN (2026-09-28) — read `docs/mobile-pin-signin.md`
`api/_shared/mobile-auth-core.js` + `phone-rules.js` on `public-config.js?action=auth&op=status|enter|me|
signout|signout_all` (still 12/12), the `MAUTH` block in `auth.js`, gated by `tests/mobile-pin-signin.spec.js`
(24 tests, executed). The operator's words: "signin/signup with mobile number and a 4 digit password - save in
db (neon) or local browser cache whichever can be used - just like in parwah-hq", and "comment out all other
signin and signup". Mirrors parwah-hq's shape: ONE `enter` does sign-up and sign-in (number → PIN row → name
row for a new number → one Continue button whose label changes), inline in the rail, on the current page.
- **Commented out, not deleted, each under a dated banner**: `signInWithOAuth` and the whole Supabase session
  flow in `auth.js` (`getSession`, `onAuthStateChange`, the OAuth callback helpers, the profile modal), the
  brand gate's Google button in `brand-context.js`, the Studio's `vhd_users`/`vhd_session` overlay, and the
  `sb-*-auth-token` localStorage scans. The Supabase client `auth.js` builds is ANONYMOUS
  (`persistSession:false`, `detectSessionInUrl:false`): nothing can produce a Supabase session any more, so
  the mobile+PIN session is the one session source.
- **Four digits is the spec, so the lockout matters MORE**: the first-guessed PINs and any straight run are
  refused, scrypt + per-user salt + `timingSafeEqual`, 5 tries → 15-minute lock counted on the row, a per-IP
  budget of 25 `enter`/10 min counted in the database, sessions store ONLY the sha256 of a 32-byte token,
  90 days, `X-Lifecycle-Token` (the bearer is sent too so the gates that read one see it; a JWT has two dots,
  ours has none, so `looksLikeToken()` cannot confuse them).
- **Two stores, chosen honestly.** `op=status` answers `server` only when a URL is set AND `select 1` answers;
  else `device` with the REASON (no URL / unreachable + host). In device mode the browser runs the same state
  machine against localStorage (`lifecycle.auth.device.users`, PBKDF2-SHA256 via WebCrypto, 120k iterations)
  and a parity test holds its copy of the rules to the server's. A server session is validated with `op=me`
  on every boot: 401 clears it; a database that is not answering KEEPS it, marks it unverified, and the mode
  line says so - a person whose account is in the database is never shown a device sign-up as the same account.
- **A device token proves nothing to anyone but that browser, so it is never sent** (`LifecycleAuth.apiToken()`
  is the one source every same-origin request uses), and the server refuses one EXACTLY like an anonymous
  call. `requireUser()` accepts a server-mode token as `{provider:'mobile-pin'}`; `restAs()` - the one door
  every as-the-caller Supabase read goes through - refuses a phone account with a sentence instead of
  PostgREST's 401; the credit meter refuses it BEFORE a wallet exists (a phone sign-up is free and unverified,
  so a welcome grant per number would be an unlimited faucet). `internal` stays false: keyed on an email domain.
- **A phone account has no Supabase identity, so its workspaces live on the device in BOTH modes**, and the
  wizard says both halves in one accent-rule sentence: "Signed in as <name> · workspaces are saved on this
  device" (+ "· account in the database" in server mode). Never "sign in" to a person who just did.
- **The device store is PER ACCOUNT** (review, 2026-09-29): `lifecycle.brand.device.workspaces.<user id>`;
  the unscoped key serves ONLY the no-session states. A browser is shared, and with one key person B signing
  in saw person A's brands. A sign-in adopts no anonymous rows, a sign-out deletes none, and brand-context's
  backend listener re-reads when the NAMESPACE changes, not only the mode (on a device with no database a
  sign-in leaves the mode at `device`, so a mode-only listener left the previous person's brand on screen).
- **Three more review findings, each reproduced by an executed test before the fix**: the LOSER of a
  sign-up race (two first sign-ups for one number, `23505` on the second insert) kept `isNew` and was issued a
  session for the winner's account - it is a sign-in now and is held to the PIN check; `pin_tries` was
  read-increment-write in JavaScript, so five concurrent wrong PINs consumed ONE attempt and the lock never
  fired - it is one `update ... case ... returning` statement and the lock is decided from the RETURNED row
  (the in-memory store runs statements one at a time so the race is real in the test); and `privacy.html`
  still said a Google profile authenticates and Supabase Auth holds the session - rewritten for the sign-in
  that exists, Google under a `data-historical` section. All mutation-verified.
- **Tests that signed in through a `getSession` stub were re-targeted, and two changed meaning on purpose**:
  `onboarding-without-backend`'s signed-in cases no longer assert a server brand path (no browser session can
  take it), and `error-presentation`'s "Your brands" cases drive the LOCALHOST PREVIEW, the one state left in
  which the wizard asks the server and can be refused. Their headers say why. `WebCrypto.subtle` exists only
  in a secure context, so the device flow is driven from `127.0.0.1`, not the `app.example.test` fixture.
- **Found by running it**: an expired lock left `locked_until` set after a correct sign-in (locking zeroes
  `pin_tries`, and only `pin_tries` triggered the reset); and the onboarding activation test read
  `BrandContext.mode` ~200 ms before it is decided, which failed identically against main's own tree here.

### Verified on production (2026-09-29) — the drive, the two findings, the coverage
- **Production runs DEVICE mode**, read from production itself: `?action=auth&op=status` answers
  `{"mode":"device","reason":"no_database_url",...}` — no `DATABASE_URL` on Vercel. The live deployment is
  `dpl_8AEwJP1NWLjyvxvSB7yuLmZzSiB9` at `2b2a992` (`d9ac6a7` waits on the free-tier deploy quota). The
  deployed `auth.js`, `brand-context.js`, `smart-brain.html`, `onboarding.html` are byte-identical to that
  commit; `credits.js`/`theme.css`/`index.html` match through Vercel's ETag (= md5 of the body). The MAUTH
  panel ships; both `signInWithOAuth` lines are comments under the dated banners; no Google control anywhere.
- **The browser drive was against production's deployed bytes served from 127.0.0.1**, because the container's
  egress policy denies the production host (403 on CONNECT for curl and Chromium alike), the supabase-js CDN
  and the paused Supabase host. The status endpoint's JSON was production's own. Full flow driven and
  screenshotted: sign-up with a fixture number, weak PINs `1234`/`0000` refused, invalid +91/+1 numbers refused
  with the country sentence, reload keeps the session, `/brain` sees it, sign-out keeps the account and the
  brand, sign-in again, 4/3/2/1 tries left then the 15-minute lock, the right PIN refused while locked, and the
  wizard writing under `lifecycle.brand.device.workspaces.<user id>`. Record in `docs/mobile-pin-signin.md`.
- **Finding 1, on the deployed bytes: the page went DIM after Sign in on a desktop and stayed dim after
  signing in.** `mauthOpenPanel()` added `open` to `#lifecycle-nav` unconditionally and the drawer backdrop is
  not scoped to the phone breakpoint, so at 1280px the only effect was a 55% black pointer-catching sheet over
  the page: the wizard's own Next button was unclickable and nothing said Escape was the way out. The panel now
  opens the drawer only when the burger is DISPLAYED (computed style, not a breakpoint copied from the CSS) and
  only if it was closed, and closes what it opened when the panel goes; a drawer the person opened stays.
  **The existing suite could not see it**: after sign-in it only ever `evaluate`d clicks and API calls, never a
  real click on page content. Driven at 1280px and 390px now, with `click({trial:true})` — the same
  actionability check that reported the defect.
- **Finding 2: `requireUser()` told a server-mode account whose database is DOWN that it was "kept on this
  device only"** (401). A token of our shape only ever comes from a server-mode sign-in, so `unreachable` is
  the database being down, not the person being signed out: `503 backend_unreachable` naming the host now,
  `require-caller` passes the 503 through, `no_database` keeps the 401. Same distinction the file's own header
  draws for the Supabase path, flattened one branch below it.
- **Finding 3, at 390px: the signed-out notice sat ON the menu button.** The bar that says "the Sign in chip in
  the menu" is sticky at `top:0`, z-index 120, over the rail's fixed mobile bar (z 100), so on a phone the burger
  that opens that menu was under it and Sign in was reachable only after Dismiss. It sticks at
  `top:var(--ltb-h)` now (the rail's published mobile-bar height, 0 on a desktop) and is inserted after the
  rail, whose spacer reserves that height in flow. Found because the drawer test's burger press hung on
  `#lc-authnotice intercepts pointer events` — a hang, not a failure, because a click has no default timeout.
- **Five executed tests added** (29 total): cross-page session after navigation; forged/malformed/JWT-shaped/
  absent tokens at `op=me` through the shipped handler plus a forged STORED session cleared on boot with the
  note; the concurrent-lockout race through the shipped handler; and the two findings. Both fixes are
  mutation-verified.

## ⭐ Five functions nobody had ever called (2026-09-28)
`api/_shared/pipeline-core.js` + `api/ai/pipeline/{strategy,variant,images,html,score}.js`, gated by
`tests/pipeline-executed.spec.js` (15 tests, executed). `coverage/UNTESTED.md` listed the five
pipeline stages at **0%**: five of this deployment's TWELVE serverless functions, never loaded by
any test. Loading them and sending each one request found six things, none of them visible from
reading the two files beside them (`generate.js`, `image.js`) that had been fixed and looked complete:
- **The 2026-08-23 finding was still open on five routes.** Each stage opened with `corsHeaders()`
  (a wildcard) and went straight to `callLLM`. A grep for `requireCaller` under `api/ai/` returned
  two hits and stopped looking. **No meter** either (a mailer that costs credits through
  `generate.js` was free through the pipeline) and **no request scope** (a workspace's own keys and
  model order were ignored; the platform's keys were spent). Deleting a wall means auditing every
  route that enforced the same rule elsewhere; so does ADDING one.
- **One tenant's prompt for every tenant, and underneath it a tea brand's.** The system prompts named
  tenant zero, its hexes, fonts, logo URL, store domains and legal footer, and under a
  search-and-replace rebrand still read "first-flush", "7,000 feet", "farm direct", "steaming pair",
  "the finest ... I've ever tasted". A brand onboarded yesterday got a mailer built from all of it.
- **Instructions to fabricate, as mandatory content.** "⭐⭐⭐⭐⭐ ([N] reviews)", "🔥 [N] units sold in
  the last 24 hours (N: 25-90)", "4.8/5 · 50K+ REVIEWS", a templated testimonial, an invented code
  and a shipping threshold, per product card. None of it reachable by `gateProof()`. Seeding a shape
  with values IS an instruction to invent them (the 2026-08-14 finding), and here the range to
  invent from was written down.
- **A black section in the html stage's own fallback** (`#0a1f13` on two Variant B bands), which
  `asset-no-black-background.spec.js` could not see because this renderer was not on its list. The
  gate only sees what it is pointed at; a renderer that is never executed is not pointed at.
- **One door now.** `admit()` (caller gate, body, the brand resolved for THIS request); `briefing()`
  (the brand block + the `email.mailer` contract brief + the evidence block or its explicit
  no-evidence state, in every writing prompt); `tokens()` (a section palette through
  `sectionGround()`/`textOn()`, so no ground is a dark neutral and no text is under AA for ANY
  record); `mount()` (`credits.metered` then `request-scope.wrap`, with the `image.js` refund rule: a
  heuristic fallback, a placeholder or a skipped score releases the hold). `llm.js` is resolved at
  CALL time, because the module IS the function and a scripted model in `require.cache` must reach
  a stage that was loaded earlier. `mailer_type: 'text'` renders the TEXT type of the taxonomy.
- **The gate's own first run found the next defect.** The accent used as a SECTION (announcement bar,
  offer banner) was the raw control colour, so a brand whose accent is `#0d0d0d` got a black band
  from a token that was correct for its buttons. A control may be dark; a band goes through
  `sectionGround`. `accentBand`/`onAccentBand` sit beside `accent`/`onAccent` now.
- **Refusal is asserted in BOTH meter configurations.** With the meter configured, the credits
  wrapper's own session check refuses first, so a bypass of the stage's caller gate is invisible to
  a test that only runs the metered shape. The unmetered case is where the mutation fails.
- **A scorer carries the brand's name, not its block**: it writes no copy. Asserting the block on
  every prompt was the test being wrong, not the code.
- **What the images stage returns is not what goes in the mailer.** The data URLs are the provider's
  payload for review; `hosting_note` says to upload through `creative-image.js` and place the HOSTED
  url, because the mailer contract BLOCKS embedded base64. The old header comment said the client
  pastes the data URLs in, which would have shipped a mailer its own contract refuses.
- Also fixed on the way: `brand-placeholder.js` painted tenant zero's name and hexes for every
  caller (with a tea-brand subtitle); it paints the brand it is given. `?pipeline=1` health said
  `text_model: gpt-4o-mini (default)` on a deployment with no key at all; it says `unconfigured`,
  and the model it names when keyed is read from `llm.js`, not re-typed.
- Four mutations, each restored: discarding the gate's refusal fails the unmetered refusal test;
  dropping the evidence block fails the prompt assertion; painting the footer with the ink token
  fails the rendered gate (26 dark grounds); charging a fallen-back stage fails the ledger assertion.
- Measured with `npm run coverage` before and after (`docs/coverage.md`): the five stages went from
  0% each to 90-99% (`html` 503/514, `variant` 364/383, `strategy` 283/291, `images` 205/228,
  `score` 196/198; `pipeline-core` 287/302), combined **56.1% → 58.3%**. One different test failed
  in each full run (`workflows-guarantees:418` before, `contrast-rendered:203` after); each passes
  alone, neither touches the pipeline.

## ⭐ A brand has a HOME market, and no control opens on US (2026-09-15)
`region-context.js` (`home`, `options()`, `resolve()`), `brand-extract.js` → `homeMarket()`,
`brand-runtime.homeRegion()`, gated by `tests/brand-regions.spec.js` (17 tests, executed). Live
screenshot, active brand = The Times of India: the rail said "Market: India (IN)" while `/research`
opened on a US study, `/retention-playbook` filtered to US, the Studio offered seven typed markets
with US on, and `/plan` planned a US calendar. **Every control carried its own typed list and its
own typed default, and the record had no way to say which market is home.** Found: `research.html`
(two tab rows + `ORDER` + `show(q||"us")`), `retention-playbook.html`, `calendar.html`,
`lifecycle_mailer_architect_v34.html` (7 chips + 25 `||'US'` fallbacks), `dashboard.html`,
`knowledge-base.html`, `landing-pages.html` (4 groups), `onboarding.html` (a NEW brand started with a
US row), and on the server `brain.js` (10 sites), `calendar-generate` (a shipped 4-market list),
`calendar-export`, `landing-page-core`, `master-prompt`, `brand-llm`, `smart-brain-plan`,
`brand-context-pack`, `public-config` (`app.regions`).
- **`home:true` on exactly one region.** `normalizeRegions` keeps the first flag and drops any second;
  none is a reported `[DATA REQUIRED BEFORE LAUNCH: home market]`, never a promotion of row one.
  `homeRegion(brand)` = the flag, else the row the record leads with, else `''` — a gap, not a
  literal. Tenant zero's home is IN (its legal address is Mumbai); presets declare theirs.
- **Derived from what the site publishes, strong signals only**: `hreflang="x-default"` whose URL a
  regional alternate shares; the host's ccTLD from a DATA table (`.com/.co/.io/.ai/.me/.eu` are
  deliberately absent); the legal entity's `addressCountry`; the currency the HOME PAGE's own offers
  declare (EUR names a zone, not a country, so it never proposes); Shopify's own `Shopify.country`
  captured by `storefront-detect`. `<html lang>` and `og:locale` are WEAK and only corroborate — a
  language is not a market, and a test mutates that to strong and fails. **Two strong signals that
  disagree are a conflict with both sides shown, resolved by nobody here.** A single-market `.in`
  site used to report NO regions; its own suffix, prices and address now make it a candidate.
- **Every page control is built from `RegionContext.options()`** and opens on `home`; a brand with no
  regions renders the marker, never a list. Chips and records are matched by FAMILY (`India`/IN,
  `GB`/UK, `Global`/GLOBAL) — `codeOf()` used to compare raw strings, so the India chips on four
  pages were never bridged at all. Aggregating pages (dashboard, knowledge base) keep All as default.
- **`$$` in a JS replacement string is one `$`, and `$'` is the rest of the file.** Two of the sweep
  edits were mangled by `String.replace` patterns before a function replacer was used; the second
  appended 240 lines of the preset builder to its own end. Split/join for literal edits.
- **Four review findings on the first cut, each real (2026-09-28).** USD is NOT country-unique - it is
  the pricing currency of global `.com` storefronts - so it left `CURRENCY_COUNTRY` and joined
  `CURRENCY_ZONE` with EUR: a weak corroborator for US, never a proposal, never a conflict beside a
  real ccTLD. `sameUrl()` dropped the query string, so `/?country=US` vs `/?country=GB` read as the
  same page and the x-default matched nothing (or the wrong region); it now compares sorted params.
  The wizard's catalogue import still fell to `region:"us"` for a brand with no regions (a NEW brand
  starts with none), filing rows under a market it never declared: it is a disabled control carrying
  the `home market` marker in the accent rule, and the handler refuses even if the control is forced.
  And a re-read whose report proposed no home set `home:false` on every row, discarding the
  operator-confirmed home; the existing flag (and its row) is kept unless a NEW proposal explicitly
  replaces it, and `brand_extraction.applied['regions.home']` records `origin:'user'` or `replaced`.
  All four are executed tests in the same spec (21 now) and each is mutation-verified.
- Left as found: `auth.js` NAV `research-us/uk/global/india` rows (static rail model, deep links now
  fall to the brand's home), `reports/retention-intelligence.html` (no shell, no brand), analytics
  cores whose `'US'` names the bundled export's own market rather than a slot.

## ⭐ Hosted Supabase is a deployment choice, not an assumption (2026-09-15) — read `docs/self-hosted-supabase.md`
`selfhost/` + `scripts/selfhost-*` run the same open-source services Supabase hosts (Postgres,
PostgREST, GoTrue, Storage, Realtime, postgres-meta, Studio, behind Kong 2.8.1), pinned to the image
set upstream shipped together on 2026-09-15, trimmed to what this app calls (no Logflare/Vector,
edge-runtime, Supavisor or imgproxy). Switching is three Vercel env vars (`SUPABASE_URL`,
`SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) plus the Google OAuth redirect URI
`https://<host>/auth/v1/callback`. ONE compose serves two modes: `DB_MODE=local` (the `db` service,
behind a `local-db` profile) or `DB_MODE=external` (Neon as the database; `depends_on: db` is
`required: false` so the file needs no editing). Gated by `tests/self-hosted-supabase.spec.js`.
- **`ANON_KEY`/`SERVICE_ROLE_KEY` are JWTs signed with `JWT_SECRET`**, claims
  `{role, iss:"supabase", iat, exp}` — `scripts/selfhost-keys.js`, verified with independent Node
  crypto and against upstream's own shipped demo keys. A "random string" here is a silent 401.
- **A checked-in constant outranked the environment in the browser-facing route.**
  `api/public-config.js` read `ldb.url || process.env.SUPABASE_URL`, so every visitor was handed
  the paused hosted project no matter what the deployment said — the defect `brain-core.js` had
  already fixed on the server, arriving through the other door. `services.js` and `os-backbone.js`
  paired an env URL with the FILE's key (a guaranteed 401). Env first everywhere; `data/linked-db.json`
  now ships EMPTY (third baked-in ref to go stale here). The test PLANTS a pinned file via
  `process.cwd()` to prove the env wins — with the shipped empty file a regression is invisible.
- **Timestamp order is not name order.** (`20260719_ci_subscriptions.sql` is `20260719000000_…` since 2026-10-10.) `20260719_ci_subscriptions.sql` (8-digit prefix, midnight)
  sorts AFTER `20260719140000_…` by name because `_` > any digit. The applier pads to 14 digits;
  the ledger is keyed by file name because three prefixes (`20260609`, `20260610`, `20260703`) are
  used twice, which rules out the CLI's `schema_migrations`. `COMBINED_RUN_THIS.sql` holds 8 of 58
  migrations — measured, pinned, not used.
- **A managed Postgres has no superuser, and that is the whole shape of external mode.** Postgres lets
  only a superuser create a `BYPASSRLS` role, so on Neon `service_role` is RLS-filtered (the bootstrap
  warns, `selfhost-check.js` reports it, the runbook gives the lead). Realtime's README says its
  migrations need a superuser and its self-host seed hardcodes `ssl_enforced: false`, so Realtime on
  Neon is "confirm on your project" — the app degrades to polling (`credits.js` 60 s,
  `reports/dashboard.html` 5 min). PostgREST with `PGRST_DB_USE_LEGACY_GUCS=false` sets
  `request.jwt.claims`, NOT `request.jwt.claim.sub`; the upstream init-script `auth.uid()` reads
  only the latter and would deny everyone — the bootstrap reads both.
- **Nothing was booted.** Docker was present but image pulls were denied by egress policy and no Neon
  project was reachable; the runbook says exactly what was executed (compose validated by Docker
  Compose itself, byte-identical to the kit's own parser; keys; ordering; guards; auth.js in
  Chromium against `https://db.example.org`) and what was not (any container, any real database).

## ⭐⭐ It is now a UNIVERSAL brand platform (2026-08-09) — read `docs/universal-brand-platform.md`
This is no longer a single-brand app. Any signed-in user onboards their own brand and the whole app
runs as that brand for them. Three layers, none of which added a serverless function (still 12/12 —
all logic in `api/_shared/`, mounted via `?action=` on `public-config.js` / `brain.js`):
- **Brand layer** — `/onboarding` is the FIRST SCREEN (brand data → colour schema → typography →
  voice → catalog → activate). `brand_workspaces` + `brand_user_prefs.active_workspace_id` (per
  user, RLS-private). `brand-context.js` writes `--brand-*` tokens onto `<html>`; **`theme.css`
  resolves every colour/font through them**, so all pages re-skin at once — never hardcode a brand
  colour or font in a new page, always go through the `--vh-*` / `--brand-*` tokens.
  `validatePalette()` BLOCKS activation on dark-neutral surfaces or sub-AA contrast.
  KNICKGASM is now just tenant zero (`data/brands/_default.json`).
  - **Read the brand off its own site** — `_shared/brand-extract.js` on `?op=extract` (still 12/12)
    extracts name, tagline, logo, palette, typography, observed voice, verbatim claims, social,
    legal entity and regions from the URL pasted on step 1. It rides the SAME crawl as the catalogue
    importer (`site-crawl.js` gained optional `onPage` + `rank` hooks) so there is one set of scope,
    robots and SSRF rules. **Every value is a CANDIDATE carrying its source URL and signal; nothing
    is applied until the operator presses Use**, and a field the site did not publish comes back as
    a `[DATA REQUIRED BEFORE LAUNCH: ...]` marker. Colours are never pooled by frequency: sightings
    are split into `identity` / `action` / `surface` / `ink` / `support` roles, `proposed.primary`
    comes ONLY from an identity signal (theme-color, manifest `theme_color`, a `--brand-*` token),
    and an identity-vs-action disagreement is reported as a conflict rather than resolved. No
    browser is available, so this is CSS/HTML parsing and its blind spots are returned in `limits[]`.
  - **The brand CONTEXT PACK** — `_shared/brand-context-pack.js` on `?op=context-*` (still 12/12),
    table `brand_context_packs`. One durable record per brand, built from its own URL and kept as its
    standing context: a **DESIGN.md** in the open `google-labs-code/design.md` format (Apache-2.0,
    version `alpha` — conform to it, do NOT invent a shape), a knowledge base from that domain ONLY
    (verbatim: each page's own declared description and headings, no LLM paraphrase — a paraphrase of
    a brand fact is a new brand fact nobody approved), the catalogue via the existing `importCatalog`,
    and a GitHub repo search. **Keyed to URL AND name** (`brand_key = <host>|<folded name>`, unique
    per workspace): re-running updates, lookalike names cannot collide, and a domain/name change
    starts a new pack instead of overwriting a report about a different site.
    - **DESIGN.md rules**: front matter `version/name/description/omitted/colors/typography/rounded/
      spacing`; the 8 spec sections in order, each exactly ONCE (a duplicate heading rejects the file).
      The spec's `omitted` key IS our zero-fabrication rule — an unpublished section is declared
      omitted *with a reason*, never filled. `primary` comes ONLY from an identity signal; `secondary`
      only when the action colour genuinely differs; **never promote a frequency-ranked colour**. Text
      tokens are the `readableAsText()`-adjusted values against the worst-case surface using
      `core.TEXT_AA` (never a raw brand colour as text), and every adjustment is printed with ratios.
    - **User data wins, structurally**: `brand_field_provenance` + the `brand_context_apply()` SQL
      function is the ONLY door an automatic value may come through, and it refuses any field whose
      origin is `user` — in the database, not in call order. `saveWorkspace()` calls
      `brand_fields_claim_user()` with the fields the operator actually sent. `voice.banned` can never
      be machine-filled.
    - **Only the exact correct option** (2026-08-13): `secondary` is emitted ONLY when
      `sources.accent.from_role === 'action'` — proposePalette's support-colour fallback is fine for a
      wizard where a human confirms and wrong for a token consumed without one. `sources.<role>` now
      carries `confidence` / `from_role` / `ranked_not_declared` (the wizard was hardcoding
      `'declared'` on every role). Typography emits only `declared`/`strong` candidates: **a family
      the page LOADS is not one it USES**, and a link-only candidate can otherwise fill an empty slot
      and become `[0]`. `site-crawl` now re-checks scope on the URL that ANSWERED — an in-scope path
      that 301s off-origin had its body ingested. Derived tokens (`on-primary`, `*-text`, adjusted
      `neutral`) are labelled `DERIVED from <input>`. `design.selection` records per field the value,
      signal, source URL, `rank_taken` of `candidates_considered` and `chosen_by`, and `applyPack()`
      marks an `operator-override` naming what the pack ranked first.
    - **GitHub degrades honestly**: `searched:false` (could not reach GitHub) is NEVER reported as
      "no repositories". A repo is the brand's only on evidence independent of its name (the site
      links to that owner, or the repo `homepage` is on the brand's domain); a name match is
      `unverified` and never counted.
    - Long work is a **convergent queue on the pack row** (`stage` + `queue_state`, self-firing via
      `op=context-step`), same pattern as `smart-brain-plan.js prebuildAssets()`.
- **Credits** — every feature costs credits. `api/_shared/credit-catalog.js` is the single source of
  truth for prices; **a feature key missing from it throws rather than running free**. Spend via
  `credits.meter()` hold → settle/release so a failed run is always refunded. The balance-moving SQL
  functions are REVOKEd from `authenticated` (service-role only). Live balance via Supabase Realtime.
  Mark any new UI action with `data-credit-feature="<key>"` and `credits.js` labels it automatically.
- **TeleSuite** — `/telesuite`, all 23 subfeatures of the AI-TeleSuite repo, rendered entirely from
  the `SUBFEATURES` registry in `_shared/telesuite-core.js`. Every dashboard is a filtered view of
  the one `telesuite_runs` table (shared source of truth), not its own store.
- **Connections + AI models** — `/connections` (and `/ai-models`), `brand-connections.html`, served by
  `_shared/workspace-connections-core.js` on `public-config.js?action=connections` (still 12/12
  functions). A workspace brings its OWN platform credentials and its OWN AI keys, and picks the
  provider/model PRIORITY ORDER that replaces the default cascade in `llm.js`. A workspace with
  nothing connected behaves exactly as before. Registry of connectable platforms is `PROVIDERS` in
  that module; a platform whose sign-in flow is not established carries a
  `[DATA REQUIRED BEFORE LAUNCH: ...]` marker instead of a fake OAuth button. **Never add a base URL,
  model id or auth flow there that this repo does not already call.**
  - **Secrets** live in `workspace_connection_secrets`, AES-256-GCM ciphertext under
    `CONNECTION_SECRET_KEY`. That table has RLS on and **no policy**, and is REVOKEd from
    `anon`/`authenticated`: only the service role reads it, and only after the module has verified
    the caller's JWT and workspace role. Nothing ever returns a secret to the browser, only
    `configured: true` plus the last four characters. With no `CONNECTION_SECRET_KEY` a save is
    REFUSED (503) rather than stored in the clear.
  - **How the key reaches `llm.js`**: `_shared/request-scope.js` (AsyncLocalStorage) carries the
    request, so the ~100 `callLLM` sites need no change. `api/brain.js`, `api/calendar.js`,
    `api/public-config.js`, `api/ai/generate.js` and `api/ai/image.js` are wrapped in it. A module
    level variable would leak keys across concurrent requests, which is why it is ALS.

## Brand layer: one record, many derived sites, any brand
`data/brands/_default.json` is tenant zero and the SINGLE source of brand truth. Nothing else is
hand-maintained:
- `api/_shared/master-prompt.js` DERIVES `BRAND_BLOCK` at require-time via
  `brand-runtime.brandBlock(defaultBrand())` — it cannot drift.
- `scripts/brand-sync.js` regenerates the `theme.css` tokens, this file's Brand Constants block and
  the Supabase brand-kit seed between `BRAND-SYNC` markers. **Never hand-edit inside those markers.**
- `npm run brand:check` exits 1 on drift, runs first in `npm run build`, and is a required CI step.

**The mechanism is brand-agnostic, and that is demonstrable:**
```bash
npm run brand:presets                 # regenerate the starter library
npm run brand:sync                    # propagate tenant zero
node scripts/brand-sync.js --brand=apple   # re-skin the WHOLE suite to any preset
npm run brand:check                   # always validates tenant zero; fails on drift
```
`data/brands/presets/` ships starter profiles across deliberately different sectors — KNICKGASM
(D2C commerce), The Economic Times and The Times of India (news), TOI Health & Fitness (health
media, with medical-claim guardrails in its banned list) and Apple
(consumer tech). `/onboarding` renders them as a gallery above the "enter your own" form, served by
`/api/public-config?action=brand&op=presets` (unauthenticated, like `op=defaults`, because the
gallery must paint before a workspace exists).

**Preset provenance rule:** every palette/typography value was read from that brand's OWN live site
or stylesheet on its `verified_at` date, with the exact source recorded per preset. Voice is written
as OBSERVED from public output, never presented as a company's internal guidelines. Presets are
TEMPLATES for building and demos, not licences to use a third party's marks — each carries
`rights_note` saying so, and the gallery repeats it. Regenerate via `scripts/build-brand-presets.js`
(edit that file, not the generated JSON).

## ⭐ Publishing + deliverability (2026-08-18) — read `docs/publishing-and-deliverability.md`
The platform can now SEND, not just create. One pipeline, still 12/12 functions (everything in
`api/_shared/`, mounted on `brain.js` `?action=dispatch-*|deliverability-*|cohort-*` and
`public-config.js?action=connections&op=oauth-*`). UI at `/publishing`.
`asset → channel_mappings → preflight → dispatch_jobs → adapter → sync_log ← webhooks`.
- **Adapters** — `api/_shared/adapters/`: `BasePlatformAdapter` / `AdPlatformAdapter` /
  `CrmPlatformAdapter` (contract also written as real TypeScript in `types.d.ts`, and a test fails
  if it drifts). Meta (Graph + Marketing + `ads_archive`), Google Ads, Klaviyo, WebEngage, plus
  Braze / ActiveCampaign / Customer.io hooks. **Never add an endpoint a platform's docs did not give
  you**: every adapter carries `sources`, and an endpoint that could not be confirmed is
  `verified:false` and shows in the hub as "N unverified". Klaviyo's WRITE paths and all three hooks
  are currently unverified; the hooks refuse to send until `endpoints_confirmed` is set.
- **Three switches before anything leaves**: `LIVE_CONNECTORS=on` (repo-wide, off by default) AND
  per-workspace publishing (a deliberate toggle, not a form field) AND — for Klaviyo/Shopify/
  WebEngage only — `<PLATFORM>_ALLOW_WRITES=1`, because `read-only-egress.js` is a standing rule and
  an adapter does not get to decide it does not apply. Miss one and the job builds the EXACT request
  and stops, showing it.
- **The queue is a convergent row-based queue, not BullMQ** — Vercel Hobby has nowhere to run a
  worker. Same pattern as `smart-brain-plan.prebuildAssets`. Leases, exponential backoff with
  jitter, a platform's own `Retry-After` outranking our arithmetic, and a unique index on
  `(workspace_id, idempotency_key)` that is the actual anti-double-post guarantee.
- **The preflight gate can BLOCK.** Credential, scopes, mapping gaps, domain auth, blocklists,
  warmup cap, segment health, frequency cap, unsubscribe, content spam. **A check that could not run
  returns `warn`, NEVER `pass`** — a gate that approves what it could not inspect is worse than no
  gate. Blocks are overridable and the override is recorded with the operator's id and reason.
- **Three lies this domain invites, all refused in code**: a refused blocklist query is never
  "clean" (`isRefusalCode`, Spamhaus answers refusals with `127.255.255.x`); a DNS lookup that
  timed out is `unavailable` and EXCLUDED from the score's denominator rather than scored 0; and no
  send time is recommended without open history. Audience sizes are never invented.
- **No raw email addresses** — `subscriber_engagement_scores` holds a per-workspace-salted SHA-256
  plus the ESP's own profile id. Pseudonymisation, not anonymisation, so the table keeps brand RLS.
- **Warmup never widens past `engaged_60`** — adding lapsed contacts to a ramp collapses the
  engagement rate at exactly the moment the domain is building one.

## ⭐ Every asset is built to ITS OWN contract (2026-08-19) — read `docs/asset-contracts.md`
`api/_shared/asset-contracts.js`. `asset-specs.js` always held the real dimensions and copy limits,
and exactly ONE file consumed it: `master-prompt.js`, which pastes it into a PROMPT. So the rules
reached the model as prose, every renderer re-typed the numbers (`scripts/lib/ad-creative.js` clamped
to its own literal 125/40/30 and 30/90), one copy pass wrote email + landing + all three ad platforms
together, and **nothing ever checked the finished asset** — a Google headline three characters over
the limit was found by Google.
A contract states, per asset type: the `structure` it has IN ITS MEDIUM, the `design` rules that
belong to that surface and no other, the ordered `algorithm` by which it is made, and `validate()`.
Six: `email.mailer`, `ad.meta.static`, `ad.meta.video`, `ad.google.rsa`, `ad.tiktok.video`,
`landing.page`. A test asserts the mediums have not collapsed back into one set of rules relabelled —
email has no JS and must survive images-off; a landing page owns its scroll; a Google RSA has NO
layout because Google assembles the combination; a video ad is judged on its first second and on
whether an artefact exists to play.
- **Numbers are READ, never re-typed** — pulled from `asset-specs.js` at require time; a slot the spec
  has no number for is DECLARED unbounded rather than quietly given one.
- **A limit this repo cannot source does NOT block.** `verified` only where the repo already refuses
  to send copy that breaks it (Google's 30/90/15 — `google-ads-adapter.js` DROPS over-long copy before
  building a request). Everything else warns. A test walks every `verified` claim and fails if the
  file it names lacks the enforcement.
- **Validation never rewrites copy.** Truncating to fit is how a sentence becomes a fragment nobody
  wrote. `checkAssetContracts()` attaches `contract_check` per asset + a campaign summary; the
  copywriter is briefed with the SAME contracts, so writer and check cannot disagree.
- **Routing is per CREATIVE TYPE, not per platform** (2026-08-19). `contractFor()` sent every TikTok
  ad to `ad.tiktok.video` while Meta beside it branched correctly, so every TikTok STILL (the builder
  ships an A/B pair per platform) was reported with three violations it could not satisfy. A false
  block is not a safe failure: blocks are overridable by design, so a gate that routinely blocks what
  it misread teaches the operator that overriding is routine. `ad.tiktok.static` is built from the
  same `asset-specs` numbers as everything else.
- **The app builds to its own contracts** (2026-08-19). Running one campaign through the real
  builders on the noLLM path reported 7 blocking + 1 warning against the app's OWN output; all five
  causes were real and had shipped. The template mailer was `<main>`/`<section>` with `max-width` and
  an inline-block `<a>` — Outlook renders with the WORD engine, which honours neither, so the email
  spanned the window and the CTA lost its button. The landing page's CTA was a `<button>` with no
  handler. Video ads had no `primary_text`/`headline` (Meta requires both on video exactly as on
  static). `attachMotionCreative` ran only inside the LLM branch, so every noLLM build shipped video
  ads with nothing to play — despite the artefact needing no model. Now **0 blocking, 0 warnings**,
  asserted by `tests/generation-quality.spec.js`, which BUILDS a campaign rather than reading source.

## ⭐ Generation is grounded in EVIDENCE, not only rules (2026-08-19) — read `docs/creative-evidence.md`
`api/_shared/creative-evidence.js`. The planner already worked out which of the brand's own campaigns
cleared its thresholds, pulled their hooks and stamped the winner on the slot as `ownDataReference` —
it reached the confidence score, the rationale and the review panel, and **never reached the
copywriter**. Both prompt builders briefed the writer with market, cohort, product, offer and a flat
list of COMPETITOR hooks, so every send was written from rules and other people's angles while the
evidence sat one field away. Now `briefFor(entry)` renders three separated blocks into both prompts:
**WORKED** (own campaigns with the figures that qualified them, build on the PATTERN not the wording),
**TIRING** (below the brand's own median click rate), **COMPETITOR** (grouped + counted, awareness only).
- **A win carries its numbers or it is not a win.** "Top performer" with nothing behind it reads as
  evidence and IS a claim; a campaign with no metrics is dropped, never promoted on its name.
- **ROAS is null for owned email, not zero** — a lifecycle send has no spend, and printing 0 reads as
  a campaign that lost money.
- **No evidence is a STATE, not an empty string.** A new brand is told there is no history and told
  explicitly not to invent a campaign, result, benchmark or figure. An omitted section is an invitation.
- **Fatigue is measured against what we HAVE.** "CTR down 20% from peak" needs a per-creative time
  series this repo does not store, so it is never claimed; a campaign below the brand's OWN median is
  what gets reported, in those words. Under three campaigns there is no median and fatigue reports
  `available:false` with the reason.
- **A competitor set that could not be read is not an empty one** — same rule as the competitor universe.
- **Two defects found by RUNNING it**: a campaign appeared in WORKED and TIRING at once (the writer was
  told to build on the angle it was told not to re-run), and summing `competitorContext` counts across
  channel rows — which all carry the SAME global hook list — turned 4 sightings into "seen 16x".
  Inflating evidence is the same defect as inventing it.
- **What this repo will not pretend**: Meta's `ads_archive` covers social/electoral/political ads only
  outside the EU (`meta-adapter.js` says so), so competitor creative evidence comes from the competitor
  universe, the captured email archive and channel benchmarks — never labelled as full ad-library coverage.

## ⭐ An asset prompt and an element prompt are different things (2026-08-19) — read `docs/asset-and-element-prompts.md`
An operator copied the prompt `smart-brain.html` offers, pasted it into Gemini and got a product
photograph instead of an email. Nothing was broken in the model: the only prompt the console ever
surfaced was an ad's `creative_brief` — an IMAGE brief, doing exactly what it says — while
`master_prompt`, which has produced the finished artefact since the beginning, was never rendered on
that page at all. Neither prompt announced its kind.
- **ASSET prompt** returns the complete artefact (`master_prompt`, `master_prompt_v{1,2}`). It OPENS
  by naming the deliverable and CLOSES by pinning the container, so a model reading only the first
  and last paragraph still builds the right thing. The three things Gemini returned instead — a plan,
  an outline, a hero image — are ruled out BY NAME. Every asset prompt forbids base64: Gmail clips
  past ~102KB and the mailer arrives cut in half.
- **ELEMENT prompt** returns one part (`creative_brief`, `script`), wrapped by `buildElementPrompt()`
  so its first line says so. Deliberately NOT wrapped in the brand block — this goes to an image
  model, and burying a shot description under typography rules is how a hero comes back with text
  baked into it. An empty brief yields no prompt at all.
- **`promptsFor(asset, type)`** is the index the UI renders, whole-asset prompts FIRST — ordering is
  the fix, not decoration, because the operator copies the first thing that looks like the job. An
  asset row carries `from` (the field already holding the text) instead of a copy: ~700 bytes vs
  ~11KB, across a ~180-slot prebuild queue. Element rows carry `text`, which exists nowhere else.
- The console shows both kinds together, the kind as a chip INSIDE the button (an operator in a hurry
  reads the button, never the title attribute). Tests stub the clipboard and assert what actually
  lands there.

## ⭐ An effect the author's desktop has and the reader's phone does not (2026-08-21)
`tests/mobile-effects.spec.js` + `tests/motion-ad-mobile.spec.js`. "Effects missing when opened on
mobile" had four independent causes, and they share a shape: **a CSS feature that is dropped
SILENTLY by the engine that lacks it**. Nothing errors, the declaration is simply discarded and the
effect is absent — and it never shows up in review, because review happens on the desktop.
- **`color-mix()` is dropped WHOLE, it does not fall back.** iOS Safari shipped it in 16.2. Every
  scrim, text-shadow and CTA ground in `motion-ad.js` used it, so on an older phone the veil, both
  shadows and the card's ground vanished at once, leaving white type on a bright photograph. The
  inputs were known colours and fixed percentages, so there was nothing the engine needed to compute:
  they are mixed at render time (`mix()`/`alpha()`) and emitted as plain `rgba()`/hex. **Resolving it
  is better than a fallback stack** — the problem stops existing rather than being papered over.
- **`backdrop-filter` needs `-webkit-`** or the blur is absent on almost every iPhone. 33 unpaired
  declarations across 12 pages, while `storefront-3d.html` and part of `competitor-benchmarking.html`
  already carried it — inconsistency, not a decision.
- **`100vh` on mobile Safari is the LARGE viewport height**: it counts the space the URL bar occupies,
  so the 9:16 creative ran off the bottom and took the CTA and progress bar with it. `100svh` now,
  inside `@supports` so an engine without it keeps the `vh` rule.
- **Reduced motion must mean LESS motion, not NO AD.** iOS turns `prefers-reduced-motion` on in Low
  Power Mode as well as from the accessibility setting, so a large share of phones land in that
  branch — and `.cta` is `inset:0`, so pinning it to `opacity:1` there covered the whole frame and
  hid the shot and the type. The viewer got a static end card and nothing else. It now composes the
  frame the viewer would have seen at the end: opening shot with its type, CTA as a bottom band.
  The gate asserts the REVERSE case too — that the ad still animates for everyone who did not ask for
  less — because a fix that turns the creative into a poster for all viewers would otherwise pass.
- WebKit is not installed in CI, so the phone-viewport tests run in Chromium with the media feature
  emulated; the `color-mix` and prefix checks are assertions about the OUTPUT, which is
  engine-independent and is the actual fix.

## ⭐ No section is ever black, and text on a brand colour is DERIVED (2026-08-21)
`api/_shared/brand-workspace-core.js` → `sectionGround()` + `textOn()`, gated by
`tests/asset-no-black-background.spec.js`. A rendered mailer came back with near-black bands. "Never
black / `#111111` / dark-neutral section backgrounds" has been a design HARD rule all along, and
`validatePalette()` has enforced it on the page SURFACE since the beginning — but for generated
ASSETS it was enforced nowhere. It lived as prose in a spec that reaches the model as a prompt, and
**prose is not a gate**.
- **The ink token is the brand's TEXT colour, and four renderers painted a section with it** —
  flagship-mailer's `midnight` colorway (`heroBg: PAL.ink`), the `/lp/:id` footer and the video
  creative's letterbox (`background: var(--ink)`).
- **The fallback was the defect, not the data.** `emailHtml`'s palette fallback was
  `pal.primary || '#111111'`, and every band, the button and the footer on that mailer are painted
  with it — so a brand record with no palette shipped a BLACK EMAIL. No source sweep finds this;
  rendering it does.
- **A chain must end at the brand's OWN surface**, never at a literal from tenant zero's palette.
  `sectionGround(primary, accent, surface)`. One tenant's red on another tenant's page is the same
  defect class as one tenant's photo.
- **A control is not a section.** The rule says section backgrounds, and `validatePalette` gates the
  surface, not the primary — so a brand whose accent is near-black gets a black BUTTON, as on its own
  site. Gating it produced a white button on a white page. What matters on a control is its LABEL.
- **Contrast defects fell out of the same sweep**, each pairing two colours that look deliberate.
  The ACCENT with INK text is **2.77:1** — mailer CTA, landing CTA, video CTA, ad price pill and
  the mailer offer bar: **five files, one habit**. An accent eyebrow, pill, claims strip or offer
  line on a PRIMARY band is **1.51:1**, including the DEFAULT colorway. Faded text is the same defect
  wearing a different hat: an 85% eyebrow at 3.67:1, a 70% video disclaimer at 2.97:1, and — worst —
  the **CAN-SPAM sender identity at 60% opacity, 2.54:1**, the one line a commercial email is legally
  required to carry. Plus two hardcoded literals from no brand's palette: a cream at 82% (3.29:1) and
  a warm grey (3.18:1). `textOn()` runs `readableOn()` (pick the brand's better text colour for this
  ground) then `readableAsText()` (guarantee AA).
- **A comment asserting a rule is not the rule being kept.** `calendar-trigger`'s footer comment said
  "chalk + lava text stay high-contrast on it" while the code two lines below rendered 1.51:1 and
  2.54:1. That renderer's palette was also four tenant-zero literals sitting beside `_brand(o)`,
  `brandNameOf(o)`, `brandStore(o)` and `brandOrg(o)` — all carefully derived — so a second brand's
  mailer carried its own name, links and legal entity in another company's colours.
- **The gate RENDERS and MEASURES.** Two tests build a real campaign and read `getComputedStyle` in
  Chromium, so the tokens, the cascade, the inherited colour and **CSS `opacity`** are all resolved —
  that is what found the black `emailHtml` fallback and an 85%-faded eyebrow AFTER the source sweep
  had "finished". Each asserts it measured a non-trivial number of grounds and text runs first: **a
  check that inspects nothing passes everything.** One test renders for a brand whose own record
  carries a near-black primary, which tenant zero never exercises.
- **Every renderer that reaches a customer is in the gate**: both landing-page branches, both mailer
  branches, all three shared mailer variants (`calendar-trigger.renderTextVariant`), the video
  creative, the `/lp/:id` fallback page and the **Mailer Studio** (loaded and driven as the real
  page). Adding a renderer to the list is how each round of defects was found — the gate only sees
  what it is pointed at.
- **Drive every ARCHETYPE, not every brief.** The Studio gate first typed one brief and measured the
  result; mutating `countdownBlock`'s ground back to black did NOT fail it, because that section
  lives only in the `limited-drop-countdown` flow, which the brief never selected. A gate driven by
  whichever brief someone typed has holes in the shape of the briefs nobody typed. It renders all 11
  archetypes × 2 variants now (`window._ARCH_FLOW` is exported so the list cannot drift from a copy),
  which immediately found four more accent-on-primary sections the single brief never reached.
- **A validator that hardcodes one tenant is worse than none.** The Studio's own `brandPaletteCheck`
  allowlisted tenant zero's four hexes, so the moment the renderer became brand-derived it would have
  told every OTHER brand its own colours were off-brand — teaching the operator that the checker is
  noise. It reads the active brand's palette and typography.
- Every fix is mutation-verified: restoring each defect fails the gate.

## ⭐ A test that reads the source is not a test of the behaviour (2026-08-23)
`scripts/check-executed-tests.js`, CI step `npm run check:executed:ci`. The two tests guarding the
UNAUTHENTICATED LLM PROXY finding both asserted on source text: that `requireCaller(req, res)`
appears in the handler, and that its index is below the first provider call. Changing
`if (!(await requireCaller(req, res))) return;` to `await requireCaller(req, res);` puts the open
proxy straight back - the gate runs, its refusal is discarded, and the six-provider cascade spends
real keys for an anonymous caller. **Both source tests still PASSED.** Only the executed ones failed.
- **Executed now**: `api/ai/generate.js` and `api/ai/image.js` are `require`d and CALLED - the shipped
  entry point with its `credits.metered` and `request-scope` wrappers, which is what an attacker
  reaches. An anonymous POST and a forged bearer are both refused, and `global.fetch` is replaced with
  one that throws, so **no provider call escapes the gate** - a 401 that had already made the call
  would still have cost money.
- **A source assertion is NOT automatically wrong.** "A comp account's address must not appear in a
  file the browser downloads", "a foreign brand's product names must not appear in the deployed
  output", "a migration must contain the revoke" - those are file properties and a file check is the
  RIGHT tool. No script can tell them apart; the judgement is whether the claim is about the FILE or
  about what the code DOES.
- So the gate is a **ratchet, not a ban**: a per-file count that fails when one RISES, and says
  nothing when one falls. Baseline **177 across 44 files**. Largest debts: `brand-asset-content` 13,
  `brand-context-pack` 13, `brand-data-scope` 11, `brand-suggest` 11, `journey-join` 8.
- **It counts CODE, not comments** (2026-08-25). A test that replaces a source assertion explains
  itself by QUOTING the assertion it replaced — the most useful thing its header can say — and the
  raw scan then counted the explanation and reported the file as having gained the debt it had just
  paid off (`no-substitute-data.spec.js` scored +4 for describing the four it converted). Same
  `codeOnly` shape as `asset-contracts.spec.js`, whose comment records the same trap. Third time.
- Related: run the WHOLE suite after a change, not the files you touched. The credit-pricing guard
  broke three tests in `credits-comp-accounts.spec.js` and CI found them, because the local run had
  covered only the two suites the diff named.

## ⭐ The app looks like an instrument, without turning the lights off (2026-08-25)
The **futuristic layer** at the end of `theme.css`, gated by `tests/futuristic-layer.spec.js`. One
block re-skins ~50 self-contained pages, because `auth.js` appends `theme.css` with `defer` — it
lands AFTER each page's inline `<style>`, so at equal specificity it wins. Nothing raises specificity
and nothing uses `!important`, so a page that needs its own treatment still overrides it.
- **The obvious idiom is forbidden here, and that shaped the whole design.** "Futuristic" usually
  means a black neon console; dark-neutral section backgrounds are a HARD rule, `validatePalette()`
  BLOCKS activation on them and `asset-no-black-background.spec.js` fails them. So the future comes
  from DEPTH, MOTION and PRECISION on the brand's own light surface: an ambient aurora built from the
  active brand's primary and accent, a technical grid, frosted surfaces, a brand-gradient **energy
  line** along the top edge of every card, monospace tabular metadata, spring easing. It is also the
  only version that is multi-tenant — a neon palette would be one brand's, imposed on all of them.
- **No colour literal, anywhere in the layer.** Two aliases (`--vh-fx-primary` / `--vh-fx-accent`)
  are the only place a default appears, and each repo's default is its OWN token. Porting the block
  to the sibling repo carried tenant zero's red and purple in as inline fallbacks, so every card in a
  green-and-gold app drew another company's colours. The gate asserts ZERO hexes in the block —
  stricter than "no tenant-zero hex", because any hex is a colour the layer decided for itself.
  Mask gradients are excluded on purpose: a mask uses only the ALPHA channel, so `#000` there is a
  shape, not a colour, and counting it would train the next person to add exceptions until the check
  means nothing.
- **`backdrop-filter` on the wrong element MOVED THE WHOLE NAV RAIL.** `#lifecycle-nav` is a static,
  zero-height container; the visible rail is `.lnav-side`, a `position:fixed` CHILD. A
  backdrop-filter — like a `filter` or a `transform` — makes its element a containing block for fixed
  descendants, so the rail stopped being anchored to the viewport and floated into the middle of the
  page over the content. The CSS is entirely valid; only rendering shows it. The gate measures the
  rail's rect and walks its ancestors for anything that creates a containing block.
- **The rail is never frosted**, and its own source comment says why: its text tokens are
  contrast-adjusted against `--brand-surface`, and painting it any other tint put the group labels
  and every `?` chip at **4.44:1**. A translucent rail would let the ambient field through and tint
  it — the same defect arriving by a new route. It takes only `box-shadow`, which cannot change the
  colour behind text.
- **`color-mix()` is not used**, deliberately. Engines that lack it drop the declaration WHOLE rather
  than degrading (the 2026-08-21 finding). Brand tint is carried as full-strength colour on a layer
  with low `opacity`, which every engine supports.
- **Every `backdrop-filter` carries its `-webkit-` pair** and sits behind `@supports`; the gate fails
  on an unpaired one. Text colours are NOT touched at all — surfaces move a percent or two of
  luminance and the ink tokens are untouched, so the rendered-contrast gates hold by construction
  (36 contrast/nav/black-background tests pass unchanged).
- **The sheen's opacity lives in the @keyframes, not on `:hover`.** On the hover rule the animation
  ends, the transform reverts, and the bar snaps back to the card's left edge and SITS there at full
  strength until the cursor leaves — a white slab over the content.
- Every one of those four defects is mutation-verified: restoring it fails the gate.

## ⭐ A brand is saved to the account, or to THIS DEVICE - never to an error (2026-09-15)
`brand-context.js` -> the device store (`lifecycle.brand.device.workspaces` for the no-session states,
`.<user id>` per signed-in account since 2026-09-29, ids `local-*`, rows
stamped `storage:'device'`) + `auth.js` -> `LifecycleAuth.backend` / `backendState()`; gated by
`tests/onboarding-without-backend.spec.js` (7 tests). Found on the LIVE deployment at
`/onboarding?step=6` with the project paused: the operator typed a brand, reached "Review and
activate", and "Your brands" was a red YOUR BRANDS COULD NOT BE LOADED block, "Save as draft" and
"Activate" both toasted "The database is unreachable ... nothing has been saved", and "Brand context
pack" said "Save this brand first" on a brand that could not be saved. **Every command on the first
screen ended in an error, and nothing was being protected** - the 2026-08-30 finding one layer up:
the app opened, said so, and then threw the operator's own typing away.
- **The decision is auth.js's, published once, and consumed.** auth.js already answered "is there a
  backend, and am I signed in to it" for the notice bar (its probe, its session). It now publishes
  that as `LifecycleAuth.backend = {kind, reachable, signedIn, host}` (`unconfigured | unreachable |
  sdk | signed-out | signed-in | local`), an event, and a first-decision promise. brand-context.js
  reads it and routes the six brand ops (`list|active|get|save|activate|delete`) to the device store
  for the first four kinds and to the server for the last two; a page with no auth.js at all takes
  the server path exactly as before. **No second probe** - two implementations of one question drift,
  and the bar would say one thing while the wizard did another.
- **Three states, and what every wizard command does in each.** *Unreachable / unconfigured:* save,
  activate, switch, edit and delete all work on the device; "Read my site" stays ON (the server's own
  open path); context pack, catalogue import and Suggest options render **DISABLED with their reason**
  in the accent rule - a disabled control with a reason is not an error and never wears `.vh-failure`.
  *Reachable + signed out:* the same, except "Read my site" is off too, because the server correctly
  REFUSES extract when a session exists to be had - so the control says "sign in" rather than sending a
  request known to be refused. *Reachable + signed in:* the server, byte-for-byte as before, and if
  device rows exist they are OFFERED for sync ("Sync N brands to your account") through the ordinary
  save op - never uploaded unasked, the device copy removed only after the account row exists, a
  refused upload shown per brand in the failure frame.
- **The panel says ONE sentence, in the accent rule**: "Saved on this device only. Once a database is
  reachable and you sign in, they can be synced to your account" (or "Sign in and they can be synced",
  when signing in IS the remedy - a sentence about reaching a database would send the reader to fix the
  thing that is not broken). The standing bar has already stated the cause; the panel does not repeat
  it as an error. Device rows carry a quiet "on this device" chip and nothing else changes. The gate
  measures the rule's computed colour against the page's own `--accent` token and asserts it is neither
  the warn nor the error colour.
- **The device path paints what the server would have painted.** `tokens()`, `validatePalette()`,
  `fontsHref()`, `readiness()`, `buildRow()`'s normalisation and `shellPayload()` are ported
  line-for-line, and the gate drives BOTH - the real page in Chromium and the real server module in
  Node - over four palettes (tenant zero, a pale primary, an incomplete one, an empty one) and diffs
  every token. Activation on the device is gated by the same design rules: an active brand with a
  dark-neutral surface is refused with the server's sentence, a draft with the same palette saves.
- **What is asserted about the network is the absence of traffic.** In both device states the request
  log must contain zero brand ops; a save that "worked" by falling through to a 503 would still render
  the failure this exists to prevent. In the signed-in state the request BODY is asserted and the
  device key must be null. `page.on('dialog')` is registered first: any dialog fails.
- **`?step=N` only resumes when boot() has a brand to load**; with no active brand the wizard stays on
  step 1. A fixture that seeds device rows under a signed-in session therefore reaches review by the
  pip, the way a person does.
- **`error-presentation.spec.js`'s "Your brands" cases moved to a SIGNED-IN fixture**, and correctly
  so: with no account there is no request to refuse and the panel is not a failure. The state in which
  that panel still asks the server and can be refused is a session whose server then answers 503/500
  (a session from before the pause, a function that errored) - a real shape, and the one the failure
  frame was always for. The auth.js-absent "floor" case is unchanged: its stubbed `list()` throws, and
  a thrown `list()` is a refusal whatever the network looks like.
- **A marker is never padded.** `readiness()` on the server (`launchMarker()`) and in the wizard emitted
  `[DATA REQUIRED BEFORE LAUNCH: logo URL, all, all]` - the `field, product, region` template with
  "all, all" where a fact should be, one per line on the review step. Product and region are named only
  when they APPLY: `[...: logo URL, <brand>]`, `[...: region store URL, <brand>, US]`, and a
  product-level gap still names the product in the product's slot.
- Mutation-verified, each on the assertion it should hit: making the device `save` fall through to the
  dead host fails on "the draft ... is not listed"; dropping the accent sentence fails on the sentence;
  rendering the device state in `.vh-failure` fails on "rendered a FAILURE for an ordinary state".
  `signed-out-usable.spec.js` passes unchanged: `LifecycleAuth.internal` stays false, RLS untouched.

## ⭐ The login wall that defends nothing, on the SERVER this time (2026-09-15)
`api/_shared/brand-workspace-core.js` -> `requireUser()` + the `openWithoutBackend` branch, and
`brand-context.js`'s error line. Gated by `tests/extract-without-backend.spec.js` (9 tests). Found on
the LIVE deployment, not in the source: the Supabase project is paused, the app correctly opens
signed-out and SAYS so - and then the headline control of the FIRST SCREEN, "Read my brand from my
website", answered **`session_verification_unavailable`**. Two independent defects, one screenshot.
- **`?op=extract` sat below `requireUser()`, and needs no database.** It reads the public website the
  operator just typed and returns a report: writes nothing, reads no table, and `runExtract`'s only
  use of `auth` is an optional `getWorkspace()` to widen crawl scope, already wrapped in a try/catch
  that degrades. With the auth host unreachable the gate protected no data and no spend - it only
  guaranteed a 503. **This is the 2026-08-30 finding arriving through the other door**: that fix
  opened the PAGES in the browser and left the server-side gate behind them. Deleting a wall means
  auditing everything that enforced the same rule elsewhere, not just the wall.
- **"Not signed in" and "no backend to sign in to" are different**, and that distinction was already
  computed - it is the difference between a response and a thrown fetch - then flattened into one
  503. `backend_unreachable` now carries it, and only the unreachable case opens. A backend that
  ANSWERS and rejects the caller still refuses: a session exists to be had, so the gate is real.
  Same "fail closed on doubt" rule `auth.js` applies in the browser.
- **Voice observation is FORCED OFF on the open path.** It is the single LLM call in the extractor, so
  leaving it on turns an unreachable database into an unauthenticated LLM proxy spending real
  provider keys - the 2026-08-23 finding, re-introduced by way of a fix. The response says the voice
  was skipped and why, rather than a marker reading like the site published no voice.
- **AN ERROR CODE IS NOT AN ERROR MESSAGE.** Every refusal carried `error` (a machine code) plus a
  `hint`/`detail` written for whoever was calling the API, and **no sentence at all**; `brand-context.js`
  then read `json.error || json.message` - the CODE first. One line, and **every** failure in the app
  funnels through it, so an operator was shown an identifier where the explanation should be. Every
  refusal now carries a `message` naming the cause and the host to change; the code stays on `e.code`
  for anything that branches on it.
- **The gate's own first version missed the worst mutation.** Turning `voice:false` into `voice:true` -
  the open-LLM-proxy case - PASSED. Two reasons, both worth knowing: `llm.js` does
  `module.exports = async function callLLM(...)`, so **the module IS the function** and stubbing a
  `.callLLM` property replaced a key that does not exist; and the test asserted `voice_skipped`, a flag
  the handler sets ITSELF, which only proves a handler can set its own flag. It now intercepts
  `require.cache` and asserts the note the EXTRACTOR produced. **A check that inspects nothing passes
  everything** - the same lesson as the rendered-contrast gate, reached from a new direction.
- The SSRF guard (`assertPublicUrl`) is driven for real against loopback, link-local metadata and a
  non-standard port, because opening an endpoint to unauthenticated callers makes that guard matter
  more, not less.
- All four fixes are mutation-verified, including both directions that must NOT open (an auth bypass
  on any auth failure, and an open LLM proxy).

## ⭐ Which store is this, and did we read all of it (2026-09-13)
`api/_shared/storefront-detect.js` + `site-crawl.js` -> `robotsInfo()`/`readSitemaps()`, gated by
`tests/storefront-and-sitemap.spec.js` (15 tests). Setup-from-URL could read a brand's colours,
typography, voice, claims, logo, icons, imagery, legal entity and regions. It could not answer the
one question every competing onboarding flow opens with, and the one an operator checks first:
**which store is this.** Three defects, all found by RUNNING the pipeline, none visible from reading it.
- **The platform was never detected.** A fixture declaring Shopify FOUR ways - `<meta
  name="generator" content="Shopify">`, `Shopify.shop = "…myshopify.com"`, a `cdn.shopify.com`
  script and `class="shopify-section"` - produced a report containing the string "shopify" **zero
  times**. Not cosmetic: `importCatalog` established the catalogue route by firing `/products.json`
  and reading the failure, so every non-Shopify store paid a wasted request and its owner was told
  *"Public product feed not available at that URL"* - a sentence true of every WooCommerce,
  BigCommerce and Magento store on earth, which reads as a fault in their site. Now 14 platforms from
  what the site PUBLISHES about itself (generator tag, the platform's own global object, its own CDN
  host, its own namespaced classes), each with source URL and confidence. **A platform name in PROSE
  is not a declaration** - a blog post titled "why we left Shopify" would otherwise make every agency
  site a Shopify store. A CMS is reported BESIDE the commerce platform, never instead of it: a
  WooCommerce site is a WordPress site, and collapsing them routes its import as if it had no store.
  Two commerce platforms at once is reported as a conflict, not resolved.
- **Detecting a platform does not conjure a feed for it.** Only Shopify's `/products.json` is an
  endpoint this repo may call, and it already calls it; every other platform routes to the site crawl
  and `catalogRouteFor()` says so in a sentence that does not imply the operator's store is broken.
  Same rule as an unverified adapter endpoint: never add one a platform's docs did not give you.
- **The site's own URL list was fetched and thrown away.** `site-crawl` fetched `robots.txt` on every
  run and its parser read `user-agent` and `disallow` and discarded the rest - including the
  `Sitemap:` directive pointing at the site's own declaration of its own pages. Measured on a
  20-product fixture whose home page links ONE product (the normal shape of a store: the rest live
  behind a paginated grid a depth-limited walk never unrolls): **1 of 20 products found, then 20 of
  20.** `Sitemap:` is GROUP-INDEPENDENT in the spec and conventionally sits ABOVE the first
  `User-agent` line, so reading it inside the `inStar` gate - right beside `disallow`, where it looks
  correct - discards it on the commonest robots.txt layout there is.
- **A page count is not coverage.** "14 pages read" is excellent coverage of a 14-page site and 2% of
  a 700-page one. `coverage_note` now states both, and `sitemap.checked:false` (a resumed batch) is
  kept distinct from `found:false` (the site publishes none).
- **`brand-extract` had never honoured robots.txt.** It wraps its fetcher to keep non-HTML out of the
  page reader - correct, and necessary, so a stylesheet is never parsed as a page. `robots.txt` is
  `text/plain`, so every robots.txt read as unreachable, the disallow list came back empty, and the
  user-agent this module sends ("respects robots.txt") was not true for it. Nothing errored; the rule
  simply stopped applying one layer above where it was implemented. **`robots.txt` and `sitemap.xml`
  are not pages**, so they take their own `assetFetch` parameter, defaulting to `fetchImpl` - which
  is byte-for-byte what every existing caller already got.
- **Scope is re-checked on the sitemap URLs THEMSELVES.** `robots.txt` may legally declare a sitemap
  on another host; fetching one would take another company's URL list as this brand's, the same
  worst-case as following an off-site link, arrived at without following one. A `Disallow` still
  applies to a sitemap-declared URL, as a prefix rule - a sitemap is the site saying "these are my
  pages", not the site withdrawing a Disallow.
- One crawl serves both readers: `robots.txt` and `sitemap.xml` are fetched exactly once, and the
  platform is detected from the pages the crawl already read. No second crawler, no extra request.
- All four fixes are mutation-verified: restoring each defect fails the gate.

## ⭐ A brand's typography is its SCALE, not two family names (2026-08-27)
`api/_shared/brand-extract.js` → `typeScaleCandidates()`, gated by `tests/brand-type-scale.spec.js`.
Setup-from-URL read font FAMILIES and stopped. Both the extractor and the context pack said so in as
many words — *"Font size, weight, line-height and letter-spacing cannot be read reliably from a
stylesheet parse"* — and shipped a `[DATA REQUIRED BEFORE LAUNCH: typography scale]` marker. **That
was an honest sentence about a limit that did not exist.** A `font-size` on `h1` is published in the
same rule, in the same stylesheet, as the `font-family` beside it; the module never read the
property. An existing test asserted the defect (`expect(Object.keys(tok)).toEqual(['fontFamily'])`),
which is why it survived so long.
- **Now read, per slot** (h1–h6, body, link, button): size, weight, line-height, letter-spacing,
  text-transform, font-style and the **text colour** — the last being what an operator actually means
  by "font colours". Plus the site's own NAMED scales (`--text-lg`, `--leading-tight`, `--tracking-*`).
  Same confidence model as families: `declared` (named token) → `strong` (simple selector) → `weak`.
- **`rem` is resolved against the root the SITE declared**, never a guessed 16. A site using the
  standard `html{font-size:62.5%}` trick has a 10px root, so its `1.6rem` body is 16px — reporting
  25.6px would be a fabricated number wearing a unit. `em` is deliberately NOT converted: it is
  relative to a parent, and this module builds no box tree. An assumed root is labelled assumed.
- **`html` is the root, `body` is the body.** Collapsing them into one slot let `html{font-size:62.5%}`
  win the body slot, and the brand was recorded as having 62.5% body text.
- **Strength is the SHAPE of the selector, not whether it is an element.** Marking every class `weak`
  was wrong in a way that mattered: `.vh-h1` is the site NAMING its heading style. Reading only bare
  `h1`..`h6` returned **two rows from 197KB** of this repo's own Mailer Studio CSS, because it — like
  most of the web — styles `.vh-h1` and never `h1`. What genuinely weakens a rule is being SCOPED:
  `.hero .title` is a title inside a hero, not the brand's h1. Simple selector → strong, compound → weak.
- **A component prefix disqualifies a class outright**, and the role word must END the class name.
  Without both, `.nav-title` took the h1 slot and `.copy-preview-hl` took the body slot.
- **A row earns its place with a size, a weight OR a colour.** Requiring a size dropped the link row
  entirely, and `a { color: … }` almost never carries one.
- **The honest limit is recorded, not implied**: attribution is by SELECTOR, so a utility-first site
  (`text-2xl`) publishes no rule attributable to a heading and reads as having no scale — which is a
  different statement from having one that could not be seen. Closing that needs either real cascade
  resolution (specificity + order) or a headless browser, and Chromium does not fit the Hobby
  serverless path.
- Catalogue was already covered and was NOT rebuilt: it is stage one of the pack
  (`STAGES = ['catalog','extract','knowledge','repos','done']`), through the existing `importCatalog`,
  and blocks activation until it has rows.
- Every one of the five defects above was found by RUNNING the extractor over real stylesheets in
  this repo, not by reading the parser, and each is mutation-verified.

## ⭐ Signed out is a usable state, not a locked one (2026-08-30, supersedes the section below)
(See the CORRECTION in the section below: the backend was PAUSED by an org-wide billing hold, not
deleted. What follows is unaffected — an unreachable backend is unreachable whatever the cause.)

`auth.js` -> the login wall is GONE. `gateSignedOut()` opens every page for a signed-out visitor
whether or not the backend is reachable; `injectSignedOutNotice(kind)` explains which of four states
this is. Gated by `tests/signed-out-usable.spec.js` (9 tests) in both repos.
- **Why this is not an auth bypass, which is the obvious objection.** The wall was never the security
  boundary and could not have been: the anon key it gated is PUBLIC by design — it ships in the
  browser and `/api/public-config` hands it to anyone who asks — so anything the wall "protected" was
  always one curl away. **RLS is the boundary**: 74 `is_brand_member` policies and 135 `auth.uid()`
  checks. With no session `auth.uid()` is null, every one fails, and a signed-out caller reads
  nothing. Even the four aggregate views granted to `anon` are `security_invoker=on`. Removing the
  wall changes what the UI SHOWS, never what the database RETURNS.
- **The test moved to the real boundary.** The old guard asserted "a configured deployment still
  walls" — a UX proxy for security. It is replaced by three that check the thing that actually
  matters: the app never fabricates a signed-in state (`LifecycleAuth.internal` stays false, and that
  flag is what grants full live access), the RLS policy counts have not thinned out, and **no NEW
  object is granted to `anon`**. A wall is a proxy for a boundary; test the boundary.
- **What the anon ratchet found, and it is worth knowing**: `smart_generated_campaigns` and
  `smart_brain_runs` carry `using (true)` policies AND anon grants, on purpose since
  `20260719120000`, so `/lp/:id` can serve a generated landing page on the anon key when
  `SUPABASE_SERVICE_ROLE_KEY` is unset. Pre-existing, unaffected by this change in either direction,
  and now pinned by name so a new one has to be argued for.
- **Four states, four sentences, and only three are anyone's to fix**: `unconfigured` (no env var),
  `unreachable` (a project deleted/renamed/paused — its host is printed, because that is the value
  that has to change), `sdk` (the supabase-js CDN was blocked), and `signed-out` (everything works;
  this visitor has no session). The last one takes the ACCENT rule, not the warn rule: being signed
  out is an ordinary state, and a normal state wearing a warning colour teaches people to ignore the
  bar. An empty panel with no explanation reads as "no data" rather than "not signed in".
- **The SDK-failure path would have gone silent.** `boot()`'s catch called `showAuthBackendNotice`,
  which wrote into the wall's own `#llw-notice` slot — with no wall there is no slot, so it rendered
  into nothing. It routes through the standing bar now. Deleting a component means auditing what
  wrote INTO it, not just what called it.
- The sweep drives **all 66 pages x BOTH configurations** (no backend, and live backend signed out).
  Only one was ever swept before, and the live one is where the wall used to appear on every page.
- Mutation-verified: restoring the wall for a live backend fails 2 tests.

## ⭐ A login wall that defends nothing (2026-08-30)
`auth.js` -> `gateSignedOut()` + `injectNoBackendNotice()`, gated by `tests/signed-out-usable.spec.js`
(both repos). `<ref>.supabase.co` went NXDOMAIN, so every page that is not the homepage, a legal page
or the Studio showed a login wall nobody could get past: getting past it needs the very project that
was not answering. **The whole product became unreachable, not gated.**

**CORRECTION (2026-09-12): the project was never deleted — it was PAUSED, and the whole org was.**
This section originally recorded "the Supabase project was deleted", concluded from the NXDOMAIN
result alone. Checked against the Supabase API on 2026-09-12: `fswdwmkgggzyxrdzabnh` exists, Postgres
17.6.1.155, `status: INACTIVE`, with every table, all 18 SQL functions and all 74 RLS policies intact.
**A paused project and a deleted one are indistinguishable from the network** — same NXDOMAIN, same
dead `/auth/v1/authorize` — which is exactly why `auth.js` says "deleted, renamed or paused" and
never picks one. The diagnosis was already correct IN THE CODE and was not applied to the
measurement. The actual cause is org-wide: `restore_project` returns `PaymentRequiredException` —
unpaid invoices on the Vercel-provisioned org (`vercel_icfg_…`), which is why all 8 projects paused
together rather than one timing out. **Nothing here needed migrating to Neon or anything else; it
needed an invoice settling.** The lesson is the one this file keeps recording: a signal that two
causes share does not identify either, and "the host does not resolve" is that kind of signal.
- **A wall keeps unauthorised people away from DATA.** With no reachable backend there is no session
  to obtain and no query that can succeed, so there is nothing on the other side to protect. It cost
  every feature and defended nothing. So the app opens, unauthenticated, on whatever local state it
  has, and SAYS so.
- **The case that mattered was the one that looked configured.** Two states reach the same dead end:
  no `SUPABASE_URL` at all, and — the state production was actually left in — the env var still SET
  and still naming a project that is not answering. In the second, `config` is truthy, so every "is it
  configured" check passed, the wall went up reading *"Sign in to continue"* with no cause named, and
  the button navigated the browser to a host that does not resolve. **Fixing only the unconfigured
  branch would have left the live deployment exactly as broken as it was found** — and the first
  version of this fix did exactly that, which is only visible by booting the app against a dead host.
- **Fail CLOSED on doubt.** A timeout counts as REACHABLE, so a slow network keeps the wall; only an
  outright DNS/network refusal opens the app. `mode:'no-cors'` because a CORS refusal and a dead host
  both reject a normal fetch, and blocking sign-in on a healthy project would be a worse bug than the
  one being fixed. Nothing is latched: the wall returns by itself once the host answers.
- **The notice names the CAUSE and the HOST**, because that is the value the operator has to change.
  Brand tokens only and never a dark ground (`--vh-panel-2` surface, `--vh-warn` inset) — a banner
  that hardcoded its colours would be the one element ignoring the active brand.
- **One probe, not two.** The sibling repo had already solved reachability (`authBackendReachable`,
  with offline/timeout/unreachable reasons and a remedy per reason). Porting a second, weaker probe
  next to it would have left two implementations to drift apart — the same defect class as one
  brand's colour or one project ref. `gateSignedOut` there reuses the existing one.
- **A dead constant shipped in the browser.** `PUBLIC_SUPABASE_FALLBACK` held a hardcoded project ref
  as last-resort config; it is now empty and a deployment that needs one sets
  `window.__SUPABASE_FALLBACK__` in its own HTML. This was the SECOND time a baked-in ref went stale
  here — the Mailer Studio's own comment records being repointed off "a stale third project".
- **The fixture lied, and the auth-bypass guard failed because of it.** The spec's catch-all route
  aborted the `/auth/v1/health` probe, so the "live backend" case read as unreachable and the app
  opened — reported as the app dropping its wall. Reachability is now stated per case. A harness that
  manufactures a failure is the same problem as one that manufactures a pass.
- **CI could not have caught the related parse error.** `data/design-intelligence.js` had an
  unescaped apostrophe (`the brand's`) closing a single-quoted string; the whole file failed to
  parse, so `/design-intelligence` ran none of its JavaScript — and CI was green, because the syntax
  check walked `api lib workers scripts` plus a HAND-KEPT list of four root files. It is
  `git ls-files '*.js'` now (287 files, all parsing): a hand-kept list is a list that gets forgotten.
- Three mutations verified in both repos: making the opening unconditional (an auth bypass) fails the
  gate, restoring the unpassable wall fails it, and making `gateSignedOut` always wall fails it.

## ⭐ Governing spec: Campaign Orchestration Master Operating Contract
`docs/campaign-orchestration-master-spec.md` is the standing operating contract for all campaign
calendar, cohort, mailer, ad, dashboard, and creative generation work. When building or generating
any of those, obey it. Load-bearing rules (full detail in the doc):
- **Zero fabrication** — never invent product facts, prices, URLs, images, ratings, reviews, claims,
  segment sizes, or performance. Missing data -> `[DATA REQUIRED BEFORE LAUNCH: field, product, region]`.
- **Closed source-of-truth** — only the repo + the exact official KNICKGASM regional site for the exact
  product/region. No cross-region reuse of facts/assets/reviews/claims/URLs.
- **Design HARD rules** — never black/`#111111`/dark-neutral section backgrounds (use the brand colour or the
  surface); enforce WCAG-AA contrast (no dark-on-dark / light-on-light); equal-size aligned parallel cards;
  proofread all copy; source-map every fact. The first two are ENFORCED for generated assets since 2026-08-21
  — see the section below.
- **Frequency** — promotional cap 2 (absolute 3) per rolling 7 days; do not assume all ~111k are
  contactable daily (preferred ~31.7k/day); reduce/delay/block when eligibility is short.
- **Reviews/ratings** — only approved review data; never round 4.9 to 5, never invent reviewers, never
  transfer across product/region.
- **Launch gate** — weighted >= 9.5/10, no critical dim < 9; otherwise
  `NOT LAUNCH READY — DATA/DESIGN/FACTUAL/TECHNICAL DEPENDENCY`.
- **Shared source of truth (spec §24b, design `docs/shared-source-of-truth.md`)** — the Email Calendar
  and every other feature (Content Calendar, Blog Agent, Creator Plan, Social Generator, Paid Media,
  Analytics, Publishing Queue) are synchronized VIEWS over ONE canonical data model; never separate
  duplicated campaign systems. One authoritative record per campaign/product/offer/price/inventory/
  claim/review/rating/image/asset/forecast, referenced by stable id. No independent feature copies of
  facts (a snapshot must reference the canonical row + show CURRENT/STALE). Canonical change → event
  propagation (recalc, revalidate, mark stale, regen, audit, status). Pre-launch sync gate blocks any
  launch from a stale snapshot. One record, many views — not many records that need reconciliation.
Known current gaps vs this spec (data feeds to wire before launch): approved review library, approved
claims library, approved URL map, real eligible-segment sizes, valid `SUPABASE_SERVICE_ROLE_KEY`.


A retention/lifecycle-marketing toolkit for KNICKGASM, deployed as a **single Vercel project** (no framework — `framework: null`, `outputDirectory: "."`). It started as the Mailer Studio (`lifecycle_mailer_architect_v34.html`) and grew into a multi-page suite: data analysis → marketing calendar → mailer creation → competitor intelligence → knowledge base → ad/landing-page generation.

Live: https://knickgasm.vercel.app/ (→ https://lifecycle-os.anchit-tandon.com/) — this is the project that receives `main` deploys (health `build:"lifecycle-os"`). · Canonical repo: github.com/anchittandon-create/KNICKGASM, working dir ~/KNICKGASM/lifecycle-os. Built 2026-08-03 by replicating the architecture of a sibling lifecycle-OS project, then rebranded end to end for KNICKGASM (custom sneakers). No product, catalogue, customer or performance data from that project is retained - see scripts/gen-demo-analytics.js and scripts/gen-demo-d2c-dashboard.js, which generate all sample data from the live knickgasm.com catalogue.

## Version taxonomy (V1 vs V2) — product-owner convention, 2026-07-03
- **V1 = the legacy base app**: everything that existed before 2026-07-03 (dashboard/analytics, /plan RFM calendar, Mailer Studio /studio, competitor, KB, ads, landing pages, KicksGPT, smart-brain).
- **V2 = the Lifecycle OS additions of 2026-07-03**: the cohort mailer-calendar system (/mailer-calendar), the UK non-engagers campaign hub (/uk-non-engagers) + week-1 campaign, tier-routed LLM/image cascades + video-core, Social Media OS (/social), knowledge/retention/ library, and the LHS-nav IA rule.
- V1 features are upgraded by customising the base version, and only where needed. Where a feature exposes both generations in menus/hubs, label the earlier build **"Option 1"/"Draft 1"** and the current one **"Option 2"/"Draft 2"** (V2 = the second draft).

## Mailer type taxonomy
Mailers come in exactly two named types:
1. **Text** — pure typographic (the `pure` render style).
2. **Text + Graphics** — text plus BUILT graphic elements only: brand-palette colors, buttons, labels, badges, dividers, price/receipt tables (CSS/table constructs — never photos; photos are optional slots the user fills). Any combination of such elements qualifies. Maps to the `visual`/`editorial` render styles.

## SiS distribution branch — NEVER merge into main
The branch **`snowflake-streamlit-app`** is a permanently separate distribution of this repo:
the Streamlit-in-Snowflake version (runs natively in Snowflake via `get_active_session()`,
reads warehouse tables directly — no Vercel, no Supabase, no HTML pages). It intentionally
diverges from main and **must NEVER be merged into main** (nor main into it wholesale; port
changes by hand when needed). Enforced by the required check
`.github/workflows/protect-main-from-sis.yml`, which fails any PR from that branch into main.
Deploy that branch from Snowsight (Git-linked workspace or paste `streamlit_app.py`).

## Commands
```bash
npm run build          # scripts/build-catalog.js → data/catalog/products_{us,uk,global}.json (runs at deploy via vercel.json buildCommand)
npm test               # playwright test (tests/ dir; config playwright.config.js)
npm run test:ui        # playwright test --ui
npm run test:install   # playwright install (first-time browser download)
npm run deploy         # vercel --prod
npx playwright test tests/<file>.spec.js   # run a single test file
```
There is no real `dev` server (the `dev` script is a no-op stub). For local serverless testing use `vercel dev`. CI (`.github/workflows/ci.yml`) only does an HTML smoke check + `npm run build` — there is no lint step.

## Architecture — the big picture

### Frontend: independent static HTML pages sharing one auth/nav shell
Each page is a **standalone, self-contained `.html` file** (inline CSS + JS, often huge — `lifecycle_mailer_architect_v34.html` is ~7700 lines / 700KB+). They are NOT a component tree; they share state via **localStorage** and a common script:

- **`auth.js`** — dropped into every page via `<script>`. It (1) boots a Supabase client from `window.__SUPABASE__` or `/api/public-config`, (2) forces one-time Google sign-in, (3) renders the shared top-bar / cross-step navigation, (4) registers the service worker (`sw.js`) for PWA install + aggressive cache self-healing, (5) exposes `window.LifecycleAuth.{client, session, signOut}`.
- Pages: `index.html` (home), `dashboard.html` (RFM/cohort analytics), `calendar.html` (30-day plan), `lifecycle_mailer_architect_v34.html` (Mailer Studio — the main app, served at `/studio`), `competitor-benchmarking.html`, `knowledge-base.html`, `ad-campaigns.html`, `landing-pages.html`, `cohort-definitions.html`.
- Friendly URLs are wired in `vercel.json` `rewrites` (e.g. `/studio`, `/analytics`, `/plan`, `/competitor`, `/kb`, `/ads`). When adding a page, add its rewrite there.
- Shared front-end helpers: `chart-enhance.js`, `table-sort.js`.

### Backend: Vercel serverless functions under `api/`
**Hard constraint — Hobby plan caps Serverless Functions at 12.** The app sits at that limit, which dictates the structure:
- **Files under `api/_shared/` are NOT counted as functions** (underscore-prefixed paths are excluded). Heavy logic lives there and is `require()`d by the thin public endpoints.
- Multi-capability features are **single catch-all routers dispatched by `?action=`** rather than one file per capability:
  - `api/competitor.js` → `?action=list|html|poll|sync` (logic in `_shared/competitor-core.js`)
  - `api/kb.js` → `?action=ingest|list|top-emails|brands|classify-emails`
- Before adding a new `api/*.js` file, check the count in `vercel.json` `functions` — prefer extending an existing router.

| Endpoint | Purpose |
|---|---|
| `api/ai/generate.js` | Text generation: create_brief, concepts, mailer_full, suggested_prompts |
| `api/ai/image.js` | Image generation cascade (see below) |
| `api/ai/pipeline/*.js` | Multi-stage mailer pipeline: strategy → variant → images → html → score (+ health) |
| `api/calendar.js` | `?action=generate` (30-day plan) + `?action=trigger-mailer` + `?action=smart-brain-*` (plan/sync-daily/cron/approve/reject/run-daily/feedback…) + `?action=lp&id=` (serves generated landing pages at `/lp/:id`). Logic in `_shared/calendar-generate.js`, `_shared/calendar-trigger.js`, `_shared/smart-brain-plan.js`, `lib/smart-brain/services.js` |
| `api/competitor.js` | Competitor Benchmarking router. Competitor universe in Supabase (`_shared/competitor-universe.js`); mail capture via Gmail IMAP → Google Sheet, both optional |
| `api/kb.js` | Knowledge Base router (Supabase-backed) |
| `api/public-config.js` | Public config (Supabase URL + anon key) + `?health=1` health check; `/api/health` rewrites here. **Operator-only modes:** `?pipeline=1`, `?probe=1`, and the DETAILED `?health=1` payload require `Authorization: Bearer <operator Supabase token or CRON_SECRET>` (allowed domains via `ANALYTICS_ADMIN_DOMAINS`, default `knickgasm.com`) and drop wildcard CORS. Anonymous `?health=1` returns liveness only (`ok/build/ts`) — never provider, key, model, region or env state. `?probe=1` also spends provider quota, so it must never be anonymous. |

### Shared LLM caller — `api/_shared/llm.js`
6-provider text waterfall, de-duplicated: **OpenAI** (`OPENAI_API_KEY`/`_2`/`_3`) → **Anthropic** (claude-3-5-haiku) → **Gemini** (free tier) → **Grok/xAI** → **Groq** (free) → **Cerebras** (free). All callers should go through this rather than calling providers directly. Per-call provider override is supported (`'gemini'|'openai'|'anthropic'|'grok'`).

### Competitor universe — per brand, in Supabase, no Google needed (2026-08-13)
`api/_shared/competitor-universe.js` + `public.brand_competitors` (migration `20260813120000`) are the competitor set for the ACTIVE brand. It moved out of the Google Sheet because the sheet needed credentials this deployment does not hold (every brand saw "0 brands" and a raw `Google auth not configured` error) and because one spreadsheet cannot hold more than one tenant's universe. RLS is the same `is_brand_member` gate as the rest of the brand content; server paths use `restAs`-style calls as the caller, and the cron uses the service key with an explicit workspace filter. Unique per workspace on a generated `dedupe_key` = domain, else folded name, so **de-duplication is by domain**.
- **Seed on activation** — `brandCore.setActive()` calls `seedForWorkspace()`, which derives ONLY from that brand's own record (its `competitors` list and its `market_study` tiers, including the structured `tiers[].brands` entries in `data/brands/_default.json`). No LLM and no network, so activation cannot hang. A tier whose note says it does not compete is skipped. A brand whose record names nobody gets `[DATA REQUIRED BEFORE LAUNCH: competitor set, …]`, never another brand's list — the rule `competitor-core.seedBrands()` states is enforced structurally here: the brand record is fetched by id and there is NO fall back to the default brand.
- **Auto-update** — `refreshDueWorkspaces()` runs off the EXISTING daily cron (`/api/brain?action=cron`); no third Hobby cron. Three least-recently-refreshed active workspaces per run, tracked in `brand_competitor_refresh`. Discovery is prompted from that brand's own industry/offerings/regions; a candidate without a real-looking domain, or on a reserved name, is dropped and reported. Discovery may contribute a name and homepage marked `verification:'unverified'`, never a positioning line, category or rating.
- **Google Sheet is now an export only** — `exportToSheet()` and `?action=universe-export` run when credentials exist, and say `configured:false` when they do not. `core.sheetsConfigured()` gates every remaining sheet-backed action so an unconfigured deployment reports an honest empty state instead of a credentials error.

### Auth to Google Sheets — Workload Identity Federation (keyless)
The competitor MAIL ARCHIVE (not the universe, see above) lives in a Google Sheet. Auth has **two modes** (see `docs/workload-identity-federation.md` and `_shared/competitor-core.js`):
- **Mode A (preferred, keyless):** WIF — Vercel mints a per-request OIDC token (`VERCEL_OIDC_TOKEN`, enable "OIDC Tokens" in Vercel project settings), Google STS swaps it, code impersonates the SA. Set `GCP_WORKLOAD_IDENTITY_PROVIDER` + `GCP_SERVICE_ACCOUNT_EMAIL`.
- **Mode B (legacy):** JSON key in `GOOGLE_SERVICE_ACCOUNT_*` env vars. Code prefers Mode A when `GCP_*` present; falls back to JWT when `VERCEL_OIDC_TOKEN` absent.

### Smart Brain (persistent daily loop)
`lib/smart-brain/services.js` (6 services: KB, Analysis, Competitor, Calendar, Generation, Review) + `api/_shared/smart-brain-plan.js` (persistent rolling **90-day** plan in `smart_calendar_entries`, diff-updated daily, human approve/reject). Daily Vercel Cron (03:30 UTC) hits `/api/cron/smart-brain` (rewrite → `?action=smart-brain-cron`, `CRON_SECRET`-protected). Console UI: `smart-brain.html` at `/brain`. Approving a slot LLM-writes mailer + Meta/Google/TikTok ads + landing page (served at `/lp/:campaignId`) and mirrors them into `ads_generated`/`landing_pages_generated`. Platform push stays Phase 2 (`push_status: not_integrated_phase_2`).

**90-day horizon + asset prebuild (2026-07-09).** The rolling window is 90 days (`calendarDays: 90` in `services.js`, `calendar.days: 90` in `brain-core.js`, V1 `calendar-generate.js` cap raised to 90). Every slot in the window is not just planned but has its **full asset bundle prebuilt** — LLM copy + generated images for mailer + ads + landing page. Because ~180 slots (90d × US/UK) cannot build in one serverless invocation, `prebuildAssets()` is a **convergent background queue**: `?action=smart-brain-prebuild` (CRON_SECRET-protected) builds one small batch (via `buildCampaign(..., {withCreatives:true})`), persists it to `smart_generated_campaigns` as a `prebuilt` draft (NOT mirrored to the ads/LP dashboards until approval), marks the slot with a `payload.__prebuilt` marker, then re-fires itself until `remaining` hits 0, then idles. It self-chains via a fire-and-forget `fetch` to `VERCEL_URL` (3s handoff; the child keeps running after the client aborts). Kicked automatically after `smart-brain-sync-daily`, off the existing `/api/brain?action=cron` daily run (no 3rd Hobby-limited cron added), and re-runnable by hand. `previewEntry`/`approveEntry` REUSE the prebuilt campaign (instant view, no regeneration; what the reviewer saw is what ships). A material re-plan of a slot on daily sync drops the marker → the queue rebuilds the now-stale assets. Idempotent + resumable; a total-failure batch stops the chain instead of hot-looping.

**Whose audience, whose proof, and whether you can SEE it (2026-08-14).** Four things the fork
inherited from the sibling project reached customers through this path, and all four are now closed
in `smart-brain-plan.js` + `smart-brain.html` (tests: `tests/smart-brain-assets.spec.js`):
- **Audience** — the ad art-direction line hardcoded the sibling company's persona and art-directed
  EVERY tenant's imagery with it. `audienceBrief(entry)` now derives it from the slot's COHORT (a
  behavioural segment from the brand's own data, name + rules) plus any audience stated on the brand
  record; with neither, the brief carries `[DATA REQUIRED BEFORE LAUNCH: audience / persona
  definition, <brand>]` and FORBIDS assuming an age, gender or life stage. Never substitute one.
- **Proof** — the JSON shape handed the model `"rating": {"value": 4.9, "count": "250,000+"}` and an
  author templated as `"first name, initial"`. Seeding a shape with values IS an instruction to
  invent them (`mailer_system/brand_prompt.py` had the same defect). Proof is now EXTRACTED, not
  written: **`api/_shared/brand-reviews.js`** reads the brand's OWN testimonials off its OWN site,
  verbatim, riding the EXISTING `site-crawl.js` (`onPage` + `rank`) — no second crawler, no LLM in
  the path. Author only if the page names one; rating only if the page states one, kept as TEXT with
  its scale so 4.9 is never rounded and a /10 is never read as a /5. Stored in
  `brand_review_library`, filtered on workspace AND region so a review cannot transfer between
  brands, regions or products. Review IMAGES are fetched and re-hosted into the `brand-review-media`
  Storage bucket (key `<workspace_id>/<sha256 of source url>` — workspace-scoped by the path segment
  the storage policy checks, idempotent by the hash) and the mailer carries THAT url, never a
  hotlink; the original url is kept beside it. `brand_review_scan` records zero-result scans so the
  ~180-slot prebuild queue cannot re-crawl a brand's origin once per slot. Migration:
  `20260814120000_brand_review_library.sql`. **Nothing is fabricated to fill a gap**: `gateProof()`
  strips any rating/review/reviewer/badge/guarantee with no approved source behind it, and an absent
  proof block RENDERS the marker rather than vanishing (silence reads as a design choice).
- **Video ads had no artefact** — the console drew a play triangle on a gradient over a storyboard;
  nothing was generated, so the reviewer approved something they had never seen. Every video ad now
  carries `creative.motion_html` (a self-contained animated 9:16 creative built by
  `scripts/lib/motion-ad.js` over the brand's own REAL catalogue photos, now brand-parameterised via
  `spec.brand`) plus `creative.motion_brief`, and `creative.video` states plainly whether an MP4
  exists. The console previews the artefact's EXACT bytes via a Blob URL (the `/july-studio`
  precedent) and downloads those same bytes. Tenant zero's audio beds are never lent to another
  brand — `video-core.audioBedFor()` returns a marker instead.
- **One creative key per AD, not per platform** — the map had 5 keys for 8 ads, so a platform's
  static and video shared one photo and the youtube/pinterest ads matched no key and shipped with no
  image at all. Keys are now `<platform>:<creative_type>`.
Also fixed here: `applyCopy()` referenced `__run` from `_buildCampaign`'s scope, throwing on the last
line of every SUCCESSFUL copy application. The mutations had already landed so assets were fine, but
the throw was swallowed and every campaign reported `copywriter.provider: 'template-fallback'`,
creatives `none`, and the console's "no LLM provider answered" banner — on copy an LLM had just
written.

**Whose cohort, and is it the right campaign for them (2026-08-19).** Four more defects, all found by
EXECUTING the planner rather than reading it (`tests/brain-cohort-planning.spec.js` runs it over
every segment `rfm-core` can emit, derived by walking the quintile space so a new segment arrives
automatically):
- **`objectiveFor()` matched almost nothing.** It tested `/winback|at-risk/i` — hyphenated — while
  `rfm-core.segmentFor()` emits **"At Risk"** with a SPACE. Nor did "Can't Lose Them", "Hibernating",
  "Lost", "About to Sleep", "Need Attention" or "Promising" contain any of the four literals it
  looked for. **Eight of the eleven canonical segments fell through to the default, and the default
  is the objective written for someone who has never bought.** The objective briefs the copywriter,
  sets offer depth and shapes every asset on the slot, so a customer weeks from churning was being
  sent an introduction to the brand — and the reviewer saw a coherent campaign and approved it. Now
  an ordered table on the segments' own words: `can't lose` → high-value reactivation; `at risk /
  hibernating / lapsed` → reactivation; `lost` → last-chance; `about to sleep / need attention` →
  pre-lapse retention; `new / promising / potential` → second-order activation (BEFORE the loyalty
  rule, because "Potential Loyalist" contains "Loyal" and would otherwise be upsold); `champion /
  loyal` → premium bundle expansion.
- **The hero fallback was tenant zero's own assortment**, so a brand with no product scores got a
  90-day calendar in which every slot in every market planned a campaign for another company's
  product. Now `placeholderHero(brand)` — a marker naming the gap and the brand, `placeholder:true`
  carried onto the slot so nothing downstream has to string-match a title.
- **`entry.heroProduct.title` threw** a bare TypeError on a slot with no hero, killing the whole
  generation with a message naming neither brand nor missing data. `heroTitleOf(entry)` states the
  gap instead.
- **`competitorContext()` read `.byChannel` off an absent benchmark.** A brand whose record names no
  competitors gets an empty universe BY DESIGN, so one unconfigured feature took down every market's
  calendar.

### KicksGPT — the brand LLM (conversational tool-calling over the whole stack)
`api/_shared/brand-llm.js` is the brand's own "Claude-for-Knickgasm": a provider-agnostic **tool-calling loop** that lets the LLM actually OPERATE the growth stack instead of just chatting. The model emits a strict JSON action each turn (`{action:'tool',...}` — single tool or a `tools:[…]` batch of up to 3 run in parallel — / `{action:'final',...}`); the server executes against the existing `_shared` cores and feeds results back, looping (default 5 steps). Speed: the loop pins the first provider that answers (per-call `preferProvider` in `llm.js`) so later steps skip dead keys, dedupes repeated tool+args calls, 20s per-provider timeout. Quality: the system prompt enforces an **evidence contract** — every recommendation quotes exact tool-sourced figures, names the target metric + expected impact, states a complete hypothesis, and quotes competitor benchmarks. Because tool-calls are plain JSON (not a provider-specific function-calling API), it works across the **entire 6-provider waterfall in `llm.js`**, including the free tiers — no extra keys. Tools registered: `ask_analytics`, `run_analysis`, `list_cohorts`, `get_calendar`, `get_competitor_benchmarks`, `search_knowledge_base`, `list_campaigns`, `generate_calendar`*, `generate_assets_for_slot`*, `run_agentic_campaign`*, `klaviyo` (*=writes/generates, only on explicit ask). Each reuses the SAME logic the `/api/brain ?action=` routes use. Endpoints: `?action=brand-chat` (the loop), `?action=brand-tools` (manifest + klaviyo status). UI: `kicksgpt.html` at `/kicksgpt` (also `/kicks`, `/ask`) — Claude-style chat that shows the tool trace. Rename the product via the single `BRAND_LLM_NAME` constant in `brand-llm.js`.

### Klaviyo integration (scaffolded — no keys yet)
`api/_shared/klaviyo-core.js` mirrors Klaviyo's public JSON:API REST endpoints (profiles, lists, segments, metrics, events, campaigns, flows, templates, subscribe, track-event, campaign reporting). Auth via `KLAVIYO_API_KEY` (+ optional `KLAVIYO_PUBLIC_KEY`, `KLAVIYO_REVISION`). **Until a key is set**, every op returns a structured `{connected:false, would_request:{method,url,body}}` stub so the chat + tool-calling work end-to-end and only need a key to go live. Exposed at `?action=klaviyo` (`/api/klaviyo`, `op=` + params) and as the `klaviyo` KicksGPT tool.

### Persistence
- **Supabase** (Postgres) — cross-device storage, auth, KB, captured competitor emails. Migrations in `supabase/migrations/` (timestamped). `supabase/COMBINED_RUN_THIS.sql` is the apply-all bundle; seeds in `supabase/seed/`. Front-end gets URL+anon key from `/api/public-config` (service-role keys NEVER exposed there).
- **localStorage** — analytics state passed between dashboard → calendar → studio.
- **Google Sheet** — the competitor-email "database" (columns A–K defined in `competitor-core.js`).

### Offline Python data engines (run locally, not on Vercel)
- `ingest/` — `run_all.py` runs `ingest_{matrixify,shopify_analytics,klaviyo,webengage}.py` into DuckDB (`LIFECYCLE_DuckDB_DDL.sql`), then `sync_to_supabase.py`.
- `mailer_system/` — Python Claude-API campaign trigger engine (thresholds in `targets.json`, outputs to `outputs/`).
- `marketing_automation/` — React 19 + Vite + Express (`server.ts`) interactive campaign compiler (its own `package.json`).
- `scripts/` — mix of JS build tools (`build-catalog.js`, `seed-festivals*.js`) and Python `_*.py` HTML/codegen patchers used during development.

## ⭐ Asset provenance: a brand's assets come from its OWN catalogue, or there is no asset (2026-08-14)
`api/_shared/brand-catalog-server.js` is the ONLY place the server decides whose products these are.
It is the server twin of the browser's `brand-catalog.js` and the rule is the same in both:
**an asset for brand X uses brand X's own catalogue, or NO asset at all** — there is no third option
where another brand's photo renders under a caveat.
- Sources, in order: **`brand`** = the workspace's own `brand_catalog_products` rows (filtered by
  `workspace_id`, service-role); **`shipped`** = `data/catalog/products_{us,uk,global}.json` **only for
  tenant zero** — those files are one tenant's 436 products, gated by the SAME
  `market-analytics.ownsBundledExport()` helper that gates the bundled sales export (now takes an
  optional explicit workspace, so a cron/prebuild job generating FOR a workspace gets that
  workspace's answer); **`none`** = empty list + a `reason`, which callers turn into
  `[DATA REQUIRED BEFORE LAUNCH: product image, <product>, <region>]` and render image-free.
- **Never read `data/catalog/` from a new module** — `tests/brand-catalog-scope.spec.js` fails any
  `api/_shared/*.js` that does. Go through `catalog-image.js` (which delegates here).
- The resolvers stay SYNC because ~21 render sites are sync. Two halves: `withCatalog({brand,
  workspaceId}, fn)` resolves the workspace's rows ONCE at a generation entry point and pins them via
  **AsyncLocalStorage** (never a module variable — a warm runtime serves concurrent brands from one
  process); `productsFor(market, {brand})` answers synchronously from that scope, and applies the
  BRAND GATE even with no scope, so a named non-tenant-zero brand can never reach the shipped files.
  Every cache is keyed by workspace id. Pass `{ brand }` (or an `entry` carrying `.brand`) at every
  `catalogImage.*` call site.
- `buildCampaign()` pins the catalogue for the whole build and reports unfilled image slots on
  `campaign.data_gaps` + `campaign.catalog_source`, so an image-free asset is never silently so.
- Gate: `npm run test:isolation` (it derives tenant zero's CDN signature from the built catalogue, so
  an ASSET leak fails it the way a COPY leak already did) plus
  `npx playwright test tests/brand-catalog-scope.spec.js`. `data/catalog/` is gitignored, so the
  asset half of the isolation gate reports **DEGRADED** until `npm run build` has run (CI runs it first).

## Approved-assets service + USA July calendar (2026-07-11)
- **`brand_assets` table** (`supabase/migrations/20260711120000_brand_assets.sql`) is the origin-validated asset store: `sku_key, asset_type, url, alt, w/h, source_pdp, origin_validated, status(verified|placeholder), region`. Logic in `api/_shared/brand-assets-core.js` (not a function file): PREFIX-match allowlist (`knickgasm.com`, `knickgasm.com`, `knickgasm.com`, `try.knickgasm.*`), rewrites a Shopify store-CDN URL to the brand host (`www.knickgasm.com/cdn/shop/files/…`, byte-identical asset) so it validates, and NEVER fabricates a URL — an unverifiable slot is stored `status='placeholder'`. Seed with `npm run seed:assets` (`scripts/seed-brand-assets.js`): resolves the US SKU→handle map from the built catalog, writes `data/brand-assets/us.json` + `supabase/seed/brand_assets_us.sql`, and upserts live when Supabase env is present.
- **USA July calendar + mailers** (`npm run build:july`): `scripts/build-july-mailers.js` keeps the automated-calendar 4-variant STRUCTURE (2 Text + 2 Text+Visual, framework A/B) and the same `sanitizeBrand`/`assertNoBanned` gates (`scenario-model.js`), but renders each variant in the **flagship design system** (`scripts/lib/flagship-mailer.js`: web fonts, green utility bar, colorway hero band — violet/midnight/daylight, price pill, MSO-safe CTA, trust badges, "Made on 100% original brand sneakers · Worn by Samay Raina & Rohit Sharma" proof bar, non-clickable footer). Hosted image URLs only (never base64). 12 cohort sends × 4 = 48 files in `mailers/usa-july/`; hero images come ONLY from verified `brand_assets` rows (image-free otherwise, never a fake URL). The same pass also renders, per send, a paid-social **ad set** (Meta/Google/TikTok, `scripts/lib/ad-creative.js` → `ads/usa-july/`) and a flagship **landing page** (`scripts/lib/landing-page.js` → `landing-pages/usa-july/`), all from the same scrubbed copy + verified assets (no invented discount codes). `scripts/build-july-studio.js` assembles `lifecycle-usa-july-calendar-mailer-studio.html` (served at `/july-studio` · `/usa-july`): Card/List toggle, scenario tabs (C = executed model, 2-3 emails/user/week), per-send **Mailers / Ads / Landing** tabs whose preview = the exact embedded downloadable file (Blob URL, no `srcdoc`), plus the data-grounded reasoning per row. Manifest: `data/calendar/usa-july-2026.json`. Event hooks wired into reasoning: WC Final Jul 19 @ MetLife, National Ice Cream Day Jul 19, Parents' Day Jul 26, Int'l Day of Friendship Jul 30, National Streetwear Month (Aug) ramp.
- **Selected-collection coverage rule:** `SELECTED_COLLECTIONS` in `build-july-mailers.js` (default: kicks-sneakers, samplers, gifts, best-sellers) MUST each be represented by ≥1 send — the build **hard-fails** if any is uncovered, so a selected collection is never silently dropped. Each slot carries `collections` + a `collection_cta`; the collection is wired into asset generation (landing-page "Explore all {collection}" CTA) and surfaced in the studio (chips + a "Collections covered" stat). `manifest.selected_collections` lists each with its covering send dates.

## Agent memory (TencentDB-Agent-Memory bridge, 2026-07-19)
`integrations/tencentdb-memory/` gives Claude persistent long-term memory (TencentDB-Agent-Memory's
local L0->L3 pyramid: conversation -> atoms -> scenarios -> persona). That project has NO native
MCP/Claude connector — only a "Hermes" REST gateway (`:8420`) — so `mcp-server.mjs` is a **zero-dependency
MCP bridge** mapping the gateway (`/recall /capture /search/* /session/end /health`) onto MCP tools
(`memory_recall`, `memory_capture`, `memory_search`, `memory_search_conversations`, `memory_session_end`,
`memory_health`). Wired into this repo's Claude Code sessions via root `.mcp.json`. Start the gateway with
`integrations/tencentdb-memory/setup.sh` (clones the upstream gateway into gitignored `vendor/`, needs an
LLM key for distillation only), verify with `npm run smoke`. Full setup (repo + CLI + Desktop) in that
folder's README. Habit: `memory_recall` at task start, `memory_capture` after meaningful turns.

## Product Catalogs
US: 436 · UK: 436 · Global: 436 active products (full knickgasm.com catalog in every region file; USD @₹87.5 and GBP @₹110 fixed-rate conversions from INR list prices). Built at deploy from `products_export_{usa,uk,global}.csv` via `scripts/build-catalog.js` → `data/catalog/products_{region}.json` (served with CORS + cache headers per `vercel.json`).

## Market-Specific Store URLs (VERIFIED)
US → knickgasm.com | UK → knickgasm.com | IN → knickgasm.com | EU → knickgasm.com | AU → knickgasm.com | Global/ME → knickgasm.com
- PDP: `{base}/products/{handle}` (handle = catalog JSON `h` field) · Collection: `{base}/collections/{slug}` (via `heroMap` in `collectionUrl()`)

## Brand Constants (source of truth: `Brand style guide.pdf`)
<!-- >>> BRAND-SYNC:constants -->
- **Source of truth:** `data/brands/_default.json`. Run `npm run brand:sync` after editing it; `npm run brand:check` fails the build on drift.
- **Palette (ONLY these four)**: `#D0473E` primary accent · `#6A33D8` secondary · `#111111` ink (text + primary buttons) · `#FFFFFF` background
- **Typography (STRICT)**: Headings **Montserrat** — `'Montserrat','Raleway',Arial,sans-serif`; Body **Instrument Sans** — `'Instrument Sans','Helvetica Neue',Arial,sans-serif`
- **Voice**: bold, energetic, youth street-culture; confident and playful, never corporate. Testimonials read like a friend flexing a new pair, not a review. Never imply the pairs are replicas: they are hand-painted on 100% original brand sneakers.
- **PREFERRED**: custom, hand-painted, one-of-one, grail, canvas, colorway, drop, rotation, crafted, original
- **BANNED phrases**: wellness journey, transform, liquid gold, game-changer, LIMITED TIME, hurry, don't miss out, last chance, while supplies last, replica, knock-off, first copy, fake pair
- **No em/en dashes anywhere in output copy** - use commas, colons, or plain hyphens. (Enforced by `scrubDashes()`/`sanitizeBrand()` in `api/_shared/scenario-model.js`.)
- **Verifiable claims** (never assert anything else as fact): India's largest sneaker customisers · Made on 100% original brand sneakers · Hand-painted by India's best artists · Water and scratch resistant designs · Express shipping worldwide to 60+ countries · Free shipping in India and worldwide
- **Legal entity**: KNICKGASM PRIVATE LIMITED, Ghatkopar West, Mumbai 400086, India
<!-- <<< BRAND-SYNC:constants -->

## Mailer Studio specifics (`lifecycle_mailer_architect_v34.html`)
- 5-step wizard: Brief → Products → Generation → Review & Refine → Final HTML.
- Produces **4 variants**: A (Image · Hero close-up), B (Image · Lifestyle wide), T1 (Text · Editorial), T2 (Text · Founder note). Structural divergence forced via `_alternateArchetypeForVariantB()`.
- 11 layout archetypes: hero-led-editorial, product-grid-conversion, storytelling-narrative, single-product-spotlight, gift-bundle-showcase, ritual-journey, comparison-discovery, founder-note, editorial-trend-roundup, limited-drop-countdown, subscription-anchor.
- Output mailers are compact (~1200–1500px, two scrolls).
- **Image cascade** (`api/ai/image.js`): Gemini native (`generateContent` + `responseModalities:['IMAGE','TEXT']`) → Gemini Imagen (paid only) → OpenAI (gpt-image-2 → gpt-image-1) → Pollinations (flux-pro → flux-realism → flux, free, "NO text" instruction). `buildDesignPromptFromCatalog()` injects real catalog data; region-aware currency symbols.

## Environment Variables (Vercel only — never hardcode)
Text: `OPENAI_API_KEY`(+`_2`/`_3`), `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `XAI_API_KEY`, `GROQ_API_KEY`, `CEREBRAS_API_KEY`. Storage: `SUPABASE_URL`, `SUPABASE_ANON_KEY`. Lifecycle (Klaviyo): `KLAVIYO_API_KEY` (+ optional `KLAVIYO_PUBLIC_KEY`, `KLAVIYO_REVISION`) — integration is scaffolded and returns request stubs until set. Voice: `ELEVENLABS_API_KEY`. Google Sheets: `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SHEET_ID`, `GOOGLE_SHEET_TAB` (or legacy `GOOGLE_SERVICE_ACCOUNT_*`). Cron: `CRON_SECRET` (protects `?action=sync`). Per-workspace connections: `CONNECTION_SECRET_KEY` (32 random bytes as hex, `openssl rand -hex 32`) encrypts every user-supplied API key before storage — without it no key can be saved at all, and rotating it makes existing stored keys unreadable so they must be re-entered. Auto-set by Vercel: `VERCEL`, `VERCEL_ENV`, `VERCEL_URL`, `VERCEL_OIDC_TOKEN`. Full docs in `.env.example`. Each sibling app has its own restricted per-project Gemini key minted from its own GCP project (see "API Keys 2026-05-30" note below).

## Common Bugs to Watch
1. **Unescaped quotes / apostrophes** inside single-quoted JS strings — these pages are giant inline-JS files; a stray backtick in a CSS comment once broke a template literal and killed the sidebar.
2. **`const` reassignment** — use `let` when reassigned later.
3. **Gemini model duplication** — env var can duplicate a hardcoded fallback; always de-duplicate.
4. **CORS headers** — every serverless function needs `Access-Control-Allow-Origin`.
5. **Font stack in JS** — never use quoted font names inside JS template strings.
6. **Quota errors return HTTP 400, not 429/402** — OpenAI `billing_hard_limit_reached` and Anthropic "credit balance too low" both 400; quota detection must check status 400 + billing keywords.
7. **PowerShell BOM corruption** — piping keys via PowerShell `echo` adds UTF-8 BOM; use `cmd /c "type file | vercel env add"`.
8. **Gemini Imagen predict API** — paid plans only (free tier → 400).
9. **Function-count limit (12 on Hobby)** — adding an `api/*.js` file can break deploy; extend a `?action=` router or move logic to `_shared/`.
10. **Service worker caching** — `sw.js` must never cache `/api/*` responses; `.html` and `sw.js` are served `must-revalidate`.

## Domain + OAuth migration (`scripts/migrate-domains.*` + `scripts/migrate-oauth.*`)
Each sibling project moves to `<slug>.anchit-tandon.com`. `migrate-domains` adds the Vercel domain + GoDaddy CNAME, then hands the same scope to `migrate-oauth` so Google sign-in survives the move (skip with `--no-oauth`). Sign-in is **Supabase-mediated** (`signInWithOAuth({provider:'google', redirectTo: origin+pathname})`), so the change that actually matters is the **Supabase Auth redirect allowlist** (Site URL + Redirect URLs) — auto-applied via the Supabase Management API (`SUPABASE_ACCESS_TOKEN` + per-project `<SLUG>_SUPABASE_PROJECT_REF`). The Google OAuth client's redirect URI is the fixed `https://<ref>.supabase.co/auth/v1/callback` and does NOT change on a domain move; the only web-client tweak (a new JavaScript origin) is **Console-only** — there is no gcloud command or public API to edit a Web-application OAuth client, so the tooling emits an exact plan + Console deep-link rather than faking a mutation. Dry-run by default; `--apply` to write. Full detail in `docs/oauth-redirect-migration.md`.

## API Keys (2026-05-30) — per-project Gemini via gcloud
Each app has its OWN restricted Gemini key minted from its own GCP project, pushed to Vercel (Production+Development): lifecycle-os ← GCP lifecycle-os (others: personal-ai-os, the-third-eye, music-gen-ai, hey-yaara, ai-tele-suite, th-life-engine, marketing-mailers-html-architect). Other providers left as-is.

## Marketing skills pack + reels-grade creative standard (2026-07-24)
Ten job-complete marketing skills in `.claude/commands/` (mega-prompt discipline: clear,
highly specific, template-driven, evidence-quoting; skill = a real job run end-to-end):
`/campaign-audit` `/lp-audit` `/ab-test` `/competitor-teardown` `/utm` `/email-sequence`
`/content-repurposer` `/icp-builder` `/ad-copy-matrix` `/creative-brief`. All enforce the
Brand Constants + zero fabrication.
**Reels-grade creative standard**: stills built to animate via `api/ai/image.js`
`mode:'reels'` (cinematic 9:16, depth layers for parallax, negative space for type, no baked
text); real motion via Higgsfield image-to-video; instant no-API preview + generator handoff
via `scripts/lib/motion-ad.js` (`renderMotionAd` = self-contained animated HTML creative,
`motionBrief` = shot-by-shot brief so the shipped MP4 matches). Quality bar in
`.claude/commands/ad-creative.md`: hook moves in 0.8s, word-staggered kinetic type, one
filmic grade, real SKU packaging only, <15s, safe-areas.

## Growth OS — integrated team (slash commands + connectors + skills)
This repo ships project slash commands in `.claude/commands/` that operate the brand as a full growth team for a custom sneakers + lifestyle D2C brand. Start anything with **`/growth-team`** (the router) or jump to a vertical:

| Vertical | Command | Connectors + Skills it routes to |
|---|---|---|
| Strategy/planning | `/campaign-plan` | `marketing:campaign-plan` + Shopify + Klaviyo + competitor KB |
| Email/SMS lifecycle | `/email-flow` | **Klaviyo** connector + `marketing:email-sequence` |
| Mailers (HTML) | `/mailer` | `anthropic-skills:knickgasm-d2c-mailer` + Mailer Studio contract |
| Ad creatives (img/video/gif) | `/ad-creative` | `higgsfield-product-photoshoot` / `higgsfield-generate` / `higgsfield-soul-id` |
| Landing pages (HTML) | `/landing-page` | brand asset code engine + `/lp/:id` contract |
| Design (static/social) | `/design` | **Canva**, **Figma**, Adobe Express skills |
| Commerce data | `/shopify` | Public storefront scrape (US/UK/Global) — `/products.json` etc. **No Admin connector** |
| Analytics/reporting | `/analytics` | Supabase + `marketing:performance-report` + Amplitude/Supermetrics |
| Competitor intel | `/competitor` | competitor router + `marketing:competitive-brief` + SimilarWeb/Ahrefs |
| SEO/AEO | `/seo` | `marketing:seo-audit` + Ahrefs |
| Database | `/db` | `supabase` + `supabase-postgres-best-practices` + `supabase/migrations/` |
| Ship | `/ship` | `vercel-plugin:deploy` / `:env` |

**Every command resolves the ACTIVE brand first (2026-08-13).** `.claude/commands/brand-context.md`
is the FOUNDATION skill and every other skill references it before acting; `npm run check:skills`
(CI gate) fails any skill that names tenant zero, carries its product vocabulary in an example, or
skips the foundation. Structure follows the open **Agent Skills spec** (`agentskills.io`): `name`
matching the filename plus a trigger-phrase `description`, so these work beyond Claude Code slash
commands. The pattern came from `github.com/arnabbagxd/brand-building-skills` (MIT), whose
`brand-context` foundation this repo lacked; ours differs where it matters - theirs is a
questionnaire hand-filled into a markdown file, ours resolves the real workspace and can DERIVE from
the brand's own site with per-field provenance, so a brand fact is never something typed from memory.
Byte-exact carve-outs (real store URLs, `KNICKGASM_DB`, `anthropic-skills:knickgasm-d2c-mailer`) are
preserved by the guard, the same way `brand-context.js` refuses to rewrite a text node holding a URL.

### Connecting the connectors (hosted OAuth MCP — connect once per account)
These are not in `.mcp.json` (hosted OAuth servers, account-scoped). Connect via each server's `authenticate` → `complete_authentication` tool, or in the Claude **Connectors** UI:
- **Shopify** — ⚠️ Admin connector NOT authorized; use public storefront scraping via `/shopify` (US/UK/Global) instead. **Klaviyo** — `mcp__plugin_marketing_klaviyo__authenticate`. **Canva** — `mcp__plugin_marketing_canva__authenticate`. **Figma** — `mcp__plugin_marketing_figma__authenticate`. **Ahrefs / SimilarWeb / Supermetrics / Amplitude** — `mcp__plugin_marketing_<name>__authenticate`. **Higgsfield** — connected (generation MCP). Commands degrade gracefully and tell you what to connect if a tool is missing.

## LHS navigation IA rule
The shared LHS menu (`auth.js`, element `#lifecycle-nav`; model exposed as `window.__LC_NAV` / `window.__LC_NAV_INFO`) follows a standing IA rule:
- **Every feature carries the SAME five "know about this feature" questions, in this exact order:** 1. What does it do? · 2. Who is it for? (cohort / cohort definition) · 3. How does it work? (modes/steps/logic) · 4. Input · 5. Step-by-Step Working. Because they are identical in shape for every feature, they do NOT live inline in the rail — a quiet `?` chip beside each feature/group label opens a popup that presents all five as headings with their content. The rail itself shows only the real feature links and their group sub-sections.
- **Sub-item 5 for content-producing features presents the multi-agent pipeline steps:** Ideology → Data analysis + review + hypothesis → Business & strategy decisions → Content → Design + layout + structure → Audio/Video (where applicable) → Coding → Final compilation + presentation — noting `Runs via: <endpoint>` wherever a live endpoint exists. (Social Media OS uses its own 7-agent variant: Ideology, Data & Hypothesis, Strategy, Content, Design, Audio/Video, Compilation — runs via `/api/brain?action=social-run-daily`.)
- **Menu items carry the V1/V2 taxonomy badge** (see "Version taxonomy" above); where both generations of a capability exist they are labelled **Draft 1 / Draft 2** (Plan V1 = Draft 1 vs Mailer Calendar V2 = Draft 2 of calendaring; Mailer Studio V1 = Draft 1 vs Mailer Calendar built mailers = Draft 2 of mailer creation).
- Content lives in `auth.js` (`NAV`, `SUBQ`, `INFO`). String rules there: double-quoted strings only (apostrophes fine; never a double quote or backtick inside), text positions only. The nav must render signed-out too and degrade gracefully when Supabase/config fetches fail.
- **Sanctioned rendering (2026-07-09):** the five common questions render in a **`?`-triggered popup/modal** (`#lnav-ipanel`), all five shown at once as headings (`.lnav-ipanel-q`) with their content, Step-by-Step Working as a numbered list with `Runs via:` lines; content is written via `textContent` (no HTML-escaping needed). The rail no longer carries an inline five-item accordion — it lists the real feature links and their group sub-sections (groups start collapsed except the active group). Sections follow the sequential marketer workflow: Research & Benchmark → Plan → Design & Create → Share & Track → Assistants; rows show only the quiet V1/V2 chip (Draft 1/2 lives in tooltips + the `?` popup). Superseded the 2026-07-04 inline-accordion rendering.
- **NOTHING IN THE RAIL IS OFFERED TWICE (2026-08-19).** Five duplicates were live at once, each of a different kind, so the gate
  (`tests/nav-no-duplicates.spec.js`) checks each kind separately and measures the RENDERED rail with every group expanded:
  - **One destination, one row.** Compare rows by where they LAND, not by their href. `/ads-master` is a **redirect** (`vercel.json`
    `redirects`, not `rewrites`) onto `/data-analysis?tab=live-ads`, which Data Analysis already listed as "Paid Media" — two rows, one
    page, invisible to any check that reads raw hrefs or only reads `rewrites`. The top-level row is gone and its `?` content moved to
    the row that survives. The ONLY allowed pair is the wordmark and the Home row: a logo linking home is chrome, not a menu item.
  - **A `gid` is not an `id`.** A `?` chip renders for any `id` OR `gid` carrying an `INFO` entry, so the two namespaces must not
    collide. `Market Study` (gid `research`) and its first row (id `research`) rendered the SAME panel twice, one under the other; the
    row is now `research-all`, matching the `research-us`/`research-uk` rows beside it.
  - **A group describes itself.** The 3D group carried gid `landing`, so its chip opened the LANDING PAGES description and the
    storefront had none of its own. Now `storefront3d` + its own `INFO` entry. (The sibling repo hit this exact defect and its fix
    comment says so.)
  - **Two features, two groups.** `3D Storefront & Websites` held the storefront AND every landing-page feature, so the builder's own
    sub-pages sat under a heading that never says "landing page" while "Landing Pages" appeared as a row under both Competitor
    Benchmarking and Knowledge Base. Split into `3D Storefront & Websites` + `Landing Pages`, matching the sibling's IA.
  - **A nested row never repeats an always-visible top-level row.** TeleSuite's first row was "Home", the same word as the top-level
    Home pointing elsewhere; it is "Overview (all tools)" now. Repeats BETWEEN nested rows are fine when the heading disambiguates
    them — "Meta Ads" under Competitor Benchmarking / Knowledge Base / Ad Campaigns are three different things and the sibling keeps
    them bare too, so the test allows exactly that set and fails on any NEW repeat.
  - **Nothing ships unreachable.** `/landing-pages` (the builder root — only its four `#anchor` rows existed) and `/rfm` (serves
    `dashboard.html`; no row at all) are now in the rail, and every rail destination must resolve to a rewrite, a redirect or a file.

## Website creation (Taste)

When asked to create, design or redesign a website, landing page, storefront or app screen, start with `.claude/skills/website-creation/SKILL.md`. It finds real references through the `taste-engine` MCP server (in `.mcp.json`), then builds with `taste-search`, `taste-director` or `brand-adherence`.

- This repo's own design system, brand and rules win over any reference. Never copy a reference's name, words, logo or images.
- Use Taste searches only (1 credit each). Ask before any extraction (20 credits) or brand check (10 to 30).
- If `taste-engine` is not connected, say so and continue with this repo's design rules.
- Open the finished page at 390, 820 and 1440 px and fix anything cut off or overlapping before calling it done.
