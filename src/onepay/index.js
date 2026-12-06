import { createMockOnepayClient } from './mock-client.js';
import { createSdkOnepayClient } from './sdk-client.js';

export function createOnepayClient(config) {
  return config.mode === 'sdk' ? createSdkOnepayClient(config) : createMockOnepayClient(config);
}
