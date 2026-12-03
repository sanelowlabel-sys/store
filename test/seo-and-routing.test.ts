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
} from '../api/sitemap';
import robotsHandler, {
  getBaseUrl as getRobotsBaseUrl,
  validateSeoOrigin as validateRobotsSeoOrigin,
} from '../api/robots';
import { getTrustedSiteUrl } from '../api/auth';
import vercelConfig from '../vercel.json';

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

    const spaFallback = vercelConfig.rewrites.find((r: any) => r.destination === '/index.html');
    assert.ok(spaFallback, 'SPA fallback to /index.html must exist');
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

    // Sitemap Production with valid SITE_URL uses configured origin, and invalid SITE_URL falls back
    await withEnv(
      {
        VERCEL_ENV: 'production',
        SITE_URL: 'https://custom.sanelow.example/',
        VITE_SITE_URL: undefined,
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: undefined,
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
      },
      async () => {
        const sitemapProd = createMockHttp({
          url: '/sitemap.xml',
          headers: { host: 'shop.sanelowmusiclabel.co.za' },
        });
        await sitemapHandler(sitemapProd.req, sitemapProd.res);
        assert.equal(sitemapProd.resState.statusCode, 200);
        assert.match(sitemapProd.resState.body, /<loc>https:\/\/custom\.sanelow\.example\/<\/loc>/);
      }
    );

    await withEnv(
      {
        VERCEL_ENV: 'production',
        SITE_URL: 'https://shop.example.com/invalid-path',
        VITE_SITE_URL: undefined,
        SHOPIFY_STOREFRONT_ACCESS_TOKEN: undefined,
        SHOPIFY_STOREFRONT_PRIVATE_TOKEN: undefined,
      },
      async () => {
        const sitemapProdFallback = createMockHttp({
          url: '/sitemap.xml',
          headers: { host: 'shop.sanelowmusiclabel.co.za' },
        });
        await sitemapHandler(sitemapProdFallback.req, sitemapProdFallback.res);
        assert.equal(sitemapProdFallback.resState.statusCode, 200);
        assert.match(sitemapProdFallback.resState.body, /<loc>https:\/\/shop\.sanelowmusiclabel\.co\.za\/<\/loc>/);
      }
    );
  });
});
