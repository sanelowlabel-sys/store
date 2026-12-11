import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import renderHandler, {
  getBaseUrl,
  validateSeoOrigin,
  getRobotsDirective,
  isPreviewDeployment,
  generateProductSchema,
  generateCollectionSchema,
  generateBreadcrumbSchema,
  renderFullHtmlDocument,
  escapeXml,
  serializeJsonLd,
} from '../api/render';
import sitemapHandler, {
  getBaseUrl as getSitemapBaseUrl,
  validateSeoOrigin as validateSitemapSeoOrigin,
  formatValidSitemapDate,
  MAX_PRODUCT_PAGES,
} from '../api/sitemap';
import robotsHandler, {
  getBaseUrl as getRobotsBaseUrl,
  validateSeoOrigin as validateRobotsSeoOrigin,
} from '../api/robots';
import { getTrustedSiteUrl } from '../api/auth';
import vercelConfig from '../vercel.json';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  parseUrlRoute,
  bindBrowserPopState,
  buildOrderDetailPath,
  detectClientRobotsContext,
  resolveClientRobotsDirective,
  setDocumentRobotsMeta,
} from '../src/lib/routes';
import { NotFoundPage } from '../src/components/NotFoundPage';
import { CollectionPage, shouldHideCollectionHeading } from '../src/components/CollectionPage';

// Helper to create a mock HTTP request and response
function createMockHttp({
  method = 'GET',
  url = '/',
  headers = {},
}: {
  method?: string;
  url?: string;
  headers?: Record<string, string>;
} = {}) {
  const req: any = {
    method,
    url,
    headers: { ...headers },
  };

  const resState = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: '',
  };

  const res: any = {
    get statusCode() {
      return resState.statusCode;
    },
    set statusCode(code: number) {
      resState.statusCode = code;
    },
    setHeader(key: string, value: string) {
      resState.headers[key.toLowerCase()] = value;
    },
    getHeader(key: string) {
      return resState.headers[key.toLowerCase()];
    },
    end(chunk?: string) {
      if (chunk) resState.body += chunk;
    },
  };

  return { req, res, resState };
}

