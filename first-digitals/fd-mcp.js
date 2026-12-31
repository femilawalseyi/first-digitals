'use strict';
// ============================================================
// MCP server for the Leads System (Task 61): any AI that speaks the Model Context Protocol
// (Claude Desktop / Claude Code, Cursor, ChatGPT connectors, n8n, ...) can use the Research tool and the
// whole Leads System with a Leads key.
//
//   URL:  https://<site>/api/fdl/mcp            (send the key as  Authorization: Bearer fdl_...  or  X-Leads-Key)
//         https://<site>/api/fdl/mcp/<fdl_key>  (for apps that only take a URL)
//   Transport: Streamable HTTP, JSON answers (no SSE), stateless.
//
// Every tool call runs through the normal /api/fdl routes in-process, so the same rules apply as for the
// REST API: each key belongs to ONE Leads System (the admin's or a worker's own), creating / enrolling /
// starting campaigns waits for approval, and the AI cannot delete things or change Settings.
// ============================================================
const http = require('http');
const net = require('net');

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const S = (props, req) => ({ type: 'object', properties: props || {}, required: req || [], additionalProperties: true });
const str = (d) => ({ type: 'string', description: d });
const int = (d) => ({ type: 'integer', description: d });
const bool = (d) => ({ type: 'boolean', description: d });
const arr = (d, items) => ({ type: 'array', description: d, items: items || { type: 'string' } });
const obj = (d) => ({ type: 'object', description: d, additionalProperties: true });
const WID = { worker_id: str('Admin only: read a worker\'s own Leads System instead of yours (read-only).') };

