import { ValidationError } from '../domain/payments.js';

export function createPaymentService({ store, onepay, hub, config }) {
  const { terminalId } = config.onepay;

  function create(input) {
    const payment = store.create({
      amount: input.amount,
      description: input.description,
      invoiceId: input.invoiceId ?? null,
      terminalId,
      currency: config.onepay.currency,
      expiresInMinutes: config.qrExpiryMinutes,
    });

    const unsubscribe = onepay.subscribe({ uuid: payment.id }, (payload) => {
      const result = store.markPaid(payment.id, payload);
      if (result.changed) hub.publishPaid(result.payment);
    });

    return onepay
      .getCode({
        transactionId: payment.id,
        invoiceId: payment.invoiceId,
        amount: payment.amount,
        description: payment.description,
        expireTimeMinutes: config.qrExpiryMinutes,
      })
      .then((code) => store.attachCode(payment.id, code))
      .catch((error) => {
        unsubscribe();
        throw error;
      });
  }

  function get(id) {
    return store.get(id);
  }

  function toPublic(payment) {
    return store.toPublic(payment);
  }

  function simulatePayment(id) {
    if (onepay.mode !== 'mock') {
      throw new ValidationError('simulatePayment is only available when ONEPAY_MODE=mock');
    }
    const payment = store.get(id);
    onepay.publish({ uuid: payment.id, amount: payment.amount, currency: payment.currency, status: 'PAID' });
    return store.get(id);
  }

  function expireDue() {
    return store.expireDue();
  }

  return { create, get, toPublic, simulatePayment, expireDue };
}
