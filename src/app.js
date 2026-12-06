import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import morgan from 'morgan';
import { createApiRouter } from './routes/api.js';
import { createPageRouter } from './routes/pages.js';
import { NotFoundError, ValidationError } from './domain/payments.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function createApp({ service, config, logRequests = true }) {
  const app = express();

  app.set('view engine', 'ejs');
  app.set('views', path.join(projectRoot, 'views'));
  app.disable('x-powered-by');

  if (logRequests) app.use(morgan('tiny'));
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use(express.static(path.join(projectRoot, 'public')));

  app.use('/api', createApiRouter({ service }));
  app.use('/', createPageRouter({ service, config }));

  app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
      res.status(404).json({ error: 'not found' });
      return;
    }
    res.status(404).render('error', { status: 404, message: 'Page not found' });
  });

  app.use((error, req, res, next) => {
    const status = error instanceof ValidationError ? 400 : error instanceof NotFoundError ? 404 : 500;
    if (status === 500) console.error(error);

    if (req.path.startsWith('/api/')) {
      res.status(status).json({ error: status === 500 ? 'internal error' : error.message });
      return;
    }

    res.status(status).render('error', { status, message: status < 500 ? error.message : 'Something went wrong' });
  });

  return app;
}
