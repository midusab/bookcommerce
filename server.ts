import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

const MPESA_COUNTRY_CODES = new Set([
  'KE',
  'TZ',
  'UG',
  'RW',
  'ET',
  'MZ',
  'CD',
  'LS',
  'GH',
  'EG',
]);

const COUNTRY_NAMES: Record<string, string> = {
  KE: 'Kenya',
  TZ: 'Tanzania',
  UG: 'Uganda',
  RW: 'Rwanda',
  ET: 'Ethiopia',
  MZ: 'Mozambique',
  CD: 'DR Congo',
  LS: 'Lesotho',
  GH: 'Ghana',
  EG: 'Egypt',
  US: 'United States',
  GB: 'United Kingdom',
  CA: 'Canada',
  DE: 'Germany',
  FR: 'France',
  NG: 'Nigeria',
  ZA: 'South Africa',
  IN: 'India',
  JP: 'Japan',
  AU: 'Australia',
};

const DIAL_PREFIX_BY_COUNTRY: Record<string, string> = {
  KE: '+254',
  TZ: '+255',
  UG: '+256',
  RW: '+250',
  ET: '+251',
  MZ: '+258',
  CD: '+243',
  LS: '+266',
  GH: '+233',
  EG: '+20',
  US: '+1',
  CA: '+1',
  GB: '+44',
  DE: '+49',
  FR: '+33',
  NG: '+234',
  ZA: '+27',
  IN: '+91',
  JP: '+81',
  AU: '+61',
};

function isPrivateOrLocalIp(ip: string): boolean {
  const cleaned = ip.replace(/^::ffff:/, '').trim();
  if (!cleaned) return true;
  if (cleaned === '127.0.0.1' || cleaned === '::1' || cleaned === 'localhost') return true;
  if (cleaned.startsWith('10.') || cleaned.startsWith('192.168.') || cleaned.startsWith('169.254.')) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(cleaned)) return true;
  if (cleaned.startsWith('fc') || cleaned.startsWith('fd') || cleaned.startsWith('fe80:')) {
    return true;
  }
  return false;
}

function extractClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0]
      : req.ip || req.socket.remoteAddress || '';
  return raw.replace(/^::ffff:/, '').trim();
}

function extractProxyCountry(req: Request): string {
  const candidates = [
    req.headers['cf-ipcountry'],
    req.headers['x-vercel-ip-country'],
    req.headers['x-appengine-country'],
    req.headers['x-country-code'],
  ];
  for (const val of candidates) {
    const code = (Array.isArray(val) ? val[0] : val || '').trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(code) && code !== 'ZZ' && code !== 'XX') {
      return code;
    }
  }
  return '';
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = 2600
): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}

function formatGeoPayload(params: {
  detected: boolean;
  countryCode: string;
  countryName?: string;
  city?: string;
  region?: string;
  source: string;
}) {
  const code = (params.countryCode || 'US').toUpperCase();
  return {
    detected: params.detected,
    countryCode: code,
    countryName: params.countryName || COUNTRY_NAMES[code] || code,
    city: params.city,
    region: params.region,
    mpesaSupported: MPESA_COUNTRY_CODES.has(code),
    dialPrefix: DIAL_PREFIX_BY_COUNTRY[code] || '+1',
    source: params.source,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);

  app.get('/api/geo', async (req: Request, res: Response) => {
    try {
      const headerCountry = extractProxyCountry(req);
      if (headerCountry) {
        res.json(
          formatGeoPayload({
            detected: true,
            countryCode: headerCountry,
            source: 'backend-header',
          })
        );
        return;
      }

      const clientIp = extractClientIp(req);
      if (!isPrivateOrLocalIp(clientIp)) {
        try {
          const data = await fetchJsonWithTimeout(
            `https://ipapi.co/${encodeURIComponent(clientIp)}/json/`
          );
          const code = typeof data.country_code === 'string' ? data.country_code : '';
          if (code && /^[A-Z]{2}$/i.test(code)) {
            res.json(
              formatGeoPayload({
                detected: true,
                countryCode: code,
                countryName:
                  typeof data.country_name === 'string' ? data.country_name : undefined,
                city: typeof data.city === 'string' ? data.city : undefined,
                region: typeof data.region === 'string' ? data.region : undefined,
                source: 'backend-ip',
              })
            );
            return;
          }
        } catch {
          // Try secondary server-side IP provider
        }

        try {
          const data = await fetchJsonWithTimeout(
            `https://ipwho.is/${encodeURIComponent(clientIp)}`
          );
          const code = typeof data.country_code === 'string' ? data.country_code : '';
          if (data.success !== false && code && /^[A-Z]{2}$/i.test(code)) {
            res.json(
              formatGeoPayload({
                detected: true,
                countryCode: code,
                countryName: typeof data.country === 'string' ? data.country : undefined,
                city: typeof data.city === 'string' ? data.city : undefined,
                region: typeof data.region === 'string' ? data.region : undefined,
                source: 'backend-ip',
              })
            );
            return;
          }
        } catch {
          // Fall through to client fallback signal
        }
      }

      res.json({ detected: false, source: 'unresolvable' });
    } catch {
      res.json({ detected: false, source: 'error' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Not Found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MeLibrary server running on port ${PORT}`);
  });
}

void startServer();