describe('Technical SEO, Structured Data & Routing Tests', () => {
  const origEnv = process.env.VERCEL_ENV;
  const origSiteUrl = process.env.SITE_URL;

  test('1. Base URL defaults to https://shop.sanelowmusiclabel.co.za and is configurable', () => {
    delete process.env.SITE_URL;
    delete process.env.VITE_SITE_URL;
    assert.equal(getBaseUrl(), 'https://shop.sanelowmusiclabel.co.za');

    process.env.SITE_URL = 'https://custom.sanelow.com/';
    assert.equal(getBaseUrl(), 'https://custom.sanelow.com'); // Trailing slash stripped
    delete process.env.SITE_URL;
  });

  test('2. Distinguish preview from production using VERCEL_ENV and do not treat every *.vercel.app as preview', () => {
    // 1) Explicit VERCEL_ENV=preview -> ALWAYS preview
    process.env.VERCEL_ENV = 'preview';
    assert.equal(isPreviewDeployment('any-host.com'), true);
    let directive = getRobotsDirective('any-host.com');
    assert.match(directive.metaTag, /noindex,\s*nofollow/);
    assert.equal(directive.headerValue, 'noindex, nofollow');

    // 2) Explicit VERCEL_ENV=production -> NOT preview even on vercel.app default project alias!
    process.env.VERCEL_ENV = 'production';
    assert.equal(isPreviewDeployment('sanelow-merch.vercel.app'), false);
    assert.equal(isPreviewDeployment('shop.sanelowmusiclabel.co.za'), false);
    directive = getRobotsDirective('shop.sanelowmusiclabel.co.za');
    assert.match(directive.metaTag, /index,\s*follow/);
    assert.equal(directive.headerValue, 'index, follow');

    // 3) When VERCEL_ENV is undefined, preview subdomains like -git- or preview are detected
    delete process.env.VERCEL_ENV;
    assert.equal(isPreviewDeployment('sanelow-merch-git-feature-preview.vercel.app'), true);
    assert.equal(isPreviewDeployment('localhost:3000'), true);
    assert.equal(isPreviewDeployment('shop.sanelowmusiclabel.co.za'), false);

    process.env.VERCEL_ENV = origEnv;
  });

  test('3. Canonical URLs are NEVER set to preview domains', () => {
    delete process.env.SITE_URL;
    delete process.env.VITE_SITE_URL;
    process.env.VERCEL_ENV = 'preview';

    const html = renderFullHtmlDocument({
      title: 'Heavyweight Hoodie | Sanelow',
      description: 'Authentic Sanelow piece.',
      canonicalUrl: `${getBaseUrl()}/products/heavyweight-hoodie-black`,
      host: 'sanelow-abc123-preview.vercel.app',
      bodyHtml: '<p>Test</p>',
    });

    // Must be canonicalised to https://shop.sanelowmusiclabel.co.za, never vercel.app
    assert.match(html, /<link rel="canonical" href="https:\/\/shop\.sanelowmusiclabel\.co\.za\/products\/heavyweight-hoodie-black" \/>/);
    assert.doesNotMatch(html, /href=".*\.vercel\.app/);
    // Preview host triggers noindex in HTML
    assert.match(html, /<meta name="robots" content="noindex, nofollow" \/>/);

    process.env.VERCEL_ENV = origEnv;
  });

  test('4. Truthful ProductGroup and Product variant structured data for multi-variant products', () => {
    const mockMultiVariantProduct = {
      id: 'gid://shopify/Product/1',
      title: 'Sanelow Archive Heavyweight Hoodie',
      handle: 'sanelow-archive-heavyweight-hoodie',
      description: 'Heavyweight 450 GSM fleece hoodie made in Cape Town.',
      vendor: 'Sanelow Label Merch',
      options: [
        { name: 'Size', values: ['M', 'L'] },
      ],
      images: {
        edges: [
          { node: { url: 'https://cdn.shopify.com/s/files/hoodie-front.jpg' } },
        ],
      },
      variants: {
        edges: [
          {
            node: {
              id: 'gid://shopify/ProductVariant/101',
              title: 'M / Black',
              availableForSale: true,
              sku: 'SNLW-HD-001-M',
              price: { amount: '1299.00', currencyCode: 'ZAR' },
              selectedOptions: [{ name: 'Size', value: 'M' }],
            },
          },
          {
            node: {
              id: 'gid://shopify/ProductVariant/102',
              title: 'L / Black',
              availableForSale: false,
              sku: 'SNLW-HD-001-L',
              price: { amount: '1299.00', currencyCode: 'ZAR' },
              selectedOptions: [{ name: 'Size', value: 'L' }],
            },
          },
        ],
      },
    };

    const schema = generateProductSchema(mockMultiVariantProduct, 'https://shop.sanelowmusiclabel.co.za');

    assert.equal(schema['@context'], 'https://schema.org');
    // Multi-variant uses ProductGroup according to Google Search Central
    assert.equal(schema['@type'], 'ProductGroup');
    assert.equal(schema.name, 'Sanelow Archive Heavyweight Hoodie');
    assert.equal(schema.url, 'https://shop.sanelowmusiclabel.co.za/products/sanelow-archive-heavyweight-hoodie');
    assert.deepEqual(schema.variesBy, ['https://schema.org/size']);
    assert.equal(schema.brand?.name, 'Sanelow Label Merch');

    // Verify variants under hasVariant
    assert.equal(Array.isArray(schema.hasVariant), true);
    assert.equal(schema.hasVariant.length, 2);

    const v1 = schema.hasVariant[0];
    assert.equal(v1['@type'], 'Product');
    assert.equal(v1.sku, 'SNLW-HD-001-M');
    assert.equal(v1.size, 'M');
    assert.equal(v1.offers.price, '1299.00');
    assert.equal(v1.offers.priceCurrency, 'ZAR');
    assert.equal(v1.offers.availability, 'https://schema.org/InStock');

    const v2 = schema.hasVariant[1];
    assert.equal(v2['@type'], 'Product');
    assert.equal(v2.sku, 'SNLW-HD-001-L');
    assert.equal(v2.size, 'L');
    assert.equal(v2.offers.availability, 'https://schema.org/OutOfStock');

    // Strict truthful check: no fabricated reviews or ratings
    assert.equal(schema.aggregateRating, undefined);
    assert.equal(schema.review, undefined);
  });

  test('5. Single-variant products output schema.org/Product with Offer', () => {
    const mockSingleProduct = {
      title: 'Sanelow Enamel Pin',
      handle: 'sanelow-enamel-pin',
      description: 'Exclusive enamel pin badge.',
      vendor: 'Sanelow Label Merch',
      variants: {
        edges: [
          {
            node: {
              id: 'gid://shopify/ProductVariant/201',
              title: 'Default Title',
              availableForSale: true,
              sku: 'SNLW-PIN-01',
              price: { amount: '150.00', currencyCode: 'ZAR' },
            },
          },
        ],
      },
    };

    const schema = generateProductSchema(mockSingleProduct, 'https://shop.sanelowmusiclabel.co.za');
    assert.equal(schema['@context'], 'https://schema.org');
    assert.equal(schema['@type'], 'Product');
    assert.equal(schema.name, 'Sanelow Enamel Pin');
    assert.equal(schema.offers['@type'], 'Offer');
    assert.equal(schema.offers.price, '150.00');
    assert.equal(schema.offers.priceCurrency, 'ZAR');
    assert.equal(schema.offers.availability, 'https://schema.org/InStock');
  });

  test('6. Truthful CollectionPage JSON-LD schema with ItemList', () => {
    const mockCollection = {
      title: 'Heavyweight Fleece Drop',
      handle: 'heavyweight-fleece',
      description: 'Curated heavyweight fleece essentials.',
      products: {
        edges: [
          { node: { title: 'Boxy Hoodie', handle: 'boxy-hoodie' } },
          { node: { title: 'Fleece Sweatpant', handle: 'fleece-sweatpant' } },
        ],
      },
    };

    const schema = generateCollectionSchema(mockCollection, 'https://shop.sanelowmusiclabel.co.za');
    assert.equal(schema['@context'], 'https://schema.org');
    assert.equal(schema['@type'], 'CollectionPage');
    assert.equal(schema.name, 'Heavyweight Fleece Drop');
    assert.equal(schema.mainEntity['@type'], 'ItemList');
    assert.equal(schema.mainEntity.itemListElement.length, 2);
    assert.equal(schema.mainEntity.itemListElement[0].url, 'https://shop.sanelowmusiclabel.co.za/products/boxy-hoodie');
  });

  test('7. BreadcrumbList JSON-LD schema contains correct positional hierarchy', () => {
    const breadcrumbs = generateBreadcrumbSchema([
      { name: 'Home', url: 'https://shop.sanelowmusiclabel.co.za/' },
      { name: 'Collections', url: 'https://shop.sanelowmusiclabel.co.za/#catalog' },
      { name: 'Tour Cap', url: 'https://shop.sanelowmusiclabel.co.za/products/tour-cap' },
    ]);

    assert.equal(breadcrumbs['@context'], 'https://schema.org');
    assert.equal(breadcrumbs['@type'], 'BreadcrumbList');
    assert.equal(breadcrumbs.itemListElement.length, 3);
    assert.equal(breadcrumbs.itemListElement[0].position, 1);
    assert.equal(breadcrumbs.itemListElement[0].name, 'Home');
    assert.equal(breadcrumbs.itemListElement[2].position, 3);
    assert.equal(breadcrumbs.itemListElement[2].name, 'Tour Cap');
  });

  test('8. Safe escaping of content in XML, HTML and JSON-LD', () => {
    // XML escaping
    const unsafeXml = '<hello> & "world" \'test\'';
    assert.equal(escapeXml(unsafeXml), '&lt;hello&gt; &amp; &quot;world&quot; &apos;test&apos;');

    // JSON-LD script breakout prevention
    const unsafeJson = { title: '</script><script>alert(1)</script>' };
    const serialized = serializeJsonLd(unsafeJson);
    assert.doesNotMatch(serialized, /<\/script>/);
    assert.match(serialized, /\\u003c\/script\\u003e/);
  });

  test('9. robots.txt on production allows general indexing, excludes sensitive paths, and links sitemap', async () => {
    process.env.VERCEL_ENV = 'production';
    const { req, res, resState } = createMockHttp({
      url: '/robots.txt',
      headers: { host: 'shop.sanelowmusiclabel.co.za' },
    });

    await robotsHandler(req, res);

    assert.equal(resState.statusCode, 200);
    assert.match(resState.headers['content-type'], /text\/plain/);
    assert.match(resState.body, /Disallow: \/cart/);
    assert.match(resState.body, /Disallow: \/checkout/);
    assert.match(resState.body, /Disallow: \/account/);
    assert.match(resState.body, /Disallow: \/api\//);
    assert.match(resState.body, /Disallow: \/\*\?\*q=/);
    assert.match(resState.body, /Sitemap: https:\/\/shop\.sanelowmusiclabel\.co\.za\/sitemap\.xml/);

    process.env.VERCEL_ENV = origEnv;
  });

  test('10. robots.txt on preview deployments completely blocks indexing with Disallow: / and X-Robots-Tag', async () => {
    process.env.VERCEL_ENV = 'preview';
    const { req, res, resState } = createMockHttp({
      url: '/robots.txt',
      headers: { host: 'sanelow-merchant-preview-deploy.vercel.app' },
    });

    await robotsHandler(req, res);

    assert.equal(resState.statusCode, 200);
    assert.equal(resState.headers['x-robots-tag'], 'noindex, nofollow');
    assert.match(resState.body, /Disallow: \/\n/);

    process.env.VERCEL_ENV = origEnv;
  });

  test('11. sitemap.xml generates valid XML and excludes cart/account/search query strings', async () => {
    await withEnv(
      {
        VERCEL_ENV: 'production',
        SITE_URL: undefined,
        VITE_SITE_URL: undefined,
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test-public-token',
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
      },
      async () => {
        await withFetchMock(
          (async (_url, init) => {
            const query = String(JSON.parse(String(init?.body || '{}')).query || '');
            const data = query.includes('SitemapProducts')
              ? {
                  products: {
                    pageInfo: { hasNextPage: false, endCursor: null },
                    edges: [{ node: { handle: 'hoodie', updatedAt: '2026-10-01T10:00:00Z' } }],
                  },
                }
              : {
                  collections: {
                    pageInfo: { hasNextPage: false, endCursor: null },
                    edges: [{ node: { handle: 'fleece', updatedAt: '2026-10-01T10:00:00Z' } }],
                  },
                };
            return new Response(JSON.stringify({ data }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }) as typeof globalThis.fetch,
          async () => {
            const { req, res, resState } = createMockHttp({
              url: '/sitemap.xml',
              headers: { host: 'shop.sanelowmusiclabel.co.za' },
            });

            await sitemapHandler(req, res);

            assert.equal(resState.statusCode, 200);
            assert.match(resState.headers['content-type'], /application\/xml/);
            assert.match(resState.body, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
            assert.match(resState.body, /<loc>https:\/\/shop\.sanelowmusiclabel\.co\.za\/<\/loc>/);
            // Must NOT contain cart, checkout, or query parameters
            assert.doesNotMatch(resState.body, /\/cart/);
            assert.doesNotMatch(resState.body, /\/checkout/);
            assert.doesNotMatch(resState.body, /\/account/);
            assert.doesNotMatch(resState.body, /\?q=/);
          }
        );
      }
    );
  });

  test('12. Vercel rewrites route /sitemap.xml, /robots.txt, /products/:handle, and /collections/:handle', () => {
    const sitemapRule = vercelConfig.rewrites.find((r: any) => r.source === '/sitemap.xml');
    assert.equal(sitemapRule?.destination, '/api/sitemap');

    const robotsRule = vercelConfig.rewrites.find((r: any) => r.source === '/robots.txt');
    assert.equal(robotsRule?.destination, '/api/robots');

    const productRule = vercelConfig.rewrites.find((r: any) => r.source === '/products/:handle');
    assert.equal(productRule?.destination, '/api/render?type=product&handle=:handle');

    const collectionRule = vercelConfig.rewrites.find((r: any) => r.source === '/collections/:handle');
    assert.equal(collectionRule?.destination, '/api/render?type=collection&handle=:handle');

    const rootSpaRule = vercelConfig.rewrites.find((r: any) => r.source === '/');
    assert.equal(rootSpaRule?.destination, '/index');

    const staleHtmlFallback = vercelConfig.rewrites.find((r: any) => r.destination === '/index.html');
    assert.equal(staleHtmlFallback, undefined);

    const notFoundCatchAll = vercelConfig.rewrites.find(
      (r: any) => r.destination === '/api/render?type=not-found'
    );
    assert.ok(notFoundCatchAll, 'Unknown-route catch-all to /api/render?type=not-found must exist');
  });

  test('13. render handler serves homepage SSR with 200 and Organization/WebSite schema', async () => {
    process.env.VERCEL_ENV = 'production';
    const { req, res, resState } = createMockHttp({
      url: '/api/render',
      headers: { host: 'shop.sanelowmusiclabel.co.za' },
    });

    await renderHandler(req, res);

    assert.equal(resState.statusCode, 200);
    assert.match(resState.headers['content-type'], /text\/html/);
    assert.equal(resState.headers['x-robots-tag'], 'index, follow');
    assert.match(resState.body, /<title>Sanelow Merchant Store \| Official Streetwear &amp; Merch<\/title>/);
    assert.match(resState.body, /<link rel="canonical" href="https:\/\/shop\.sanelowmusiclabel\.co\.za" \/>/);
    assert.match(resState.body, /<meta property="og:site_name" content="Sanelow Merchant Store" \/>/);
    assert.match(resState.body, /"name":\s*"Sanelow Merchant Store"/);

    process.env.VERCEL_ENV = origEnv;
  });

  test('14. render handler applies X-Robots-Tag: noindex, nofollow on preview deployments', async () => {
    process.env.VERCEL_ENV = 'preview';
    const { req, res, resState } = createMockHttp({
      url: '/api/render',
      headers: { host: 'sanelow-abc123-preview.vercel.app' },
    });

    await renderHandler(req, res);

    assert.equal(resState.statusCode, 200);
    assert.equal(resState.headers['x-robots-tag'], 'noindex, nofollow');
    assert.match(resState.body, /<meta name="robots" content="noindex, nofollow" \/>/);

    process.env.VERCEL_ENV = origEnv;
  });
});

async function withEnv(
  overrides: Record<string, string | undefined>,
  fn: () => Promise<void> | void
) {
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(overrides)) {
    previous.set(key, process.env[key]);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  try {
    await fn();
  } finally {
    for (const [key, prev] of previous.entries()) {
      if (prev === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = prev;
      }
    }
  }
}

async function withFetchMock(
  mockFetch: typeof globalThis.fetch,
  fn: () => Promise<void>
) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockFetch;
  try {
    await fn();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

describe('Pass 1: Canonical SEO Origin Consistency & Validation', () => {
  const PREVIEW_HOST = 'store-git-recovery-design-review-sanelows-projects.vercel.app';
  const PREVIEW_ORIGIN = `https://${PREVIEW_HOST}`;
  const PROD_ORIGIN = 'https://shop.sanelowmusiclabel.co.za';

  test('15. Preview separates SEO origin (Production) from auth getTrustedSiteUrl() (Preview)', async () => {
    await withEnv(
      {
        VERCEL_ENV: 'preview',
        SITE_URL: PREVIEW_ORIGIN,
        VITE_SITE_URL: PREVIEW_ORIGIN,
      },
      () => {
        assert.equal(getBaseUrl(PREVIEW_HOST), PROD_ORIGIN);
        assert.equal(getRobotsBaseUrl(PREVIEW_HOST), PROD_ORIGIN);
        assert.equal(getSitemapBaseUrl(PREVIEW_HOST), PROD_ORIGIN);
        assert.equal(getBaseUrl('custom.example.com'), PROD_ORIGIN);
        // Auth origin helper continues reading configured Preview SITE_URL unchanged
        assert.equal(getTrustedSiteUrl(), PREVIEW_ORIGIN);
      }
    );
  });

  test('16. Preview product SSR emits Production canonical, og:url, fallback og:image, JSON-LD, preserves CDN image & noindex', async () => {
    const productWithCdn = {
      id: 'gid://shopify/Product/10',
      handle: 'archive-hoodie',
      title: 'Archive Heavyweight Hoodie',
      description: 'Heavyweight fleece.',
      productType: 'Hoodie',
      vendor: 'Sanelow',
      availableForSale: true,
      priceRange: {
        minVariantPrice: { amount: '1499.00', currencyCode: 'ZAR' },
      },
      options: [{ id: 'opt1', name: 'Size', values: ['M', 'L'] }],
      images: {
        edges: [{ node: { url: 'https://cdn.shopify.com/s/files/1/archive-hoodie.jpg', altText: 'Hoodie' } }],
      },
      variants: {
        edges: [
          {
            node: {
              id: 'gid://shopify/ProductVariant/1001',
              title: 'M',
              sku: 'ARC-M',
              availableForSale: true,
              price: { amount: '1499.00', currencyCode: 'ZAR' },
              selectedOptions: [{ name: 'Size', value: 'M' }],
              image: { url: 'https://cdn.shopify.com/s/files/1/archive-hoodie.jpg' },
            },
          },
          {
            node: {
              id: 'gid://shopify/ProductVariant/1002',
              title: 'L',
              sku: 'ARC-L',
              availableForSale: true,
              price: { amount: '1499.00', currencyCode: 'ZAR' },
              selectedOptions: [{ name: 'Size', value: 'L' }],
              image: { url: 'https://cdn.shopify.com/s/files/1/archive-hoodie.jpg' },
            },
          },
        ],
      },
    };

    const productWithoutImage = {
      ...productWithCdn,
      handle: 'logo-tee',
      title: 'Logo Tee',
      images: { edges: [] },
      variants: {
        edges: [
          {
            node: {
              id: 'gid://shopify/ProductVariant/2001',
              title: 'Default Title',
              sku: 'TEE-01',
              availableForSale: true,
              price: { amount: '599.00', currencyCode: 'ZAR' },
              selectedOptions: [],
            },
          },
        ],
      },
    };

    await withEnv(
      {
        VERCEL_ENV: 'preview',
        SITE_URL: PREVIEW_ORIGIN,
        VITE_SITE_URL: PREVIEW_ORIGIN,
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test-public-token',
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
      },
      async () => {
        await withFetchMock(
          (async (_url, init) => {
            const parsedBody = JSON.parse(String(init?.body || '{}'));
            const handle = parsedBody?.variables?.handle;
            const product = handle === 'logo-tee' ? productWithoutImage : productWithCdn;
            return new Response(JSON.stringify({ data: { product } }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }) as typeof globalThis.fetch,
          async () => {
            // Case A: product with Shopify CDN image
            const r1 = createMockHttp({
              url: '/api/render?type=product&handle=archive-hoodie',
              headers: {
                host: PREVIEW_HOST,
                'x-forwarded-host': 'evil.example.com',
              },
            });
            await renderHandler(r1.req, r1.res);

            assert.equal(r1.resState.statusCode, 200);
            assert.equal(r1.resState.headers['x-robots-tag'], 'noindex, nofollow');
            assert.match(r1.resState.body, /<meta name="robots" content="noindex, nofollow" \/>/);
            assert.match(
              r1.resState.body,
              /<link rel="canonical" href="https:\/\/shop\.sanelowmusiclabel\.co\.za\/products\/archive-hoodie" \/>/
            );
            assert.match(
              r1.resState.body,
              /<meta property="og:url" content="https:\/\/shop\.sanelowmusiclabel\.co\.za\/products\/archive-hoodie" \/>/
            );
            // Shopify CDN image URL must be preserved
            assert.match(
              r1.resState.body,
              /<meta property="og:image" content="https:\/\/cdn\.shopify\.com\/s\/files\/1\/archive-hoodie\.jpg" \/>/
            );
            assert.doesNotMatch(r1.resState.body, new RegExp(PREVIEW_HOST.replace(/\./g, '\\.')));
            assert.doesNotMatch(r1.resState.body, /evil\.example\.com/);

            const jsonLdMatches = [...r1.resState.body.matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g)];
            assert.equal(jsonLdMatches.length, 2);
            const productLd = JSON.parse(jsonLdMatches[0][1]);
            const breadcrumbLd = JSON.parse(jsonLdMatches[1][1]);
            assert.equal(productLd.url, `${PROD_ORIGIN}/products/archive-hoodie`);
            assert.deepEqual(productLd.image, ['https://cdn.shopify.com/s/files/1/archive-hoodie.jpg']);
            assert.equal(
              productLd.hasVariant[0].url,
              `${PROD_ORIGIN}/products/archive-hoodie?variant=${encodeURIComponent('gid://shopify/ProductVariant/1001')}`
            );
            assert.equal(breadcrumbLd.itemListElement[0].item, `${PROD_ORIGIN}/`);
            assert.equal(breadcrumbLd.itemListElement[2].item, `${PROD_ORIGIN}/products/archive-hoodie`);

            if (fs.existsSync(path.join(process.cwd(), 'dist', 'index.html'))) {
              assert.match(r1.resState.body, /src="\/assets\/[^"]+\.js"/);
              assert.doesNotMatch(r1.resState.body, /\/src\/main\.tsx/);
            }

            // Case B: product without Shopify image falls back to Production logo URL
            const r2 = createMockHttp({
              url: '/products/logo-tee',
              headers: { host: PREVIEW_HOST },
            });
            await renderHandler(r2.req, r2.res);

            assert.equal(r2.resState.statusCode, 200);
            assert.match(
              r2.resState.body,
              /<meta property="og:image" content="https:\/\/shop\.sanelowmusiclabel\.co\.za\/sanelow-logo\.jpg" \/>/
            );
            const teeMatches = [...r2.resState.body.matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g)];
            const teeLd = JSON.parse(teeMatches[0][1]);
            assert.deepEqual(teeLd.image, [`${PROD_ORIGIN}/sanelow-logo.jpg`]);
          }
        );
      }
    );
  });

  test('17. Preview collection, gallery, lookbook & home SSR detect Preview via host when VERCEL_ENV is unset', async () => {
    const mockCollection = {
      id: 'gid://shopify/Collection/5',
      handle: 'heavyweight-fleece',
      title: 'Heavyweight Fleece',
      description: 'Fleece essentials.',
      image: null,
      products: {
        edges: [
          {
            node: {
              id: 'gid://shopify/Product/10',
              handle: 'archive-hoodie',
              title: 'Archive Hoodie',
              priceRange: { minVariantPrice: { amount: '1499.00', currencyCode: 'ZAR' } },
              images: { edges: [] },
            },
          },
        ],
      },
    };

    await withEnv(
      {
        VERCEL_ENV: undefined,
        SITE_URL: PREVIEW_ORIGIN,
        VITE_SITE_URL: PREVIEW_ORIGIN,
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test-public-token',
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
      },
      async () => {
        await withFetchMock(
          (async () =>
            new Response(JSON.stringify({ data: { collection: mockCollection } }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            })) as typeof globalThis.fetch,
          async () => {
            // Collection SSR
            const colHttp = createMockHttp({
              url: '/collections/heavyweight-fleece',
              headers: {
                host: PREVIEW_HOST,
                'x-forwarded-host': 'attacker.example.com',
              },
            });
            await renderHandler(colHttp.req, colHttp.res);
            assert.equal(colHttp.resState.statusCode, 200);
            assert.equal(colHttp.resState.headers['x-robots-tag'], 'noindex, nofollow');
            assert.match(
              colHttp.resState.body,
              /<link rel="canonical" href="https:\/\/shop\.sanelowmusiclabel\.co\.za\/collections\/heavyweight-fleece" \/>/
            );
            assert.match(
              colHttp.resState.body,
              /<meta property="og:image" content="https:\/\/shop\.sanelowmusiclabel\.co\.za\/sanelow-logo\.jpg" \/>/
            );
            assert.doesNotMatch(colHttp.resState.body, /attacker\.example\.com/);
            assert.doesNotMatch(colHttp.resState.body, new RegExp(PREVIEW_HOST.replace(/\./g, '\\.')));

            const colLdMatches = [...colHttp.resState.body.matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g)];
            const colLd = JSON.parse(colLdMatches[0][1]);
            assert.equal(colLd.url, `${PROD_ORIGIN}/collections/heavyweight-fleece`);
            assert.equal(colLd.mainEntity.itemListElement[0].url, `${PROD_ORIGIN}/products/archive-hoodie`);

            // Gallery & Lookbook SSR
            for (const galleryPath of ['/gallery', '/lookbook']) {
              const galHttp = createMockHttp({
                url: galleryPath,
                headers: { host: PREVIEW_HOST },
              });
              await renderHandler(galHttp.req, galHttp.res);
              assert.equal(galHttp.resState.statusCode, 200);
              assert.equal(galHttp.resState.headers['x-robots-tag'], 'noindex, nofollow');
              assert.match(
                galHttp.resState.body,
                /<link rel="canonical" href="https:\/\/shop\.sanelowmusiclabel\.co\.za\/gallery" \/>/
              );
              assert.match(
                galHttp.resState.body,
                /<meta property="og:image" content="https:\/\/shop\.sanelowmusiclabel\.co\.za\/sanelow-logo\.jpg" \/>/
              );
              assert.doesNotMatch(galHttp.resState.body, new RegExp(PREVIEW_HOST.replace(/\./g, '\\.')));
            }

            // Home SSR
            const homeHttp = createMockHttp({
              url: '/',
              headers: { host: PREVIEW_HOST },
            });
            await renderHandler(homeHttp.req, homeHttp.res);
            assert.equal(homeHttp.resState.statusCode, 200);
            assert.equal(homeHttp.resState.headers['x-robots-tag'], 'noindex, nofollow');
            assert.match(
              homeHttp.resState.body,
              /<link rel="canonical" href="https:\/\/shop\.sanelowmusiclabel\.co\.za" \/>/
            );
            assert.match(
              homeHttp.resState.body,
              /<meta property="og:image" content="https:\/\/shop\.sanelowmusiclabel\.co\.za\/sanelow-logo\.jpg" \/>/
            );
            const homeLdMatches = [...homeHttp.resState.body.matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g)];
            const orgLd = JSON.parse(homeLdMatches[0][1]);
            const siteLd = JSON.parse(homeLdMatches[1][1]);
            assert.equal(orgLd.url, PROD_ORIGIN);
            assert.equal(orgLd.logo, `${PROD_ORIGIN}/sanelow-logo.jpg`);
            assert.equal(siteLd.url, PROD_ORIGIN);
            assert.equal(siteLd.potentialAction.target.urlTemplate, `${PROD_ORIGIN}/?q={search_term_string}`);
          }
        );
      }
    );
  });

  test('18. Production validates configured SEO origins strictly and falls back safely on invalid values', async () => {
    const invalidOrigins = [
      '',
      '   ',
      'not-a-url',
      '//shop.example.com',
      'javascript:alert(1)',
      'ftp://shop.example.com',
      'https://user:pass@shop.example.com',
      'https://user@shop.example.com',
      'https://shop.example.com/subpath',
      'https://shop.example.com?foo=bar',
      'https://shop.example.com#frag',
      'https://shop.example.com\nX-Test: 1',
      'https://shop.example.com\r',
      'https://shop.example.com\t',
      'http://localhost:3000',
      'https://api.localhost',
      'https://dev.local',
      'http://127.0.0.1',
      'http://10.0.0.5',
      'http://172.16.0.1',
      'http://192.168.1.10',
      'http://169.254.169.254',
      'http://100.64.0.1',
      'http://0.0.0.0',
      'http://224.0.0.1',
      'http://[::1]',
      'http://[::]',
      'http://[fc00::1]',
      'http://[fe80::1]',
      'http://[::ffff:127.0.0.1]',
      'http://[::ffff:10.0.0.1]',
    ];

    for (const candidate of invalidOrigins) {
      assert.equal(validateSeoOrigin(candidate), null, `render validator should reject: ${JSON.stringify(candidate)}`);
      assert.equal(validateRobotsSeoOrigin(candidate), null, `robots validator should reject: ${JSON.stringify(candidate)}`);
      assert.equal(validateSitemapSeoOrigin(candidate), null, `sitemap validator should reject: ${JSON.stringify(candidate)}`);
    }

    assert.equal(validateSeoOrigin('https://shop.example.com/'), 'https://shop.example.com');
    assert.equal(validateRobotsSeoOrigin('https://shop.example.com/'), 'https://shop.example.com');
    assert.equal(validateSitemapSeoOrigin('https://shop.example.com/'), 'https://shop.example.com');

    // SITE_URL precedes VITE_SITE_URL on Production
    await withEnv(
      {
        VERCEL_ENV: 'production',
        SITE_URL: 'https://primary.sanelow.example/',
        VITE_SITE_URL: 'https://secondary.sanelow.example/',
      },
      () => {
        assert.equal(getBaseUrl('shop.sanelowmusiclabel.co.za'), 'https://primary.sanelow.example');
        assert.equal(getRobotsBaseUrl('shop.sanelowmusiclabel.co.za'), 'https://primary.sanelow.example');
        assert.equal(getSitemapBaseUrl('shop.sanelowmusiclabel.co.za'), 'https://primary.sanelow.example');
      }
    );

    // VITE_SITE_URL is used when SITE_URL is blank
    await withEnv(
      {
        VERCEL_ENV: 'production',
        SITE_URL: '   ',
        VITE_SITE_URL: 'https://secondary.sanelow.example/',
      },
      () => {
        assert.equal(getBaseUrl('shop.sanelowmusiclabel.co.za'), 'https://secondary.sanelow.example');
        assert.equal(getRobotsBaseUrl('shop.sanelowmusiclabel.co.za'), 'https://secondary.sanelow.example');
        assert.equal(getSitemapBaseUrl('shop.sanelowmusiclabel.co.za'), 'https://secondary.sanelow.example');
      }
    );

    // Invalid SITE_URL in Production falls back to DEFAULT_SITE_URL
    await withEnv(
      {
        VERCEL_ENV: 'production',
        SITE_URL: 'https://user:pass@shop.example.com/bad?x=1',
        VITE_SITE_URL: undefined,
      },
      () => {
        assert.equal(getBaseUrl('shop.sanelowmusiclabel.co.za'), PROD_ORIGIN);
        assert.equal(getRobotsBaseUrl('shop.sanelowmusiclabel.co.za'), PROD_ORIGIN);
        assert.equal(getSitemapBaseUrl('shop.sanelowmusiclabel.co.za'), PROD_ORIGIN);
      }
    );
  });

  test('19. Dynamic robotsHandler and sitemapHandler honor SEO origin rules across Preview and Production', async () => {
    // Robots Preview with Preview SITE_URL keeps noindex + Disallow: / and leaks no URLs
    await withEnv(
      {
        VERCEL_ENV: 'preview',
        SITE_URL: PREVIEW_ORIGIN,
        VITE_SITE_URL: PREVIEW_ORIGIN,
      },
      async () => {
        const robotsPrev = createMockHttp({
          url: '/robots.txt',
          headers: { host: PREVIEW_HOST },
        });
        await robotsHandler(robotsPrev.req, robotsPrev.res);
        assert.equal(robotsPrev.resState.statusCode, 200);
        assert.equal(robotsPrev.resState.headers['x-robots-tag'], 'noindex, nofollow');
        assert.equal(robotsPrev.resState.headers['cache-control'], 'public, max-age=86400, s-maxage=86400');
        assert.match(robotsPrev.resState.body, /Disallow: \//);
        assert.doesNotMatch(robotsPrev.resState.body, new RegExp(PREVIEW_HOST.replace(/\./g, '\\.')));
      }
    );

    // Robots Production with invalid SITE_URL falls back cleanly to DEFAULT_SITE_URL
    await withEnv(
      {
        VERCEL_ENV: 'production',
        SITE_URL: 'http://169.254.169.254',
        VITE_SITE_URL: undefined,
      },
      async () => {
        const robotsProdFallback = createMockHttp({
          url: '/robots.txt',
          headers: { host: 'shop.sanelowmusiclabel.co.za' },
        });
        await robotsHandler(robotsProdFallback.req, robotsProdFallback.res);
        assert.equal(robotsProdFallback.resState.statusCode, 200);
        assert.match(robotsProdFallback.resState.body, /Sitemap: https:\/\/shop\.sanelowmusiclabel\.co\.za\/sitemap\.xml/);
      }
    );

    // Sitemap Preview with Preview SITE_URL + mocked Shopify items emits Production URLs only
    await withEnv(
      {
        VERCEL_ENV: 'preview',
        SITE_URL: PREVIEW_ORIGIN,
        VITE_SITE_URL: PREVIEW_ORIGIN,
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test-public-token',
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
      },
      async () => {
        await withFetchMock(
          (async (_url, init) => {
            const query = String(JSON.parse(String(init?.body || '{}')).query || '');
            const data = query.includes('SitemapProducts')
              ? {
                  products: {
                    pageInfo: { hasNextPage: false, endCursor: null },
                    edges: [{ node: { handle: 'archive-hoodie', updatedAt: '2026-10-01T10:00:00Z' } }],
                  },
                }
              : {
                  collections: {
                    pageInfo: { hasNextPage: false, endCursor: null },
                    edges: [{ node: { handle: 'heavyweight-fleece', updatedAt: '2026-10-01T10:00:00Z' } }],
                  },
                };
            return new Response(JSON.stringify({ data }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }) as typeof globalThis.fetch,
          async () => {
            const sitemapPrev = createMockHttp({
              url: '/sitemap.xml',
              headers: { host: PREVIEW_HOST },
            });
            await sitemapHandler(sitemapPrev.req, sitemapPrev.res);

            assert.equal(sitemapPrev.resState.statusCode, 200);
            assert.equal(sitemapPrev.resState.headers['content-type'], 'application/xml; charset=utf-8');
            assert.equal(sitemapPrev.resState.headers['x-robots-tag'], 'noindex, nofollow');
            assert.equal(
              sitemapPrev.resState.headers['cache-control'],
              'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400'
            );
            assert.match(sitemapPrev.resState.body, /<loc>https:\/\/shop\.sanelowmusiclabel\.co\.za\/<\/loc>/);
            assert.match(
              sitemapPrev.resState.body,
              /<loc>https:\/\/shop\.sanelowmusiclabel\.co\.za\/collections\/heavyweight-fleece<\/loc>/
            );
            assert.match(
              sitemapPrev.resState.body,
              /<loc>https:\/\/shop\.sanelowmusiclabel\.co\.za\/products\/archive-hoodie<\/loc>/
            );
            assert.doesNotMatch(sitemapPrev.resState.body, new RegExp(PREVIEW_HOST.replace(/\./g, '\\.')));
          }
        );
      }
    );

    const emptyCatalogueFetch = (async (_url: any, init: any) => {
      const query = String(JSON.parse(String(init?.body || '{}')).query || '');
      const data = query.includes('SitemapProducts')
        ? { products: { pageInfo: { hasNextPage: false, endCursor: null }, edges: [] } }
        : { collections: { pageInfo: { hasNextPage: false, endCursor: null }, edges: [] } };
      return new Response(JSON.stringify({ data }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof globalThis.fetch;

    // Sitemap Production with valid SITE_URL uses configured origin, and invalid SITE_URL falls back
    await withEnv(
      {
        VERCEL_ENV: 'production',
        SITE_URL: 'https://custom.sanelow.example/',
        VITE_SITE_URL: undefined,
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test-public-token',
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
      },
      async () => {
        await withFetchMock(emptyCatalogueFetch, async () => {
          const sitemapProd = createMockHttp({
            url: '/sitemap.xml',
            headers: { host: 'shop.sanelowmusiclabel.co.za' },
          });
          await sitemapHandler(sitemapProd.req, sitemapProd.res);
          assert.equal(sitemapProd.resState.statusCode, 200);
          assert.match(sitemapProd.resState.body, /<loc>https:\/\/custom\.sanelow\.example\/<\/loc>/);
        });
      }
    );

    await withEnv(
      {
        VERCEL_ENV: 'production',
        SITE_URL: 'https://shop.example.com/invalid-path',
        VITE_SITE_URL: undefined,
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test-public-token',
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
      },
      async () => {
        await withFetchMock(emptyCatalogueFetch, async () => {
          const sitemapProdFallback = createMockHttp({
            url: '/sitemap.xml',
            headers: { host: 'shop.sanelowmusiclabel.co.za' },
          });
          await sitemapHandler(sitemapProdFallback.req, sitemapProdFallback.res);
          assert.equal(sitemapProdFallback.resState.statusCode, 200);
          assert.match(sitemapProdFallback.resState.body, /<loc>https:\/\/shop\.sanelowmusiclabel\.co\.za\/<\/loc>/);
        });
      }
    );
  });
});

describe('Pass 2: Robots & Sitemap Ownership, Preview Safety & Truthful Failure Handling', () => {
  const PREVIEW_HOST = 'store-git-recovery-design-review-sanelows-projects.vercel.app';
  const PROD_ORIGIN = 'https://shop.sanelowmusiclabel.co.za';

  test('20. Robots handler serves explicit Preview Disallow + noindex and unchanged Production rules', async () => {
    await withEnv(
      {
        VERCEL_ENV: 'preview',
        SITE_URL: `https://${PREVIEW_HOST}`,
        VITE_SITE_URL: undefined,
      },
      async () => {
        const prev = createMockHttp({ url: '/robots.txt', headers: { host: PREVIEW_HOST } });
        await robotsHandler(prev.req, prev.res);
        assert.equal(prev.resState.statusCode, 200);
        assert.equal(prev.resState.headers['x-robots-tag'], 'noindex, nofollow');
        assert.match(prev.resState.body, /^# Sanelow Merchant Store - Preview Deployment/m);
        assert.match(prev.resState.body, /User-agent: \*\nDisallow: \/\n/);
        assert.doesNotMatch(prev.resState.body, /Allow: \//);
      }
    );

    await withEnv(
      {
        VERCEL_ENV: 'production',
        SITE_URL: undefined,
        VITE_SITE_URL: undefined,
      },
      async () => {
        const prod = createMockHttp({ url: '/robots.txt', headers: { host: 'shop.sanelowmusiclabel.co.za' } });
        await robotsHandler(prod.req, prod.res);
        assert.equal(prod.resState.statusCode, 200);
        assert.equal(prod.resState.headers['x-robots-tag'], undefined);
        assert.match(prod.resState.body, /Allow: \//);
        assert.match(prod.resState.body, /Disallow: \/cart/);
        assert.match(prod.resState.body, /Disallow: \/checkout/);
        assert.match(prod.resState.body, /Disallow: \/account/);
        assert.match(prod.resState.body, /Disallow: \/api\//);
        assert.match(prod.resState.body, /Disallow: \/\*\?\*q=/);
        assert.match(prod.resState.body, /Sitemap: https:\/\/shop\.sanelowmusiclabel\.co\.za\/sitemap\.xml/);
      }
    );
  });

  test('21. Sitemap handles genuine empty & populated catalogues, Preview noindex, and strict source-date lastmod only', async () => {
    // Unit checks on formatValidSitemapDate
    assert.equal(formatValidSitemapDate('2026-10-01T10:00:00Z'), '2026-10-01');
    assert.equal(formatValidSitemapDate('2024-02-29'), '2024-02-29');
    assert.equal(formatValidSitemapDate('2026-02-29'), undefined);
    assert.equal(formatValidSitemapDate('2026-02-30T00:00:00Z'), undefined);
    assert.equal(formatValidSitemapDate('02/30/2026'), undefined);
    assert.equal(formatValidSitemapDate('2026-10-01T25:00:00Z'), undefined);
    assert.equal(formatValidSitemapDate('not-a-date'), undefined);
    assert.equal(formatValidSitemapDate(undefined), undefined);

    // Genuinely empty catalogue on Preview
    await withEnv(
      {
        VERCEL_ENV: 'preview',
        SITE_URL: `https://${PREVIEW_HOST}`,
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test-public-token',
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
      },
      async () => {
        await withFetchMock(
          (async (_url, init) => {
            const query = String(JSON.parse(String(init?.body || '{}')).query || '');
            const data = query.includes('SitemapProducts')
              ? { products: { pageInfo: { hasNextPage: false, endCursor: null }, edges: [] } }
              : { collections: { pageInfo: { hasNextPage: false, endCursor: null }, edges: [] } };
            return new Response(JSON.stringify({ data }), { status: 200 });
          }) as typeof globalThis.fetch,
          async () => {
            const emptyPrev = createMockHttp({ url: '/sitemap.xml', headers: { host: PREVIEW_HOST } });
            await sitemapHandler(emptyPrev.req, emptyPrev.res);

            assert.equal(emptyPrev.resState.statusCode, 200);
            assert.equal(emptyPrev.resState.headers['x-robots-tag'], 'noindex, nofollow');
            assert.equal(
              emptyPrev.resState.headers['cache-control'],
              'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400'
            );
            assert.match(emptyPrev.resState.body, new RegExp(`<loc>${PROD_ORIGIN.replace(/\./g, '\\.')}/</loc>`));
            // Homepage has no invented lastmod
            assert.doesNotMatch(emptyPrev.resState.body, /<lastmod>/);
            assert.doesNotMatch(emptyPrev.resState.body, new RegExp(PREVIEW_HOST.replace(/\./g, '\\.')));
          }
        );

        // Populated catalogue: valid dates produce <lastmod>; missing/invalid dates omit <lastmod>
        await withFetchMock(
          (async (_url, init) => {
            const query = String(JSON.parse(String(init?.body || '{}')).query || '');
            const data = query.includes('SitemapProducts')
              ? {
                  products: {
                    pageInfo: { hasNextPage: false, endCursor: null },
                    edges: [
                      { node: { handle: 'valid-date-hoodie', updatedAt: '2026-08-15T12:30:00Z' } },
                      { node: { handle: 'bad-date-tee', updatedAt: '2026-02-30T00:00:00Z' } },
                      { node: { handle: 'missing-date-cap' } },
                    ],
                  },
                }
              : {
                  collections: {
                    pageInfo: { hasNextPage: false, endCursor: null },
                    edges: [
                      { node: { handle: 'season-one', updatedAt: '2026-07-01' } },
                    ],
                  },
                };
            return new Response(JSON.stringify({ data }), { status: 200 });
          }) as typeof globalThis.fetch,
          async () => {
            const popPrev = createMockHttp({ url: '/sitemap.xml', headers: { host: PREVIEW_HOST } });
            await sitemapHandler(popPrev.req, popPrev.res);

            assert.equal(popPrev.resState.statusCode, 200);
            assert.equal(popPrev.resState.headers['x-robots-tag'], 'noindex, nofollow');
            assert.match(
              popPrev.resState.body,
              /<url>\s*<loc>https:\/\/shop\.sanelowmusiclabel\.co\.za\/collections\/season-one<\/loc>\s*<lastmod>2026-07-01<\/lastmod>/
            );
            assert.match(
              popPrev.resState.body,
              /<url>\s*<loc>https:\/\/shop\.sanelowmusiclabel\.co\.za\/products\/valid-date-hoodie<\/loc>\s*<lastmod>2026-08-15<\/lastmod>/
            );
            assert.match(
              popPrev.resState.body,
              /<url>\s*<loc>https:\/\/shop\.sanelowmusiclabel\.co\.za\/products\/bad-date-tee<\/loc>\s*<changefreq>weekly<\/changefreq>/
            );
            assert.match(
              popPrev.resState.body,
              /<url>\s*<loc>https:\/\/shop\.sanelowmusiclabel\.co\.za\/products\/missing-date-cap<\/loc>\s*<changefreq>weekly<\/changefreq>/
            );
            const lastmodMatches = popPrev.resState.body.match(/<lastmod>/g) || [];
            assert.equal(lastmodMatches.length, 2);
            assert.doesNotMatch(popPrev.resState.body, /\/cart|\/checkout|\/account|\/api\/|\?q=/);
          }
        );
      }
    );
  });

  test('22. Sitemap failures return non-success with Cache-Control: no-store, Preview noindex, and zero partial XML or secret leaks', async () => {
    const assertFailureResponse = (
      resState: { statusCode: number; headers: Record<string, string>; body: string },
      expectedStatus: number,
      { expectPreviewNoindex = false, secretStrings = [] as string[] } = {}
    ) => {
      assert.equal(resState.statusCode, expectedStatus);
      assert.equal(resState.headers['cache-control'], 'no-store');
      assert.doesNotMatch(resState.body, /<urlset/);
      assert.doesNotMatch(resState.body, /<url>/);
      if (expectPreviewNoindex) {
        assert.equal(resState.headers['x-robots-tag'], 'noindex, nofollow');
      } else {
        assert.equal(resState.headers['x-robots-tag'], undefined);
      }
      for (const secret of secretStrings) {
        assert.equal(resState.body.includes(secret), false, `Response body leaked sensitive text: ${secret}`);
      }
    };

    // 1. Missing credentials on Preview and Production
    await withEnv(
      {
        VERCEL_ENV: 'preview',
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: undefined,
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
      },
      async () => {
        const missingPrev = createMockHttp({ url: '/sitemap.xml', headers: { host: PREVIEW_HOST } });
        await sitemapHandler(missingPrev.req, missingPrev.res);
        assertFailureResponse(missingPrev.resState, 503, { expectPreviewNoindex: true });
      }
    );

    await withEnv(
      {
        VERCEL_ENV: 'production',
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: undefined,
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
      },
      async () => {
        const missingProd = createMockHttp({ url: '/sitemap.xml', headers: { host: 'shop.sanelowmusiclabel.co.za' } });
        await sitemapHandler(missingProd.req, missingProd.res);
        assertFailureResponse(missingProd.resState, 503, { expectPreviewNoindex: false });
      }
    );

    // 2. Invalid Admin API token does not leak token
    await withEnv(
      {
        VERCEL_ENV: 'preview',
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'shpat_secret_admin_token_12345',
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
      },
      async () => {
        const adminTokenRes = createMockHttp({ url: '/sitemap.xml', headers: { host: PREVIEW_HOST } });
        await sitemapHandler(adminTokenRes.req, adminTokenRes.res);
        assertFailureResponse(adminTokenRes.resState, 500, {
          expectPreviewNoindex: true,
          secretStrings: ['shpat_secret_admin_token_12345'],
        });
      }
    );

    // 3-6: Upstream network error, HTTP 503, GraphQL errors, malformed JSON/structure
    await withEnv(
      {
        VERCEL_ENV: 'preview',
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'secret-storefront-token-xyz',
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
      },
      async () => {
        // 3. Network throw
        await withFetchMock(
          (async () => {
            throw new Error('ECONNREFUSED upstream secret-storefront-token-xyz');
          }) as typeof globalThis.fetch,
          async () => {
            const netErr = createMockHttp({ url: '/sitemap.xml', headers: { host: PREVIEW_HOST } });
            await sitemapHandler(netErr.req, netErr.res);
            assertFailureResponse(netErr.resState, 502, {
              expectPreviewNoindex: true,
              secretStrings: ['ECONNREFUSED', 'secret-storefront-token-xyz'],
            });
          }
        );

        // 4. Non-success HTTP from Shopify
        await withFetchMock(
          (async () =>
            new Response('Upstream raw diagnostic body: invalid token ABC', {
              status: 503,
            })) as typeof globalThis.fetch,
          async () => {
            const httpErr = createMockHttp({ url: '/sitemap.xml', headers: { host: PREVIEW_HOST } });
            await sitemapHandler(httpErr.req, httpErr.res);
            assertFailureResponse(httpErr.resState, 502, {
              expectPreviewNoindex: true,
              secretStrings: ['Upstream raw diagnostic body', 'invalid token ABC'],
            });
          }
        );

        // 5. GraphQL errors array
        await withFetchMock(
          (async () =>
            new Response(
              JSON.stringify({
                errors: [{ message: 'Internal GraphQL stack trace' }],
                data: null,
              }),
              { status: 200 }
            )) as typeof globalThis.fetch,
          async () => {
            const gqlErr = createMockHttp({ url: '/sitemap.xml', headers: { host: PREVIEW_HOST } });
            await sitemapHandler(gqlErr.req, gqlErr.res);
            assertFailureResponse(gqlErr.resState, 502, {
              expectPreviewNoindex: true,
              secretStrings: ['Internal GraphQL stack trace'],
            });
          }
        );

        // 6a. Malformed data (missing connection)
        await withFetchMock(
          (async () =>
            new Response(JSON.stringify({ data: {} }), { status: 200 })) as typeof globalThis.fetch,
          async () => {
            const malformed = createMockHttp({ url: '/sitemap.xml', headers: { host: PREVIEW_HOST } });
            await sitemapHandler(malformed.req, malformed.res);
            assertFailureResponse(malformed.resState, 502, { expectPreviewNoindex: true });
          }
        );

        // 6b. Malformed pagination (hasNextPage: true with null endCursor)
        await withFetchMock(
          (async (_url, init) => {
            const query = String(JSON.parse(String(init?.body || '{}')).query || '');
            const data = query.includes('SitemapProducts')
              ? {
                  products: {
                    pageInfo: { hasNextPage: true, endCursor: null },
                    edges: [{ node: { handle: 'hoodie-1', updatedAt: '2026-10-01T10:00:00Z' } }],
                  },
                }
              : {
                  collections: { pageInfo: { hasNextPage: false, endCursor: null }, edges: [] },
                };
            return new Response(JSON.stringify({ data }), { status: 200 });
          }) as typeof globalThis.fetch,
          async () => {
            const missingCursor = createMockHttp({ url: '/sitemap.xml', headers: { host: PREVIEW_HOST } });
            await sitemapHandler(missingCursor.req, missingCursor.res);
            assertFailureResponse(missingCursor.resState, 502, {
              expectPreviewNoindex: true,
              secretStrings: ['hoodie-1'],
            });
          }
        );

        // 7. Failure on later pagination page must not emit Page 1 partial XML
        await withFetchMock(
          (async (_url, init) => {
            const parsed = JSON.parse(String(init?.body || '{}'));
            const query = String(parsed.query || '');
            const cursor = parsed.variables?.cursor;
            if (query.includes('SitemapCollections')) {
              return new Response(
                JSON.stringify({
                  data: {
                    collections: { pageInfo: { hasNextPage: false, endCursor: null }, edges: [] },
                  },
                }),
                { status: 200 }
              );
            }
            if (!cursor) {
              return new Response(
                JSON.stringify({
                  data: {
                    products: {
                      pageInfo: { hasNextPage: true, endCursor: 'page-2-cursor' },
                      edges: [{ node: { handle: 'partial-page-one-hoodie', updatedAt: '2026-10-01T10:00:00Z' } }],
                    },
                  },
                }),
                { status: 200 }
              );
            }
            return new Response('Later page upstream failure', { status: 500 });
          }) as typeof globalThis.fetch,
          async () => {
            const laterPageErr = createMockHttp({ url: '/sitemap.xml', headers: { host: PREVIEW_HOST } });
            await sitemapHandler(laterPageErr.req, laterPageErr.res);
            assertFailureResponse(laterPageErr.resState, 502, {
              expectPreviewNoindex: true,
              secretStrings: ['partial-page-one-hoodie', 'Later page upstream failure'],
            });
          }
        );

        // 8. Pagination limit exceeded (MAX_PRODUCT_PAGES) fails explicitly instead of truncating
        let productPageCalls = 0;
        await withFetchMock(
          (async (_url, init) => {
            const parsed = JSON.parse(String(init?.body || '{}'));
            const query = String(parsed.query || '');
            if (query.includes('SitemapCollections')) {
              return new Response(
                JSON.stringify({
                  data: {
                    collections: { pageInfo: { hasNextPage: false, endCursor: null }, edges: [] },
                  },
                }),
                { status: 200 }
              );
            }
            productPageCalls++;
            return new Response(
              JSON.stringify({
                data: {
                  products: {
                    pageInfo: { hasNextPage: true, endCursor: `cursor-${productPageCalls}` },
                    edges: [{ node: { handle: `hoodie-${productPageCalls}`, updatedAt: '2026-10-01T10:00:00Z' } }],
                  },
                },
              }),
              { status: 200 }
            );
          }) as typeof globalThis.fetch,
          async () => {
            const limitRes = createMockHttp({ url: '/sitemap.xml', headers: { host: PREVIEW_HOST } });
            await sitemapHandler(limitRes.req, limitRes.res);
            assert.equal(productPageCalls, MAX_PRODUCT_PAGES);
            assertFailureResponse(limitRes.resState, 503, {
              expectPreviewNoindex: true,
              secretStrings: ['hoodie-1'],
            });
          }
        );
      }
    );
  });

  test('23. Duplicate static endpoint files are absent from public/ and build output while real public assets remain', () => {
    assert.equal(fs.existsSync(path.join(process.cwd(), 'public', 'robots.txt')), false);
    assert.equal(fs.existsSync(path.join(process.cwd(), 'public', 'sitemap.xml')), false);
    assert.equal(fs.existsSync(path.join(process.cwd(), 'public', 'sanelow-logo.jpg')), true);
    assert.equal(fs.existsSync(path.join(process.cwd(), 'public', 'sanelow-logo-transparent.png')), true);

    const distDir = path.join(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      assert.equal(fs.existsSync(path.join(distDir, 'robots.txt')), false);
      assert.equal(fs.existsSync(path.join(distDir, 'sitemap.xml')), false);
      assert.equal(fs.existsSync(path.join(distDir, 'sanelow-logo.jpg')), true);
    }
  });

  test('24. Sitemap timeout stays active through response-body consumption and cleans up timers on success and failure', async () => {
    async function withTrackedTimers(
      options: { accelerateLongDelayMs?: number },
      fn: (stats: { createdCount: number; clearedCount: number; activeIds: Set<unknown> }) => Promise<void>
    ) {
      const originalSetTimeout = globalThis.setTimeout;
      const originalClearTimeout = globalThis.clearTimeout;
      const stats = {
        createdCount: 0,
        clearedCount: 0,
        activeIds: new Set<unknown>(),
      };

      globalThis.setTimeout = ((handler: any, delay?: number, ...args: any[]) => {
        const effectiveDelay =
          options.accelerateLongDelayMs !== undefined && typeof delay === 'number' && delay >= 5000
            ? options.accelerateLongDelayMs
            : delay;
        const id = originalSetTimeout(handler, effectiveDelay, ...args);
        stats.createdCount++;
        stats.activeIds.add(id);
        return id;
      }) as typeof globalThis.setTimeout;

      globalThis.clearTimeout = ((id?: any) => {
        if (id !== undefined && stats.activeIds.has(id)) {
          stats.activeIds.delete(id);
          stats.clearedCount++;
        }
        return originalClearTimeout(id);
      }) as typeof globalThis.clearTimeout;

      try {
        await fn(stats);
      } finally {
        globalThis.setTimeout = originalSetTimeout;
        globalThis.clearTimeout = originalClearTimeout;
      }
    }

    await withEnv(
      {
        VERCEL_ENV: 'preview',
        SITE_URL: `https://${PREVIEW_HOST}`,
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'secret-storefront-token-xyz',
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
      },
      async () => {
        // 1. Successful request clears all upstream timers
        await withTrackedTimers({}, async (stats) => {
          await withFetchMock(
            (async (_url, init) => {
              const query = String(JSON.parse(String(init?.body || '{}')).query || '');
              const data = query.includes('SitemapProducts')
                ? {
                    products: {
                      pageInfo: { hasNextPage: false, endCursor: null },
                      edges: [{ node: { handle: 'hoodie-ok', updatedAt: '2026-10-01T10:00:00Z' } }],
                    },
                  }
                : {
                    collections: {
                      pageInfo: { hasNextPage: false, endCursor: null },
                      edges: [],
                    },
                  };
              return new Response(JSON.stringify({ data }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
              });
            }) as typeof globalThis.fetch,
            async () => {
              const okHttp = createMockHttp({ url: '/sitemap.xml', headers: { host: PREVIEW_HOST } });
              await sitemapHandler(okHttp.req, okHttp.res);

              assert.equal(okHttp.resState.statusCode, 200);
              assert.equal(okHttp.resState.headers['x-robots-tag'], 'noindex, nofollow');
              assert.equal(stats.createdCount >= 2, true);
              assert.equal(stats.clearedCount, stats.createdCount);
              assert.equal(stats.activeIds.size, 0);
            }
          );
        });

        // 2. HTTP / malformed JSON failure clears all upstream timers
        await withTrackedTimers({}, async (stats) => {
          await withFetchMock(
            (async () =>
              new Response('{malformed-json', {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
              })) as typeof globalThis.fetch,
            async () => {
              const errHttp = createMockHttp({ url: '/sitemap.xml', headers: { host: PREVIEW_HOST } });
              await sitemapHandler(errHttp.req, errHttp.res);

              assert.equal(errHttp.resState.statusCode, 502);
              assert.equal(errHttp.resState.headers['cache-control'], 'no-store');
              assert.equal(errHttp.resState.headers['x-robots-tag'], 'noindex, nofollow');
              assert.doesNotMatch(errHttp.resState.body, /<urlset|<url>/);
              assert.equal(stats.createdCount >= 2, true);
              assert.equal(stats.clearedCount, stats.createdCount);
              assert.equal(stats.activeIds.size, 0);
            }
          );
        });

        // 3. Stalled response-body consumption after 200 headers aborts via signal and cleans up timers
        await withTrackedTimers({ accelerateLongDelayMs: 15 }, async (stats) => {
          const observedSignals: AbortSignal[] = [];

          await withFetchMock(
            (async (_url, init) => {
              const signal = init?.signal as AbortSignal | undefined;
              if (signal) observedSignals.push(signal);

              const query = String(JSON.parse(String(init?.body || '{}')).query || '');
              if (query.includes('SitemapCollections')) {
                return new Response(
                  JSON.stringify({
                    data: {
                      collections: {
                        pageInfo: { hasNextPage: false, endCursor: null },
                        edges: [{ node: { handle: 'completed-collection', updatedAt: '2026-10-01T10:00:00Z' } }],
                      },
                    },
                  }),
                  { status: 200, headers: { 'Content-Type': 'application/json' } }
                );
              }

              // Headers resolve immediately with 200 OK and a partial JSON chunk, then stream stalls until abort
              const stalledStream = new ReadableStream<Uint8Array>({
                start(streamController) {
                  streamController.enqueue(
                    new TextEncoder().encode(
                      '{"data":{"products":{"edges":[{"node":{"handle":"stalled-hoodie"'
                    )
                  );
                  if (signal) {
                    if (signal.aborted) {
                      streamController.error(new DOMException('Aborted', 'AbortError'));
                    } else {
                      signal.addEventListener(
                        'abort',
                        () => {
                          try {
                            streamController.error(new DOMException('Aborted', 'AbortError'));
                          } catch {
                            // Ignore if already errored/closed
                          }
                        },
                        { once: true }
                      );
                    }
                  }
                },
              });

              return new Response(stalledStream, {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
              });
            }) as typeof globalThis.fetch,
            async () => {
              const stalledHttp = createMockHttp({ url: '/sitemap.xml', headers: { host: PREVIEW_HOST } });
              await sitemapHandler(stalledHttp.req, stalledHttp.res);

              assert.equal(stalledHttp.resState.statusCode, 504);
              assert.equal(stalledHttp.resState.headers['cache-control'], 'no-store');
              assert.equal(stalledHttp.resState.headers['x-robots-tag'], 'noindex, nofollow');
              assert.doesNotMatch(stalledHttp.resState.body, /<urlset|<url>/);
              assert.equal(stalledHttp.resState.body.includes('completed-collection'), false);
              assert.equal(stalledHttp.resState.body.includes('stalled-hoodie'), false);
              assert.equal(stalledHttp.resState.body.includes('secret-storefront-token-xyz'), false);
              assert.equal(observedSignals.some((s) => s.aborted), true);
              assert.equal(stats.createdCount >= 2, true);
              assert.equal(stats.clearedCount, stats.createdCount);
              assert.equal(stats.activeIds.size, 0);
            }
          );
        });
      }
    );
  });
});

describe('Pass 3: Truthful Unknown-Route Handling (Client, Server & Rewrites)', () => {
  const PREVIEW_HOST = 'store-git-recovery-design-review-sanelows-projects.vercel.app';
  const PROD_HOST = 'shop.sanelowmusiclabel.co.za';
  const PROD_ORIGIN = 'https://shop.sanelowmusiclabel.co.za';

  test('27. Client route parser matches homepage explicitly and preserves every supported route without unknown fallback to home', () => {
    // Explicit homepage + query/hash
    assert.deepEqual(parseUrlRoute('/'), { view: 'home' });
    assert.deepEqual(parseUrlRoute('/?q=hoodie'), { view: 'home' });
    assert.deepEqual(parseUrlRoute('/#catalogue'), { view: 'home' });

    // Supported routes & aliases + trailing slashes
    assert.deepEqual(parseUrlRoute('/gallery'), { view: 'gallery' });
    assert.deepEqual(parseUrlRoute('/gallery/'), { view: 'gallery' });
    assert.deepEqual(parseUrlRoute('/lookbook'), { view: 'gallery' });
    assert.deepEqual(parseUrlRoute('/lookbook/'), { view: 'gallery' });
    assert.deepEqual(parseUrlRoute('/products/heavyweight-hoodie'), {
      view: 'product',
      handle: 'heavyweight-hoodie',
    });
    assert.deepEqual(parseUrlRoute('/products/heavyweight-hoodie/?variant=1'), {
      view: 'product',
      handle: 'heavyweight-hoodie',
    });
    assert.deepEqual(parseUrlRoute('/collections/drop-26'), {
      view: 'collection',
      handle: 'drop-26',
    });
    assert.deepEqual(parseUrlRoute('/collections/drop-26/'), {
      view: 'collection',
      handle: 'drop-26',
    });
    assert.deepEqual(parseUrlRoute('/account'), { view: 'account', accountSection: 'overview' });
    assert.deepEqual(parseUrlRoute('/account/'), { view: 'account', accountSection: 'overview' });
    assert.deepEqual(parseUrlRoute('/account/orders'), { view: 'account', accountSection: 'orders' });
    assert.deepEqual(parseUrlRoute('/account/orders/'), { view: 'account', accountSection: 'orders' });
    assert.deepEqual(parseUrlRoute('/account/saved'), { view: 'account', accountSection: 'saved' });
    assert.deepEqual(parseUrlRoute('/account/saved/'), { view: 'account', accountSection: 'saved' });
    assert.deepEqual(parseUrlRoute('/account/profile'), { view: 'account', accountSection: 'profile' });
    assert.deepEqual(parseUrlRoute('/account/profile/'), { view: 'account', accountSection: 'profile' });

    // Encoded order GIDs, dotted order IDs, and single decodeURIComponent preservation
    const encodedGid = buildOrderDetailPath('gid://shopify/Order/1089');
    assert.deepEqual(parseUrlRoute(encodedGid), {
      view: 'account',
      accountSection: 'order-detail',
      orderId: 'gid://shopify/Order/1089',
    });
    assert.deepEqual(parseUrlRoute('/account/orders/order.1089'), {
      view: 'account',
      accountSection: 'order-detail',
      orderId: 'order.1089',
    });
    assert.deepEqual(parseUrlRoute('/account/orders/order.1089?tab=items'), {
      view: 'account',
      accountSection: 'order-detail',
      orderId: 'order.1089',
    });
    assert.deepEqual(parseUrlRoute('/account/orders/%25231089'), {
      view: 'account',
      accountSection: 'order-detail',
      orderId: '%231089',
    });

    // Unknown, extra-segment, malformed, and prefix-collision paths must ALL become 'not-found'
    const unsupportedPaths = [
      '/__unknown-route-check__',
      '/__unknown-route-check__?utm_source=test',
      '/__unknown-route-check__/#top',
      '/unknown/nested/route',
      '/products',
      '/products/',
      '/products/heavyweight-hoodie/extra',
      '/products/bad%20handle',
      '/collections',
      '/collections/',
      '/collections/drop-26/extra',
      '/gallery/extra',
      '/gallery-fake',
      '/lookbook/extra',
      '/account/unknown',
      '/account/orders-extra',
      '/account/profile-fake',
      '/account/orders/1001/extra',
      '/account/orders/gid://shopify/Order/1001',
      '/account/orders/%E0%A4%A',
      '/account/orders/%ZZ',
      '/account/orders/%20',
      '/account/orders//',
      '',
      'no-leading-slash',
    ];

    for (const candidate of unsupportedPaths) {
      assert.deepEqual(
        parseUrlRoute(candidate),
        { view: 'not-found' },
        `Unsupported path must parse to not-found, not home: ${JSON.stringify(candidate)}`
      );
    }
  });

  test('28. NotFoundPage renders accessible heading/landmark and Return to Storefront triggers navigation & popstate transitions cleanly', () => {
    const html = renderToStaticMarkup(
      React.createElement(NotFoundPage, { onReturnToStorefront: () => {} })
    );
    assert.match(html, /<main[^>]*aria-labelledby="page-not-found-heading"/);
    assert.match(html, /<h1[^>]*id="page-not-found-heading"[^>]*>Page Not Found<\/h1>/);
    assert.match(html, /<button[^>]*type="button"[^>]*>[\s\S]*Return to Storefront[\s\S]*<\/button>/);

    // Popstate Back/Forward transitions across unknown URL -> home -> order detail -> unknown URL
    const listeners = new Set<() => void>();
    const fakeWin = {
      location: { pathname: '/__unknown-route-check__' } as Location,
      addEventListener: (ev: string, fn: () => void) => {
        if (ev === 'popstate') listeners.add(fn);
      },
      removeEventListener: (ev: string, fn: () => void) => {
        if (ev === 'popstate') listeners.delete(fn);
      },
    };
    const seen: ReturnType<typeof parseUrlRoute>[] = [];
    const unbind = bindBrowserPopState((r) => seen.push(r), fakeWin);

    for (const fn of listeners) fn();
    fakeWin.location = { pathname: '/' } as Location;
    for (const fn of listeners) fn();
    fakeWin.location = { pathname: '/__unknown-route-check__' } as Location;
    for (const fn of listeners) fn();
    fakeWin.location = { pathname: '/account/orders/order.1089' } as Location;
    for (const fn of listeners) fn();

    unbind();
    assert.equal(listeners.size, 0);
    assert.deepEqual(seen, [
      { view: 'not-found' },
      { view: 'home' },
      { view: 'not-found' },
      { view: 'account', accountSection: 'order-detail', orderId: 'order.1089' },
    ]);
  });

  test('29. Client robots directive enforces noindex on not-found/account/404 and NEVER resets Preview pages to index, follow', () => {
    // 1. Preview initial document with noindex + Preview host -> navigating anywhere NEVER becomes index, follow
    const previewCtx = detectClientRobotsContext(PREVIEW_HOST, 'noindex, nofollow', true);
    assert.equal(previewCtx.isPreview, true);
    for (const navState of [
      { view: 'not-found' as const, pageNotFound: true },
      { view: 'home' as const, pageNotFound: false },
      { view: 'gallery' as const, pageNotFound: false },
      { view: 'product' as const, pageNotFound: false },
      { view: 'collection' as const, pageNotFound: false },
      { view: 'account' as const, pageNotFound: false },
    ]) {
      assert.equal(
        resolveClientRobotsDirective(navState, previewCtx),
        'noindex, nofollow',
        `Preview navigation to ${navState.view} must keep noindex, nofollow`
      );
    }

    // Preview shell without initial meta tag (e.g. Preview / via /index) still locks to noindex, nofollow
    const previewShellCtx = detectClientRobotsContext(PREVIEW_HOST, null, false);
    assert.equal(previewShellCtx.isPreview, true);
    assert.equal(resolveClientRobotsDirective({ view: 'home' }, previewShellCtx), 'noindex, nofollow');
    assert.equal(resolveClientRobotsDirective({ view: 'not-found' }, previewShellCtx), 'noindex, nofollow');

    // 2. Production host with indexable baseline: 404/account -> noindex, follow-up nav back to storefront restores baseline
    const prodCtx = detectClientRobotsContext(
      PROD_HOST,
      'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
      true
    );
    assert.equal(prodCtx.isPreview, false);
    assert.equal(resolveClientRobotsDirective({ view: 'not-found', pageNotFound: true }, prodCtx), 'noindex, nofollow');
    assert.equal(resolveClientRobotsDirective({ view: 'product', pageNotFound: true }, prodCtx), 'noindex, nofollow');
    assert.equal(resolveClientRobotsDirective({ view: 'account' }, prodCtx), 'noindex, nofollow');
    assert.match(
      String(resolveClientRobotsDirective({ view: 'home', pageNotFound: false }, prodCtx)),
      /^index, follow/
    );

    // Production started on a 404 page (initial noindex WITHOUT server indexable payload) does NOT get mistaken for Preview
    const prod404StartCtx = detectClientRobotsContext(PROD_HOST, 'noindex, nofollow', false);
    assert.equal(prod404StartCtx.isPreview, false);
    assert.equal(resolveClientRobotsDirective({ view: 'not-found', pageNotFound: true }, prod404StartCtx), 'noindex, nofollow');
    assert.equal(resolveClientRobotsDirective({ view: 'home', pageNotFound: false }, prod404StartCtx), 'index, follow');

    // DOM meta helper creates/updates meta[name="robots"] cleanly without touching Preview to index, follow
    const fakeMeta = { name: 'robots', content: 'noindex, nofollow' } as HTMLMetaElement;
    const appended: HTMLMetaElement[] = [];
    const fakeDocWithExisting = {
      querySelector: (sel: string) => (sel === 'meta[name="robots"]' ? fakeMeta : null),
      createElement: () => ({ name: '', content: '' }) as unknown as HTMLElement,
      head: { appendChild: (el: HTMLElement) => appended.push(el as HTMLMetaElement) } as unknown as HTMLHeadElement,
    };
    setDocumentRobotsMeta(
      resolveClientRobotsDirective({ view: 'home' }, previewCtx)!,
      true,
      fakeDocWithExisting
    );
    assert.equal(fakeMeta.content, 'noindex, nofollow');
    assert.equal(appended.length, 0);
  });

  test('30. Direct server requests to unsupported routes return HTTP 404, no-store, noindex, nofollow, compiled assets, and no homepage SEO', async () => {
    const hasDistBuild = fs.existsSync(path.join(process.cwd(), 'dist', 'index.html'));
    const unknownServerPaths = [
      '/__unknown-route-check__',
      '/api/render?type=not-found',
      '/api/render?type=unknown',
      '/api/render?type=product&handle=invalid/handle',
      '/api/render?type=collection&handle=invalid/handle',
      '/products',
      '/collections',
      '/products/classic-tee/extra',
      '/collections/drop-26/extra',
      '/nonexistent/deep/page',
    ];

    for (const envMode of ['production', 'preview'] as const) {
      const host = envMode === 'preview' ? PREVIEW_HOST : PROD_HOST;
      await withEnv(
        {
          VERCEL_ENV: envMode,
          SITE_URL: envMode === 'preview' ? `https://${PREVIEW_HOST}` : PROD_ORIGIN,
        },
        async () => {
          for (const targetUrl of unknownServerPaths) {
            const { req, res, resState } = createMockHttp({
              url: targetUrl,
              headers: { host },
            });

            await renderHandler(req, res);

            assert.equal(resState.statusCode, 404, `${targetUrl} (${envMode}) must return 404`);
            assert.match(resState.headers['content-type'], /text\/html/);
            assert.equal(resState.headers['cache-control'], 'no-store');
            assert.equal(resState.headers['x-robots-tag'], 'noindex, nofollow');
            assert.match(resState.body, /<meta name="robots" content="noindex, nofollow" \/>/);
            assert.match(resState.body, /<title>Page Not Found \| Sanelow Merchant Store<\/title>/);
            assert.match(resState.body, /Page Not Found/);
            assert.match(resState.body, /"type":"not-found"/);
            assert.doesNotMatch(resState.body, /<link rel="canonical"/);
            assert.doesNotMatch(resState.body, /<meta property="og:url"/);
            assert.doesNotMatch(resState.body, /"@type":\s*"Organization"/);
            assert.match(
              resState.body,
              /<meta property="og:image" content="https:\/\/shop\.sanelowmusiclabel\.co\.za\/sanelow-logo\.jpg" \/>/
            );
            assert.doesNotMatch(resState.body, new RegExp(PREVIEW_HOST.replace(/\./g, '\\.')));

            if (hasDistBuild) {
              assert.match(resState.body, /src="\/assets\/[^"]+\.js"/);
              assert.match(resState.body, /href="\/assets\/[^"]+\.css"/);
              assert.doesNotMatch(resState.body, /\/src\/main\.tsx/);
            }
          }
        }
      );
    }
  });

  test('31. Missing product/collection routes return 404 with no-store & forced noindex even on Production; valid routes remain 200', async () => {
    await withEnv(
      {
        VERCEL_ENV: 'production',
        SITE_URL: PROD_ORIGIN,
        VITE_SITE_URL: undefined,
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test-public-token',
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
      },
      async () => {
        await withFetchMock(
          (async (_url, init) => {
            const parsed = JSON.parse(String(init?.body || '{}'));
            const query = String(parsed.query || '');
            const handle = parsed.variables?.handle;
            if (query.includes('GetProductByHandle')) {
              return new Response(
                JSON.stringify({
                  data: {
                    product:
                      handle === 'real-hoodie'
                        ? {
                            id: 'gid://shopify/Product/1',
                            handle: 'real-hoodie',
                            title: 'Real Hoodie',
                            description: 'Valid piece.',
                            productType: 'Hoodie',
                            vendor: 'Sanelow',
                            availableForSale: true,
                            priceRange: { minVariantPrice: { amount: '1299.00', currencyCode: 'ZAR' } },
                            options: [],
                            images: { edges: [] },
                            variants: { edges: [] },
                          }
                        : null,
                  },
                }),
                { status: 200, headers: { 'Content-Type': 'application/json' } }
              );
            }
            return new Response(
              JSON.stringify({
                data: {
                  collection:
                    handle === 'drop-26'
                      ? {
                          id: 'gid://shopify/Collection/1',
                          handle: 'drop-26',
                          title: 'Drop 26',
                          description: 'Valid collection.',
                          image: null,
                          products: { edges: [] },
                        }
                      : null,
                },
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }) as typeof globalThis.fetch,
          async () => {
            // Missing product on Production -> 404, no-store, forced noindex in both header and meta
            const missingProd = createMockHttp({
              url: '/products/does-not-exist',
              headers: { host: PROD_HOST },
            });
            await renderHandler(missingProd.req, missingProd.res);
            assert.equal(missingProd.resState.statusCode, 404);
            assert.equal(missingProd.resState.headers['cache-control'], 'no-store');
            assert.equal(missingProd.resState.headers['x-robots-tag'], 'noindex, nofollow');
            assert.match(missingProd.resState.body, /<meta name="robots" content="noindex, nofollow" \/>/);
            assert.match(missingProd.resState.body, /Piece Not Found/);

            // Missing collection on Production -> 404, no-store, forced noindex
            const missingCol = createMockHttp({
              url: '/collections/does-not-exist',
              headers: { host: PROD_HOST },
            });
            await renderHandler(missingCol.req, missingCol.res);
            assert.equal(missingCol.resState.statusCode, 404);
            assert.equal(missingCol.resState.headers['cache-control'], 'no-store');
            assert.equal(missingCol.resState.headers['x-robots-tag'], 'noindex, nofollow');
            assert.match(missingCol.resState.body, /<meta name="robots" content="noindex, nofollow" \/>/);
            assert.match(missingCol.resState.body, /Collection Not Found/);

            // Valid product, collection, gallery/lookbook/, and explicit homepage remain 200
            for (const validUrl of [
              '/',
              '/api/render?type=home',
              '/products/real-hoodie',
              '/collections/drop-26',
              '/gallery',
              '/lookbook/',
            ]) {
              const ok = createMockHttp({ url: validUrl, headers: { host: PROD_HOST } });
              await renderHandler(ok.req, ok.res);
              assert.equal(ok.resState.statusCode, 200, `${validUrl} must return 200`);
              assert.equal(ok.resState.headers['x-robots-tag'], 'index, follow');
            }
          }
        );
      }
    );
  });

  test('32. vercel.json rewrite ordering preserves /index for valid SPA routes (including dotted order IDs) and sends unknown paths to /api/render?type=not-found', () => {
    const matchVercelRewrite = (urlPath: string): string | null => {
      for (const rule of vercelConfig.rewrites as Array<{ source: string; destination: string }>) {
        // Convert Vercel simple param / regex source to RegExp matching Vercel rewrite semantics
        if (rule.source.includes('(?!')) {
          const re = new RegExp(`^${rule.source}$`);
          if (re.test(urlPath)) return rule.destination;
          continue;
        }
        const escaped = rule.source
          .replace(/:([a-zA-Z0-9_]+)/g, '([^/]+)')
          .replace(/\./g, '\\.');
        const re = new RegExp(`^${escaped}$`);
        const m = urlPath.match(re);
        if (m) {
          let dest = rule.destination;
          const paramNames = [...rule.source.matchAll(/:([a-zA-Z0-9_]+)/g)].map((p) => p[1]);
          paramNames.forEach((name, idx) => {
            dest = dest.replace(`:${name}`, m[idx + 1] || '');
          });
          return dest;
        }
      }
      return null;
    };

    const rewrites = vercelConfig.rewrites as Array<{ source: string; destination: string }>;
    const orderDetailRuleIdx = rewrites.findIndex((r) => r.source === '/account/orders/:orderId');
    const notFoundRuleIdx = rewrites.findIndex((r) => r.destination === '/api/render?type=not-found');
    assert.ok(orderDetailRuleIdx >= 0, '/account/orders/:orderId rule must exist');
    assert.ok(notFoundRuleIdx > orderDetailRuleIdx, 'not-found catch-all must appear after /account/orders/:orderId');

    // Valid SPA shell routes -> /index
    for (const spaPath of [
      '/',
      '/account',
      '/account/orders',
      '/account/orders/gid%3A%2F%2Fshopify%2FOrder%2F1089',
      '/account/orders/order.1089',
      '/account/saved',
      '/account/profile',
    ]) {
      assert.equal(matchVercelRewrite(spaPath), '/index', `${spaPath} must rewrite to /index`);
    }

    // Dynamic SSR & API routes preserved
    assert.equal(matchVercelRewrite('/sitemap.xml'), '/api/sitemap');
    assert.equal(matchVercelRewrite('/robots.txt'), '/api/robots');
    assert.equal(matchVercelRewrite('/products/archive-hoodie'), '/api/render?type=product&handle=archive-hoodie');
    assert.equal(matchVercelRewrite('/collections/drop-26'), '/api/render?type=collection&handle=drop-26');
    assert.equal(matchVercelRewrite('/gallery'), '/api/render?type=gallery');
    assert.equal(matchVercelRewrite('/lookbook'), '/api/render?type=gallery');
    assert.equal(matchVercelRewrite('/api/auth/login'), '/api/auth?action=login');
    assert.equal(matchVercelRewrite('/api/customer/orders'), '/api/customer?action=orders');
    assert.equal(matchVercelRewrite('/api/webhooks/shopify'), '/api/webhook');

    // Unknown/unsupported page routes -> /api/render?type=not-found (HTTP 404 handler)
    for (const unknownPath of [
      '/__unknown-route-check__',
      '/unknown/deep/path',
      '/products',
      '/products/a/b',
      '/collections',
      '/collections/a/b',
      '/account/unknown',
      '/account/orders/1001/extra',
    ]) {
      assert.equal(
        matchVercelRewrite(unknownPath),
        '/api/render?type=not-found',
        `${unknownPath} must rewrite to /api/render?type=not-found`
      );
    }

    // Missing/existing static files & API routes do NOT hit /index or not-found HTML
    for (const passThroughPath of [
      '/assets/index-abc123.js',
      '/assets/missing-chunk.js',
      '/assets/style.css',
      '/favicon.ico',
      '/nonexistent.json',
      '/api/missing',
    ]) {
      assert.equal(
        matchVercelRewrite(passThroughPath),
        null,
        `${passThroughPath} must not rewrite to SPA shell or HTML not-found`
      );
    }
  });

  test('33. Product/collection missing configuration, upstream errors, thrown fetches, and partial data with errors return sanitized 503 with no-store & noindex', async () => {
    const hasDistBuild = fs.existsSync(path.join(process.cwd(), 'dist', 'index.html'));

    const assertSanitized503 = (
      resState: { statusCode: number; headers: Record<string, string>; body: string },
      label: string
    ) => {
      assert.equal(resState.statusCode, 503, `${label}: expected HTTP 503`);
      assert.match(resState.headers['content-type'], /text\/html/);
      assert.equal(resState.headers['cache-control'], 'no-store', `${label}: expected Cache-Control: no-store`);
      assert.equal(resState.headers['x-robots-tag'], 'noindex, nofollow', `${label}: expected X-Robots-Tag noindex`);
      assert.match(resState.body, /<meta name="robots" content="noindex, nofollow" \/>/);
      assert.match(resState.body, /<title>Temporarily Unavailable \| Sanelow Merchant Store<\/title>/);
      assert.match(resState.body, /Temporarily Unavailable/);

      // Must NOT misclassify failures as missing product/collection (404), leak marketing fallback, or emit SEO/schema tags
      assert.doesNotMatch(resState.body, /Piece Not Found|Collection Not Found/);
      assert.doesNotMatch(resState.body, /crafted in South Africa/i);
      assert.doesNotMatch(resState.body, /Exclusive heavyweight hoodies/i);
      assert.doesNotMatch(resState.body, /<link rel="canonical"/);
      assert.doesNotMatch(resState.body, /<meta property="og:url"/);
      assert.doesNotMatch(resState.body, /application\/ld\+json/);
      assert.doesNotMatch(resState.body, /"@type":\s*"(Product|ProductGroup|Offer|CollectionPage|Organization|WebSite)"/);
      assert.doesNotMatch(resState.body, /window\.__INITIAL_DATA__/);
      assert.doesNotMatch(resState.body, /secret-upstream-token|INTERNAL_UPSTREAM_LEAK|Partial Leaked/i);
      assert.doesNotMatch(resState.body, new RegExp(PREVIEW_HOST.replace(/\./g, '\\.')));

      if (hasDistBuild) {
        assert.match(resState.body, /src="\/assets\/[^"]+\.js"/);
        assert.doesNotMatch(resState.body, /\/src\/main\.tsx/);
      }
    };

    const targets = ['/products/archive-hoodie', '/collections/drop-26'];

    for (const envMode of ['production', 'preview'] as const) {
      const host = envMode === 'preview' ? PREVIEW_HOST : PROD_HOST;

      // 1. Missing Shopify Storefront token configuration -> 503 (never calls fetch)
      await withEnv(
        {
          VERCEL_ENV: envMode,
          SITE_URL: envMode === 'preview' ? `https://${PREVIEW_HOST}` : PROD_ORIGIN,
          VITE_SITE_URL: undefined,
          SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
          SHOPIFY_STOREFRONT_ACCESS_TOKEN: undefined,
        },
        async () => {
          for (const targetUrl of targets) {
            const mockHttp = createMockHttp({ url: targetUrl, headers: { host } });
            await renderHandler(mockHttp.req, mockHttp.res);
            assertSanitized503(mockHttp.resState, `missing-config ${envMode} ${targetUrl}`);
          }
        }
      );

      // 2. Upstream failures with tokens present -> 503 across thrown fetch, HTTP 502, GraphQL errors, empty JSON, and partial data + errors
      await withEnv(
        {
          VERCEL_ENV: envMode,
          SITE_URL: envMode === 'preview' ? `https://${PREVIEW_HOST}` : PROD_ORIGIN,
          VITE_SITE_URL: undefined,
          SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
          SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'secret-upstream-token',
        },
        async () => {
          // 2a. Thrown fetch
          await withFetchMock(
            (async () => {
              throw new Error('INTERNAL_UPSTREAM_LEAK connection reset');
            }) as typeof globalThis.fetch,
            async () => {
              for (const targetUrl of targets) {
                const mockHttp = createMockHttp({ url: targetUrl, headers: { host } });
                await renderHandler(mockHttp.req, mockHttp.res);
                assertSanitized503(mockHttp.resState, `thrown-fetch ${envMode} ${targetUrl}`);
              }
            }
          );

          // 2b. Upstream HTTP 502
          await withFetchMock(
            (async () =>
              new Response('INTERNAL_UPSTREAM_LEAK upstream gateway timeout', {
                status: 502,
                headers: { 'Content-Type': 'text/plain' },
              })) as typeof globalThis.fetch,
            async () => {
              for (const targetUrl of targets) {
                const mockHttp = createMockHttp({ url: targetUrl, headers: { host } });
                await renderHandler(mockHttp.req, mockHttp.res);
                assertSanitized503(mockHttp.resState, `http-502 ${envMode} ${targetUrl}`);
              }
            }
          );

          // 2c. GraphQL errors with null entity (must return 503, not 404)
          await withFetchMock(
            (async (_url, init) => {
              const q = String(JSON.parse(String(init?.body || '{}')).query || '');
              return new Response(
                JSON.stringify({
                  data: q.includes('GetProductByHandle') ? { product: null } : { collection: null },
                  errors: [{ message: 'INTERNAL_UPSTREAM_LEAK throttled' }],
                }),
                { status: 200, headers: { 'Content-Type': 'application/json' } }
              );
            }) as typeof globalThis.fetch,
            async () => {
              for (const targetUrl of targets) {
                const mockHttp = createMockHttp({ url: targetUrl, headers: { host } });
                await renderHandler(mockHttp.req, mockHttp.res);
                assertSanitized503(mockHttp.resState, `graphql-errors-null ${envMode} ${targetUrl}`);
              }
            }
          );

          // 2d. Partial upstream data WITH GraphQL errors (must NEVER enter 200 product/collection SSR)
          await withFetchMock(
            (async (_url, init) => {
              const q = String(JSON.parse(String(init?.body || '{}')).query || '');
              const partialData = q.includes('GetProductByHandle')
                ? {
                    product: {
                      id: 'gid://shopify/Product/99',
                      handle: 'archive-hoodie',
                      title: 'Partial Leaked Hoodie',
                      description: 'Partial Leaked Description',
                      availableForSale: true,
                      priceRange: { minVariantPrice: { amount: '999.00', currencyCode: 'ZAR' } },
                      images: { edges: [] },
                      variants: { edges: [] },
                    },
                  }
                : {
                    collection: {
                      id: 'gid://shopify/Collection/99',
                      handle: 'drop-26',
                      title: 'Partial Leaked Collection',
                      description: 'Partial Leaked Collection Description',
                      image: null,
                      products: { edges: [] },
                    },
                  };
              return new Response(
                JSON.stringify({
                  data: partialData,
                  errors: [{ message: 'INTERNAL_UPSTREAM_LEAK partial resolver failure' }],
                }),
                { status: 200, headers: { 'Content-Type': 'application/json' } }
              );
            }) as typeof globalThis.fetch,
            async () => {
              for (const targetUrl of targets) {
                const mockHttp = createMockHttp({ url: targetUrl, headers: { host } });
                await renderHandler(mockHttp.req, mockHttp.res);
                assertSanitized503(mockHttp.resState, `partial-with-errors ${envMode} ${targetUrl}`);
              }
            }
          );

          // 2e. Empty / malformed JSON without valid data object -> 503 (never 404)
          await withFetchMock(
            (async () =>
              new Response(JSON.stringify({}), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
              })) as typeof globalThis.fetch,
            async () => {
              for (const targetUrl of targets) {
                const mockHttp = createMockHttp({ url: targetUrl, headers: { host } });
                await renderHandler(mockHttp.req, mockHttp.res);
                assertSanitized503(mockHttp.resState, `empty-json ${envMode} ${targetUrl}`);
              }
            }
          );
        }
      );
    }
  });

  test('34. Product/collection shape validation: data: {}, data: [], unrelated/undefined/invalid resource fields return 503 while explicit null returns genuine 404', async () => {
    const assertSanitized503 = (
      resState: { statusCode: number; headers: Record<string, string>; body: string },
      label: string
    ) => {
      assert.equal(resState.statusCode, 503, `${label}: expected 503`);
      assert.equal(resState.headers['cache-control'], 'no-store', `${label}: expected no-store`);
      assert.equal(resState.headers['x-robots-tag'], 'noindex, nofollow', `${label}: expected X-Robots-Tag noindex`);
      assert.match(resState.body, /<meta name="robots" content="noindex, nofollow" \/>/);
      assert.match(resState.body, /Temporarily Unavailable/);
      assert.doesNotMatch(resState.body, /Piece Not Found|Collection Not Found/);
      assert.doesNotMatch(resState.body, /application\/ld\+json/);
      assert.doesNotMatch(resState.body, /<link rel="canonical"/);
      assert.doesNotMatch(resState.body, /window\.__INITIAL_DATA__/);
    };

    const invalidShapePayloads: Array<{
      name: string;
      buildPayload: (field: 'product' | 'collection') => unknown;
    }> = [
      {
        name: 'data is empty object {}',
        buildPayload: () => ({ data: {} }),
      },
      {
        name: 'data is empty array []',
        buildPayload: () => ({ data: [] }),
      },
      {
        name: 'top-level response JSON is array []',
        buildPayload: () => [],
      },
      {
        name: 'data contains only unrelated resource field',
        buildPayload: (field) => ({
          data:
            field === 'product'
              ? { collection: { id: 'gid://shopify/Collection/1', handle: 'drop-26', title: 'Drop 26' } }
              : { product: { id: 'gid://shopify/Product/1', handle: 'hoodie', title: 'Hoodie' } },
        }),
      },
      {
        name: 'data contains own key with undefined value',
        buildPayload: (field) => ({ data: { [field]: undefined } }),
      },
      {
        name: 'data resource field is array []',
        buildPayload: (field) => ({ data: { [field]: [] } }),
      },
      {
        name: 'data resource field is string',
        buildPayload: (field) => ({ data: { [field]: 'invalid-string' } }),
      },
      {
        name: 'data resource field is number',
        buildPayload: (field) => ({ data: { [field]: 42 } }),
      },
      {
        name: 'data resource field is boolean false',
        buildPayload: (field) => ({ data: { [field]: false } }),
      },
      {
        name: 'data resource field is boolean true',
        buildPayload: (field) => ({ data: { [field]: true } }),
      },
    ];

    for (const envMode of ['production', 'preview'] as const) {
      const host = envMode === 'preview' ? PREVIEW_HOST : PROD_HOST;
      await withEnv(
        {
          VERCEL_ENV: envMode,
          SITE_URL: envMode === 'preview' ? `https://${PREVIEW_HOST}` : PROD_ORIGIN,
          VITE_SITE_URL: undefined,
          SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
          SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test-public-token',
        },
        async () => {
          for (const scenario of invalidShapePayloads) {
            await withFetchMock(
              (async (_url, init) => {
                const q = String(JSON.parse(String(init?.body || '{}')).query || '');
                const field: 'product' | 'collection' = q.includes('GetProductByHandle')
                  ? 'product'
                  : 'collection';
                const payload = scenario.buildPayload(field);
                return {
                  ok: true,
                  status: 200,
                  json: async () => payload,
                } as Response;
              }) as typeof globalThis.fetch,
              async () => {
                for (const url of ['/products/archive-hoodie', '/collections/drop-26']) {
                  const mockHttp = createMockHttp({ url, headers: { host } });
                  await renderHandler(mockHttp.req, mockHttp.res);
                  assertSanitized503(mockHttp.resState, `${envMode} ${url} (${scenario.name})`);
                }
              }
            );
          }

          // Explicit requested-resource null with NO errors -> genuine 404
          await withFetchMock(
            (async (_url, init) => {
              const q = String(JSON.parse(String(init?.body || '{}')).query || '');
              const field = q.includes('GetProductByHandle') ? 'product' : 'collection';
              return new Response(JSON.stringify({ data: { [field]: null } }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
              });
            }) as typeof globalThis.fetch,
            async () => {
              const prod404 = createMockHttp({ url: '/products/missing-piece', headers: { host } });
              await renderHandler(prod404.req, prod404.res);
              assert.equal(prod404.resState.statusCode, 404);
              assert.equal(prod404.resState.headers['cache-control'], 'no-store');
              assert.equal(prod404.resState.headers['x-robots-tag'], 'noindex, nofollow');
              assert.match(prod404.resState.body, /Piece Not Found/);

              const col404 = createMockHttp({ url: '/collections/missing-collection', headers: { host } });
              await renderHandler(col404.req, col404.res);
              assert.equal(col404.resState.statusCode, 404);
              assert.equal(col404.resState.headers['cache-control'], 'no-store');
              assert.equal(col404.resState.headers['x-robots-tag'], 'noindex, nofollow');
              assert.match(col404.resState.body, /Collection Not Found/);
            }
          );
        }
      );
    }
  });

  test('35. Collection sanelow-merch-group visually hides page h1 and removes heading-only spacing while preserving other collection headings across client and SSR', async () => {
    assert.equal(shouldHideCollectionHeading('sanelow-merch-group'), true);
    assert.equal(shouldHideCollectionHeading('Sanelow-Merch-Group'), true);
    assert.equal(shouldHideCollectionHeading('drop-26'), false);
    assert.equal(shouldHideCollectionHeading(''), false);

    const sampleProduct = {
      id: 'gid://shopify/Product/501',
      title: 'Archive Heavyweight Hoodie',
      handle: 'archive-heavyweight-hoodie',
      description: 'Heavyweight fleece.',
      price: 1299,
      category: 'hoodies-fleece' as const,
      image: 'https://cdn.shopify.com/s/files/hoodie.jpg',
      images: ['https://cdn.shopify.com/s/files/hoodie.jpg'],
      sizes: ['M', 'L'],
      badge: 'DROP 26',
      inStock: true,
      variants: [
        {
          id: 'gid://shopify/ProductVariant/5010',
          title: 'M',
          price: 1299,
          availableForSale: true,
          selectedOptions: [{ name: 'Size', value: 'M' }],
        },
      ],
    };

    // 1. Client CollectionPage: sanelow-merch-group (no description) -> sr-only h1, no oversized h1, no heading-only border/padding
    const clientHiddenNoDescHtml = renderToStaticMarkup(
      React.createElement(CollectionPage, {
        collection: {
          id: 'gid://shopify/Collection/701',
          handle: 'sanelow-merch-group',
          title: 'Sanelow Merch Group',
          description: '',
          products: [sampleProduct],
        },
        currency: 'ZAR',
        isWishlisted: () => false,
        onToggleWishlist: () => {},
        onQuickView: () => {},
        onBackToHome: () => {},
      })
    );

    assert.match(clientHiddenNoDescHtml, /<h1 class="sr-only">Sanelow Merch Group<\/h1>/);
    assert.doesNotMatch(clientHiddenNoDescHtml, /text-3xl sm:text-5xl font-heading font-extrabold/);
    assert.doesNotMatch(clientHiddenNoDescHtml, /<div class="mb-10 border-b border-\[#e2e8f0\] pb-8">/);
    assert.match(clientHiddenNoDescHtml, /aria-label="Breadcrumb"/);
    assert.match(clientHiddenNoDescHtml, /Back to Catalogue/);
    assert.match(clientHiddenNoDescHtml, /COLLECTION • 1 PIECES/);
    assert.match(clientHiddenNoDescHtml, /Archive Heavyweight Hoodie/);
    assert.match(clientHiddenNoDescHtml, /grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6/);

    // 2. Client CollectionPage: sanelow-merch-group (with description) -> sr-only h1 + visible description preserved
    const clientHiddenWithDescHtml = renderToStaticMarkup(
      React.createElement(CollectionPage, {
        collection: {
          id: 'gid://shopify/Collection/701',
          handle: 'sanelow-merch-group',
          title: 'Sanelow Merch Group',
          description: 'Official apparel and merchandise catalogue.',
          products: [sampleProduct],
        },
        currency: 'ZAR',
        isWishlisted: () => false,
        onToggleWishlist: () => {},
        onQuickView: () => {},
        onBackToHome: () => {},
      })
    );

    assert.match(clientHiddenWithDescHtml, /<h1 class="sr-only">Sanelow Merch Group<\/h1>/);
    assert.doesNotMatch(clientHiddenWithDescHtml, /text-3xl sm:text-5xl font-heading font-extrabold/);
    assert.match(clientHiddenWithDescHtml, /Official apparel and merchandise catalogue\./);

    // 3. Client CollectionPage: other collection handle keeps large visible heading & divider
    const clientOtherHtml = renderToStaticMarkup(
      React.createElement(CollectionPage, {
        collection: {
          id: 'gid://shopify/Collection/702',
          handle: 'drop-26',
          title: 'Drop 26 Outerwear',
          description: 'Seasonal outerwear pieces.',
          products: [sampleProduct],
        },
        currency: 'ZAR',
        isWishlisted: () => false,
        onToggleWishlist: () => {},
        onQuickView: () => {},
        onBackToHome: () => {},
      })
    );

    assert.match(
      clientOtherHtml,
      /<h1 class="text-3xl sm:text-5xl font-heading font-extrabold uppercase tracking-tight text-\[#0f172a\] mb-4">Drop 26 Outerwear<\/h1>/
    );
    assert.match(clientOtherHtml, /<div class="mb-10 border-b border-\[#e2e8f0\] pb-8">/);

    // 4. Server renderHandler: /collections/sanelow-merch-group matches client rule while keeping title, canonical, & CollectionPage JSON-LD
    await withEnv(
      {
        VERCEL_ENV: 'production',
        SITE_URL: PROD_ORIGIN,
        VITE_SITE_URL: undefined,
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test-public-token',
      },
      async () => {
        await withFetchMock(
          (async (_url, init) => {
            const parsed = JSON.parse(String(init?.body || '{}'));
            const handle = parsed?.variables?.handle;
            const collection =
              handle === 'sanelow-merch-group'
                ? {
                    id: 'gid://shopify/Collection/701',
                    handle: 'sanelow-merch-group',
                    title: 'Sanelow Merch Group',
                    description: '',
                    image: null,
                    products: {
                      edges: [
                        {
                          node: {
                            id: 'gid://shopify/Product/501',
                            handle: 'archive-heavyweight-hoodie',
                            title: 'Archive Heavyweight Hoodie',
                            priceRange: { minVariantPrice: { amount: '1299.00', currencyCode: 'ZAR' } },
                            images: { edges: [] },
                          },
                        },
                      ],
                    },
                  }
                : {
                    id: 'gid://shopify/Collection/702',
                    handle: 'drop-26',
                    title: 'Drop 26 Outerwear',
                    description: 'Seasonal outerwear pieces.',
                    image: null,
                    products: { edges: [] },
                  };
            return new Response(JSON.stringify({ data: { collection } }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }) as typeof globalThis.fetch,
          async () => {
            const targetRes = createMockHttp({
              url: '/collections/sanelow-merch-group',
              headers: { host: PROD_HOST },
            });
            await renderHandler(targetRes.req, targetRes.res);

            assert.equal(targetRes.resState.statusCode, 200);
            assert.match(targetRes.resState.body, /<h1 class="sr-only">Sanelow Merch Group<\/h1>/);
            assert.doesNotMatch(targetRes.resState.body, /text-3xl sm:text-4xl font-black text-black tracking-tight/);
            assert.doesNotMatch(targetRes.resState.body, /<div class="border-b border-zinc-200 pb-8 mb-8">/);
            assert.match(targetRes.resState.body, /<title>Sanelow Merch Group \| Sanelow Merchant Store<\/title>/);
            assert.match(
              targetRes.resState.body,
              /<link rel="canonical" href="https:\/\/shop\.sanelowmusiclabel\.co\.za\/collections\/sanelow-merch-group" \/>/
            );
            assert.match(targetRes.resState.body, /"@type":\s*"CollectionPage"/);
            assert.match(targetRes.resState.body, /"name":\s*"Sanelow Merch Group"/);
            assert.match(targetRes.resState.body, /Archive Heavyweight Hoodie/);

            const otherRes = createMockHttp({
              url: '/collections/drop-26',
              headers: { host: PROD_HOST },
            });
            await renderHandler(otherRes.req, otherRes.res);

            assert.equal(otherRes.resState.statusCode, 200);
            assert.match(
              otherRes.resState.body,
              /<h1 class="text-3xl sm:text-4xl font-black text-black tracking-tight">Drop 26 Outerwear<\/h1>/
            );
            assert.match(otherRes.resState.body, /<div class="border-b border-zinc-200 pb-8 mb-8">/);
          }
        );
      }
    );
  });
});





