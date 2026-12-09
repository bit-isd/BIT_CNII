import { INestApplication, VersioningType } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { json, urlencoded } from 'express';
import { env } from './common/env';
import { clientIpMiddleware } from './common/client-ip';

/** Shared HTTP configuration for the server and the e2e tests. */
export function configureApp(app: NestExpressApplication): INestApplication {
  const e = env();
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  // Behind reverse proxies: read the client IP from X-Forwarded-For, trusting exactly TRUST_PROXY hops.
  if (e.TRUST_PROXY > 0) app.set('trust proxy', e.TRUST_PROXY);
  // Or take it from a header the hosting platform sets (see CLIENT_IP_HEADERS).
  if (e.CLIENT_IP_HEADERS.length) app.use(clientIpMiddleware(e.CLIENT_IP_HEADERS));
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }, // API serves JSON/files only
      crossOriginResourcePolicy: { policy: 'same-origin' },
      hsts: e.NODE_ENV === 'production' ? { maxAge: 31536000, includeSubDomains: true } : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );
  app.use(cookieParser());
  app.use(json({ limit: '200kb' }));
  app.use(urlencoded({ extended: false, limit: '50kb' }));

  // Same-origin deployment is the default (Nginx serves the SPA and proxies /api). CORS only for listed origins.
  app.enableCors({
    origin: (origin, cb) => cb(null, !origin || e.corsOrigins.includes(origin)),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
    exposedHeaders: ['Content-Disposition'],
    maxAge: 600,
  });

  if (e.ENABLE_SWAGGER) {
    const config = new DocumentBuilder()
      .setTitle('BIT–CNII 2026 Registration API')
      .setDescription(
        'REST API for the BIT–CNII 2026 event website and stakeholder registration portal. ' +
          'Admin endpoints use the HTTP-only session cookie (bitcnii_sid) and require the X-CSRF-Token header on unsafe methods.',
      )
      .setVersion('1.0')
      .addCookieAuth('bitcnii_sid')
      .build();
    SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config), { jsonDocumentUrl: 'api/docs/openapi.json' });
  }
  return app;
}
