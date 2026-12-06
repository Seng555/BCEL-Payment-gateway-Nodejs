import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const SDK_ADAPTER_HINT =
  'The BCEL OnePay SDK is not part of this repository. Put the onepay.js file BCEL gave you at the path in ONEPAY_SDK_PATH ' +
  '(default vendor/onepay.js), or run with ONEPAY_MODE=mock to exercise the flow without the bank.';

export function createSdkOnepayClient({ sdkPath, merchantId, debug = false, terminalId, shopCode }) {
  let OnePay;

  try {
    ({ OnePay } = require(path.resolve(sdkPath)));
  } catch (error) {
    throw new Error(`${SDK_ADAPTER_HINT} (${error.message})`);
  }

  if (typeof OnePay !== 'function') {
    throw new Error(`The module at "${sdkPath}" does not export OnePay. ${SDK_ADAPTER_HINT}`);
  }

  const sdk = new OnePay(merchantId);
  if (debug) sdk.debug = true;

  return {
    mode: 'sdk',
    debug,

    getCode({ transactionId, invoiceId, amount, description, expireTimeMinutes }) {
      return new Promise((resolve, reject) => {
        try {
          sdk.getCode(
            {
              transactionid: transactionId,
              invoiceid: invoiceId ?? '',
              terminalid: terminalId,
              amount,
              description,
              expiretime: expireTimeMinutes,
            },
            (code) => {
              if (!code) {
                reject(new Error('OnePay returned an empty QR code'));
                return;
              }
              resolve(code);
            },
          );
        } catch (error) {
          reject(error);
        }
      });
    },

    subscribe(filter, handler) {
      sdk.subscribe(
        { uuid: filter.uuid ?? null, shopcode: filter.shopCode ?? shopCode ?? null, tid: filter.terminalId ?? terminalId },
        handler,
      );
      return () => {};
    },

    close() {},
  };
}
