import test from 'node:test';
import assert from 'node:assert/strict';
import { createRealtimeHub } from '../src/realtime/hub.js';

function fakeIo() {
  const emitted = [];
  const handlers = {};
  return {
    emitted,
    handlers,
    on(event, handler) {
      handlers[event] = handler;
    },
    to(room) {
      return {
        emit(event, payload) {
          emitted.push({ room, event, payload });
        },
      };
    },
  };
}

function fakeSocket() {
  const handlers = {};
  return {
    joined: [],
    handlers,
    on(event, handler) {
      handlers[event] = handler;
    },
    join(room) {
      this.joined.push(room);
    },
  };
}

test('the bank callback is published to the transaction room only', () => {
  const io = fakeIo();
  const hub = createRealtimeHub(io);

  hub.publishPaid({
    id: 'ABC123',
    amount: 1000,
    currency: 'LAK',
    status: 'paid',
    paidAt: '2026-01-01T00:00:00.000Z',
    providerPayload: { uuid: 'ABC123', trace: 'bank-side-ref' },
  });

  assert.equal(io.emitted.length, 1);
  assert.equal(io.emitted[0].room, 'payment:ABC123');
  assert.equal(io.emitted[0].event, 'paymentConfirm');

  const payload = JSON.parse(io.emitted[0].payload);
  assert.equal(payload.message, 1);
  assert.equal(payload.res.uuid, 'ABC123');
  assert.equal(payload.res.status, 'paid');
  assert.equal(payload.res.trace, 'bank-side-ref');
});

test('a browser joins the room of the transaction it is watching', () => {
  const io = fakeIo();
  createRealtimeHub(io);

  const socket = fakeSocket();
  io.handlers.connection(socket);
  socket.handlers.watch('ABC123');

  assert.deepEqual(socket.joined, ['payment:ABC123']);
});

test('a malformed watch request is ignored', () => {
  const io = fakeIo();
  createRealtimeHub(io);

  const socket = fakeSocket();
  io.handlers.connection(socket);
  socket.handlers.watch('');
  socket.handlers.watch(null);

  assert.deepEqual(socket.joined, []);
});
