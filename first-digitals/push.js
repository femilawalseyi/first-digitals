'use strict';
// Web Push, written by hand with Node's crypto (no npm package).
// VAPID (RFC 8292) signs who we are; the message is encrypted for the one phone (RFC 8291, aes128gcm),
// so the push service in between (Google, Apple, Mozilla, Microsoft) only passes on bytes it cannot read.
const crypto = require('crypto');
const https = require('https');
const http = require('http');

const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const unb64u = (s) => Buffer.from(String(s || '').replace(/-/g, '+').replace(/_/g, '/'), 'base64');
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();

function generateVapid() {
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = privateKey.export({ format: 'jwk' });
  const pub = Buffer.concat([Buffer.from([4]), unb64u(jwk.x), unb64u(jwk.y)]);
  return { publicKey: b64u(pub), privateKey: jwk.d, createdAt: new Date().toISOString() };
}
function privateKeyObject(keys) {
  const pub = unb64u(keys.publicKey);
  return crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)), d: keys.privateKey }, format: 'jwk' });
}
function vapidAuth(endpoint, keys, subject) {
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject }));
  const sig = crypto.sign('sha256', Buffer.from(head + '.' + body), { key: privateKeyObject(keys), dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${keys.publicKey}`;
}
function encrypt(payload, p256dh, auth, fixedSalt, fixedPrivate) {
  const ua = unb64u(p256dh); const secretAuth = unb64u(auth);
  if (ua.length !== 65 || ua[0] !== 4 || secretAuth.length !== 16) throw new Error('bad subscription keys');
  const ecdh = crypto.createECDH('prime256v1');
  let asPub = ecdh.generateKeys();
  if (fixedPrivate) { ecdh.setPrivateKey(fixedPrivate); asPub = ecdh.getPublicKey(); }
  const shared = ecdh.computeSecret(ua);
  const salt = fixedSalt || crypto.randomBytes(16);
  const prkKey = hmac(secretAuth, shared);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from('WebPush: info\0'), ua, asPub, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01', 'binary')).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01', 'binary')).subarray(0, 12);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ct = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload, 'utf8'), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPub.length]), asPub, ct]);
}

// only the real push services of phones and browsers, so the server never posts anywhere else
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/i;
function okEndpoint(v) {
  let u; try { u = new URL(String(v || '')); } catch (_) { return ''; }
  if (String(v).length > 1200) return '';
  if (process.env.PUSH_ALLOW_ANY_HOST === '1') return /^https?:$/.test(u.protocol) ? u.href : '';
  return u.protocol === 'https:' && PUSH_HOSTS.test(u.hostname) ? u.href : '';
}
function cleanSubscription(raw, ua) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const endpoint = okEndpoint(r.endpoint);
  const k = r.keys || {};
  if (!endpoint || unb64u(k.p256dh).length !== 65 || unb64u(k.auth).length !== 16) return null;
  return { endpoint, keys: { p256dh: String(k.p256dh).slice(0, 200), auth: String(k.auth).slice(0, 60) }, device: deviceName(ua), at: new Date().toISOString() };
}
function deviceName(ua) {
  const s = String(ua || '');
  const os = /iPhone/.test(s) ? 'iPhone' : /iPad/.test(s) ? 'iPad' : /Android/.test(s) ? 'Android' : /Mac OS X/.test(s) ? 'Mac' : /Windows/.test(s) ? 'Windows' : 'Device';
  const br = /Edg\//.test(s) ? 'Edge' : /Firefox\//.test(s) ? 'Firefox' : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : '';
  return br ? `${os} · ${br}` : os;
}

function post(endpoint, headers, body, timeoutMs) {
  return new Promise((resolve) => {
    const u = new URL(endpoint);
    const lib = u.protocol === 'http:' ? http : https;
    const req = lib.request(u, { method: 'POST', headers: { ...headers, 'Content-Length': body.length }, timeout: timeoutMs }, (res) => {
      res.resume(); res.on('end', () => resolve(res.statusCode)); res.on('error', () => resolve(0));
    });
    req.on('timeout', () => { req.destroy(); resolve(0); });
    req.on('error', () => resolve(0));
    req.end(body);
  });
}

// The same secret always gives the same key pair. Every server copy (Vercel runs several) then signs with
// one key, and a phone that subscribed once keeps working, with nothing to save or lose in the store.
const P256_N = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
function deriveVapid(secret) {
  for (let i = 0; i < 50; i++) {
    const d = hmac(String(secret), 'first-digitals-vapid-v1:' + i);
    const v = BigInt('0x' + d.toString('hex'));
    if (v === 0n || v >= P256_N) continue;
    const ecdh = crypto.createECDH('prime256v1'); ecdh.setPrivateKey(d);
    return { publicKey: b64u(ecdh.getPublicKey()), privateKey: b64u(d) };
  }
  throw new Error('could not derive push keys');
}

module.exports = function makePush({ readStore, mutateStore, subject, secret }) {
  let cached = null;
  async function keys() {
    const ep = (process.env.VAPID_PUBLIC_KEY || '').trim(); const ek = (process.env.VAPID_PRIVATE_KEY || '').trim();
    if (ep && ek) return { publicKey: ep, privateKey: ek };
    if (cached) return cached;
    if (secret) return (cached = deriveVapid(secret));
    const s = await readStore();
    if (s.pushConfig && s.pushConfig.publicKey && s.pushConfig.privateKey) return (cached = { publicKey: s.pushConfig.publicKey, privateKey: s.pushConfig.privateKey });
    let made = null;
    await mutateStore((st) => {
      if (!(st.pushConfig && st.pushConfig.publicKey && st.pushConfig.privateKey)) st.pushConfig = generateVapid();
      made = { publicKey: st.pushConfig.publicKey, privateKey: st.pushConfig.privateKey };
    });
    return (cached = made);
  }
  async function sendOne(sub, payload, k, subj) {
    try {
      const body = encrypt(JSON.stringify(payload), sub.keys.p256dh, sub.keys.auth);
      const code = await post(sub.endpoint, {
        'Content-Type': 'application/octet-stream', 'Content-Encoding': 'aes128gcm',
        TTL: String(payload.ttl || 86400), Urgency: payload.urgent ? 'high' : 'normal',
        ...(payload.topic ? { Topic: String(payload.topic).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) } : {}),
        Authorization: vapidAuth(sub.endpoint, k, subj)
      }, body, 4000);
      return code;
    } catch (_) { return 0; }
  }
  // payload: { title, body, url, tag, urgent }
  async function sendMany(subs, payload, s) {
    if (!subs || !subs.length) return { sent: 0, dead: [] };
    const k = await keys();
    const subj = typeof subject === 'function' ? subject(s) : subject;
    const clip = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n);
    const p = { title: clip(payload.title, 80), body: clip(payload.body, 180), url: String(payload.url || '').slice(0, 300), tag: clip(payload.tag, 60), urgent: !!payload.urgent, ttl: payload.ttl };
    if (payload.call) { p.call = clip(payload.call, 40); p.kind = payload.kind === 'video' ? 'video' : 'voice'; } // calls ring on the phone (Task 58)
    if (payload.missed) p.missed = true;
    const codes = await Promise.all(subs.map((x) => sendOne(x, p, k, subj)));
    // 404 and 410: the address is gone. 401 and 403: it was made for another key, so it can never work again.
    // The app notices on its next open and subscribes again by itself.
    return { sent: codes.filter((c) => c >= 200 && c < 300).length, dead: subs.filter((x, i) => [401, 403, 404, 410].includes(codes[i])).map((x) => x.endpoint), codes };
  }
  return { keys, sendMany, cleanSubscription, okEndpoint, deviceName };
};
module.exports._test = { encrypt, vapidAuth, generateVapid, deriveVapid, b64u, unb64u };
