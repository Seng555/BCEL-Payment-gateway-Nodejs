import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config/env.js';

const complete = {
  MCID: 'mch_test',
  MCC: '5732',
  SHOP_CODE: '12345678',
  CURRENCY: 'LAK',
  COUNTRY: 'LA',
  PROVINCE: 'VTE',
  TERMINAL_ID: 'T2_pro',
};

test('reports every missing variable in one error', () => {
  assert.throws(() => loadConfig({ PORT: '8080' }), {
    message: /Missing configuration: MCID, MCC, SHOP_CODE, CURRENCY, COUNTRY, PROVINCE, TERMINAL_ID/,
  });
});

test('defaults to mock mode, port 8080 and a 15 minute QR', () => {
  const config = loadConfig(complete);
  assert.equal(config.port, 8080);
  assert.equal(config.qrExpiryMinutes, 15);
  assert.equal(config.onepay.mode, 'mock');
  assert.equal(config.onepay.merchantId, 'mch_test');
});

test('uses the bank SDK path when ONEPAY_MODE=sdk', () => {
  const config = loadConfig({ ...complete, ONEPAY_MODE: 'sdk', ONEPAY_SDK_PATH: 'vendor/custom-onepay.js' });
  assert.equal(config.onepay.mode, 'sdk');
  assert.equal(config.onepay.sdkPath, 'vendor/custom-onepay.js');
});

test('rejects values it cannot use', () => {
  assert.throws(() => loadConfig({ ...complete, PORT: 'http' }), /PORT must be a positive integer/);
  assert.throws(() => loadConfig({ ...complete, QR_EXPIRY_MINUTES: '0' }), /QR_EXPIRY_MINUTES must be a positive integer/);
});
