const roomFor = (paymentId) => `payment:${paymentId}`;

export function createRealtimeHub(io) {
  io.on('connection', (socket) => {
    socket.on('watch', (paymentId) => {
      if (typeof paymentId !== 'string' || paymentId.length === 0) return;
      socket.join(roomFor(paymentId));
    });
  });

  return {
    publishPaid(payment) {
      const payload = {
        message: 1,
        res: {
          ...(payment.providerPayload ?? {}),
          uuid: payment.id,
          amount: payment.amount,
          currency: payment.currency,
          status: payment.status,
          paidAt: payment.paidAt,
        },
      };
      io.to(roomFor(payment.id)).emit('paymentConfirm', JSON.stringify(payload));
    },
  };
}
