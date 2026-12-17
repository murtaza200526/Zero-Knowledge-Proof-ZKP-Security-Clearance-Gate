import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { errorHandler, notFound } from './errors.js';
import { createAuth } from './auth.js';
import { publicRoutes } from './routes/public.js';
import { relayRoutes } from './routes/relay.js';
import { authRoutes } from './routes/auth.js';
import { adminRoutes } from './routes/admin.js';
import { archiveRoutes } from './routes/archive.js';

const limiter = (windowMs, limit, message) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    // Counters live in memory only; client IPs are never written to disk or logs.
    handler: (_req, res) => res.status(429).json({ error: { code: 'rate_limited', message } }),
  });

export function createApp({ config, db, chain, zk, logger, rateLimits = {} }) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(
    cors({
      origin(origin, cb) {
        // Same-origin and non-browser requests have no Origin header.
        if (!origin || config.corsOrigins.includes(origin)) return cb(null, true);
        return cb(null, false);
      },
      methods: ['GET', 'POST'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: '32kb', strict: true }));

  // Minimal request log: method, route and status. No IPs, query strings or bodies.
  app.use((req, res, next) => {
    const started = performance.now();
    res.on('finish', () => {
      logger.debug({ method: req.method, path: req.baseUrl + (req.route?.path ?? ''), status: res.statusCode, ms: Math.round(performance.now() - started) }, 'request');
    });
    next();
  });

  const limits = {
    global: limiter(15 * 60_000, rateLimits.global ?? 600, 'Too many requests. Slow down and try again shortly.'),
    relay: limiter(60_000, rateLimits.relay ?? 10, 'Too many proofs submitted. Wait a minute and try again.'),
    auth: limiter(60_000, rateLimits.auth ?? 20, 'Too many sign-in attempts. Wait a minute and try again.'),
    lookup: limiter(60_000, rateLimits.lookup ?? 30, 'Too many credential lookups. Wait a minute and try again.'),
  };

  const auth = createAuth({ db, chain, secret: config.jwtSecret });
  const deps = { db, chain, zk, config, logger, auth, limits };

  const api = express.Router();
  api.use(limits.global);
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use('/', publicRoutes(deps));
  api.use('/relay', relayRoutes(deps));
  api.use('/auth', authRoutes(deps));
  api.use('/admin', adminRoutes(deps));
  api.use('/archive', archiveRoutes(deps));
  api.use((_req, _res, next) => next(notFound('not_found', 'No such API route.')));

  app.use('/api', api);
  app.use((_req, res) => res.status(404).json({ error: { code: 'not_found', message: 'Not found.' } }));
  app.use(errorHandler(logger));
  return app;
}
