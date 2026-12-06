import { Router } from 'express';
import QRCode from 'qrcode';

export function createPageRouter({ service, config }) {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const payment = await service.create({
        amount: Number(req.query.amount ?? 1),
        description: req.query.description ?? 'OnePay demo',
        invoiceId: req.query.invoiceId ?? null,
      });

      res.render('index', {
        payment: service.toPublic(payment),
        qrDataUrl: await QRCode.toDataURL(payment.code, { margin: 1, width: 250 }),
        merchantId: config.onepay.merchantId,
        mockMode: config.onepay.mode === 'mock',
        expiresAt: Date.parse(payment.expiresAt),
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
