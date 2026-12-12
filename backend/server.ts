import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import {
  apiSecurityHeaders,
  createRateLimiter,
  globalSecurityHeaders,
} from './middleware/security.ts';
import { syncRuntimeServerCatalog } from './services/catalog.ts';
import { warmDarajaAccessToken } from './services/mpesa.ts';
import { getRedisCacheStatus } from './services/redisCache.ts';
import { listAdminBooks, listAdminOffers } from './services/supabase.ts';
import { createAdminRouter } from './routes/admin.ts';
import { createAudioRouter } from './routes/audio.ts';
import { createAuthRouter } from './routes/auth.ts';
import { createAnalyticsRouter, createCatalogRouter } from './routes/catalog.ts';
import { createCurrencyRouter } from './routes/currency.ts';
import { createDownloadsRouter } from './routes/downloads.ts';
import { createGeoRouter } from './routes/geo.ts';
import { createNewsletterRouter } from './routes/newsletter.ts';
import { createOrdersRouter } from './routes/orders.ts';
import { createPaymentsRouter } from './routes/payments.ts';
import {
  getOriginFromRequest,
  injectSeoIntoHtml,
  renderRobotsTxt,
  renderSitemapTxt,
  renderSitemapXml,
  resolveSeoPayloadForRequest,
} from './services/seo.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '.env') });
const PORT = Number(process.env.PORT || 3000);

let cachedIndexTemplate: { path: string; mtimeMs: number; html: string } | null = null;

function readIndexHtmlTemplate(indexPath: string): string | null {
  if (!fs.existsSync(indexPath)) return null;
  const stat = fs.statSync(indexPath);
  if (
    cachedIndexTemplate &&
    cachedIndexTemplate.path === indexPath &&
    cachedIndexTemplate.mtimeMs === stat.mtimeMs
  ) {
    return cachedIndexTemplate.html;
  }
  const html = fs.readFileSync(indexPath, 'utf-8');
  cachedIndexTemplate = { path: indexPath, mtimeMs: stat.mtimeMs, html };
  return html;
}

function isHtmlNavigationPath(pathname: string): boolean {
  if (
    pathname.startsWith('/api/') ||
    pathname === '/api' ||
    pathname.startsWith('/src/') ||
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/@') ||
    pathname.startsWith('/node_modules/')
  ) {
    return false;
  }
  return !/\.[a-z0-9]{1,8}$/i.test(pathname);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  app.use(globalSecurityHeaders);
  app.use('/api', apiSecurityHeaders);
  app.use(
    '/api',
    createRateLimiter({ windowMs: 60_000, maxRequests: 120, keyPrefix: 'api-general' })
  );
  app.use(
    '/api/payments/mpesa/initiate',
    createRateLimiter({ windowMs: 60_000, maxRequests: 10, keyPrefix: 'mpesa-init' })
  );
  app.use(
    '/api/payments/flutterwave/initiate',
    createRateLimiter({ windowMs: 60_000, maxRequests: 12, keyPrefix: 'flw-init' })
  );
  app.use(
    '/api/currency/quote',
    createRateLimiter({ windowMs: 60_000, maxRequests: 30, keyPrefix: 'quote' })
  );
  app.use(
    '/api/analytics/event',
    createRateLimiter({ windowMs: 60_000, maxRequests: 40, keyPrefix: 'analytics' })
  );
  app.use(
    '/api/audio/speak',
    createRateLimiter({ windowMs: 60_000, maxRequests: 45, keyPrefix: 'audio-speak' })
  );
  app.use(
    '/api/newsletter/subscribe',
    createRateLimiter({ windowMs: 60_000, maxRequests: 10, keyPrefix: 'newsletter-sub' })
  );
  app.use(
    '/api/newsletter/unsubscribe',
    createRateLimiter({ windowMs: 60_000, maxRequests: 15, keyPrefix: 'newsletter-unsub' })
  );
  app.use('/api/admin/upload', express.json({ limit: '100mb' }));
  app.use('/api', (req, res, next) => {
    if (req.path === '/admin/upload') {
      next();
      return;
    }
    express.json({ limit: '512kb' })(req, res, next);
  });

  app.get('/robots.txt', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(renderRobotsTxt(getOriginFromRequest(req)));
  });

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(renderSitemapXml(getOriginFromRequest(req)));
  });

  app.get('/sitemap.txt', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(renderSitemapTxt(getOriginFromRequest(req)));
  });

  app.get('/api/cache/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getRedisCacheStatus());
  });

  app.use('/api/auth', createAuthRouter());
  app.use('/api/audio', createAudioRouter());
  app.use('/api/admin', createAdminRouter());
  app.use('/api/catalog', createCatalogRouter());
  app.use('/api/analytics', createAnalyticsRouter());
  app.use('/api/geo', createGeoRouter());
  app.use('/api/newsletter', createNewsletterRouter());
  app.use('/api/currency', createCurrencyRouter());
  app.use('/api/orders', createOrdersRouter());
  app.use('/api/downloads', createDownloadsRouter());
  app.use('/api', createPaymentsRouter());

  const distDir = path.resolve(__dirname, '../frontend/dist');
  if (process.env.NODE_ENV === 'production' || fs.existsSync(distDir)) {
    app.use(
      express.static(distDir, {
        index: false,
        etag: true,
        lastModified: true,
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.includes('/assets/') && !normalized.includes('/src/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader(
              'Cache-Control',
              'public, max-age=86400, stale-while-revalidate=604800'
            );
          }
        },
      })
    );
    app.get('*', (req, res) => {
      if (!isHtmlNavigationPath(req.path)) {
        res.status(404).end();
        return;
      }
      const indexPath = path.join(distDir, 'index.html');
      const rawHtml = readIndexHtmlTemplate(indexPath);
      if (!rawHtml) {
        res.status(404).send('Not Found');
        return;
      }
      const seo = resolveSeoPayloadForRequest(req);
      const finalHtml = injectSeoIntoHtml(rawHtml, seo);
      res.status(200);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('X-Robots-Tag', seo.xRobotsTag);
      res.setHeader(
        'Cache-Control',
        seo.indexable ? 'public, max-age=60, stale-while-revalidate=300' : 'no-store, private'
      );
      res.send(finalHtml);
    });
  } else {
    app.get('*', (req, res) => {
      if (!isHtmlNavigationPath(req.path)) {
        res.status(404).end();
        return;
      }
      res.status(200).json({
        status: 'ok',
        message: 'Backend API is running. Start the frontend dev server with: cd frontend && npm run dev',
      });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MeLibrary server running on port ${PORT}`);
    void warmDarajaAccessToken();
    void Promise.all([listAdminBooks(), listAdminOffers()])
      .then(([books, offers]) => {
        syncRuntimeServerCatalog(books, offers);
      })
      .catch(() => {
        // Catalog will sync on first /api/catalog request
      });
  });
}

void startServer();
