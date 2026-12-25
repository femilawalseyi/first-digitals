/* /admin · Studio Assistant: chat with your studio in your own words (in house, no outside AI) */
(function () {
  'use strict';
  if (window.FDAssistant) return;
  var KEY = 'fdAssistant.v1';
  var state = load();
  var open = false, busy = false, built = false, catalog = null, rec = null, recOn = false, brief = null, briefAt = 0;
  var root, panel, body, input, micBtn, sendBtn, launcher, view = 'chat';

  function load() { try { var s = JSON.parse(localStorage.getItem(KEY) || '{}'); return { log: Array.isArray(s.log) ? s.log : [], ctx: s.ctx && typeof s.ctx === 'object' ? s.ctx : {} }; } catch (_) { return { log: [], ctx: {} }; } }
  function save() { try { state.log = state.log.slice(-60); localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) {} }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function initials(n) { var p = String(n || '').trim().split(/\s+/); return ((p[0] || '')[0] || '').toUpperCase() + ((p[1] || '')[0] || '').toUpperCase(); }
  function api(url, opt) {
    opt = opt || {};
    return fetch(url, { method: opt.method || 'GET', credentials: 'same-origin', headers: opt.body ? { 'Content-Type': 'application/json' } : {}, body: opt.body ? JSON.stringify(opt.body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.'); return j; }); });
  }

  var IC = {
    star: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M12 1.8c.5 4.9 1.9 8 4.1 9.2 1.3.7 3.3 1 6.1 1-2.8 0-4.8.3-6.1 1-2.2 1.2-3.6 4.3-4.1 9.2-.5-4.9-1.9-8-4.1-9.2-1.3-.7-3.3-1-6.1-1 2.8 0 4.8-.3 6.1-1C10.1 9.8 11.5 6.7 12 1.8z"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    send: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg>',
    mic: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    book: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7"/></svg>',
    fresh: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
    tick: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    bell: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg>'
  };

  function css() {
    var s = document.createElement('style');
    s.textContent = [
      '.fda-l{position:fixed;right:22px;bottom:calc(22px + env(safe-area-inset-bottom));z-index:2147482000;width:58px;height:58px;border-radius:50%;border:0;cursor:pointer;color:#fff;background:linear-gradient(135deg,#7e1410,#c81e1e 55%,#ff2d1e);box-shadow:0 14px 34px rgba(200,30,30,.45),inset 0 1px 0 rgba(255,255,255,.25);display:grid;place-items:center;transition:transform .18s ease,box-shadow .18s ease}',
      '.fda-l:hover{transform:translateY(-2px);box-shadow:0 18px 40px rgba(200,30,30,.55)}.fda-l:active{transform:scale(.94)}',
      '.fda-l svg{animation:fdaTw 3.2s ease-in-out infinite}@keyframes fdaTw{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.75;transform:scale(.86)}}',
      '.fda-l[hidden],.fda[hidden]{display:none!important}',
      'body.has-fda .toast{right:94px}',
      '.fda{position:fixed;right:22px;bottom:calc(94px + env(safe-area-inset-bottom));z-index:2147482001;width:410px;max-width:calc(100vw - 24px);height:min(660px,calc(100vh - 120px));display:flex;flex-direction:column;border-radius:22px;overflow:hidden;background:#0e0b0a;border:1px solid rgba(255,255,255,.09);box-shadow:0 30px 80px rgba(0,0,0,.7);font-family:Inter,system-ui,sans-serif;color:#efe9e6;-webkit-font-smoothing:antialiased;animation:fdaIn .22s cubic-bezier(.2,.9,.3,1.1)}',
      '@keyframes fdaIn{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:none}}',
      '.fda__h{display:flex;align-items:center;gap:11px;padding:14px 14px 12px 16px;border-bottom:1px solid rgba(255,255,255,.07);background:linear-gradient(180deg,rgba(200,30,30,.12),transparent)}',
      '.fda__av{width:36px;height:36px;border-radius:50%;flex:none;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,#7e1410,#c81e1e 55%,#ff2d1e)}.fda__av svg{width:18px;height:18px}',
      '.fda__t{flex:1;min-width:0}.fda__t b{display:block;font-size:15px;font-weight:800;color:#fff;letter-spacing:-.01em}.fda__t span{display:block;font-size:12px;color:#a99f9a;margin-top:1px}',
      '.fda__ib{width:34px;height:34px;border-radius:10px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.04);color:#d8cfcb;display:grid;place-items:center;cursor:pointer;flex:none}.fda__ib:hover{background:rgba(255,255,255,.09);color:#fff}.fda__ib:active{transform:scale(.93)}',
      '.fda__b{flex:1;overflow-y:auto;padding:16px 14px 8px;display:flex;flex-direction:column;gap:12px;overscroll-behavior:contain}',
      '.fda__b::-webkit-scrollbar{width:6px}.fda__b::-webkit-scrollbar-thumb{background:rgba(255,255,255,.12);border-radius:6px}',
      '.fda-m{max-width:88%;font-size:14px;line-height:1.5;white-space:pre-wrap;word-wrap:break-word}',
      '.fda-m--me{align-self:flex-end;background:linear-gradient(135deg,#a3191a,#d8241f);color:#fff;padding:9px 13px;border-radius:16px 16px 4px 16px}',
      '.fda-m--ai{align-self:flex-start;max-width:94%}',
      '.fda-m--ai .fda-tx{background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.06);padding:10px 13px;border-radius:16px 16px 16px 4px;color:#f1ebe8}',
      '.fda-cards{display:grid;gap:6px;margin-top:8px}',
      '.fda-card{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:9px 11px;border-radius:12px;border:1px solid rgba(255,255,255,.07);background:rgba(255,255,255,.03);color:#efe9e6;cursor:pointer;font:inherit;white-space:normal}',
      '.fda-card:hover{background:rgba(255,255,255,.07)}.fda-card:active{transform:scale(.985)}',
      '.fda-card--hot{border-color:rgba(255,80,60,.45);background:rgba(200,30,30,.10)}.fda-card--warm{border-color:rgba(232,176,75,.35)}',
      '.fda-card__av{width:32px;height:32px;border-radius:50%;flex:none;display:grid;place-items:center;font-size:12px;font-weight:800;background:#2a2220;color:#fff;overflow:hidden}.fda-card__av img{width:100%;height:100%;object-fit:cover}',
      '.fda-card__av--gold{box-shadow:0 0 0 2px #e8b04b}',
      '.fda-card__t{flex:1;min-width:0}.fda-card__t b{display:block;font-size:13.5px;color:#fff;font-weight:700}.fda-card__t span{display:block;font-size:12.5px;color:#b6aca7;line-height:1.4;margin-top:1px}',
      '.fda-card__go{color:#8f8580;flex:none}',
      '.fda-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}',
      '.fda-chip{display:inline-flex;align-items:center;gap:6px;padding:7px 11px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:transparent;color:#e7dfdb;font:600 12.5px Inter,system-ui,sans-serif;cursor:pointer}',
      '.fda-chip:hover{border-color:rgba(255,80,60,.6);color:#fff}.fda-chip:active{transform:scale(.96)}',
      '.fda-btns{display:flex;flex-wrap:wrap;gap:7px;margin-top:9px}',
      '.fda-btn{display:inline-flex;align-items:center;gap:7px;padding:9px 14px;border-radius:11px;border:0;cursor:pointer;font:700 13px Inter,system-ui,sans-serif;color:#fff;background:linear-gradient(135deg,#7e1410,#c81e1e 55%,#ff2d1e)}',
      '.fda-btn--ghost{background:rgba(255,255,255,.07);color:#efe9e6;border:1px solid rgba(255,255,255,.1)}.fda-btn:active{transform:scale(.96)}.fda-btn[disabled]{opacity:.55;cursor:default}',
      '.fda-cf{margin-top:8px;padding:11px;border-radius:14px;border:1px solid rgba(255,255,255,.1);background:#151110}',
      '.fda-cf__l{font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:#a99f9a;font-weight:700;margin-bottom:6px}',
      '.fda-cf textarea{width:100%;box-sizing:border-box;min-height:74px;resize:vertical;border-radius:10px;border:1px solid rgba(255,255,255,.1);background:#0c0908;color:#fff;font:14px/1.5 Inter,system-ui,sans-serif;padding:9px 10px;outline:none}',
      '.fda-cf textarea:focus{border-color:rgba(255,80,60,.55)}',
      '.fda-st{font-size:12.5px;color:#7CFFB2;margin-top:7px}.fda-st--bad{color:#ff8e84}',
      '.fda-miss{margin-top:5px;background:none;border:0;padding:2px 2px;color:#8b817c;font:600 11.5px Inter,system-ui,sans-serif;cursor:pointer;text-decoration:underline;text-underline-offset:3px}.fda-miss:hover{color:#e7dfdb}',
      '.fda-pick{margin-top:8px;display:grid;gap:5px;max-height:240px;overflow:auto;padding:8px;border-radius:12px;background:#151110;border:1px solid rgba(255,255,255,.08)}',
      '.fda-pick button{text-align:left;padding:8px 10px;border-radius:9px;border:0;background:rgba(255,255,255,.04);color:#efe9e6;font:600 13px Inter,system-ui,sans-serif;cursor:pointer}.fda-pick button:hover{background:rgba(200,30,30,.25)}',
      '.fda-typing{align-self:flex-start;display:flex;gap:5px;padding:12px 14px;border-radius:16px;background:rgba(255,255,255,.055)}',
      '.fda-typing i{width:6px;height:6px;border-radius:50%;background:#b6aca7;animation:fdaDot 1s infinite ease-in-out}.fda-typing i:nth-child(2){animation-delay:.15s}.fda-typing i:nth-child(3){animation-delay:.3s}',
      '@keyframes fdaDot{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}',
      '.fda__f{display:flex;align-items:flex-end;gap:8px;padding:10px 12px calc(12px + env(safe-area-inset-bottom));border-top:1px solid rgba(255,255,255,.07);background:#0b0908}',
      '.fda__f textarea{flex:1;min-height:42px;max-height:130px;resize:none;border-radius:13px;border:1px solid rgba(255,255,255,.1);background:#151110;color:#fff;font:14.5px/1.45 Inter,system-ui,sans-serif;padding:10px 12px;outline:none;box-sizing:border-box}',
      '.fda__f textarea:focus{border-color:rgba(255,80,60,.55)}.fda__f textarea::placeholder{color:#7d736e}',
      '.fda__sb{width:42px;height:42px;border-radius:12px;border:0;flex:none;display:grid;place-items:center;cursor:pointer;color:#fff;background:linear-gradient(135deg,#7e1410,#c81e1e 55%,#ff2d1e)}.fda__sb:active{transform:scale(.93)}',
      '.fda__mb{width:42px;height:42px;border-radius:12px;flex:none;display:grid;place-items:center;cursor:pointer;color:#e7dfdb;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1)}.fda__mb.is-on{color:#fff;background:#c81e1e;border-color:#ff2d1e;animation:fdaPulse 1.2s infinite}',
      '@keyframes fdaPulse{0%{box-shadow:0 0 0 0 rgba(255,45,30,.55)}100%{box-shadow:0 0 0 12px rgba(255,45,30,0)}}',
      '.fda-learn{display:grid;gap:8px}.fda-learn__row{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07)}',
      '.fda-learn__row div{flex:1;min-width:0;font-size:13.5px}.fda-learn__row b{display:block;color:#fff}.fda-learn__row span{color:#a99f9a;font-size:12.5px}',
      '.fda-note{font-size:13px;color:#a99f9a;line-height:1.55}',
      '.fda-l__n{position:absolute;top:-3px;right:-3px;min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#fff;color:#b3161a;font:800 11.5px/20px Inter,system-ui,sans-serif;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.35)}.fda-l__n[hidden]{display:none}',
      '.fda-rems{display:grid;gap:6px;margin-top:8px}',
      '.fda-rem{display:flex;align-items:center;gap:10px;padding:9px 10px 9px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.07);background:rgba(255,255,255,.03)}',
      '.fda-rem--due{border-color:rgba(255,80,60,.45);background:rgba(200,30,30,.10)}',
      '.fda-rem__i{color:#c9bfbb;flex:none;display:grid;place-items:center}.fda-rem--due .fda-rem__i{color:#ff8e84}',
      '.fda-rem__t{flex:1;min-width:0}.fda-rem__t b{display:block;font-size:13.5px;color:#fff;font-weight:700;line-height:1.35}.fda-rem__t span{display:block;font-size:12px;color:#b6aca7;margin-top:1px}',
      '.fda-rem--done{opacity:.5}.fda-rem--done b{text-decoration:line-through}',
      '.fda-rem__x{width:34px;height:34px;border-radius:10px;flex:none;display:grid;place-items:center;cursor:pointer;color:#e7dfdb;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1)}.fda-rem__x:hover{color:#fff;background:#1f7a4c;border-color:#2fae6e}.fda-rem__x[disabled]{cursor:default}',
      '@media (max-width:640px){.fda{inset:0;right:0;bottom:0;width:100%;max-width:none;height:100%;height:100dvh;border-radius:0;border:0}.fda__h{padding-top:calc(12px + env(safe-area-inset-top))}.fda-l{right:16px;bottom:calc(16px + env(safe-area-inset-bottom));width:54px;height:54px}body.has-fda .toast{right:84px}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function build() {
    if (built) return; built = true;
    css();
    launcher = document.createElement('button');
    launcher.type = 'button'; launcher.className = 'fda-l'; launcher.title = 'Assistant'; launcher.setAttribute('aria-label', 'Open the assistant');
    launcher.innerHTML = IC.star + '<span class="fda-l__n" hidden></span>';
    launcher.style.position = 'fixed';
    launcher.addEventListener('click', function () { toggle(); });
    panel = document.createElement('section');
    panel.className = 'fda'; panel.hidden = true; panel.setAttribute('aria-label', 'Studio assistant');
    panel.innerHTML = '<header class="fda__h"><span class="fda__av">' + IC.star + '</span><span class="fda__t"><b>Assistant</b><span>Ask in your own words</span></span>' +
      '<button class="fda__ib" type="button" data-x="learned" title="What I learned">' + IC.book + '</button>' +
      '<button class="fda__ib" type="button" data-x="new" title="New chat">' + IC.fresh + '</button>' +
      '<button class="fda__ib" type="button" data-x="close" title="Close">' + IC.close + '</button></header>' +
      '<div class="fda__b" id="fdaBody" aria-live="polite"></div>' +
      '<form class="fda__f" autocomplete="off"><textarea id="fdaIn" rows="1" placeholder="Ask me anything…" aria-label="Message the assistant"></textarea>' +
      '<button class="fda__mb" type="button" data-x="mic" title="Speak" hidden>' + IC.mic + '</button>' +
      '<button class="fda__sb" type="submit" title="Send">' + IC.send + '</button></form>';
    document.body.appendChild(launcher); document.body.appendChild(panel);
    document.body.classList.add('has-fda');
    body = panel.querySelector('#fdaBody'); input = panel.querySelector('#fdaIn'); micBtn = panel.querySelector('[data-x="mic"]'); sendBtn = panel.querySelector('.fda__sb');
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) micBtn.hidden = false;
    panel.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); ask(input.value); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input.value); } });
    input.addEventListener('input', grow);
    panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') toggle(false); });
    panel.addEventListener('click', onClick);
    // keep my edits: "make it warmer" works on what is in the box now
    panel.addEventListener('input', function (e) {
      var ta = e.target; if (!ta.closest || !ta.closest('.fda-cf')) return;
      if (state.ctx && state.ctx.pending && state.ctx.pending.type === 'send') { state.ctx.pending.text = ta.value; save(); }
    });
  }
  function grow() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 130) + 'px'; }

  function toggle(force) {
    open = typeof force === 'boolean' ? force : !open;
    panel.hidden = !open;
    launcher.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { view = 'chat'; loadBrief(true); render(); setTimeout(function () { if (window.matchMedia('(min-width: 641px)').matches) input.focus(); }, 60); }
    else stopMic();
  }

  // ---------- drawing ----------
  function cardHtml(c) {
    return '<button class="fda-card' + (c.tone ? ' fda-card--' + c.tone : '') + '" type="button" data-open="' + esc(c.clientId) + '">' +
      '<span class="fda-card__av' + (c.golden ? ' fda-card__av--gold' : '') + '">' + (c.avatar ? '<img src="' + esc(c.avatar) + '" alt="" />' : esc(initials(c.title))) + '</span>' +
      '<span class="fda-card__t"><b>' + esc(c.title) + '</b>' + (c.sub ? '<span>' + esc(c.sub) + '</span>' : '') + '</span><span class="fda-card__go">' + IC.arrow + '</span></button>';
  }
  function aiHtml(e, i, last) {
    var r = e.reply || {}; var h = '<div class="fda-m fda-m--ai" data-i="' + i + '"><div class="fda-tx">' + esc(r.text || '') + '</div>';
    if (r.cards && r.cards.length) h += '<div class="fda-cards">' + r.cards.map(cardHtml).join('') + '</div>';
    if (r.reminders && r.reminders.length) h += '<div class="fda-rems">' + r.reminders.map(function (m, k) {
      var gone = e.doneRems && e.doneRems[m.id];
      return '<div class="fda-rem' + (m.due && !gone ? ' fda-rem--due' : '') + (gone ? ' fda-rem--done' : '') + '"><span class="fda-rem__i">' + IC.bell + '</span><span class="fda-rem__t"><b>' + esc(m.text) + '</b><span>' + (gone ? 'Done' : (m.due ? 'Due ' : '') + esc(m.when)) + '</span></span>' +
        (m.clientId && !gone ? '<button class="fda-rem__x" type="button" data-open="' + esc(m.clientId) + '" title="Open the client">' + IC.arrow + '</button>' : '') +
        '<button class="fda-rem__x" type="button" data-rem="' + i + ':' + k + '" title="Mark done"' + (gone ? ' disabled' : '') + '>' + IC.tick + '</button></div>';
    }).join('') + '</div>';
    if (r.teamCards && r.teamCards.length) {
      var ts = e.teamSent || {};
      h += r.teamCards.map(function (c, k) {
        var lab = 'Message to ' + (c.to === 'team' ? 'the team chat' : c.name) + (c.to === 'team' ? '' : ' (team)');
        if (ts[k]) return '<div class="fda-cf"><div class="fda-cf__l">' + esc(lab) + '</div><div style="font-size:14px;line-height:1.5;white-space:pre-wrap">' + esc(ts[k].text || c.text) + '</div><div class="fda-st' + (ts[k].bad ? ' fda-st--bad' : '') + '">' + esc(ts[k].status) + '</div></div>';
        return '<div class="fda-cf"><div class="fda-cf__l">' + esc(lab) + '</div><textarea data-tcf>' + esc(c.text) + '</textarea><div class="fda-btns"><button class="fda-btn" type="button" data-tsend="' + i + ':' + k + '">Send' + (r.teamCards.length > 1 ? ' to ' + esc(c.to === 'team' ? 'team' : String(c.name).split(' ')[0]) : '') + IC.arrow + '</button>' + (k === r.teamCards.length - 1 ? '<button class="fda-btn fda-btn--ghost" type="button" data-tcancel="' + i + '">Cancel</button>' : '') + '</div></div>';
      }).join('');
    }
    if (r.confirm) {
      if (e.status || e.closed) h += '<div class="fda-cf"><div class="fda-cf__l">Message to ' + esc(r.confirm.name) + '</div><div style="font-size:14px;line-height:1.5;white-space:pre-wrap">' + esc(e.sentText || r.confirm.text) + '</div>' + (e.status ? '<div class="fda-st' + (e.bad ? ' fda-st--bad' : '') + '">' + esc(e.status) + '</div>' : '') + '</div>';
      else h += '<div class="fda-cf"><div class="fda-cf__l">Message to ' + esc(r.confirm.name) + '</div><textarea data-cf>' + esc(r.confirm.text) + '</textarea><div class="fda-btns"><button class="fda-btn" type="button" data-send="' + i + '">Send' + IC.arrow + '</button><button class="fda-btn fda-btn--ghost" type="button" data-cancel="' + i + '">Cancel</button></div></div>';
    }
    if (r.buttons && r.buttons.length && !e.status) h += '<div class="fda-btns">' + r.buttons.map(function (b, k) { return '<button class="fda-btn' + (b.ghost ? ' fda-btn--ghost' : '') + '" type="button" data-act="' + i + ':' + k + '">' + esc(b.label) + '</button>'; }).join('') + '</div>';
    if (e.status && !r.confirm) h += '<div class="fda-st' + (e.bad ? ' fda-st--bad' : '') + '">' + esc(e.status) + '</div>';
    if (r.teachOptions && !e.taught) {
      h += '<div class="fda-pick">' + r.teachOptions.map(function (o) { return '<button type="button" data-teach="' + i + '" data-intent="' + esc(o.intent) + '">' + esc(o.label) + '</button>'; }).join('') +
        '<button type="button" data-more="' + i + '">Something else</button></div>';
    }
    if (e.picking) h += pickerHtml(i);
    if (last && r.chips && r.chips.length) h += '<div class="fda-chips">' + r.chips.map(function (c) { return '<button class="fda-chip" type="button" data-chip="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div>';
    if (!r.teachOptions && !e.picking && e.q && !/^(greet|thanks|bye|okay|teach|cancel|choose)$/.test(r.intent || '') && !e.taught) h += '<button class="fda-miss" type="button" data-miss="' + i + '">Not what I meant</button>';
    return h + '</div>';
  }
  function pickerHtml(i) {
    if (!catalog) return '<div class="fda-pick"><div class="fda-note">Loading…</div></div>';
    return '<div class="fda-pick"><div class="fda-note" style="padding:2px 4px 6px">What did you want? I will remember it next time.</div>' + catalog.map(function (o) { return '<button type="button" data-teach="' + i + '" data-intent="' + esc(o.intent) + '">' + esc(o.label) + '</button>'; }).join('') + '</div>';
  }
  function welcome() {
    return '<div class="fda-m fda-m--ai"><div class="fda-tx">' + esc(greetLine()) + ' Ask me about your clients, chats, contracts, growth or website in your own words. I can also set reminders, search every chat, and mark roadmap pieces done. Typos, short forms and pidgin are fine.</div>' +
      '<div class="fda-chips">' + ((brief && brief.chips && brief.chips.length) ? brief.chips : ['What needs my attention?', 'Who is waiting for my reply?', 'Who is growing?', 'How can we improve?', 'What are similar businesses doing?', 'What can you do?']).map(function (c) { return '<button class="fda-chip" type="button" data-chip="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div></div>';
  }
  function greetLine() {
    var h = new Date().getHours(); var g = h < 12 ? 'Good morning!' : h < 17 ? 'Good afternoon!' : 'Good evening!';
    if (!brief) return g;
    var bits = [];
    if (brief.due) bits.push(brief.due === 1 ? '1 reminder is due' : brief.due + ' reminders are due');
    if (brief.calls) bits.push(brief.calls === 1 ? 'a client is waiting on a call' : brief.calls + ' clients are waiting on calls');
    if (brief.waiting) bits.push(brief.waiting === 1 ? '1 client is waiting for your reply' : brief.waiting + ' clients are waiting for your reply');
    return g + ' ' + (bits.length ? bits.join(', ').replace(/^./, function (c) { return c.toUpperCase(); }) + '.' : 'Nothing urgent right now.');
  }
  function loadBrief(force) {
    if (!force && Date.now() - briefAt < 45000) return;
    briefAt = Date.now();
    api('/api/portal-admin/assistant/brief').then(function (d) {
      brief = d;
      var n = launcher && launcher.querySelector('.fda-l__n');
      if (n) { n.hidden = !d.count; n.textContent = d.count > 9 ? '9+' : String(d.count || ''); }
      if (launcher) launcher.setAttribute('aria-label', 'Open the assistant' + (d.count ? ' (' + d.count + ' need you)' : ''));
      if (open && view === 'chat' && !state.log.length) render();
    }).catch(function () {});
  }
  function render() {
    if (!body) return;
    if (view === 'learned') return renderLearned();
    var h = state.log.length ? '' : welcome();
    var lastAi = -1; state.log.forEach(function (e, i) { if (e.who === 'ai') lastAi = i; });
    state.log.forEach(function (e, i) {
      if (e.who === 'me') h += '<div class="fda-m fda-m--me">' + esc(e.text) + '</div>';
      else h += aiHtml(e, i, i === lastAi);
    });
    if (busy) h += '<div class="fda-typing"><i></i><i></i><i></i></div>';
    body.innerHTML = h;
    body.scrollTop = body.scrollHeight;
  }
  function renderLearned() {
    body.innerHTML = '<div class="fda-typing"><i></i><i></i><i></i></div>';
    api('/api/portal-admin/assistant/learned').then(function (d) {
      catalog = d.catalog;
      var h = '<div class="fda-learn"><div class="fda-note">Phrases you taught me. I treat them exactly like the meaning on the right. To teach a new one, tap "Not what I meant" under any answer, or type: When I say gist me, I mean what needs my attention.</div>';
      if (!d.learned.length) h += '<div class="fda-note" style="color:#efe9e6">Nothing yet.</div>';
      d.learned.forEach(function (L) { h += '<div class="fda-learn__row"><div><b>"' + esc(L.phrase) + '"</b><span>means: ' + esc(L.label.toLowerCase()) + '</span></div><button class="fda__ib" type="button" data-forget="' + esc(L.id) + '" title="Forget">' + IC.close + '</button></div>'; });
      h += '<div class="fda-btns"><button class="fda-btn fda-btn--ghost" type="button" data-x="back">Back to chat</button></div></div>';
      body.innerHTML = h;
    }).catch(function (e) { body.innerHTML = '<div class="fda-note">' + esc(e.message) + '</div>'; });
  }

  // ---------- talking ----------
  function ask(text) {
    text = String(text || '').trim();
    if (!text || busy) return;
    stopMic();
    input.value = ''; grow();
    state.log.push({ who: 'me', text: text });
    busy = true; view = 'chat'; render();
    api('/api/portal-admin/assistant', { method: 'POST', body: { text: text, ctx: state.ctx } }).then(function (d) {
      busy = false; state.ctx = d.ctx || {};
      // only the newest message draft stays editable
      state.log.forEach(function (o) { if (o.who === 'ai' && o.reply && o.reply.confirm && !o.status) o.closed = true; });
      var e = { who: 'ai', reply: d.reply || {}, q: text };
      state.log.push(e); save(); render();
      if (e.reply.do) run(e.reply.do, state.log.length - 1);
      if (/^reminder/.test(e.reply.intent || '')) loadBrief(true);
    }).catch(function (err) {
      busy = false; state.log.push({ who: 'ai', reply: { text: err.message || 'I could not reach the server. Check your connection and try again.' } }); save(); render();
    });
  }
  function setStatus(i, text, bad, extra) { var e = state.log[i]; if (!e) return; e.status = text; e.bad = !!bad; if (extra) for (var k in extra) e[k] = extra[k]; save(); render(); }
  function openClient(id) {
    if (window.FDPortalAdmin && FDPortalAdmin.open) { FDPortalAdmin.open(id); if (window.matchMedia('(max-width: 640px)').matches) toggle(false); return true; }
    return false;
  }
  function waitFor(sel, ms) {
    return new Promise(function (res) { var t0 = Date.now(); (function look() { var el = document.querySelector(sel); if (el && el.offsetParent !== null) return res(el); if (Date.now() - t0 > ms) return res(null); setTimeout(look, 150); })(); });
  }
  function run(act, i) {
    if (!act) return;
    if (act.type === 'send') {
      return api('/api/portal-admin/clients/' + encodeURIComponent(act.clientId) + '/messages', { method: 'POST', body: { text: act.text } }).then(function (r) {
        var who = (state.log[i] && state.log[i].reply && state.log[i].reply.text || '').replace(/^Sending to |…$/g, '');
        setStatus(i, 'Sent. ' + (r.emailed ? 'They also got it by email.' : 'They see it in their space.'), false, { sentText: act.text });
        if (state.ctx) delete state.ctx.pending; save(); void who;
      }).catch(function (e) { setStatus(i, e.message, true); });
    }
    if (act.type === 'open') { if (!openClient(act.clientId)) setStatus(i, 'Open the Client portal tab first.', true); return; }
    if (act.type === 'tab') {
      if (act.major && window.FDShell && FDShell.go) { try { FDShell.go(act.major, act.tab); } catch (_) {} }
      else { var t = document.querySelector('.dtab[data-tab="' + act.tab + '"]'); if (t) t.click(); }
      if (window.matchMedia('(max-width: 640px)').matches) toggle(false);
      return;
    }
    if (act.type === 'item') {
      return api('/api/portal-admin/clients/' + encodeURIComponent(act.clientId) + '/items/' + encodeURIComponent(act.itemId) + '/status', { method: 'POST', body: { status: act.status, notify: !!act.notify } }).then(function (r) {
        var n = String(act.name || 'the client').split(/\s+/)[0];
        var word = { delivered: 'delivered', working: 'in progress', approved: 'approved', planned: 'planned' }[act.status] || act.status;
        var msg = !r.changed ? 'It was already ' + word + '.' : 'Done. "' + (r.title || act.title) + '" is now ' + word + '.' + (act.notify ? (r.emailed || r.pushed ? ' ' + n + ' was told' + (r.emailed ? ' by email' : '') + (r.pushed ? (r.emailed ? ' and' : '') + ' on their phone' : '') + '.' : ' ' + n + ' sees it in their roadmap.') : '');
        setStatus(i, msg);
        if (window.FDPortalAdmin && FDPortalAdmin.itemChanged) { try { FDPortalAdmin.itemChanged(r, act.itemId, act.status); } catch (_) {} }
      }).catch(function (e) { setStatus(i, e.message, true); });
    }
    if (act.type === 'call') {
      if (!openClient(act.clientId)) return setStatus(i, 'Open the Client portal tab first.', true);
      toggle(false);
      return waitFor('[data-act="go-live"]', 6000).then(function (b) { if (b) b.click(); });
    }
    if (act.type === 'access') {
      return api('/api/portal-admin/clients/' + encodeURIComponent(act.clientId) + '/access', { method: 'POST', body: { action: 'email-link' } })
        .then(function () { setStatus(i, 'Emailed. The link logs them straight in.'); })
        .catch(function (e) { setStatus(i, e.message, true); });
    }
    function refreshLists() { if (window.FDPortalAdmin && FDPortalAdmin.reload) { try { FDPortalAdmin.reload(); } catch (_) {} } loadBrief(true); }
    var fnm = function (n) { return String(n || 'them').split(/\s+/)[0]; };
    if (act.type === 'accept') {
      var b0 = act.body || {};
      return api('/api/portal-admin/requests/' + encodeURIComponent(act.requestId) + '/accept', { method: 'POST', body: { title: b0.title, startDate: b0.startDate, days: b0.days, weeks: b0.weeks, golden: false, items: b0.items || [], emailLink: b0.emailLink !== false } }).then(function (r) {
        var e = state.log[i]; var cid = r.createdId || act.clientId;
        if (e && cid) e.reply.cards = [{ clientId: cid, title: act.name || 'Client', sub: 'Open their new roadmap' }];
        setStatus(i, 'Accepted. ' + fnm(act.name) + '\'s roadmap is live' + (r.emailed ? ' and they got an email with a login link.' : '. Email is not set up, so send them their login from their space.'));
        refreshLists();
      }).catch(function (err) { setStatus(i, err.message, true); });
    }
    if (act.type === 'decline') {
      return api('/api/portal-admin/requests/' + encodeURIComponent(act.requestId) + '/decline', { method: 'POST' })
        .then(function () { setStatus(i, 'Declined. It moved to earlier requests. No email was sent.'); refreshLists(); })
        .catch(function (err) { setStatus(i, err.message, true); });
    }
    if (act.type === 'invite') {
      return api('/api/portal-admin/request-invite', { method: 'POST', body: { inquiryId: act.inquiryId } })
        .then(function () { setStatus(i, 'Sent. ' + fnm(act.name) + ' got the request form by email.'); refreshLists(); })
        .catch(function (err) { setStatus(i, err.message, true); });
    }
    if (act.type === 'mailsync') {
      return api('/api/portal-admin/mail-sync', { method: 'POST' }).then(function (r) {
        var st = r.status || {};
        if (r.skipped === 'off' || st.on === false) return setStatus(i, 'Copying email replies is switched off.', true);
        if (st.ok === false && st.error) return setStatus(i, st.error, true);
        var n = r.imported || 0;
        setStatus(i, n ? 'Done. ' + n + ' new email' + (n === 1 ? '' : 's') + ' copied into the chats.' : 'Done. No new email replies.');
        if (n) refreshLists();
      }).catch(function (err) { setStatus(i, err.message, true); });
    }
    if (act.type === 'items') {
      var list = act.items || []; var okN = 0, fail = '';
      var step = function (k) {
        if (k >= list.length) {
          var word = { delivered: 'delivered', working: 'in progress', approved: 'approved', planned: 'planned' }[act.status] || act.status;
          var finish = function (toldTxt) {
            setStatus(i, fail && !okN ? fail : 'Done. ' + okN + ' piece' + (okN === 1 ? ' is' : 's are') + ' now ' + word + '.' + toldTxt + (fail ? ' Some could not be changed: ' + fail : ''), !!fail && !okN);
            if (window.FDPortalAdmin && FDPortalAdmin.reload) { try { FDPortalAdmin.reload(); } catch (_) {} }
          };
          if (!act.notify || !okN) return finish('');
          // one message for the whole batch instead of one per piece
          var names = list.map(function (x) { return x.title; });
          var txt = 'Hi ' + fnm(act.name) + ', ' + (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] + ' are' : names[0] + ' is') + ' ready for you to review in your roadmap.';
          return api('/api/portal-admin/clients/' + encodeURIComponent(act.clientId) + '/messages', { method: 'POST', body: { text: txt } })
            .then(function (r) { finish(' ' + fnm(act.name) + ' was told' + (r.emailed ? ' by email too.' : ' in their Messages.')); })
            .catch(function () { finish(' I could not message ' + fnm(act.name) + ', so tell them yourself.'); });
        }
        var it = list[k];
        return api('/api/portal-admin/clients/' + encodeURIComponent(it.clientId || act.clientId) + '/items/' + encodeURIComponent(it.itemId) + '/status', { method: 'POST', body: { status: act.status, notify: false } })
          .then(function () { okN++; return step(k + 1); })
          .catch(function (err) { fail = err.message; return step(k + 1); });
      };
      return step(0);
    }
    if (act.type === 'contract') {
      return api('/api/portal-admin/contracts/' + encodeURIComponent(act.contractId) + '/ai', { method: 'POST', body: { command: act.command } }).then(function (r) {
        var ok = (r.applied || []).join(' '); var bad = (r.failed || []).join(' ');
        var e = state.log[i]; if (e) { e.reply.text = ok ? 'Done. ' + ok + '.' : 'I could not change that.'; e.reply.cards = [{ clientId: act.clientId, title: act.clientName || 'Client', sub: 'Open the contract and check it before you sign and send' }]; }
        setStatus(i, bad || 'Saved to the draft. You can undo it in the contract.', !!bad && !ok);
      }).catch(function (err) { setStatus(i, err.message, true); });
    }
  }
  function onClick(e) {
    var b = e.target.closest('button'); if (!b || !panel.contains(b)) return;
    var x = b.getAttribute('data-x');
    if (x === 'close') return toggle(false);
    if (x === 'new') { state = { log: [], ctx: {} }; save(); view = 'chat'; return render(); }
    if (x === 'learned') { view = view === 'learned' ? 'chat' : 'learned'; return render(); }
    if (x === 'back') { view = 'chat'; return render(); }
    if (x === 'mic') return toggleMic();
    if (b.hasAttribute('data-chip')) return ask(b.getAttribute('data-chip'));
    if (b.hasAttribute('data-open')) { if (!openClient(b.getAttribute('data-open'))) alert('Open the Client portal tab first.'); return; }
    if (b.hasAttribute('data-rem')) {
      var rp = b.getAttribute('data-rem').split(':'); var er = state.log[+rp[0]]; var rm = er && er.reply && er.reply.reminders && er.reply.reminders[+rp[1]]; if (!rm) return;
      b.disabled = true;
      return api('/api/portal-admin/assistant/reminders/' + encodeURIComponent(rm.id), { method: 'DELETE' }).then(function () {
        er.doneRems = er.doneRems || {}; er.doneRems[rm.id] = 1;
        state.log.forEach(function (o) { if (o.reply && o.reply.reminders && o.reply.reminders.some(function (x) { return x.id === rm.id; })) { o.doneRems = o.doneRems || {}; o.doneRems[rm.id] = 1; } });
        save(); render(); loadBrief(true);
      }).catch(function (err) { b.disabled = false; alert(err.message); });
    }
    if (b.hasAttribute('data-forget')) { b.disabled = true; return api('/api/portal-admin/assistant/learned/' + encodeURIComponent(b.getAttribute('data-forget')), { method: 'DELETE' }).then(render); }
    var i;
    if (b.hasAttribute('data-send')) {
      i = +b.getAttribute('data-send'); var en = state.log[i]; if (!en) return;
      var ta = b.closest('.fda-cf').querySelector('textarea'); var text = (ta.value || '').trim(); if (!text) return ta.focus();
      b.disabled = true; b.textContent = 'Sending…';
      return run({ type: 'send', clientId: en.reply.confirm.clientId, text: text }, i);
    }
    if (b.hasAttribute('data-tsend')) {
      var tp = b.getAttribute('data-tsend').split(':'); var te = state.log[+tp[0]]; var tc = te && te.reply.teamCards[+tp[1]]; if (!tc) return;
      var tta = b.closest('.fda-cf').querySelector('textarea'); var ttx = (tta.value || '').trim(); if (!ttx) return tta.focus();
      b.disabled = true; b.textContent = 'Sending…';
      var url = tc.to === 'team' ? '/api/team-admin/thread/team' : '/api/team-admin/dm/' + encodeURIComponent(tc.to);
      return api(url, { method: 'POST', body: { text: ttx } }).then(function (rr) {
        te.teamSent = te.teamSent || {}; te.teamSent[+tp[1]] = { text: ttx, status: rr && rr.auto ? 'Sent. ' + String(rr.auto.text).replace(/^🤖\s*Auto-reply:\s*/, '') : 'Sent. They see it in their team app.' }; save(); render();
      }).catch(function (err) { te.teamSent = te.teamSent || {}; te.teamSent[+tp[1]] = { text: ttx, status: err.message, bad: true }; render(); });
    }
    if (b.hasAttribute('data-tcancel')) { var tce = state.log[+b.getAttribute('data-tcancel')]; if (!tce) return; tce.teamSent = tce.teamSent || {}; tce.reply.teamCards.forEach(function (x, k) { if (!tce.teamSent[k]) tce.teamSent[k] = { status: 'Cancelled. Nothing was sent.', bad: true }; }); save(); render(); return; }
    if (b.hasAttribute('data-cancel')) { i = +b.getAttribute('data-cancel'); if (state.ctx) delete state.ctx.pending; setStatus(i, 'Cancelled. Nothing was sent.', true); return; }
    if (b.hasAttribute('data-act')) {
      var p = b.getAttribute('data-act').split(':'); var en2 = state.log[+p[0]]; if (!en2) return;
      var a = en2.reply.buttons[+p[1]].act; b.disabled = true; return run(a, +p[0]);
    }
    if (b.hasAttribute('data-miss') || b.hasAttribute('data-more')) {
      i = +(b.getAttribute('data-miss') || b.getAttribute('data-more')); var em = state.log[i]; if (!em) return;
      em.picking = true; if (em.reply) em.reply.teachOptions = null; render();
      if (!catalog) api('/api/portal-admin/assistant/learned').then(function (d) { catalog = d.catalog; render(); }).catch(function () {});
      return;
    }
    if (b.hasAttribute('data-teach')) {
      i = +b.getAttribute('data-teach'); var et = state.log[i]; if (!et) return;
      var phrase = et.q || (et.reply && et.reply.teachPhrase) || ''; var intent = b.getAttribute('data-intent');
      et.taught = true; et.picking = false; busy = true; render();
      return api('/api/portal-admin/assistant/teach', { method: 'POST', body: { phrase: phrase, intent: intent, ctx: state.ctx } }).then(function (d) {
        busy = false; state.ctx = d.ctx || state.ctx; var ne = { who: 'ai', reply: d.reply || {}, q: phrase }; state.log.push(ne); save(); render();
        if (ne.reply.do) run(ne.reply.do, state.log.length - 1);
      }).catch(function (err) { busy = false; et.taught = false; state.log.push({ who: 'ai', reply: { text: err.message } }); save(); render(); });
    }
  }

  // ---------- voice ----------
  function toggleMic() { if (recOn) return stopMic(); startMic(); }
  function startMic() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return;
    try {
      rec = new SR(); rec.lang = 'en-NG'; rec.interimResults = true; rec.continuous = false;
      var base = input.value ? input.value.trim() + ' ' : '';
      rec.onresult = function (ev) { var t = ''; for (var k = 0; k < ev.results.length; k++) t += ev.results[k][0].transcript; input.value = base + t; grow(); };
      rec.onerror = function (ev) { if (ev.error === 'language-not-supported') { try { rec.lang = 'en-US'; rec.start(); return; } catch (_) {} } stopMic(); };
      rec.onend = function () { var had = recOn; stopMic(); if (had && input.value.trim()) ask(input.value); };
      rec.start(); recOn = true; micBtn.classList.add('is-on'); micBtn.title = 'Stop';
    } catch (_) { stopMic(); }
  }
  function stopMic() { var r = rec; recOn = false; rec = null; if (micBtn) { micBtn.classList.remove('is-on'); micBtn.title = 'Speak'; } if (r) { try { r.onend = null; r.stop(); } catch (_) {} } }

  // ---------- start once the admin is logged in ----------
  function watch() {
    var dash = document.getElementById('dash');
    var on = dash && !dash.hidden;
    if (on && !built) build();
    if (built) { launcher.hidden = !on; if (!on && open) toggle(false); }
    if (on && built) {
      lift();
      loadBrief(false);
      if (/^#assistant\b/.test(location.hash)) { try { history.replaceState(null, '', location.pathname + location.search); } catch (_) {} if (!open) toggle(true); }
    }
  }
  // on phones, keep the round button clear of the chat box and the Save bars at the bottom
  var LIFT_SEL = 'form[data-form="reply"], .pa-savebar, .gv-form, .fd-sticky-bottom';
  function lift() {
    if (!launcher || launcher.hidden) return;
    launcher.style.removeProperty('bottom');
    if (!window.matchMedia('(max-width: 640px)').matches) return;
    var L = launcher.getBoundingClientRect(); if (!L.width) return;
    var top = Infinity;
    document.querySelectorAll(LIFT_SEL).forEach(function (el) {
      if (!el.offsetParent) return; var r = el.getBoundingClientRect();
      var overlap = r.left < L.right && r.right > L.left && r.top < L.bottom + 6 && r.bottom > L.top - 6;
      if (overlap && r.top < top) top = r.top;
    });
    if (top !== Infinity) launcher.style.setProperty('bottom', Math.max(16, Math.round(window.innerHeight - top + 10)) + 'px', 'important');
  }
  window.addEventListener('scroll', function () { if (built) lift(); }, { passive: true });
  window.addEventListener('resize', function () { if (built) lift(); });
  setInterval(watch, 900); watch();
  window.FDAssistant = { open: function () { if (built) toggle(true); }, ask: function (t) { if (built) { toggle(true); ask(t); } } };
})();
