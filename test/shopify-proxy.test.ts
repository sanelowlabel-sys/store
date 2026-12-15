import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import handler from '../api/shopify';
import vercelConfig from '../vercel.json';

// Helper to create a mock HTTP request and response
function createMockHttp({
  method = 'POST',
  headers = { 'content-type': 'application/json' },
  body,
  streamChunks,
}: {
  method?: string;
  headers?: Record<string, string>;
  body?: any;
  streamChunks?: string[];
}) {
  const req: any = {
    method,
    headers: { ...headers },
    body,
  };

  if (streamChunks) {
    req[Symbol.asyncIterator] = async function* () {
      for (const chunk of streamChunks) {
        yield Buffer.from(chunk);
      }
    };
  }

  const resState = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: '',
    ended: false,
  };

  const res: any = {
    get headersSent() {
      return resState.ended;
    },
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
      resState.ended = true;
    },
  };

  return { req, res, resState };
}

function restoreEnvVar(key: string, previousValue: string | undefined) {
  if (previousValue === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = previousValue;
  }
}

describe('Shopify Proxy Security & Validation Tests', () => {
  // Set required dummy domain for tests to prevent domain mismatch error
  process.env.SHOPIFY_STORE_DOMAIN = 'sx71id-uy.myshopify.com';
  process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = 'test_token_123';

  test('1. A caller cannot supply arbitrary GraphQL, even under an allowed operation name', async () => {
    // Attempt to pass an arbitrary query along with an allowed operation
    const { req, res, resState } = createMockHttp({
      body: {
        operation: 'GetProducts',
        query: '{ customers(first: 10) { edges { node { id email } } } }',
      },
    });

    await handler(req, res);

    assert.equal(resState.statusCode, 400);
    const data = JSON.parse(resState.body);
    assert.equal(data.error, 'ARBITRARY_GRAPHQL_REJECTED');
    assert.match(data.message, /Client-supplied GraphQL query strings are not permitted/);
  });

  test('2. A caller supplying only arbitrary GraphQL without operation is rejected', async () => {
    const { req, res, resState } = createMockHttp({
      body: {
        query: '{ shop { name } }',
      },
    });

    await handler(req, res);

    assert.equal(resState.statusCode, 400);
    const data = JSON.parse(resState.body);
    assert.equal(data.error, 'ARBITRARY_GRAPHQL_REJECTED');
  });

  test('3. Oversized already-parsed request bodies (> 64 KB) are rejected with 413', async () => {
    // Create an object larger than 64 KB (65,536 bytes)
    const largePadding = 'A'.repeat(70 * 1024);
    const { req, res, resState } = createMockHttp({
      body: {
        operation: 'GetProducts',
        variables: { first: 10, padding: largePadding },
      },
    });

    await handler(req, res);

    assert.equal(resState.statusCode, 413);
    const data = JSON.parse(resState.body);
    assert.match(data.error, /Payload Too Large/i);
  });

  test('4. Oversized streamed request bodies (> 64 KB) are rejected with 413', async () => {
    const chunk1 = JSON.stringify({ operation: 'GetProducts', padding: 'x'.repeat(40 * 1024) }).slice(0, 35000);
    const chunk2 = 'y'.repeat(40 * 1024);

    const { req, res, resState } = createMockHttp({
      streamChunks: [chunk1, chunk2],
    });

    await handler(req, res);

    assert.equal(resState.statusCode, 413);
    const data = JSON.parse(resState.body);
    assert.match(data.error, /Payload Too Large/i);
  });

  test('5. Malformed bodies (arrays, null, primitives) are rejected with 400', async () => {
    // Test array body
    const mockArray = createMockHttp({ body: ['GetProducts'] });
    await handler(mockArray.req, mockArray.res);
    assert.equal(mockArray.resState.statusCode, 400);

    // Test null body
    const mockNull = createMockHttp({ body: null });
    await handler(mockNull.req, mockNull.res);
    assert.equal(mockNull.resState.statusCode, 400);
  });

  test('6. Unknown operations are rejected with 400', async () => {
    const { req, res, resState } = createMockHttp({
      body: {
        operation: 'DropAllCollections',
        variables: {},
      },
    });

    await handler(req, res);

    assert.equal(resState.statusCode, 400);
    const data = JSON.parse(resState.body);
    assert.equal(data.error, 'UNKNOWN_OPERATION');
  });

  test('7. Invalid variables are strictly rejected: GetProducts pagination limit', async () => {
    // first > 100
    const { req, res, resState } = createMockHttp({
      body: {
        operation: 'GetProducts',
        variables: { first: 500 },
      },
    });

    await handler(req, res);

    assert.equal(resState.statusCode, 400);
    const data = JSON.parse(resState.body);
    assert.equal(data.error, 'INVALID_VARIABLES');
    assert.match(data.message, /first.*between 1 and 100/i);
  });

  test('8. Invalid variables are strictly rejected: CartLinesAdd quantity & line bounds', async () => {
    // Line quantity <= 0
    const mockZeroQty = createMockHttp({
      body: {
        operation: 'CartLinesAdd',
        variables: {
          cartId: 'gid://shopify/Cart/123',
          lines: [{ merchandiseId: 'gid://shopify/ProductVariant/456', quantity: 0 }],
        },
      },
    });

    await handler(mockZeroQty.req, mockZeroQty.res);
    assert.equal(mockZeroQty.resState.statusCode, 400);
    assert.match(JSON.parse(mockZeroQty.resState.body).message, /quantity must be an integer between 1 and 100/i);

    // Empty lines array
    const mockEmptyLines = createMockHttp({
      body: {
        operation: 'CartLinesAdd',
        variables: {
          cartId: 'gid://shopify/Cart/123',
          lines: [],
        },
      },
    });

    await handler(mockEmptyLines.req, mockEmptyLines.res);
    assert.equal(mockEmptyLines.resState.statusCode, 400);
    assert.match(JSON.parse(mockEmptyLines.resState.body).message, /non-empty array/i);
  });

  test('9. Admin API tokens (shpat_* / shpca_*) are rejected immediately with 500', async () => {
    const origToken = process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;
    try {
      process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = 'shpat_999999999999999999999';

      const { req, res, resState } = createMockHttp({
        body: {
          operation: 'GetProducts',
          variables: { first: 10 },
        },
      });

      await handler(req, res);

      assert.equal(resState.statusCode, 500);
      assert.equal(resState.ended, true);
      assert.equal(resState.headers['cache-control'], 'no-store');
      const data = JSON.parse(resState.body);
      assert.equal(data.error, 'ADMIN_TOKEN_NOT_SUPPORTED');
    } finally {
      restoreEnvVar('SHOPIFY_STOREFRONT_ACCESS_TOKEN', origToken);
    }
  });

  test('10. Vercel routing regex guarantees static assets and API routes are excluded from catch-all while valid SPA routes target /index', () => {
    const staleHtmlFallback = vercelConfig.rewrites.find((r: any) => r.destination === '/index.html');
    assert.equal(staleHtmlFallback, undefined, 'Stale /index.html fallback must be removed');

    const rootSpaRule = vercelConfig.rewrites.find((r: any) => r.source === '/');
    assert.equal(rootSpaRule?.destination, '/index', 'Root / must rewrite to /index');

    const notFoundRule = vercelConfig.rewrites.find(
      (r: any) => r.destination === '/api/render?type=not-found'
    );
    assert.ok(notFoundRule, 'Unknown-route catch-all rewrite to /api/render?type=not-found must exist');

    // Parse the negative lookahead regex
    const regex = new RegExp(`^${notFoundRule.source}$`);

    // API routes must NOT be rewritten to not-found SSR (reaches serverless function or native 404)
    assert.equal(regex.test('/api/shopify'), false, '/api/shopify must NOT match catch-all');
    assert.equal(regex.test('/api/health'), false, '/api/health must NOT match catch-all');

    // Static assets in /assets/ or with file extensions must NOT be rewritten to not-found HTML
    assert.equal(regex.test('/assets/index-D8abc123.js'), false, 'JS assets must NOT match catch-all');
    assert.equal(regex.test('/assets/style-A1b2c3.css'), false, 'CSS assets must NOT match catch-all');
    assert.equal(regex.test('/assets/missing'), false, 'Missing /assets/* paths must NOT match catch-all');
    assert.equal(regex.test('/favicon.ico'), false, 'Favicon must NOT match catch-all');
    assert.equal(regex.test('/logo.svg'), false, 'SVG logo must NOT match catch-all');
    assert.equal(regex.test('/sanelow-hoodie.webp'), false, 'WebP image must NOT match catch-all');

    // Unknown/unsupported page routes MUST match catch-all to return HTTP 404 via /api/render?type=not-found
    assert.equal(regex.test('/__unknown-route-check__'), true, 'Unknown path must match catch-all');
    assert.equal(regex.test('/products'), true, '/products without handle must match catch-all');
    assert.equal(regex.test('/collections'), true, '/collections without handle must match catch-all');
  });


  test('11. Outer catch-all returns fixed INTERNAL_SERVER_ERROR payload with no-store header and logs fixed event without sentinel secrets, stack traces, or buyer data', async () => {
    const origDomain = process.env.SHOPIFY_STORE_DOMAIN;
    const origAccess = process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;
    const origPrivate = process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN;
    const origConsoleError = console.error;

    const sentinels = [
      'SENTINEL_FATAL_MESSAGE_991',
      'SENTINEL_STACK_FRAME_992',
      'SENTINEL_PRIVATE_TOKEN_993',
      'SENTINEL_BUYER_EMAIL_994',
      'SENTINEL_CART_ID_995',
      'SENTINEL_CHECKOUT_URL_996',
    ];

    const capturedLogs: unknown[][] = [];
    console.error = (...args: unknown[]) => {
      capturedLogs.push(args);
    };

    try {
      process.env.SHOPIFY_STORE_DOMAIN = 'sx71id-uy.myshopify.com';
      process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN = 'SENTINEL_PRIVATE_TOKEN_993';
      delete process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;

      const { req, res, resState } = createMockHttp({
        body: {
          operation: 'GetCart',
          variables: { cartId: 'gid://shopify/Cart/SENTINEL_CART_ID_995' },
        },
      });

      // Force outer catch-all on req.headers lookup inside the private-token buyer-IP branch
      req.headers = new Proxy(
        { 'content-type': 'application/json' },
        {
          get(target, prop) {
            if (prop === 'x-vercel-forwarded-for') {
              const err: any = new Error(
                'SENTINEL_FATAL_MESSAGE_991 token=SENTINEL_PRIVATE_TOKEN_993 buyer=SENTINEL_BUYER_EMAIL_994'
              );
              err.stack = 'Error: SENTINEL_STACK_FRAME_992\n at /srv/api/shopify.ts:974:1';
              err.context = {
                cartId: 'SENTINEL_CART_ID_995',
                checkoutUrl: 'https://checkout.example.invalid/SENTINEL_CHECKOUT_URL_996',
              };
              throw err;
            }
            return (target as Record<string | symbol, unknown>)[prop];
          },
        }
      );

      await handler(req, res);

      assert.equal(resState.statusCode, 500);
      assert.equal(resState.ended, true);
      assert.equal(resState.headers['content-type'], 'application/json');
      assert.equal(resState.headers['cache-control'], 'no-store');

      const payload = JSON.parse(resState.body);
      assert.equal(payload.error, 'INTERNAL_SERVER_ERROR');
      assert.equal(payload.message, 'An unexpected server error occurred in the Shopify proxy.');

      assert.equal(capturedLogs.length, 1);
      assert.deepEqual(capturedLogs[0], ['[Shopify Proxy]: INTERNAL_SERVER_ERROR']);

      const serializedLogs = JSON.stringify(capturedLogs);
      for (const sentinel of sentinels) {
        assert.equal(
          resState.body.includes(sentinel),
          false,
          `Response body must not disclose sentinel "${sentinel}"`
        );
        assert.equal(
          serializedLogs.includes(sentinel),
          false,
          `Server logs must not disclose sentinel "${sentinel}"`
        );
      }
    } finally {
      console.error = origConsoleError;
      restoreEnvVar('SHOPIFY_STORE_DOMAIN', origDomain);
      restoreEnvVar('SHOPIFY_STOREFRONT_ACCESS_TOKEN', origAccess);
      restoreEnvVar('SHOPIFY_STOREFRONT_PRIVATE_TOKEN', origPrivate);
    }
  });

  test('12. INVALID_STORE_DOMAIN keeps 500 + no-store + error code using a fixed message without echoing rawDomain', async () => {
    const origDomain = process.env.SHOPIFY_STORE_DOMAIN;
    const origAccess = process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;
    const origConsoleError = console.error;
    const capturedLogs: unknown[][] = [];
    console.error = (...args: unknown[]) => {
      capturedLogs.push(args);
    };

    const sentinelDomain = 'sentinel-misconfigured-store-884.example.invalid';

    try {
      process.env.SHOPIFY_STORE_DOMAIN = sentinelDomain;
      process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = 'test_token_123';

      const { req, res, resState } = createMockHttp({
        body: {
          operation: 'GetProducts',
          variables: { first: 10 },
        },
      });

      await handler(req, res);

      assert.equal(resState.statusCode, 500);
      assert.equal(resState.ended, true);
      assert.equal(resState.headers['content-type'], 'application/json');
      assert.equal(resState.headers['cache-control'], 'no-store');

      const payload = JSON.parse(resState.body);
      assert.equal(payload.error, 'INVALID_STORE_DOMAIN');
      assert.equal(payload.message, 'Store domain configuration is invalid.');
      assert.equal(resState.body.includes(sentinelDomain), false, 'Response must not reflect configured domain');
      assert.equal(JSON.stringify(capturedLogs).includes(sentinelDomain), false);
    } finally {
      console.error = origConsoleError;
      restoreEnvVar('SHOPIFY_STORE_DOMAIN', origDomain);
      restoreEnvVar('SHOPIFY_STOREFRONT_ACCESS_TOKEN', origAccess);
    }
  });

  test('13. Forwards mocked catalogue and cart upstream fixtures unchanged with 200 and Cache-Control: no-store', async () => {
    const origDomain = process.env.SHOPIFY_STORE_DOMAIN;
    const origAccess = process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;
    const origPrivate = process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN;
    const origFetch = globalThis.fetch;

    try {
      process.env.SHOPIFY_STORE_DOMAIN = 'sx71id-uy.myshopify.com';
      process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = 'test_public_token_fixture';
      delete process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN;

      const catalogueFixture = JSON.stringify({
        data: {
          products: {
            edges: [
              {
                node: {
                  id: 'gid://shopify/Product/101',
                  title: 'Fixture Heavyweight Tee',
                  handle: 'fixture-heavyweight-tee',
                },
              },
            ],
          },
        },
      });

      let requestedUrl = '';
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        requestedUrl = String(input);
        return new Response(catalogueFixture, {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as typeof fetch;

      const catHttp = createMockHttp({
        body: { operation: 'GetProducts', variables: { first: 12 } },
      });
      await handler(catHttp.req, catHttp.res);

      assert.equal(requestedUrl, 'https://sx71id-uy.myshopify.com/api/2026-10/graphql.json');
      assert.equal(catHttp.resState.statusCode, 200);
      assert.equal(catHttp.resState.ended, true);
      assert.equal(catHttp.resState.headers['cache-control'], 'no-store');
      assert.equal(catHttp.resState.headers['content-type'], 'application/json');
      assert.equal(catHttp.resState.body, catalogueFixture);

      // Cart fixture including userErrors/errors passthrough remains unaltered
      const cartFixture = JSON.stringify({
        data: {
          cartCreate: {
            cart: {
              id: 'gid://shopify/Cart/fixture-1',
              checkoutUrl: 'https://sx71id-uy.myshopify.com/cart/c/fixture-1',
              totalQuantity: 1,
            },
            userErrors: [{ field: ['lines', '0'], message: 'Insufficient inventory' }],
          },
        },
      });

      globalThis.fetch = (async () =>
        new Response(cartFixture, {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch;

      const cartHttp = createMockHttp({
        body: {
          operation: 'CartCreate',
          variables: {
            input: {
              buyerIdentity: { countryCode: 'ZA' },
              lines: [{ merchandiseId: 'gid://shopify/ProductVariant/1', quantity: 1 }],
            },
          },
        },
      });
      await handler(cartHttp.req, cartHttp.res);

      assert.equal(cartHttp.resState.statusCode, 200);
      assert.equal(cartHttp.resState.ended, true);
      assert.equal(cartHttp.resState.headers['cache-control'], 'no-store');
      assert.equal(cartHttp.resState.body, cartFixture);
    } finally {
      globalThis.fetch = origFetch;
      restoreEnvVar('SHOPIFY_STORE_DOMAIN', origDomain);
      restoreEnvVar('SHOPIFY_STOREFRONT_ACCESS_TOKEN', origAccess);
      restoreEnvVar('SHOPIFY_STOREFRONT_PRIVATE_TOKEN', origPrivate);
    }
  });

  test('14. Preserves upstream timeout/fetch-failure 502 contract and 503 missing-token contract with no-store headers and response completion', async () => {
    const origDomain = process.env.SHOPIFY_STORE_DOMAIN;
    const origAccess = process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;
    const origPrivate = process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN;
    const origFetch = globalThis.fetch;

    try {
      process.env.SHOPIFY_STORE_DOMAIN = 'sx71id-uy.myshopify.com';
      process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = 'test_public_token_fixture';
      delete process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN;

      // (a) AbortError timeout returns 502 SHOPIFY_FETCH_FAILED timeout message
      globalThis.fetch = (async () => {
        const err = new Error('The operation was aborted');
        err.name = 'AbortError';
        throw err;
      }) as typeof fetch;

      const timeoutHttp = createMockHttp({
        body: { operation: 'GetProducts', variables: { first: 10 } },
      });
      await handler(timeoutHttp.req, timeoutHttp.res);

      assert.equal(timeoutHttp.resState.statusCode, 502);
      assert.equal(timeoutHttp.resState.ended, true);
      assert.equal(timeoutHttp.resState.headers['cache-control'], 'no-store');
      const timeoutPayload = JSON.parse(timeoutHttp.resState.body);
      assert.equal(timeoutPayload.error, 'SHOPIFY_FETCH_FAILED');
      assert.equal(timeoutPayload.message, 'Shopify request timed out after 12s.');

      // (b) Upstream network error returns 502 without leaking exception message
      globalThis.fetch = (async () => {
        throw new Error('SENTINEL_NETWORK_REASON_771');
      }) as typeof fetch;

      const netHttp = createMockHttp({
        body: { operation: 'GetProducts', variables: { first: 10 } },
      });
      await handler(netHttp.req, netHttp.res);

      assert.equal(netHttp.resState.statusCode, 502);
      assert.equal(netHttp.resState.ended, true);
      assert.equal(netHttp.resState.headers['cache-control'], 'no-store');
      const netPayload = JSON.parse(netHttp.resState.body);
      assert.equal(netPayload.error, 'SHOPIFY_FETCH_FAILED');
      assert.equal(netPayload.message, 'Unable to communicate with Shopify Storefront API.');
      assert.equal(netHttp.resState.body.includes('SENTINEL_NETWORK_REASON_771'), false);

      // (c) Missing tokens preserve 503 SHOPIFY_STOREFRONT_TOKEN_MISSING shape
      delete process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;
      delete process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN;

      const missingTokenHttp = createMockHttp({
        body: { operation: 'GetProducts', variables: { first: 10 } },
      });
      await handler(missingTokenHttp.req, missingTokenHttp.res);

      assert.equal(missingTokenHttp.resState.statusCode, 503);
      assert.equal(missingTokenHttp.resState.ended, true);
      assert.equal(missingTokenHttp.resState.headers['cache-control'], 'no-store');
      const missingPayload = JSON.parse(missingTokenHttp.resState.body);
      assert.equal(missingPayload.error, 'SHOPIFY_STOREFRONT_TOKEN_MISSING');
      assert.equal(missingPayload.configured, false);
      assert.equal(missingPayload.storeDomain, 'sx71id-uy.myshopify.com');
    } finally {
      globalThis.fetch = origFetch;
      restoreEnvVar('SHOPIFY_STORE_DOMAIN', origDomain);
      restoreEnvVar('SHOPIFY_STOREFRONT_ACCESS_TOKEN', origAccess);
      restoreEnvVar('SHOPIFY_STOREFRONT_PRIVATE_TOKEN', origPrivate);
    }
  });
});