// name, description, [method, path], input schema, read-only?
const TOOLS = [
  // ---------- research ----------
  ['research_start', 'Start a research run: find coaches (or any niche) on Instagram or on the web by keyword + location, get their website, check activity (followers/posts), check LinkedIn and find their email. Runs in steps: it works for ~20 s, then call research_continue with the run_id until status is "done".', ['POST', '/scout/runs'],
    S({ keywords: str('What to look for, e.g. "life coach" (comma-separate several).'), location: str('City / country, e.g. "New York".'), source: { type: 'string', enum: ['instagram', 'websites'], description: 'instagram (default) or websites.' }, limit: int('How many qualified people to find (1-100, default 25).'), min_followers: int('Minimum Instagram followers (default 100).'), min_posts: int('Minimum posts (default 10).'), require_website: bool('Only keep people with a website (default true).'), require_email: bool('Only keep people with an email (default false).'), require_location: bool('Only keep people whose profile mentions the location.'), verify_linkedin: bool('Look for their LinkedIn (default true).'), skip_known: bool('Skip people already in your leads (default true).'), name: str('A name for this run.') }, ['keywords'])],
  ['research_continue', 'Move a running research run forward (about 20 seconds of work) and get its progress and results so far. Call again until status is "done".', ['POST', '/scout/runs/{run_id}/continue'], S({ run_id: str('The run id.') }, ['run_id'])],
  ['research_results', 'Get the results of a research run.', ['GET', '/scout/runs/{run_id}'], S(Object.assign({ run_id: str('The run id.'), only: { type: 'string', enum: ['all', 'qualified', 'rejected', 'with_email'], description: 'Filter (default all).' } }, WID), ['run_id']), true],
  ['research_runs', 'List research runs (newest first).', ['GET', '/scout/runs'], S(Object.assign({}, WID)), true],
  ['research_stop', 'Stop a running research run.', ['POST', '/scout/runs/{run_id}/stop'], S({ run_id: str('The run id.') }, ['run_id'])],
  ['research_add_to_leads', 'Add research results to the Leads System as leads (with Instagram, website, LinkedIn, followers and notes as custom fields). By default: every qualified result that has an email.', ['POST', '/scout/runs/{run_id}/add'],
    S({ run_id: str('The run id.'), result_ids: arr('Only these results (ids from research_results).'), list_name: str('Put them in a new list with this name.'), list_id: str('Or an existing list id.'), include_without_email: bool('Also add people without an email (default false).') }, ['run_id'])],
  ['research_profile', 'Research ONE person: give an Instagram handle (or a website). Returns followers, posts, website, email, LinkedIn.', ['POST', '/scout/profile'], S({ handle: str('Instagram handle or profile link.'), website: str('Or a website.'), keywords: str('Their niche, helps the LinkedIn check.'), location: str('Their location, helps the LinkedIn check.') })],
  ['find_email', 'Find the email address on a website (homepage, contact and about pages; Hunter.io if a key is set).', ['POST', '/scout/email'], S({ website: str('Website or domain.'), name: str('The person\'s name (optional).') }, ['website'])],
  ['verify_linkedin', 'Look for a person\'s LinkedIn profile.', ['POST', '/scout/linkedin'], S({ name: str('Full name.'), location: str('Location.'), keywords: str('Job / niche.') }, ['name'])],
  ['web_search', 'Search the web (free Bing first, then Google/Tavily if keys are set).', ['POST', '/scout/search'], S({ query: str('Search words.'), page: int('Page (1-5).') }, ['query']), true],
  // ---------- leads ----------
  ['leads_list', 'List / search leads.', ['GET', '/leads'], S(Object.assign({ q: str('Search name, email, company.'), status: str('new, enrolled, sent, replied, bounced, unsubscribed, paused (comma list).'), list: str('List id.'), campaign: str('Campaign id.'), verify: str('Email check verdict(s), comma list: safe, catch_all, risky, invalid, dangerous, disposable, unknown, unchecked (or "good" = safe+catch_all, "bad").'), segment: str('Saved audience id (audience_get).'), location: str('Place in the lead\'s location field.'), page: int('Page.'), per: int('Per page (max 200).') }, WID)), true],
  ['lead_get', 'Get one lead with its emails, replies and campaigns.', ['GET', '/leads/{id}'], S(Object.assign({ id: str('Lead id.') }, WID), ['id']), true],
  ['lead_create', 'Create a lead.', ['POST', '/leads'], S({ email: str('Email.'), first_name: str(''), last_name: str(''), company: str(''), title: str(''), custom_fields: obj('Any extra fields, e.g. opener, subject_line, niche.') }, ['email'])],
  ['lead_update', 'Update a lead (custom fields you leave out are kept; send a key as null to remove it).', ['PUT', '/leads/{id}'], S({ id: str('Lead id.'), first_name: str(''), last_name: str(''), company: str(''), title: str(''), custom_fields: obj('Fields to set.') }, ['id'])],
  ['leads_import', 'Import many leads at once.', ['POST', '/leads/import'], S({ leads: arr('[{email, first_name, last_name, company, title, custom_fields}]', { type: 'object' }), csv: str('Or CSV text with a header row.'), list_id: str('Add them to this list.'), new_list_name: str('Or make a new list.'), update_existing: bool('Update leads that already exist.') })],
  ['leads_personalize', 'Write personal custom fields (subject_line, opener, follow_up_line...) for many leads.', ['POST', '/leads/personalize'], S({ leads: arr('[{lead_id or email, custom_fields:{...}}]', { type: 'object' }) }, ['leads'])],
  ['leads_verify', 'Check many leads\' emails in the background (Leadash-style: safe 95, catch_all 55, risky 40, invalid 5, dangerous/disposable/unknown 0). Give lead_ids, or all:true, or list_id / segment_id. Leads checked in the last 30 days are skipped unless reverify. Returns a job id: poll verification_job.', ['POST', '/leads/verify'], S({ lead_ids: arr('Lead ids.'), all: bool('Every lead.'), list_id: str('A list.'), segment_id: str('A saved audience.'), reverify: bool('Check again even if checked recently.') })],
  ['verify_email', 'Check ONE email address now (format, throwaway, domain, mail server mailbox test, catch-all). Returns verdict, score and detail; saved on the lead if it is one of yours.', ['POST', '/verify/email'], S({ email: str('The address.') }, ['email'])],
  ['verify_list', 'Check every lead in a list (background job).', ['POST', '/lists/{list_id}/verify'], S({ list_id: str('List id.'), reverify: bool('Check again even if checked recently.') }, ['list_id'])],
  ['verify_campaign', 'Check the emails of every lead in a campaign (background job).', ['POST', '/campaigns/{campaign_id}/verify'], S({ campaign_id: str('Campaign id.'), reverify: bool('Check again even if checked recently.') }, ['campaign_id'])],
  ['verification_job', 'Progress of an email check job: status, total, processed, counts per verdict. Calling it also moves the job forward.', ['GET', '/verifications/{job_id}'], S(Object.assign({ job_id: str('Job id.') }, WID), ['job_id']), true],
  ['verification_status', 'How emails are checked from this server (full mailbox test, Hunter.io, or domain only).', ['GET', '/verify/status'], S({}), true],
  ['audience_get', 'Who this Leads System targets (niche, place, offer, tone), its saved audiences (with lead counts), its own custom fields ({{field}} in emails) and how many leads have each email verdict.', ['GET', '/audience'], S(Object.assign({}, WID)), true],
  ['personalize_verified', 'Get the VERIFIED leads (safe by default) that still need a personal first line, with their research (niche, place, followers, website, notes) and the target audience. Write one short specific line for each, then save them all with leads_personalize as custom field first_line (used in emails as {{first_line}}).', ['GET', '/personalize/verified'], S({ verdicts: str('Comma list, default "safe".'), include_catch_all: bool('Also catch-all leads.'), segment_id: str('Only this saved audience.'), list_id: str('Only this list.'), field: str('Field to write (default first_line).'), overwrite: bool('Include leads that already have one.'), limit: int('How many (max 100, default 25).') }), true],
  ['lists_list', 'List the lead lists.', ['GET', '/lists'], S(Object.assign({}, WID)), true],
  ['list_create', 'Create a lead list.', ['POST', '/lists'], S({ name: str('List name.'), description: str('') }, ['name'])],
  ['list_add_leads', 'Add leads to a list.', ['POST', '/lists/{id}/leads'], S({ id: str('List id.'), lead_ids: arr('Lead ids.') }, ['id', 'lead_ids'])],
  // ---------- campaigns ----------
  ['campaigns_list', 'List campaigns with their numbers.', ['GET', '/campaigns'], S(Object.assign({}, WID)), true],
  ['campaign_get', 'Get one campaign (steps, settings, warnings, recent replies).', ['GET', '/campaigns/{id}'], S(Object.assign({ id: str('Campaign id.') }, WID), ['id']), true],
  ['campaign_create', 'Create a campaign (waits for the owner\'s approval). Steps: [{type:"email", subject, body}, {type:"wait", wait_days}, ...]. Templates use {{first_name|there}}, {{company}}, {{custom:opener}}...', ['POST', '/campaigns'], S({ name: str('Name.'), steps: arr('Steps.', { type: 'object' }), inbox_ids: arr('Inbox ids to send from.'), list_ids: arr('Lists.'), timezone: str('IANA zone, e.g. America/New_York.'), daily_cap: int('Emails per day.'), send_days: arr('mon..sun'), send_start_time: str('HH:MM'), send_end_time: str('HH:MM'), design: str('Email look: "" (use my default), "none" (ordinary email) or 1-15.') }, ['name'])],
  ['campaign_update', 'Change a draft or paused campaign.', ['PUT', '/campaigns/{id}'], S({ id: str('Campaign id.') }, ['id'])],
  ['campaign_enroll', 'Enroll leads into a campaign (waits for approval).', ['POST', '/campaigns/{id}/enroll'], S({ id: str('Campaign id.'), lead_ids: arr('Lead ids.'), list_id: str('Or a whole list.') }, ['id'])],
  ['campaign_start', 'Start a campaign (waits for approval).', ['POST', '/campaigns/{id}/start'], S({ id: str('Campaign id.'), acknowledge_warnings: bool('Start even with warnings.') }, ['id'])],
  ['campaign_pause', 'Pause a running campaign.', ['POST', '/campaigns/{id}/pause'], S({ id: str('Campaign id.') }, ['id'])],
  ['campaign_preview', 'See the emails of a campaign written out for one lead.', ['POST', '/campaigns/{id}/preview'], S({ id: str('Campaign id.'), lead_id: str('Lead id (optional).') }, ['id']), true],
  // ---------- inboxes, replies ----------
  ['inboxes_list', 'List the connected inboxes and how much each sent today.', ['GET', '/inboxes'], S(Object.assign({}, WID)), true],
  ['replies_list', 'List replies.', ['GET', '/replies'], S(Object.assign({ category: str('interested, not_interested, question, unsubscribe, auto_reply, other'), campaign: str('Campaign id.'), hide_auto: str('"1" hides auto-replies.') }, WID)), true],
  ['thread_get', 'Get a whole email thread with a lead.', ['GET', '/threads/{id}'], S(Object.assign({ id: str('Thread (enrollment) id.') }, WID), ['id']), true],
  ['reply_set_category', 'Set the category of a reply.', ['PUT', '/replies/{id}/category'], S({ id: str('Reply id.'), category: str('interested, not_interested, question, unsubscribe, auto_reply, other') }, ['id', 'category'])],
  ['dashboard', 'The numbers: leads, sends, opens, replies, campaigns, approvals waiting.', ['GET', '/dashboard'], S(Object.assign({}, WID)), true],
  ['approvals_list', 'What is waiting for the owner\'s approval.', ['GET', '/actions'], S({ status: str('pending_approval (default all).') }), true],
  ['email_designs', 'The 15 email designs (and "none" = ordinary email) and the current email look.', ['GET', '/designs'], S({}), true],
  // ---------- the team (admin's AI) ----------
  ['team_spaces', 'Admin only: every worker\'s own Leads System with its numbers and recent research.', ['GET', '/spaces'], S({}), true],
  ['team_study', 'Admin only: a study of what the team is researching (keywords, places, results, replies).', ['GET', '/study'], S({}), true]
];

