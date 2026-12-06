import http from 'node:http';
import { Server as SocketServer } from 'socket.io';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { PaymentStore } from './domain/payments.js';
import { createOnepayClient } from './onepay/index.js';
import { createRealtimeHub } from './realtime/hub.js';
import { createPaymentService } from './services/payment-service.js';

const EXPIRY_SWEEP_MS = 30_000;

const config = loadConfig();
const store = new PaymentStore();
const onepay = createOnepayClient(config.onepay);

// Socket.IO wraps the HTTP server's request listeners when it attaches, so the server
// is created with the app first and the publisher is bound to io once io exists.
const publisher = { publishPaid: () => {} };
const service = createPaymentService({ store, onepay, hub: publisher, config });
const app = createApp({ service, config });

const server = http.createServer(app);
const io = new SocketServer(server);
publisher.publishPaid = createRealtimeHub(io).publishPaid;

const sweep = setInterval(() => service.expireDue(), EXPIRY_SWEEP_MS);
sweep.unref();

server.listen(config.port, () => {
  console.log(`OnePay gateway listening on http://localhost:${config.port} (mode: ${config.onepay.mode})`);
});

function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  clearInterval(sweep);
  io.close();
  onepay.close();
  server.close(() => process.exit(0));
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
