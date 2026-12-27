'use strict';
// Real-world typing, made readable before the rules look at it (free, built in):
//  1. common shorthand: u -> you, ur -> your, pls -> please, tmrw -> tomorrow ...
//  2. one typo in a longer word ("urgnet", "deadlnie", "aproved"), fixed only towards a word the AI's own rules use,
//     and only when exactly one such word is one small edit away. Names and unknown words are left alone.
const fs = require('fs'); const path = require('path');
const SH = { u: 'you', ur: 'your', urs: 'yours', r: 'are', pls: 'please', plz: 'please', pleasee: 'please', tmrw: 'tomorrow', tmr: 'tomorrow', '2moro': 'tomorrow', '2mrw': 'tomorrow', '2day': 'today', tdy: 'today',
  wat: 'what', wht: 'what', cos: 'because', coz: 'because', bcos: 'because', bcoz: 'because', cuz: 'because', thx: 'thanks', tnx: 'thanks', thnx: 'thanks', b4: 'before', abt: 'about', msg: 'message', msgs: 'messages', pic: 'picture', pics: 'pictures', vid: 'video', vids: 'videos', hw: 'how', wen: 'when', d: 'the', dat: 'that', dis: 'this', rn: 'right now', gimme: 'give me', lemme: 'let me', chek: 'check', chk: 'check', ppl: 'people', tho: 'though', wit: 'with', abeg: 'abeg', sth: 'something', smth: 'something', nd: 'and', bcz: 'because', plsss: 'please', pleaseee: 'please', asap: 'asap' };
