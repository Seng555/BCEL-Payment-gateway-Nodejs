function matches(filter, payload) {
  if (!filter || Object.keys(filter).length === 0) return true;
  return Object.entries(filter).every(([key, value]) => value == null || payload[key] === value);
}

export function createMockOnepayClient({ debug = false, clock = () => new Date() } = {}) {
  const subscriptions = new Set();

  return {
    mode: 'mock',
    debug,

    async getCode({ transactionId }) {
      return `MOCK-${transactionId}`;
    },

    subscribe(filter, handler) {
      const subscription = { filter, handler };
      subscriptions.add(subscription);
      return () => subscriptions.delete(subscription);
    },

    publish(payload) {
      const event = { receivedAt: clock().toISOString(), ...payload };
      for (const { filter, handler } of subscriptions) {
        if (matches(filter, event)) handler(event);
      }
    },

    close() {
      subscriptions.clear();
    },
  };
}
