import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import renderHandler, {
  generateProductSchema as renderGenerateProductSchema,
} from '../api/render';
import {
  generateOrganizationSchema as seoGenerateOrganizationSchema,
  generateProductSchema as seoGenerateProductSchema,
} from '../api/_seo';
import {
  formatServerMoneyText,
  isValidServerCurrencyCode,
  parseServerMoneyPair,
} from '../api/_money';

const PROD_ORIGIN = 'https://shop.sanelowmusiclabel.co.za';

function createMockHttp(url: string, host = 'shop.sanelowmusiclabel.co.za') {
  const req: any = {
    method: 'GET',
    url,
    headers: { host },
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
    end(chunk?: string) {
      if (chunk) resState.body += chunk;
    },
  };
  return { req, res, resState };
}

async function withMockStorefront(
  mockResponseData: unknown,
  run: () => Promise<void>
) {
  const prevEnv = process.env.VERCEL_ENV;
  const prevPublicToken = process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;
  const prevPrivateToken = process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN;
  const origFetch = globalThis.fetch;

  process.env.VERCEL_ENV = 'production';
  process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = 'test-public-token';
  delete process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN;

  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ data: mockResponseData }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof globalThis.fetch;

  try {
    await run();
  } finally {
    globalThis.fetch = origFetch;
    if (prevEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevEnv;
    if (prevPublicToken === undefined) delete process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;
    else process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = prevPublicToken;
    if (prevPrivateToken === undefined) delete process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN;
    else process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN = prevPrivateToken;
  }
}

function extractJsonLdObjects(html: string): any[] {
  const matches = [
    ...html.matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g),
  ];
  return matches.map((m) => JSON.parse(m[1]));
}

