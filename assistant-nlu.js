'use strict';
// A small built-in language model for the studio assistant.
// It is a softmax (multinomial logistic regression) classifier trained on the sentences in assistant-corpus.js.
// No outside AI and no internet: it trains in well under a second, or loads the saved weights in assistant-model.json.
const fs = require('fs');
const path = require('path');

function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

function train(rows, featurize, opts) {
  opts = opts || {};
  const epochs = opts.epochs || 14; const l2 = opts.l2 || 1e-5;
  const labels = Array.from(new Set(rows.map((r) => r[1]))).sort();
  const L = labels.length; const li = {}; labels.forEach((l, i) => { li[l] = i; });
  const fidx = new Map(); const data = [];
  rows.forEach(([text, label]) => {
    const fs0 = featurize(text);
    const ids = [];
    fs0.forEach((f) => { let id = fidx.get(f); if (id === undefined) { id = fidx.size; fidx.set(f, id); } ids.push(id); });
    data.push([Array.from(new Set(ids)), li[label]]);
  });
  const F = fidx.size; const W = new Float32Array(F * L); const b = new Float32Array(L);
  // deterministic shuffle
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  const order = data.map((_, i) => i);
  const z = new Float64Array(L);
  for (let ep = 0; ep < epochs; ep++) {
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t; }
    const lr = 0.5 / (1 + ep * 0.35);
    for (const n of order) {
      const [ids, y] = data[n];
      let mx = -Infinity;
      for (let c = 0; c < L; c++) { let s = b[c]; for (const id of ids) s += W[id * L + c]; z[c] = s; if (s > mx) mx = s; }
      let sum = 0; for (let c = 0; c < L; c++) { z[c] = Math.exp(z[c] - mx); sum += z[c]; }
      const scale = lr / Math.sqrt(ids.length || 1);
      for (let c = 0; c < L; c++) {
        const g = z[c] / sum - (c === y ? 1 : 0);
        if (Math.abs(g) < 1e-4) continue;
        b[c] -= lr * g * 0.1;
        for (const id of ids) { const k = id * L + c; W[k] -= scale * g + l2 * W[k]; }
      }
    }
  }
  // saved sparse: only weights that matter, rounded (keeps the file small)
  const S = [];
  for (let k = 0; k < W.length; k++) { const v = Math.round(W[k] * 100) / 100; if (v !== 0) S.push(k, v); }
  return { labels, features: Array.from(fidx.keys()), S, b: Array.from(b, (x) => Math.round(x * 1000) / 1000) };
}

function makeModel(m) {
  const L = m.labels.length; const fidx = new Map(); m.features.forEach((f, i) => fidx.set(f, i));
  if (!m.W) { const W = new Float32Array(m.features.length * L); for (let i = 0; i < m.S.length; i += 2) W[m.S[i]] = m.S[i + 1]; m = Object.assign({}, m, { W }); }
  return {
    labels: m.labels,
    predict(feats) {
      const ids = Array.from(new Set(feats.map((f) => fidx.get(f)).filter((x) => x !== undefined)));
      const z = m.b.slice(); let mx = -Infinity;
      for (let c = 0; c < L; c++) { for (const id of ids) z[c] += m.W[id * L + c]; if (z[c] > mx) mx = z[c]; }
      let sum = 0; for (let c = 0; c < L; c++) { z[c] = Math.exp(z[c] - mx); sum += z[c]; }
      const dist = {}; m.labels.forEach((l, c) => { dist[l] = z[c] / sum; });
      const ranked = m.labels.slice().sort((a, b) => dist[b] - dist[a]);
      return { intent: ranked[0], p: dist[ranked[0]], second: ranked[1], p2: dist[ranked[1]], dist, known: ids.length };
    }
  };
}

// load the saved weights when they match the current corpus and features, else train now and try to save
function load(rows, featurize, version) {
  const key = hashStr(JSON.stringify(rows) + '|' + version);
  const file = path.join(__dirname, 'assistant-model.json');
  try {
    // a plain require, so hosts that bundle files (Vercel) always ship the saved weights
    const saved = require('./assistant-model.json');
    if (saved && saved.key === key) return makeModel(saved);
  } catch (e) { /* no saved model yet */ }
  const m = train(rows, featurize);
  m.key = key;
  try { fs.writeFileSync(file, JSON.stringify(m)); } catch (e) { /* read-only host (Vercel): keep it in memory */ }
  return makeModel(m);
}

module.exports = { train, makeModel, load };