function inject(app, o) {
  return new Promise((resolve) => {
    const req = new http.IncomingMessage(new net.Socket());
    req.method = o.method; req.url = o.url; req.headers = Object.assign({ host: o.host || 'localhost', 'content-type': 'application/json' }, o.headers || {});
    req.body = o.body || {}; req._body = true; req.push(null);
    const res = new http.ServerResponse(req);
    const chunks = []; let done = false;
    const finish = () => { if (done) return; done = true; const txt = Buffer.concat(chunks).toString('utf8'); let j = null; try { j = JSON.parse(txt); } catch (_) {} resolve({ status: res.statusCode, json: j, text: txt }); };
    res.write = (c, enc) => { if (c && typeof c !== 'function') chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(String(c), typeof enc === 'string' ? enc : 'utf8')); return true; };
    res.end = (c, enc) => { if (c && typeof c !== 'function') res.write(c, enc); finish(); return res; };
    res.writeHead = function (code) { if (code) res.statusCode = code; return res; };
    try { app.handle(req, res, (err) => { if (!done) { res.statusCode = err ? 500 : 404; finish(); } }); } catch (e) { res.statusCode = 500; finish(); }
  });
}

module.exports = function mountMcp(app, d) {
  const { wrap } = d;
  const B = '/api/fdl';
  const keyOf = (req) => String(req.params.key || req.headers['x-leads-key'] || (String(req.headers.authorization || '').match(/^Bearer\s+(\S+)/) || [])[1] || '').trim();
  const cors = (res) => { res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS, DELETE'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Leads-Key, Mcp-Session-Id, Mcp-Protocol-Version, Accept'); res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id'); res.setHeader('Cache-Control', 'no-store'); };
  const call = (req, key, method, path, args) => {
    const a = Object.assign({}, args || {}); const headers = { 'x-leads-key': key, 'x-forwarded-for': String(req.headers['x-forwarded-for'] || req.ip || ''), 'x-forwarded-host': String(req.headers['x-forwarded-host'] || req.headers.host || ''), 'x-forwarded-proto': String(req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http')), 'user-agent': 'fd-mcp' };
    if (a.worker_id) { headers['x-fdl-space'] = String(a.worker_id); delete a.worker_id; }
    let p = path.replace(/\{(\w+)\}/g, (m, k) => { const v = a[k]; delete a[k]; return encodeURIComponent(String(v == null ? '' : v)); });
    let body = {};
    if (method === 'GET' || method === 'DELETE') { const q = Object.keys(a).filter((k) => a[k] != null && a[k] !== '').map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(typeof a[k] === 'object' ? JSON.stringify(a[k]) : String(a[k]))).join('&'); if (q) p += '?' + q; }
    else body = a;
    return inject(app, { method, url: B + p, headers, body, host: headers['x-forwarded-host'] });
  };
  const tools = () => TOOLS.map(([name, description, , inputSchema, ro]) => ({ name, description, inputSchema, annotations: { readOnlyHint: !!ro, openWorldHint: name.startsWith('research') || name === 'find_email' || name === 'verify_linkedin' || name === 'web_search' } }));
  const INSTR = 'First Digitals Leads System. Typical flow: audience_get (who we target) -> research_start (keywords + location) -> research_continue until done -> research_add_to_leads -> leads_verify (then verification_job until done) -> personalize_verified -> leads_personalize (write subject_line / opener per lead) -> campaign_create -> campaign_enroll -> campaign_start. Creating, enrolling and starting wait for the owner\'s approval. Emails go out from the owner\'s own inboxes, with their own email look.';

  async function handle(req, res, msg, key, me) {
    const id = msg.id; const m = msg.method;
    const ok = (result) => ({ jsonrpc: '2.0', id, result });
    const err = (code, message, data) => ({ jsonrpc: '2.0', id, error: Object.assign({ code, message }, data ? { data } : {}) });
    if (m === 'initialize') {
      const want = msg.params && msg.params.protocolVersion;
      return ok({ protocolVersion: VERSIONS.includes(want) ? want : VERSIONS[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'first-digitals-leads', title: 'First Digitals Leads System', version: '1.0.0' }, instructions: INSTR + (me && me.owner_name ? ` This key works on ${me.owner_name}'s own Leads System.` : '') });
    }
    if (m === 'ping') return ok({});
    if (m === 'tools/list') return ok({ tools: tools() });
    if (m === 'resources/list') return ok({ resources: [] });
    if (m === 'resources/templates/list') return ok({ resourceTemplates: [] });
    if (m === 'prompts/list') return ok({ prompts: [] });
    if (m === 'logging/setLevel') return ok({});
    if (m === 'tools/call') {
      const name = msg.params && msg.params.name; const t = TOOLS.find((x) => x[0] === name);
      if (!t) return err(-32602, `Unknown tool: ${name}`);
      const r = await call(req, key, t[2][0], t[2][1], (msg.params && msg.params.arguments) || {});
      const out = r.json != null ? r.json : { text: r.text.slice(0, 2000) };
      const isError = r.status >= 400;
      const txt = JSON.stringify(isError ? { status: r.status, error: (out && out.error) || 'Failed', details: out } : out, null, 1);
      return ok({ content: [{ type: 'text', text: txt.length > 90000 ? txt.slice(0, 90000) + '\n…(cut; ask for fewer results)' : txt }], isError });
    }
    return err(-32601, `Method not found: ${m}`);
  }

  const post = wrap(async (req, res) => {
    cors(res);
    const key = keyOf(req);
    const body = req.body;
    if (!key) return res.status(401).json({ jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Add your Leads key: Authorization: Bearer fdl_... (or use the URL that ends with your key).' } });
    const who = await inject(app, { method: 'GET', url: B + '/me', headers: { 'x-leads-key': key, 'x-forwarded-for': String(req.headers['x-forwarded-for'] || req.ip || '') } });
    if (who.status !== 200 || !who.json || who.json.kind !== 'ai') return res.status(who.status === 429 ? 429 : 401).json({ jsonrpc: '2.0', id: null, error: { code: -32001, message: (who.json && who.json.error) || 'That Leads key is not valid.' } });
    const msgs = Array.isArray(body) ? body : [body];
    if (!msgs.length || msgs.some((x) => !x || typeof x !== 'object' || x.jsonrpc !== '2.0')) return res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid JSON-RPC request.' } });
    const answers = [];
    for (const msg of msgs) { if (msg.method && msg.id == null) continue; if (!msg.method) continue; answers.push(await handle(req, res, msg, key, who.json)); }
    if (!answers.length) return res.status(202).end();
    res.setHeader('Content-Type', 'application/json');
    res.status(200).send(JSON.stringify(Array.isArray(body) ? answers : answers[0]));
  });
  const other = (req, res) => { cors(res); if (req.method === 'OPTIONS') return res.status(204).end(); if (req.method === 'DELETE') return res.status(200).json({ ok: true }); res.setHeader('Allow', 'POST, OPTIONS'); res.status(405).json({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'This MCP server answers POST requests (Streamable HTTP, JSON). No event stream.' } }); };
  app.post([B + '/mcp', B + '/mcp/:key'], post);
  app.all([B + '/mcp', B + '/mcp/:key'], other);
  return { TOOLS, inject: (o) => inject(app, o) };
};
module.exports.TOOLS = TOOLS;
