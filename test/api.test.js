import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { PaymentStore } from '../src/domain/payments.js';
import { createMockOnepayClient } from '../src/onepay/mock-client.js';
import { createPaymentService } from '../src/services/payment-service.js';

const config = {
  port: 0,
  qrExpiryMinutes: 15,
  onepay: { mode: 'mock', currency: 'LAK', terminalId: 'T2_pro', merchantId: 'mch_test' },
};

async function start() {
  const published = [];
  const store = new PaymentStore();
  const onepay = createMockOnepayClient();
  const hub = { publishPaid: (payment) => published.push(payment) };
  const service = createPaymentService({ store, onepay, hub, config });
  const app = createApp({ service, config, logRequests: false });
  const server = http.createServer(app);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  return {
    base,
    published,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test('creating a payment returns a QR code and a pending status', async () => {
  const app = await start();
  try {
    const response = await fetch(`${app.base}/api/payments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: 2500, description: 'Order 42' }),
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.equal(body.status, 'pending');
    assert.equal(body.amount, 2500);
    assert.equal(body.currency, 'LAK');
    assert.equal(body.code, `MOCK-${body.id}`);
  } finally {
    await app.close();
  }
});

test('invalid input is a 400, not a crash', async () => {
  const app = await start();
  try {
    const response = await fetch(`${app.base}/api/payments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: -5, description: '' }),
    });

    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /amount/);
  } finally {
    await app.close();
  }
});

test('a bank callback moves the payment to paid and reaches the browser once', async () => {
  const app = await start();
  try {
    const created = await fetch(`${app.base}/api/payments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: 1000, description: 'Coffee' }),
    }).then((response) => response.json());

    const simulated = await fetch(`${app.base}/api/payments/${created.id}/simulate`, { method: 'POST' });
    const afterSimulate = await simulated.json();
    const fetched = await fetch(`${app.base}/api/payments/${created.id}`).then((response) => response.json());

    assert.equal(afterSimulate.status, 'paid');
    assert.equal(fetched.status, 'paid');
    assert.ok(fetched.paidAt);
    assert.equal(app.published.length, 1);
    assert.equal(app.published[0].id, created.id);
  } finally {
    await app.close();
  }
});

test('an unknown transaction is a 404', async () => {
  const app = await start();
  try {
    const response = await fetch(`${app.base}/api/payments/DOES-NOT-EXIST`);

    assert.equal(response.status, 404);
    assert.match((await response.json()).error, /unknown payment/);
  } finally {
    await app.close();
  }
});