// regex escapes in the source (\bhunger) are dropped first, so they never become fake words like "bhunger"
let VOCAB = null;
function vocab() {
  if (VOCAB) return VOCAB;
  VOCAB = new Set();
  const files = ['portal-ai.js', 'team-dm-ai.js', 'team-hr-ai.js', 'team-ai.js', 'team-ai-talk.js', 'assistant-team.js', 'team-errand.js', 'brand-profile.js', 'team-clause.js', 'team-policy.js'];
  for (const f of files) { try { const src = fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\\[a-zA-Z]/g, ' ').toLowerCase(); (src.match(/[a-z]{4,}/g) || []).forEach((w) => VOCAB.add(w)); } catch (_) {} }
  ['tomorrow', 'morning', 'afternoon', 'evening', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'please', 'because', 'thanks', 'started', 'finished', 'website', 'attached', 'uploaded', 'approved', 'deadline', 'urgent', 'urgently', 'brighter', 'version', 'thumbnail', 'storyboard', 'caption', 'footage', 'palette', 'brochure', 'payment', 'invoice', 'deposit', 'balance', 'meeting', 'yesterday', 'everyone', 'everybody', 'delivered', 'submitted', 'reviewed', 'confirm', 'restored', 'allowance', 'holiday'].forEach((w) => VOCAB.add(w));
  // Task 44: everyday topic words (a short list on purpose: whole files add look-alikes that break other fixes)
  ['football', 'afrobeats', 'nollywood', 'netflix', 'traffic', 'family', 'weekend', 'movies', 'series', 'church', 'mosque', 'generator', 'headache', 'exercise', 'birthday', 'favourite', 'favorite', 'married', 'wedding', 'learning', 'remember', 'daughter', 'graduates', 'summary', 'summarise', 'discussed', 'talked', 'listening', 'watched', 'relaxing'].forEach((w) => VOCAB.add(w));
  // Task 47: craft and work-situation words (real words, so they are never "fixed" into look-alikes: clashing -> crashing)
  ['clash', 'clashing', 'clashed', 'clashes', 'refund', 'refunds', 'overwhelmed', 'overloaded', 'swamped', 'bleed', 'kerning', 'leading', 'vector', 'proxies', 'proxy', 'codec', 'bitrate', 'framerate', 'subtitles', 'captions', 'hashtags', 'thumbnail', 'moodboard', 'mockup', 'mockups', 'royalty', 'resolution', 'dimensions', 'grading', 'transparent', 'favicon', 'carousel', 'engagement', 'premiere', 'illustrator', 'photoshop', 'davinci', 'capcut', 'canva', 'figma', 'loudness', 'lufs', 'cmyk', 'shorter', 'shorten', 'formal', 'another', 'caption', 'hashtag', 'hooks', 'script', 'proofread', 'rewrite', 'politely', 'storyboard', 'lavalier', 'shotgun', 'shutter', 'aperture', 'carousel', 'correct', 'checklist', 'reminder', 'welcome'].forEach((w) => VOCAB.add(w));
  // Task 49: everyday gist words (typos like "festvie", "faimly", "beauitful" get fixed back to these)
  ['festive', 'season', 'christmas', 'december', 'beautiful', 'relocating', 'relocate', 'anniversary', 'rehearsals', 'choir', 'harmattan', 'owambe', 'owambes', 'jollof', 'egusi', 'amala', 'ewedu', 'plantain', 'shawarma', 'tomatoes', 'restaurant', 'concert', 'playlist', 'amapiano', 'tutorial', 'tutorials', 'blender', 'inverter', 'electricity', 'umbrella', 'overflowed', 'flooded', 'trousers', 'compound', 'conductor', 'outside', 'expensive', 'market', 'savings', 'hustle', 'investing', 'crypto', 'girlfriend', 'boyfriend', 'relationship', 'birthday', 'brother', 'sister', 'mother', 'father', 'parents', 'cousin', 'twitter', 'instagram', 'tiktok', 'trending', 'battery', 'charger', 'laptop', 'signing', 'quickly', 'really', 'honestly', 'abroad', 'canada', 'passport', 'visa', 'gym', 'sleeping', 'walking', 'water', 'referee', 'arsenal', 'chelsea', 'match', 'player', 'goal', 'scored'].forEach((w) => VOCAB.add(w));
  return VOCAB;
}
const AL = 'abcdefghijklmnopqrstuvwxyz';
// real words are never "fixed": a list of ~22k English words the app already uses, plus a check for word endings (shorter, darker, cleaned...)
let KNOWN = null; let TYPOS = {};
function known(w) {
  if (!KNOWN) { KNOWN = new Set(); try { const J = require('./text-fix-words.json'); J.words.forEach((x) => KNOWN.add(x)); TYPOS = J.typos || {}; } catch (_) {} }
  const V = vocab(); const has = (x) => x.length >= 3 && (KNOWN.has(x) || V.has(x));
  if (has(w)) return true;
  const m = w.match(/^(.+?)(ers|er|est|ed|ing|ings|ly|ness|ment|ments|s|es|ies|ied|ier|iest|able)$/);
  if (!m) return false;
  const st = m[1];
  return [st, st + 'e', st + 'y', st.replace(/(.)\1$/, '$1')].some((x) => x.length >= 3 && (has(x) || /^(dark|thick|clean|simple|sharp|light|bright|bold|short|long|small|big|fast|slow|soft|loud|quick|warm|cool|tight|wide|deep|high|low|fresh|rich|neat|crisp|plain|smooth)$/.test(x)));
}
function fixWord(w) {
  const lw = w.toLowerCase(); const V = vocab();
  if (lw.length >= 4 && !V.has(lw) && (known(lw), TYPOS[lw])) { const t = TYPOS[lw]; return /^[A-Z]/.test(w) ? t.charAt(0).toUpperCase() + t.slice(1) : t; } // a known misspelling
  if (lw.length < 6 || V.has(lw) || !/^[a-z]+$/.test(lw) || known(lw)) return w;
  const c = new Set();
  for (let i = 0; i < lw.length - 1; i++) { const t = lw.slice(0, i) + lw[i + 1] + lw[i] + lw.slice(i + 2); if (V.has(t)) c.add(t); } // swapped letters
  if (c.size === 1) { const fixd = [...c][0]; return w === w.toUpperCase() && w.length > 1 ? fixd.toUpperCase() : /^[A-Z]/.test(w) ? fixd.charAt(0).toUpperCase() + fixd.slice(1) : fixd; } // one swap is the likeliest typo ("tahnks")
  for (let i = 1; i < lw.length; i++) { const t = lw.slice(0, i) + lw.slice(i + 1); if (t.length >= 5 && V.has(t)) c.add(t); } // one extra letter (never the first)
  if (c.size === 0) for (let i = 0; i <= lw.length; i++) for (const ch of AL) { const t = lw.slice(0, i) + ch + lw.slice(i); if (V.has(t)) c.add(t); } // one missing letter
  if (c.size === 0) for (let i = 1; i < lw.length; i++) for (const ch of AL) { if (ch === lw[i]) continue; const t = lw.slice(0, i) + ch + lw.slice(i + 1); if (V.has(t)) c.add(t); } // one wrong letter (not the first)
  if (c.size !== 1) return w;
  const fixd = [...c][0];
  return w === w.toUpperCase() && w.length > 1 ? fixd.toUpperCase() : /^[A-Z]/.test(w) ? fixd.charAt(0).toUpperCase() + fixd.slice(1) : fixd;
}
// keep: words that are names the caller knows (people, brands) are never touched
function fix(text, opt) {
  const keep = new Set(((opt && opt.keep) || []).map((x) => String(x).toLowerCase()));
  return String(text || '').replace(/[A-Za-z0-9']+/g, (w, at, all) => {
    const lw = w.toLowerCase(); if (keep.has(lw)) return w;
    const startOf = at === 0 || /[.!?]\s*$/.test(all.slice(Math.max(0, at - 3), at));
    if (/^[A-Z]/.test(w) && !startOf && !Object.prototype.hasOwnProperty.call(SH, lw)) return w; // a capitalised word mid-sentence is a name: never touch it
    if (Object.prototype.hasOwnProperty.call(SH, lw) && !(lw === 'd' || lw === 'r') ) return /^[A-Z]/.test(w) && w.length > 1 ? SH[lw].charAt(0).toUpperCase() + SH[lw].slice(1) : SH[lw];
    if (lw === 'r' && w === 'r') return 'are';
    return fixWord(w);
  });
}
module.exports = { fix, fixWord, vocab };
