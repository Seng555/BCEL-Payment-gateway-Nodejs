import test from 'node:test';
import assert from 'node:assert/strict';
import { NotFoundError, PAYMENT_STATUS, PaymentStore, ValidationError } from '../src/domain/payments.js';

function build(clockIso = '2026-01-01T00:00:00.000Z') {
  let now = new Date(clockIso);
  const store = new PaymentStore({ now: () => now });
  return {
    store,
    advance(ms) {
      now = new Date(now.getTime() + ms);
    },
  };
}

const input = { amount: 1000, description: 'Invoice 1', terminalId: 'T2_pro', currency: 'LAK', expiresInMinutes: 15 };

test('creates a pending payment with a transaction id the bank accepts', () => {
  const { store } = build();
  const payment = store.create(input);

  assert.match(payment.id, /^[0-9A-F]{32}$/);
  assert.equal(payment.status, PAYMENT_STATUS.PENDING);
  assert.equal(payment.code, null);
  assert.equal(payment.paidAt, null);
  assert.equal(payment.expiresAt, '2026-01-01T00:15:00.000Z');
});

test('rejects amounts and descriptions that cannot be charged', () => {
  const { store } = build();

  assert.throws(() => store.create({ ...input, amount: 0 }), ValidationError);
  assert.throws(() => store.create({ ...input, amount: 1.5 }), ValidationError);
  assert.throws(() => store.create({ ...input, amount: 1_000_000_000 }), ValidationError);
  assert.throws(() => store.create({ ...input, description: '   ' }), ValidationError);
  assert.throws(() => store.create({ ...input, description: 'x'.repeat(256) }), ValidationError);
});

test('attaching a code keeps the payment pending', () => {
  const { store } = build();
  const payment = store.create(input);

  store.attachCode(payment.id, 'QR-CODE');

  assert.equal(store.get(payment.id).code, 'QR-CODE');
  assert.equal(store.get(payment.id).status, PAYMENT_STATUS.PENDING);
});

test('a repeated bank callback does not mark the payment twice', () => {
  const { store, advance } = build();
  const payment = store.create(input);

  const first = store.markPaid(payment.id, { uuid: payment.id, amount: 1000 });
  advance(5_000);
  const second = store.markPaid(payment.id, { uuid: payment.id, amount: 1000 });

  assert.equal(first.changed, true);
  assert.equal(second.changed, false);
  assert.equal(store.get(payment.id).paidAt, '2026-01-01T00:00:00.000Z');
});

test('pending payments expire and cannot be paid afterwards', () => {
  const { store, advance } = build();
  const payment = store.create({ ...input, expiresInMinutes: 1 });

  advance(61_000);
  const expired = store.expireDue();

  assert.deepEqual(
    expired.map((entry) => entry.id),
    [payment.id],
  );
  assert.equal(store.get(payment.id).status, PAYMENT_STATUS.EXPIRED);
  assert.equal(store.markPaid(payment.id, {}).changed, false);
});

test('paid payments never expire', () => {
  const { store, advance } = build();
  const payment = store.create({ ...input, expiresInMinutes: 1 });
  store.markPaid(payment.id, {});

  advance(120_000);

  assert.deepEqual(store.expireDue(), []);
  assert.equal(store.get(payment.id).status, PAYMENT_STATUS.PAID);
});

test('unknown payments raise a not-found error', () => {
  const { store } = build();
  assert.throws(() => store.get('nope'), NotFoundError);
});

test('the public shape hides nothing the browser needs and nothing else', () => {
  const { store } = build();
  const payment = store.create(input);
  store.attachCode(payment.id, 'QR-CODE');

  const view = store.toPublic(payment);

  assert.deepEqual(Object.keys(view).sort(), [
    'amount',
    'code',
    'currency',
    'description',
    'expiresAt',
    'id',
    'invoiceId',
    'paidAt',
    'status',
    'terminalId',
  ]);
});
