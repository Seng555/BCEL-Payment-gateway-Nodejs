import { randomUUID } from 'node:crypto';

export const PAYMENT_STATUS = Object.freeze({
  PENDING: 'pending',
  PAID: 'paid',
  EXPIRED: 'expired',
});

const DESCRIPTION_MAX_LENGTH = 255;
const MAX_AMOUNT = 100_000_000;

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NotFoundError';
  }
}

function newTransactionId() {
  return randomUUID().replace(/-/g, '').toUpperCase();
}

function assertAmount(amount) {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new ValidationError('amount must be a positive integer in the smallest currency unit');
  }
  if (amount > MAX_AMOUNT) {
    throw new ValidationError(`amount must not exceed ${MAX_AMOUNT}`);
  }
}

function assertDescription(description) {
  if (typeof description !== 'string' || description.trim().length === 0) {
    throw new ValidationError('description is required');
  }
  if (description.length > DESCRIPTION_MAX_LENGTH) {
    throw new ValidationError(`description must be at most ${DESCRIPTION_MAX_LENGTH} characters`);
  }
}

export class PaymentStore {
  #payments = new Map();

  constructor({ now = () => new Date() } = {}) {
    this.now = now;
  }

  create({ amount, description, invoiceId = null, terminalId, currency, expiresInMinutes }) {
    assertAmount(amount);
    assertDescription(description);

    const createdAt = this.now();
    const expiresAt = new Date(createdAt.getTime() + expiresInMinutes * 60_000);

    const payment = {
      id: newTransactionId(),
      amount,
      currency,
      description: description.trim(),
      invoiceId,
      terminalId,
      status: PAYMENT_STATUS.PENDING,
      code: null,
      createdAt: createdAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      paidAt: null,
      providerPayload: null,
    };

    this.#payments.set(payment.id, payment);
    return payment;
  }

  get(id) {
    const payment = this.#payments.get(id);
    if (!payment) throw new NotFoundError(`unknown payment: ${id}`);
    return payment;
  }

  find(id) {
    return this.#payments.get(id) ?? null;
  }

  attachCode(id, code) {
    if (typeof code !== 'string' || code.length === 0) {
      throw new ValidationError('provider returned an empty QR code');
    }
    const payment = this.get(id);
    payment.code = code;
    return payment;
  }

  markPaid(id, providerPayload) {
    const payment = this.get(id);
    if (payment.status === PAYMENT_STATUS.PAID) {
      return { changed: false, payment };
    }
    if (payment.status === PAYMENT_STATUS.EXPIRED) {
      return { changed: false, payment };
    }

    payment.status = PAYMENT_STATUS.PAID;
    payment.paidAt = this.now().toISOString();
    payment.providerPayload = providerPayload ?? null;
    return { changed: true, payment };
  }

  expireDue() {
    const now = this.now().getTime();
    const expired = [];

    for (const payment of this.#payments.values()) {
      if (payment.status !== PAYMENT_STATUS.PENDING) continue;
      if (new Date(payment.expiresAt).getTime() > now) continue;
      payment.status = PAYMENT_STATUS.EXPIRED;
      expired.push(payment);
    }

    return expired;
  }

  toPublic(payment) {
    return {
      id: payment.id,
      status: payment.status,
      amount: payment.amount,
      currency: payment.currency,
      description: payment.description,
      invoiceId: payment.invoiceId,
      terminalId: payment.terminalId,
      code: payment.code,
      expiresAt: payment.expiresAt,
      paidAt: payment.paidAt,
    };
  }
}
