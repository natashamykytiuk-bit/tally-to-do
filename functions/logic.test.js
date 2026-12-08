const test = require('node:test');
const assert = require('node:assert');
const L = require('./logic');

test('newCode is always 6 digits', () => {
  for (let i = 0; i < 500; i++) assert.match(L.newCode(), /^\d{6}$/);
});
test('right code passes, wrong code counts down then locks', () => {
  const doc = L.afterSend(null, 'u', '123456', 0);
  assert.equal(L.checkCode(doc, 'u', '123456', 1).result, 'ok');
  assert.deepEqual(L.checkCode(doc, 'u', '000000', 1), { result: 'wrong', attemptsLeft: 4 });
  assert.equal(L.checkCode({ ...doc, attempts: 4 }, 'u', '000000', 1).result, 'locked');
  assert.equal(L.checkCode({ ...doc, attempts: 5 }, 'u', '123456', 1).result, 'locked');
});
test('code is bound to the user', () => {
  const doc = L.afterSend(null, 'u', '123456', 0);
  assert.equal(L.checkCode(doc, 'other', '123456', 1).result, 'wrong');
});
test('expired code fails even if right', () => {
  const doc = L.afterSend(null, 'u', '123456', 0);
  assert.equal(L.checkCode(doc, 'u', '123456', L.CODE_TTL_MS).result, 'expired');
  assert.equal(L.checkCode(null, 'u', '123456', 0).result, 'none');
});
test('resend cooldown and hourly limit', () => {
  let doc = L.afterSend(null, 'u', '1', 0);
  assert.equal(L.canSend(doc, 1000).reason, 'cooldown');
  let t = 0;
  for (let i = 1; i < L.MAX_SENDS_PER_HOUR; i++) {
    t += L.RESEND_COOLDOWN_MS;
    assert.ok(L.canSend(doc, t).ok);
    doc = L.afterSend(doc, 'u', '1', t);
  }
  t += L.RESEND_COOLDOWN_MS;
  assert.equal(L.canSend(doc, t).reason, 'limit');
  assert.ok(L.canSend(doc, 60 * 60 * 1000).ok); // new window
  assert.equal(L.afterSend(doc, 'u', '1', 60 * 60 * 1000).sendCount, 1);
});
test('a resend resets attempts', () => {
  const doc = { ...L.afterSend(null, 'u', '1', 0), attempts: 5 };
  assert.equal(L.afterSend(doc, 'u', '2', L.RESEND_COOLDOWN_MS).attempts, 0);
});
