# BCEL OnePay QR gateway

A small Node.js service that sits between a merchant backend and BCEL OnePay. It asks the
bank for a dynamic QR, shows it to the customer, and flips the page to "paid" when the bank
sends the callback.

I built this after writing the same integration by hand a few times. The first version lived
in a single route file and quietly grew a few problems: it never checked the amount it was
charging, every browser in the world got every payment callback, and the file that actually
talks to the bank was gitignored, so the repository could not run on a fresh clone. This
version keeps the same flow and fixes those issues.

## How the flow works

```
merchant backend ──POST /api/payments──▶ this service
                                         │
                                         ├─ ask OnePay for a QR code
                                         ├─ keep the transaction in memory (pending)
                                         └─ subscribe to that transaction id
customer browser ◀── HTML with QR ───────┘
        │
        │ scans / clicks onepay://qr/<code>
        ▼
      BCEL app ──pays──▶ OnePay ──callback──▶ this service ──socket.io──▶ customer browser
                                                  (payment: <id> room)
```

Two things matter in that path. The callback arrives asynchronously, usually seconds after
the customer pays, so the page cannot know the result on its own. And the bank may deliver
the same callback twice, so marking a payment as paid has to be idempotent.

## Project layout

```
src/
  config/env.js          loads and validates environment variables, fails fast and lists every missing key
  domain/payments.js     the transaction model: creation rules, status transitions, idempotency, expiry
  services/              wires the store, the bank client and the realtime hub together
  onepay/mock-client.js  fake bank for development and tests
  onepay/sdk-client.js   adapter for the onepay.js file BCEL gives you
  onepay/index.js        picks the adapter from ONEPAY_MODE
  realtime/hub.js        socket.io rooms, one room per transaction
  routes/api.js          JSON API
  routes/pages.js        the server-rendered demo page
  app.js                 express app factory
  server.js              composition root: config, adapters, http server, socket.io, shutdown
test/                    node:test suites for the store, the config, the API and the realtime hub
```

Dependencies point inwards. `domain/payments.js` knows nothing about Express, socket.io or
the bank. That is what makes the rules testable in milliseconds and lets the transport
change later without touching them.

## Why these choices

**Express 4 and EJS.** The integration is used from existing Express apps, and the demo page
only needs to render one transaction. A server-rendered page with a few lines of vanilla
JavaScript is less code than a separate frontend, and it keeps the QR reachable without a
build step.

**socket.io instead of polling alone.** A payment confirmation is a push event by nature.
Polling alone still works and is kept as a fallback, but a 3 second poll means the cashier
stares at "waiting" for up to 3 seconds after the customer already paid.

**A local QR renderer (`qrcode`) instead of a chart API.** The original page loaded the QR
image from Google Charts. That puts a third party in the payment path and breaks offline.
The service now renders the QR itself and passes a data URL to the template.

**An adapter plus a mock for the bank.** The `onepay.js` SDK BCEL hands out is not public, so
a fresh clone cannot talk to the bank. Rather than committing credentials or pretending,
`src/onepay/mock-client.js` implements the same interface and the repository runs end to end
with `ONEPAY_MODE=mock`. Switching to the real SDK is one environment variable.

**node:test instead of a test framework.** The suites are plain assertions against modules
that already exist. Node 20 ships a runner that covers this, and one less dependency is one
less thing to keep updated.

## Running it

Node 20.11 or newer.

```bash
npm install
cp .env.example .env     # fill in the merchant values BCEL gave you
npm start                # http://localhost:8080
```

For development with a restart on file change:

```bash
npm run dev
```

The default `ONEPAY_MODE=mock` needs no bank access. Open the page, click **Simulate
payment**, and the transaction moves to paid the same way a real callback would.

To use the real SDK, put the `onepay.js` file from BCEL at the path in `ONEPAY_SDK_PATH`
(default `vendor/onepay.js`) and set:

```
ONEPAY_MODE=sdk
```

`vendor/` is gitignored. Do not commit the SDK or any merchant credential.

## Tests

```bash
npm test
```

The suites cover the rules that are expensive to get wrong: amount and description
validation, the pending to paid transition, a duplicated callback not paying twice, expiry,
the transaction room being the only recipient of a callback, and the HTTP contract of the
API (201, 400, 404, and the paid state after a callback).

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/payments` | Creates a transaction and returns the QR code payload |
| `GET` | `/api/payments/:id` | Current state, used by the page as a polling fallback |
| `POST` | `/api/payments/:id/simulate` | Mock mode only, publishes a fake bank callback |

Create:

```bash
curl -s -X POST http://localhost:8080/api/payments \
  -H 'content-type: application/json' \
  -d '{"amount":25000,"description":"Order 42","invoiceId":"INV-42"}'
```

```json
{
  "id": "E44E546F9CF54C6793C2AF4AC9169FDE",
  "status": "pending",
  "amount": 25000,
  "currency": "LAK",
  "code": "MOCK-E44E546F9CF54C6793C2AF4AC9169FDE",
  "expiresAt": "2026-12-06T09:24:36.535Z",
  "paidAt": null
}
```

Amounts are integers in the smallest currency unit, the same shape the bank expects. Errors
are JSON: `400` for input that cannot be charged, `404` for an unknown transaction.

## Realtime contract

The page opens a socket, emits `watch` with the transaction id, and listens for
`paymentConfirm`. The server publishes only to the `payment:<id>` room, so a browser never
sees another customer's transaction.

```json
{ "message": 1, "res": { "uuid": "E44E546F9CF54C6793C2AF4AC9169FDE", "status": "paid", "...": "bank fields" } }
```

The payload is a JSON string because the page shipped that way and other clients depend on
the shape. The fields are passed through from the bank, with `uuid`, `amount`, `currency`,
`status` and `paidAt` added.

## Limits worth knowing

- Transactions live in memory. A restart drops pending payments, so a real deployment needs
  a database behind `PaymentStore`, which is a small interface.
- There is no authentication on the demo API. In production these endpoints sit behind the
  merchant backend, not in front of the public.
- Expiry runs on an interval inside the process. With more than one instance, move it to a
  scheduled job so two processes do not race.
- The SDK adapter adapts the callback style of the vendor file to promises. It assumes the
  shape described in the original integration; if BCEL changes the SDK, that file is the
  only one that needs to change.

## License

Private. The merchant credentials and the bank SDK are not part of this repository.
