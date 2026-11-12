import 'dotenv/config';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import * as fs from 'fs';
import helmet from 'helmet';
import * as path from 'path';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { WEAK_SECRETS } from './config/configuration';

export function configureApp(app: NestExpressApplication) {
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());
}

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const secret = process.env.JWT_SECRET ?? '';
  if (WEAK_SECRETS.includes(secret) || secret.length < 32) {
    logger.error('JWT_SECRET must be set to a random value of at least 32 characters (see .env.example).');
    process.exit(1);
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Behind a hosting proxy (Render, Railway) the real client IP is in X-Forwarded-For.
  app.set(
    'trust proxy',
    process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY : 'loopback',
  );
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org', 'https://*.basemaps.cartocdn.com'],
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: ["'self'"],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", 'data:'],
        },
      },
      crossOriginEmbedderPolicy: false,
      // Map tile servers expect a Referer header; keep the origin only.
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );
  const origins = (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(',').map((s) => s.trim());
  app.enableCors({ origin: origins, credentials: false });
  configureApp(app);

  // Serve the built web app from the same origin, with SPA fallback.
  const webDist = process.env.WEB_DIST ?? path.resolve(process.cwd(), '..', 'web', 'dist');
  if (fs.existsSync(path.join(webDist, 'index.html'))) {
    app.useStaticAssets(webDist, { index: false, maxAge: '1h' });
    const index = path.join(webDist, 'index.html');
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(index);
    });
    logger.log(`Serving web app from ${webDist}`);
  } else {
    logger.warn('Web app not built yet (run "npm run build" in /web). API only.');
  }

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  logger.log(`CPE Platform running on http://localhost:${port}`);
  if (!process.env.GEMINI_API_KEY) {
    logger.warn(
      'GEMINI_API_KEY is not set: photo classification will report "AI unavailable" and ask for manual selection.',
    );
  }
}

if (require.main === module) bootstrap();