describe('Server-Rendered Money Truthfulness Regressions', () => {
  test('1. Atomic money-pair validation accepts valid non-negative decimals including genuine zero and rejects invalid inputs', () => {
    assert.deepEqual(parseServerMoneyPair({ amount: '95.00', currencyCode: 'USD' }), {
      amount: '95.00',
      currencyCode: 'USD',
    });
    assert.deepEqual(parseServerMoneyPair({ amount: '0.00', currencyCode: 'usd' }), {
      amount: '0.00',
      currencyCode: 'USD',
    });
    assert.deepEqual(parseServerMoneyPair({ amount: 0, currencyCode: 'ZAR' }), {
      amount: '0',
      currencyCode: 'ZAR',
    });
    assert.deepEqual(parseServerMoneyPair({ amount: '.50', currencyCode: 'EUR' }), {
      amount: '0.50',
      currencyCode: 'EUR',
    });

    assert.equal(formatServerMoneyText({ amount: '0.00', currencyCode: 'USD' }), 'USD 0.00');
    assert.equal(formatServerMoneyText({ amount: '95.00', currencyCode: 'USD' }), 'USD 95.00');

    const invalidCases: unknown[] = [
      undefined,
      null,
      '95.00',
      [],
      {},
      { amount: '95.00' },
      { amount: '95.00', currencyCode: null },
      { amount: '95.00', currencyCode: '' },
      { amount: '95.00', currencyCode: '   ' },
      { amount: '95.00', currencyCode: 'US' },
      { amount: '95.00', currencyCode: '123' },
      { amount: '95.00', currencyCode: 'BAD' },
      { amount: '95.00', currencyCode: 'ZZZ' },
      { amount: '95.00', currencyCode: 'XXX' },
      { currencyCode: 'USD' },
      { amount: null, currencyCode: 'USD' },
      { amount: '', currencyCode: 'USD' },
      { amount: '   ', currencyCode: 'USD' },
      { amount: '-10.00', currencyCode: 'USD' },
      { amount: '-0.00', currencyCode: 'USD' },
      { amount: -0, currencyCode: 'USD' },
      { amount: -5, currencyCode: 'USD' },
      { amount: Number.NaN, currencyCode: 'USD' },
      { amount: Number.POSITIVE_INFINITY, currencyCode: 'USD' },
      { amount: 'NaN', currencyCode: 'USD' },
      { amount: 'Infinity', currencyCode: 'USD' },
      { amount: '$95.00', currencyCode: 'USD' },
      { amount: '1,200.00', currencyCode: 'USD' },
      { amount: '95.00.1', currencyCode: 'USD' },
      { amount: '12.', currencyCode: 'USD' },
      { amount: '.', currencyCode: 'USD' },
      { amount: '1e5', currencyCode: 'USD' },
      { amount: 1e-7, currencyCode: 'USD' },
    ];

    for (const invalid of invalidCases) {
      assert.equal(parseServerMoneyPair(invalid), null, `Expected null for ${JSON.stringify(invalid)}`);
      assert.equal(formatServerMoneyText(invalid), 'Price unavailable');
    }
  });

  test('2. Both product schema implementations preserve valid USD and genuine zero without ZAR/0.00 fallbacks', () => {
    for (const generateSchema of [renderGenerateProductSchema, seoGenerateProductSchema]) {
      const usdProduct = {
        title: 'Studio Tour Hoodie',
        handle: 'studio-tour-hoodie',
        description: 'Tour fleece.',
        vendor: 'Sanelow Label Merch',
        priceRange: { minVariantPrice: { amount: '95.00', currencyCode: 'USD' } },
        variants: {
          edges: [
            {
              node: {
                id: 'gid://shopify/ProductVariant/1',
                title: 'Default Title',
                availableForSale: true,
                sku: 'STH-01',
                price: { amount: '95.00', currencyCode: 'USD' },
              },
            },
          ],
        },
      };

      const usdSchema = generateSchema(usdProduct, PROD_ORIGIN);
      assert.equal(usdSchema['@type'], 'Product');
      assert.equal(usdSchema.offers?.price, '95.00');
      assert.equal(usdSchema.offers?.priceCurrency, 'USD');

      const zeroProduct = {
        title: 'Digital Liner Notes',
        handle: 'digital-liner-notes',
        description: 'Complimentary collector zine.',
        availableForSale: true,
        priceRange: { minVariantPrice: { amount: '0.00', currencyCode: 'USD' } },
        variants: {
          edges: [
            {
              node: {
                id: 'gid://shopify/ProductVariant/2',
                title: 'Digital',
                availableForSale: true,
                price: { amount: '0.00', currencyCode: 'USD' },
              },
            },
          ],
        },
      };

      const zeroSchema = generateSchema(zeroProduct, PROD_ORIGIN);
      assert.equal(zeroSchema['@type'], 'Product');
      assert.equal(zeroSchema.offers?.price, '0.00');
      assert.equal(zeroSchema.offers?.priceCurrency, 'USD');
    }
  });

  test('3. Both product schema implementations omit invalid offers without cross-source mixing or minVariantPrice substitution', () => {
    const singleInvalidCases = [
      {
        label: 'mismatched singleVar amount + minVariantPrice currency',
        product: {
          title: 'Mismatched Tee',
          handle: 'mismatched-tee',
          availableForSale: true,
          priceRange: { minVariantPrice: { amount: '1200.00', currencyCode: 'ZAR' } },
          variants: {
            edges: [
              {
                node: {
                  id: 'gid://shopify/ProductVariant/10',
                  title: 'Default Title',
                  availableForSale: true,
                  sku: 'MMT-01',
                  price: { amount: '65.00' }, // missing currencyCode!
                },
              },
            ],
          },
        },
      },
      {
        label: 'singleVar invalid negative price with valid product minVariantPrice',
        product: {
          title: 'Negative Price Variant',
          handle: 'negative-price-variant',
          availableForSale: true,
          priceRange: { minVariantPrice: { amount: '65.00', currencyCode: 'USD' } },
          variants: {
            edges: [
              {
                node: {
                  id: 'gid://shopify/ProductVariant/11',
                  title: 'Default Title',
                  availableForSale: false,
                  price: { amount: '-15.00', currencyCode: 'USD' },
                },
              },
            ],
          },
        },
      },
      {
        label: 'singleVar invalid currency code with valid minVariantPrice',
        product: {
          title: 'Bad Currency Variant',
          handle: 'bad-currency-variant',
          availableForSale: true,
          priceRange: { minVariantPrice: { amount: '65.00', currencyCode: 'USD' } },
          variants: {
            edges: [
              {
                node: {
                  id: 'gid://shopify/ProductVariant/12',
                  title: 'Default Title',
                  availableForSale: true,
                  price: { amount: '65.00', currencyCode: 'ZZZ' },
                },
              },
            ],
          },
        },
      },
      {
        label: 'zero-variant product with missing priceRange',
        product: {
          title: 'No Price Product',
          handle: 'no-price-product',
          availableForSale: true,
          variants: { edges: [] },
        },
      },
    ];

    for (const generateSchema of [renderGenerateProductSchema, seoGenerateProductSchema]) {
      for (const tc of singleInvalidCases) {
        const schema = generateSchema(tc.product, PROD_ORIGIN);
        assert.equal(schema['@type'], 'Product', `${tc.label}: product schema must be preserved`);
        assert.equal(schema.name, tc.product.title);
        assert.equal(
          Object.prototype.hasOwnProperty.call(schema, 'offers'),
          false,
          `${tc.label}: invalid offer must be omitted`
        );
      }

      // Multi-variant ProductGroup with mixed valid, genuine zero, and invalid variant offers
      const mixedProduct = {
        id: 'gid://shopify/Product/999',
        title: 'Mixed Variant Hoodie',
        handle: 'mixed-variant-hoodie',
        description: 'Heavyweight piece.',
        vendor: 'Sanelow',
        options: [{ name: 'Size', values: ['S', 'M', 'L', 'XL'] }],
        priceRange: { minVariantPrice: { amount: '90.00', currencyCode: 'USD' } },
        variants: {
          edges: [
            {
              node: {
                id: 'gid://shopify/ProductVariant/s',
                title: 'S',
                sku: 'MVH-S',
                availableForSale: true,
                price: { amount: '90.00', currencyCode: 'USD' },
                selectedOptions: [{ name: 'Size', value: 'S' }],
              },
            },
            {
              node: {
                id: 'gid://shopify/ProductVariant/m',
                title: 'M',
                sku: 'MVH-M',
                availableForSale: true,
                price: { amount: '-10.00', currencyCode: 'USD' },
                selectedOptions: [{ name: 'Size', value: 'M' }],
              },
            },
            {
              node: {
                id: 'gid://shopify/ProductVariant/l',
                title: 'L',
                sku: 'MVH-L',
                availableForSale: false,
                price: { amount: '95.00', currencyCode: 'XXX' },
                selectedOptions: [{ name: 'Size', value: 'L' }],
              },
            },
            {
              node: {
                id: 'gid://shopify/ProductVariant/xl',
                title: 'XL',
                sku: 'MVH-XL',
                availableForSale: true,
                price: { amount: '0.00', currencyCode: 'USD' },
                selectedOptions: [{ name: 'Size', value: 'XL' }],
              },
            },
          ],
        },
      };

      const groupSchema = generateSchema(mixedProduct, PROD_ORIGIN);
      assert.equal(groupSchema['@type'], 'ProductGroup');
      assert.equal(groupSchema.hasVariant.length, 4);

      const [vS, vM, vL, vXL] = groupSchema.hasVariant;
      assert.equal(vS.offers?.price, '90.00');
      assert.equal(vS.offers?.priceCurrency, 'USD');
      assert.equal(Object.prototype.hasOwnProperty.call(vM, 'offers'), false);
      assert.equal(Object.prototype.hasOwnProperty.call(vL, 'offers'), false);
      assert.equal(vXL.offers?.price, '0.00');
      assert.equal(vXL.offers?.priceCurrency, 'USD');
    }
  });

  test('4. Rendered Product SSR HTML shows USD, genuine zero, and "Price unavailable" accurately while preserving availability and mixed ProductGroup offers', async () => {
    // a) Valid USD product (despite executeShopifyQuery ZA buyer context)
    await withMockStorefront(
      {
        product: {
          id: 'gid://shopify/Product/201',
          handle: 'usd-tour-hoodie',
          title: 'USD Tour Hoodie',
          description: 'Tour hoodie.',
          productType: 'Hoodie',
          vendor: 'Sanelow',
          availableForSale: true,
          priceRange: { minVariantPrice: { amount: '115.00', currencyCode: 'USD' } },
          options: [{ name: 'Size', values: ['M', 'L'] }],
          images: { edges: [] },
          variants: {
            edges: [
              {
                node: {
                  id: 'gid://shopify/ProductVariant/201m',
                  title: 'M',
                  sku: 'UTH-M',
                  availableForSale: true,
                  price: { amount: '115.00', currencyCode: 'USD' },
                  selectedOptions: [{ name: 'Size', value: 'M' }],
                },
              },
              {
                node: {
                  id: 'gid://shopify/ProductVariant/201l',
                  title: 'L',
                  sku: 'UTH-L',
                  availableForSale: false,
                  price: { amount: 'bad', currencyCode: 'USD' },
                  selectedOptions: [{ name: 'Size', value: 'L' }],
                },
              },
            ],
          },
        },
      },
      async () => {
        const { req, res, resState } = createMockHttp('/products/usd-tour-hoodie');
        await renderHandler(req, res);

        assert.equal(resState.statusCode, 200);
        assert.match(resState.body, />USD 115\.00<\/p>/);
        assert.doesNotMatch(resState.body, /ZAR 0\.00/);
        assert.match(resState.body, />\s*In stock\s*</);

        const schemas = extractJsonLdObjects(resState.body);
        const productLd = schemas.find((s) => s['@type'] === 'ProductGroup');
        assert.ok(productLd);
        assert.equal(productLd.hasVariant[0].offers?.priceCurrency, 'USD');
        assert.equal(productLd.hasVariant[0].offers?.price, '115.00');
        assert.equal(
          Object.prototype.hasOwnProperty.call(productLd.hasVariant[1], 'offers'),
          false
        );
      }
    );

    // b) Genuine zero USD product
    await withMockStorefront(
      {
        product: {
          id: 'gid://shopify/Product/202',
          handle: 'free-track-zine',
          title: 'Free Track Zine',
          description: 'Zero-priced promotional drop.',
          availableForSale: true,
          priceRange: { minVariantPrice: { amount: '0.00', currencyCode: 'USD' } },
          options: [],
          images: { edges: [] },
          variants: {
            edges: [
              {
                node: {
                  id: 'gid://shopify/ProductVariant/202a',
                  title: 'Default Title',
                  availableForSale: true,
                  price: { amount: '0.00', currencyCode: 'USD' },
                },
              },
            ],
          },
        },
      },
      async () => {
        const { req, res, resState } = createMockHttp('/products/free-track-zine');
        await renderHandler(req, res);

        assert.equal(resState.statusCode, 200);
        assert.match(resState.body, />USD 0\.00<\/p>/);
        const productLd = extractJsonLdObjects(resState.body).find(
          (s) => s['@type'] === 'Product'
        );
        assert.equal(productLd?.offers?.price, '0.00');
        assert.equal(productLd?.offers?.priceCurrency, 'USD');
      }
    );

    // c) Mismatched / missing currency / malformed product price
    await withMockStorefront(
      {
        product: {
          id: 'gid://shopify/Product/203',
          handle: 'unpriced-cap',
          title: 'Unpriced Cap',
          description: 'Collector piece.',
          availableForSale: false,
          priceRange: { minVariantPrice: { amount: '45.00', currencyCode: '' } },
          options: [],
          images: { edges: [] },
          variants: {
            edges: [
              {
                node: {
                  id: 'gid://shopify/ProductVariant/203a',
                  title: 'Default Title',
                  availableForSale: false,
                  price: { currencyCode: 'USD' }, // amount missing on variant!
                },
              },
            ],
          },
        },
      },
      async () => {
        const { req, res, resState } = createMockHttp('/products/unpriced-cap');
        await renderHandler(req, res);

        assert.equal(resState.statusCode, 200);
        assert.match(resState.body, />Price unavailable<\/p>/);
        assert.doesNotMatch(resState.body, /ZAR 0\.00|0\.00/);
        assert.match(resState.body, />\s*Unavailable\s*</);

        const productLd = extractJsonLdObjects(resState.body).find(
          (s) => s['@type'] === 'Product'
        );
        assert.ok(productLd);
        assert.equal(Object.prototype.hasOwnProperty.call(productLd, 'offers'), false);
      }
    );
  });

  test('5. Rendered Collection card HTML renders genuine USD/ZAR/zero prices and "Price unavailable" without ZAR 0.00 fallbacks while preserving collection heading behavior', async () => {
    await withMockStorefront(
      {
        collection: {
          id: 'gid://shopify/Collection/555',
          handle: 'sanelow-merch-group',
          title: 'Sanelow Merch Group',
          description: '',
          image: null,
          products: {
            edges: [
              {
                node: {
                  id: 'p1',
                  handle: 'valid-usd-hoodie',
                  title: 'Valid USD Hoodie',
                  priceRange: { minVariantPrice: { amount: '89.00', currencyCode: 'USD' } },
                  images: { edges: [] },
                },
              },
              {
                node: {
                  id: 'p2',
                  handle: 'genuine-zero-sticker',
                  title: 'Genuine Zero Sticker',
                  priceRange: { minVariantPrice: { amount: '0.00', currencyCode: 'USD' } },
                  images: { edges: [] },
                },
              },
              {
                node: {
                  id: 'p3',
                  handle: 'missing-price-tee',
                  title: 'Missing Price Tee',
                  priceRange: null,
                  images: { edges: [] },
                },
              },
              {
                node: {
                  id: 'p4',
                  handle: 'partial-price-shorts',
                  title: 'Partial Price Shorts',
                  priceRange: { minVariantPrice: { amount: '55.00' } },
                  images: { edges: [] },
                },
              },
              {
                node: {
                  id: 'p5',
                  handle: 'negative-price-jacket',
                  title: 'Negative Price Jacket',
                  priceRange: { minVariantPrice: { amount: '-12.00', currencyCode: 'ZAR' } },
                  images: { edges: [] },
                },
              },
              {
                node: {
                  id: 'p6',
                  handle: 'bad-currency-beanie',
                  title: 'Bad Currency Beanie',
                  priceRange: { minVariantPrice: { amount: '35.00', currencyCode: 'ZZZ' } },
                  images: { edges: [] },
                },
              },
            ],
          },
        },
      },
      async () => {
        const { req, res, resState } = createMockHttp('/collections/sanelow-merch-group');
        await renderHandler(req, res);

        assert.equal(resState.statusCode, 200);
        assert.match(resState.body, /<h1 class="sr-only">Sanelow Merch Group<\/h1>/);
        assert.match(resState.body, />USD 89\.00<\/p>/);
        assert.match(resState.body, />USD 0\.00<\/p>/);
        assert.equal((resState.body.match(/>Price unavailable<\/p>/g) || []).length, 4);
        assert.doesNotMatch(resState.body, /ZAR 0\.00/);
      }
    );
  });

  test('6. Currency validation fails closed when Intl.supportedValuesOf is unavailable or throws', () => {
    const intlObj = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
    const hadOwnDescriptor = Object.getOwnPropertyDescriptor(intlObj, 'supportedValuesOf');
    const sampleProduct = {
      title: 'Archive Hoodie',
      handle: 'archive-hoodie',
      availableForSale: true,
      priceRange: { minVariantPrice: { amount: '95.00', currencyCode: 'USD' } },
      variants: {
        edges: [
          {
            node: {
              id: 'gid://shopify/ProductVariant/301',
              title: 'Default Title',
              availableForSale: true,
              price: { amount: '95.00', currencyCode: 'USD' },
            },
          },
        ],
      },
    };

    try {
      // Case A: Intl.supportedValuesOf unavailable
      Object.defineProperty(intlObj, 'supportedValuesOf', {
        configurable: true,
        writable: true,
        value: undefined,
      });

      assert.equal(isValidServerCurrencyCode('USD'), false);
      assert.equal(isValidServerCurrencyCode('ZAR'), false);
      assert.equal(parseServerMoneyPair({ amount: '95.00', currencyCode: 'USD' }), null);
      assert.equal(formatServerMoneyText({ amount: '95.00', currencyCode: 'USD' }), 'Price unavailable');
      assert.equal(
        Object.prototype.hasOwnProperty.call(renderGenerateProductSchema(sampleProduct, PROD_ORIGIN), 'offers'),
        false
      );
      assert.equal(
        Object.prototype.hasOwnProperty.call(seoGenerateProductSchema(sampleProduct, PROD_ORIGIN), 'offers'),
        false
      );

      // Case B: Intl.supportedValuesOf throws
      Object.defineProperty(intlObj, 'supportedValuesOf', {
        configurable: true,
        writable: true,
        value: () => {
          throw new RangeError('ICU currency list unavailable');
        },
      });

      assert.equal(isValidServerCurrencyCode('USD'), false);
      assert.equal(isValidServerCurrencyCode('ZAR'), false);
      assert.equal(parseServerMoneyPair({ amount: '95.00', currencyCode: 'ZAR' }), null);
      assert.equal(formatServerMoneyText({ amount: '95.00', currencyCode: 'ZAR' }), 'Price unavailable');
      assert.equal(
        Object.prototype.hasOwnProperty.call(renderGenerateProductSchema(sampleProduct, PROD_ORIGIN), 'offers'),
        false
      );
      assert.equal(
        Object.prototype.hasOwnProperty.call(seoGenerateProductSchema(sampleProduct, PROD_ORIGIN), 'offers'),
        false
      );
    } finally {
      if (hadOwnDescriptor) {
        Object.defineProperty(intlObj, 'supportedValuesOf', hadOwnDescriptor);
      } else {
        delete intlObj.supportedValuesOf;
      }
    }

    assert.equal(isValidServerCurrencyCode('USD'), true);
  });

  test('7. api/_seo.ts Organization contactPoint schema preserves existing fields without availableLanguage', () => {
    const org = seoGenerateOrganizationSchema(PROD_ORIGIN);
    assert.equal(org.email, 'merch@sanelowmusiclabel.co.za');
    assert.equal(org.contactPoint.length, 1);
    assert.deepEqual(org.contactPoint[0], {
      '@type': 'ContactPoint',
      email: 'merch@sanelowmusiclabel.co.za',
      contactType: 'customer service',
    });
    assert.equal(
      Object.prototype.hasOwnProperty.call(org.contactPoint[0], 'availableLanguage'),
      false
    );
  });
});
