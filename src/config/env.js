import process from 'node:process';
import { config as loadDotenv } from 'dotenv';

loadDotenv();

const REQUIRED = ['MCID', 'MCC', 'SHOP_CODE', 'CURRENCY', 'COUNTRY', 'PROVINCE', 'TERMINAL_ID'];

export function loadConfig(source = process.env) {
  const missing = REQUIRED.filter((key) => !source[key] || !String(source[key]).trim());
  if (missing.length > 0) {
    throw new Error(
      `Missing configuration: ${missing.join(', ')}. Copy .env.example to .env and fill in the values BCEL gave you.`,
    );
  }

  const port = Number(source.PORT ?? 8080);
  if (!Number.isInteger(port) || port <= 0) throw new Error('PORT must be a positive integer');

  const qrExpiryMinutes = Number(source.QR_EXPIRY_MINUTES ?? 15);
  if (!Number.isInteger(qrExpiryMinutes) || qrExpiryMinutes <= 0) {
    throw new Error('QR_EXPIRY_MINUTES must be a positive integer');
  }

  return {
    port,
    qrExpiryMinutes,
    onepay: {
      mode: source.ONEPAY_MODE === 'sdk' ? 'sdk' : 'mock',
      sdkPath: source.ONEPAY_SDK_PATH ?? 'vendor/onepay.js',
      debug: source.ONEPAY_DEBUG === 'true',
      merchantId: source.MCID,
      merchantCategoryCode: source.MCC,
      shopCode: source.SHOP_CODE,
      currency: source.CURRENCY,
      country: source.COUNTRY,
      province: source.PROVINCE,
      terminalId: source.TERMINAL_ID,
    },
  };
}
