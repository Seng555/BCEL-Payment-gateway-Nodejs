import { Router } from 'express';

export function createApiRouter({ service }) {
  const router = Router();

  router.post('/payments', async (req, res, next) => {
    try {
      const payment = await service.create({
        amount: req.body?.amount,
        description: req.body?.description,
        invoiceId: req.body?.invoiceId,
      });
      res.status(201).json(service.toPublic(payment));
    } catch (error) {
      next(error);
    }
  });

  router.get('/payments/:id', (req, res, next) => {
    try {
      res.json(service.toPublic(service.get(req.params.id)));
    } catch (error) {
      next(error);
    }
  });

  router.post('/payments/:id/simulate', (req, res, next) => {
    try {
      res.json(service.toPublic(service.simulatePayment(req.params.id)));
    } catch (error) {
      next(error);
    }
  });

  return router;
}
