// Pure rules for sign-up email codes. No Firebase imports, so they can be unit-tested with `node --test`.
const crypto = require('node:crypto');

const CODE_TTL_MS = 10 * 60 * 1000; // a code is valid for 10 minutes
const RESEND_COOLDOWN_MS = 60 * 1000; // wait 60 s between sends
const MAX_SENDS_PER_HOUR = 5;
const MAX_ATTEMPTS = 5; // wrong guesses per code before it is burned

const newCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
// Salted with the uid so equal codes for different users hash differently.
const hashCode = (uid, code) => crypto.createHash('sha256').update(`${uid}:${code}`).digest('hex');

/** Decide whether a send is allowed. Returns { ok, reason?, retryAt? }. */
function canSend(doc, now) {
  if (!doc) return { ok: true };
  if (now < doc.sentAt + RESEND_COOLDOWN_MS) return { ok: false, reason: 'cooldown', retryAt: doc.sentAt + RESEND_COOLDOWN_MS };
  const inWindow = now < doc.windowStart + 60 * 60 * 1000;
  if (inWindow && doc.sendCount >= MAX_SENDS_PER_HOUR)
    return { ok: false, reason: 'limit', retryAt: doc.windowStart + 60 * 60 * 1000 };
  return { ok: true };
}

/** The doc to store after a send. */
function afterSend(doc, uid, code, now) {
  const inWindow = doc && now < doc.windowStart + 60 * 60 * 1000;
  return {
    hash: hashCode(uid, code),
    expiresAt: now + CODE_TTL_MS,
    attempts: 0,
    sentAt: now,
    windowStart: inWindow ? doc.windowStart : now,
    sendCount: inWindow ? doc.sendCount + 1 : 1,
  };
}

/** Check a guess. Returns { result: 'ok'|'wrong'|'expired'|'locked'|'none', attemptsLeft? }. */
function checkCode(doc, uid, code, now) {
  if (!doc || !doc.hash) return { result: 'none' };
  if (now >= doc.expiresAt) return { result: 'expired' };
  if (doc.attempts >= MAX_ATTEMPTS) return { result: 'locked' };
  const a = Buffer.from(hashCode(uid, String(code)), 'hex');
  const b = Buffer.from(doc.hash, 'hex');
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) return { result: 'ok' };
  const attemptsLeft = MAX_ATTEMPTS - doc.attempts - 1;
  return { result: attemptsLeft > 0 ? 'wrong' : 'locked', attemptsLeft };
}

module.exports = { CODE_TTL_MS, RESEND_COOLDOWN_MS, MAX_SENDS_PER_HOUR, MAX_ATTEMPTS, newCode, hashCode, canSend, afterSend, checkCode };
