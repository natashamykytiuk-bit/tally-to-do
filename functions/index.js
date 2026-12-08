// Sign-up email verification by 6-digit code. Firebase Auth only offers link-based email
// verification, so codes are generated, stored (hashed) and checked here.
// Email is sent through Resend's HTTP API: set the key with
//   firebase functions:secrets:set RESEND_API_KEY
// and the sender with MAIL_FROM in functions/.env (must be a domain verified in Resend).
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret, defineString } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const L = require('./logic');

initializeApp();
const RESEND_API_KEY = defineSecret('RESEND_API_KEY');
const MAIL_FROM = defineString('MAIL_FROM', { default: 'Tally <no-reply@example.com>' });

// Server-only collection; firestore.rules denies all client access.
const codeRef = (uid) => getFirestore().doc(`emailCodes/${uid}`);
const minutes = Math.round(L.CODE_TTL_MS / 60000);

function requireUser(req) {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  return req.auth.uid;
}

async function sendMail(to, code) {
  if (process.env.FUNCTIONS_EMULATOR === 'true') {
    console.log(`[emulator] sign-up code for ${to}: ${code}`); // no real email from local runs
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY.value()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: MAIL_FROM.value(),
      to,
      subject: `${code} is your Tally code`,
      text: `Your Tally verification code is ${code}\n\nEnter it in the app. It expires in ${minutes} minutes.\nIf you didn't create a Tally account, ignore this email.`,
      html: `<p>Your Tally verification code is</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p><p>Enter it in the app. It expires in ${minutes} minutes.</p><p style="color:#777">If you didn't create a Tally account, ignore this email.</p>`,
    }),
  });
  if (!res.ok) {
    console.error('Resend failed', res.status, await res.text());
    throw new HttpsError('unavailable', 'Could not send the email. Try again in a moment.');
  }
}

/**
 * Send (or re-send) a code. With { onlyIfNone: true } it reuses a still-valid code instead,
 * so reopening the app mid-verification doesn't spam a new email.
 * Returns { expiresAt, resendAt } in ms since epoch.
 */
exports.sendSignupCode = onCall({ secrets: [RESEND_API_KEY] }, async (req) => {
  const uid = requireUser(req);
  const user = await getAuth().getUser(uid);
  if (user.emailVerified) return { verified: true };
  if (!user.email) throw new HttpsError('failed-precondition', 'This account has no email address.');
  const ref = codeRef(uid);
  const now = Date.now();
  const snap = await ref.get();
  const doc = snap.exists ? snap.data() : null;

  if (req.data?.onlyIfNone && doc && now < doc.expiresAt && doc.attempts < L.MAX_ATTEMPTS)
    return { expiresAt: doc.expiresAt, resendAt: doc.sentAt + L.RESEND_COOLDOWN_MS };

  const gate = L.canSend(doc, now);
  if (!gate.ok)
    throw new HttpsError('resource-exhausted', gate.reason === 'limit' ? 'Too many codes sent. Try again later.' : 'Wait before resending.', {
      retryAt: gate.retryAt,
      expiresAt: doc.expiresAt,
    });

  const code = L.newCode();
  const next = L.afterSend(doc, uid, code, now);
  await ref.set(next); // store first: if mail fails, the cooldown still applies and the old code is replaced
  await sendMail(user.email, code);
  return { expiresAt: next.expiresAt, resendAt: now + L.RESEND_COOLDOWN_MS };
});

/** Check a code. On success marks the email verified and deletes the code. */
exports.verifySignupCode = onCall(async (req) => {
  const uid = requireUser(req);
  const code = String(req.data?.code ?? '');
  if (!/^\d{6}$/.test(code)) throw new HttpsError('invalid-argument', 'Enter the 6-digit code.');
  const ref = codeRef(uid);
  // The transaction only reads and writes; errors are thrown after it commits, because
  // throwing inside it would roll back the attempt counter.
  const r = await getFirestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const doc = snap.exists ? snap.data() : null;
    const res = L.checkCode(doc, uid, code, Date.now());
    if (res.result === 'ok') tx.delete(ref);
    else if (res.result === 'wrong') tx.update(ref, { attempts: doc.attempts + 1 });
    else if (res.result === 'locked') tx.update(ref, { attempts: L.MAX_ATTEMPTS });
    return res;
  });
  switch (r.result) {
    case 'ok':
      await getAuth().updateUser(uid, { emailVerified: true });
      return { verified: true };
    case 'wrong':
      throw new HttpsError('invalid-argument', `That code isn't right. ${r.attemptsLeft} ${r.attemptsLeft === 1 ? 'try' : 'tries'} left.`, { attemptsLeft: r.attemptsLeft });
    case 'locked':
      throw new HttpsError('permission-denied', 'Too many wrong tries. Send a new code.', { locked: true });
    case 'expired':
      throw new HttpsError('deadline-exceeded', 'That code has expired. Send a new one.', { expired: true });
    default:
      throw new HttpsError('not-found', 'No code is waiting. Send a new one.', { expired: true });
  }
});
