import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import {
  getOrCreateShopifyCart,
  addLinesToCart,
  updateLineInCart,
  removeLineFromCart,
  applyDiscountToCart,
  getShopifyCart,
  setCustomShopifyFetchForTest,
} from '../src/lib/shopify';
import {
  ADD_TO_BAG_ERROR_MESSAGE,
  createStoreCartCheckoutCoordinator,
} from '../src/lib/checkout-prep';

const CART_STORAGE_KEY = 'sanelow_shopify_cart_id';

function makeRawCart(overrides: Record<string, unknown> = {}) {
  return {
    id: 'gid://shopify/Cart/saved-cart-001',
    checkoutUrl: 'https://sx71id-uy.myshopify.com/cart/c/saved-cart-001',
    totalQuantity: 2,
    cost: {
      subtotalAmount: { amount: '1899.00', currencyCode: 'ZAR' },
      totalAmount: { amount: '1899.00', currencyCode: 'ZAR' },
      totalTaxAmount: { amount: '0.00', currencyCode: 'ZAR' },
      totalDutyAmount: null,
    },
    discountCodes: [{ code: 'DROP10', applicable: true }],
    lines: {
      edges: [
        {
          node: {
            id: 'gid://shopify/CartLine/line-1',
            quantity: 2,
            cost: {
              totalAmount: { amount: '1899.00', currencyCode: 'ZAR' },
              subtotalAmount: { amount: '1899.00', currencyCode: 'ZAR' },
              amountPerQuantity: { amount: '949.50', currencyCode: 'ZAR' },
              compareAtAmountPerQuantity: null,
            },
            merchandise: {
              id: 'gid://shopify/ProductVariant/101',
              title: 'M',
              availableForSale: true,
              sku: 'SL-TEE-M',
              selectedOptions: [{ name: 'Size', value: 'M' }],
              image: { url: 'https://cdn.shopify.com/s/files/1/tee.webp', altText: 'Tee' },
              price: { amount: '949.50', currencyCode: 'ZAR' },
              compareAtPrice: null,
              product: {
                id: 'gid://shopify/Product/101',
                title: 'Heavyweight Crest Tee',
                handle: 'heavyweight-crest-tee',
              },
            },
            discountAllocations: [],
          },
        },
      ],
    },
    ...overrides,
  };
}

function createMockStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  const ops: Array<{ op: 'get' | 'set' | 'remove'; key: string; value?: string }> = [];

  const storage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      ops.push({ op: 'get', key });
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      ops.push({ op: 'remove', key });
      store.delete(key);
    },
    setItem(key: string, value: string) {
      ops.push({ op: 'set', key, value });
      store.set(key, String(value));
    },
  };

  return { storage, store, ops };
}

function restoreEnv(
  origStorage: Storage | undefined,
  origFetch: typeof fetch,
  origWindow: unknown
) {
  setCustomShopifyFetchForTest(null);
  globalThis.fetch = origFetch;
  if (origStorage === undefined) {
    delete (globalThis as any).localStorage;
  } else {
    (globalThis as any).localStorage = origStorage;
  }
  if (origWindow === undefined) {
    delete (globalThis as any).window;
  } else {
    (globalThis as any).window = origWindow;
  }
}

describe('Saved-Cart Recovery Security & Reliability Regressions', () => {
  test('1. Existing valid saved cart retains stored ID, returns cart with money/lines/discounts/checkoutUrl intact, and never calls CartCreate', async () => {
    const origStorage = (globalThis as any).localStorage;
    const origFetch = globalThis.fetch;
    const origWindow = (globalThis as any).window;

    const { storage, store } = createMockStorage({
      [CART_STORAGE_KEY]: 'gid://shopify/Cart/saved-cart-001',
    });

    try {
      (globalThis as any).localStorage = storage;
      (globalThis as any).window = {};

      const operations: string[] = [];
      const rawCart = makeRawCart();

      globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
        const parsedBody = JSON.parse(String(init?.body || '{}'));
        operations.push(parsedBody.operation);
        assert.deepEqual(parsedBody.variables, { cartId: 'gid://shopify/Cart/saved-cart-001' });
        return new Response(JSON.stringify({ data: { cart: rawCart } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as typeof fetch;

      const cart = await getOrCreateShopifyCart();

      assert.ok(cart);
      assert.equal(cart.id, 'gid://shopify/Cart/saved-cart-001');
      assert.equal(cart.checkoutUrl, 'https://sx71id-uy.myshopify.com/cart/c/saved-cart-001');
      assert.equal(cart.totalQuantity, 2);
      assert.deepEqual(cart.cost?.totalAmount, { amount: '1899.00', currencyCode: 'ZAR' });
      assert.deepEqual(cart.discountCodes, [{ code: 'DROP10', applicable: true }]);
      assert.equal(cart.lines.length, 1);
      assert.deepEqual(operations, ['GetCart']);
      assert.equal(store.get(CART_STORAGE_KEY), 'gid://shopify/Cart/saved-cart-001');

      // Genuine empty saved cart (lines: { edges: [] }) is accepted cleanly without replacement
      const emptyRawCart = makeRawCart({
        id: 'gid://shopify/Cart/saved-empty-001',
        totalQuantity: 0,
        discountCodes: [],
        lines: { edges: [] },
      });
      const emptyStorage = createMockStorage({
        [CART_STORAGE_KEY]: 'gid://shopify/Cart/saved-empty-001',
      });
      (globalThis as any).localStorage = emptyStorage.storage;
      const emptyOps: string[] = [];
      globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
        const parsedBody = JSON.parse(String(init?.body || '{}'));
        emptyOps.push(parsedBody.operation);
        return new Response(JSON.stringify({ data: { cart: emptyRawCart } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as typeof fetch;

      const emptyCart = await getOrCreateShopifyCart();
      assert.ok(emptyCart);
      assert.equal(emptyCart.id, 'gid://shopify/Cart/saved-empty-001');
      assert.deepEqual(emptyCart.lines, []);
      assert.deepEqual(emptyOps, ['GetCart']);
      assert.equal(emptyStorage.store.get(CART_STORAGE_KEY), 'gid://shopify/Cart/saved-empty-001');
    } finally {
      restoreEnv(origStorage, origFetch, origWindow);
    }
  });

  test('2. Explicit error-free data.cart: null removes stale ID and executes replacement CartCreate once', async () => {
    const origStorage = (globalThis as any).localStorage;
    const origFetch = globalThis.fetch;
    const origWindow = (globalThis as any).window;

    const { storage, store, ops } = createMockStorage({
      [CART_STORAGE_KEY]: 'gid://shopify/Cart/expired-cart-001',
    });

    try {
      (globalThis as any).localStorage = storage;
      (globalThis as any).window = {};

      const operations: string[] = [];
      const replacementRaw = makeRawCart({
        id: 'gid://shopify/Cart/replacement-cart-002',
        checkoutUrl: 'https://sx71id-uy.myshopify.com/cart/c/replacement-cart-002',
        totalQuantity: 0,
        discountCodes: [],
        lines: { edges: [] },
      });

      globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
        const parsedBody = JSON.parse(String(init?.body || '{}'));
        operations.push(parsedBody.operation);

        if (parsedBody.operation === 'GetCart') {
          return new Response(JSON.stringify({ data: { cart: null } }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        if (parsedBody.operation === 'CartCreate') {
          return new Response(
            JSON.stringify({
              data: {
                cartCreate: {
                  cart: replacementRaw,
                  userErrors: [],
                },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        throw new Error(`Unexpected operation: ${parsedBody.operation}`);
      }) as typeof fetch;

      const cart = await getOrCreateShopifyCart();

      assert.ok(cart);
      assert.equal(cart.id, 'gid://shopify/Cart/replacement-cart-002');
      assert.deepEqual(operations, ['GetCart', 'CartCreate']);
      assert.equal(store.get(CART_STORAGE_KEY), 'gid://shopify/Cart/replacement-cart-002');
      assert.ok(
        ops.some((o) => o.op === 'remove' && o.key === CART_STORAGE_KEY),
        'Expected old ID removal before creating replacement cart'
      );
    } finally {
      restoreEnv(origStorage, origFetch, origWindow);
    }
  });

  test('3. Network, HTTP 500/502, and 503 configured:false failures retain saved ID, never call CartCreate, and return null', async () => {
    const origStorage = (globalThis as any).localStorage;
    const origFetch = globalThis.fetch;
    const origWindow = (globalThis as any).window;

    try {
      const failureModes: Array<{
        label: string;
        setupWindow: boolean;
        impl: (op: string) => Promise<Response>;
      }> = [
        {
          label: 'HTTP 502 Invalid Upstream Response',
          setupWindow: true,
          impl: async () =>
            new Response(
              JSON.stringify({
                error: 'INVALID_UPSTREAM_RESPONSE',
                message: 'Received an invalid response from Shopify Storefront API.',
              }),
              { status: 502, headers: { 'Content-Type': 'application/json' } }
            ),
        },
        {
          label: 'HTTP 500 Internal Proxy Error',
          setupWindow: true,
          impl: async () =>
            new Response(JSON.stringify({ error: 'INTERNAL_SERVER_ERROR', message: 'Server error' }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            }),
        },
        {
          label: 'HTTP 503 Missing Token (configured:false)',
          setupWindow: true,
          impl: async () =>
            new Response(JSON.stringify({ message: 'Token not configured' }), {
              status: 503,
              headers: { 'Content-Type': 'application/json' },
            }),
        },
        {
          label: 'Browser Network AbortError',
          setupWindow: true,
          impl: async () => {
            const err = new Error('Request aborted');
            err.name = 'AbortError';
            throw err;
          },
        },
        {
          label: 'Offline Network TypeError',
          setupWindow: true,
          impl: async () => {
            throw new TypeError('Failed to fetch');
          },
        },
      ];

      for (const mode of failureModes) {
        const { storage, store, ops } = createMockStorage({
          [CART_STORAGE_KEY]: 'gid://shopify/Cart/keep-me-123',
        });
        (globalThis as any).localStorage = storage;
        (globalThis as any).window = mode.setupWindow ? {} : undefined;

        const operations: string[] = [];
        globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
          const parsedBody = JSON.parse(String(init?.body || '{}'));
          operations.push(parsedBody.operation);
          return await mode.impl(parsedBody.operation);
        }) as typeof fetch;

        const cart = await getOrCreateShopifyCart();

        assert.equal(cart, null, `${mode.label} must return null`);
        assert.equal(
          store.get(CART_STORAGE_KEY),
          'gid://shopify/Cart/keep-me-123',
          `${mode.label} must preserve saved cart ID`
        );
        assert.equal(
          operations.includes('CartCreate'),
          false,
          `${mode.label} must never call CartCreate`
        );
        assert.equal(
          ops.some((o) => o.op === 'remove'),
          false,
          `${mode.label} must never call localStorage.removeItem`
        );
      }
    } finally {
      restoreEnv(origStorage, origFetch, origWindow);
    }
  });

  test('4. Missing/malformed data, missing cart property, or malformed cart shapes retain saved ID, make no CartCreate, and return null', async () => {
    const origStorage = (globalThis as any).localStorage;
    const origFetch = globalThis.fetch;
    const origWindow = (globalThis as any).window;

    try {
      const malformedPayloads: Array<{ label: string; res: any }> = [
        { label: 'undefined data', res: { configured: true } },
        { label: 'null data', res: { configured: true, data: null } },
        { label: 'array data', res: { configured: true, data: [] } },
        { label: 'primitive data', res: { configured: true, data: 'invalid' } },
        { label: 'empty data object missing cart key', res: { configured: true, data: {} } },
        { label: 'data object with other key only', res: { configured: true, data: { shop: {} } } },
        { label: 'undefined cart property', res: { configured: true, data: { cart: undefined } } },
        { label: 'non-object cart string', res: { configured: true, data: { cart: 'cart-id' } } },
        { label: 'array cart', res: { configured: true, data: { cart: [] } } },
        { label: 'cart missing id', res: { configured: true, data: { cart: { lines: { edges: [] } } } } },
        { label: 'cart blank id', res: { configured: true, data: { cart: { id: '   ', lines: { edges: [] } } } } },
        { label: 'cart missing lines', res: { configured: true, data: { cart: { id: 'gid://shopify/Cart/1' } } } },
        { label: 'cart null lines', res: { configured: true, data: { cart: { id: 'gid://shopify/Cart/1', lines: null } } } },
        { label: 'cart array lines', res: { configured: true, data: { cart: { id: 'gid://shopify/Cart/1', lines: [] } } } },
        { label: 'cart malformed lines string', res: { configured: true, data: { cart: { id: 'gid://shopify/Cart/1', lines: 'bad' } } } },
        { label: 'cart lines missing edges', res: { configured: true, data: { cart: { id: 'gid://shopify/Cart/1', lines: {} } } } },
        { label: 'cart lines non-array edges null', res: { configured: true, data: { cart: { id: 'gid://shopify/Cart/1', lines: { edges: null } } } } },
        { label: 'cart lines non-array edges object', res: { configured: true, data: { cart: { id: 'gid://shopify/Cart/1', lines: { edges: {} } } } } },
        { label: 'cart lines null edge entry', res: { configured: true, data: { cart: { id: 'gid://shopify/Cart/1', lines: { edges: [null] } } } } },
        { label: 'cart lines primitive edge entry', res: { configured: true, data: { cart: { id: 'gid://shopify/Cart/1', lines: { edges: ['bad'] } } } } },
        { label: 'cart lines edge missing node', res: { configured: true, data: { cart: { id: 'gid://shopify/Cart/1', lines: { edges: [{}] } } } } },
        { label: 'cart lines edge null node', res: { configured: true, data: { cart: { id: 'gid://shopify/Cart/1', lines: { edges: [{ node: null }] } } } } },
        {
          label: 'cart lines edge node missing merchandise/product',
          res: {
            configured: true,
            data: {
              cart: {
                id: 'gid://shopify/Cart/1',
                lines: { edges: [{ node: { id: 'gid://shopify/CartLine/1', quantity: 1, merchandise: { id: 'v1' } } }] },
              },
            },
          },
        },
        {
          label: 'cart lines edge node invalid quantity',
          res: {
            configured: true,
            data: {
              cart: {
                id: 'gid://shopify/Cart/1',
                lines: {
                  edges: [
                    {
                      node: {
                        id: 'gid://shopify/CartLine/1',
                        quantity: '1',
                        merchandise: { id: 'v1', product: { title: 'Tee' }, selectedOptions: [] },
                      },
                    },
                  ],
                },
              },
            },
          },
        },
      ];

      for (const item of malformedPayloads) {
        const { storage, store, ops } = createMockStorage({
          [CART_STORAGE_KEY]: 'gid://shopify/Cart/keep-me-456',
        });
        (globalThis as any).localStorage = storage;

        const operations: string[] = [];
        setCustomShopifyFetchForTest(async ({ operation }: { operation: string }) => {
          operations.push(operation);
          return item.res;
        });

        const cart = await getOrCreateShopifyCart();
        assert.equal(cart, null, `${item.label} must return null`);
        assert.deepEqual(operations, ['GetCart'], `${item.label} must not trigger CartCreate`);
        assert.equal(
          store.get(CART_STORAGE_KEY),
          'gid://shopify/Cart/keep-me-456',
          `${item.label} must preserve saved cart ID`
        );
        assert.equal(ops.some((o) => o.op === 'remove'), false);
      }

      // Also verify non-JSON HTTP 200 body via fetch path fails cleanly without CartCreate
      const { storage, store } = createMockStorage({
        [CART_STORAGE_KEY]: 'gid://shopify/Cart/keep-me-nonjson',
      });
      (globalThis as any).localStorage = storage;
      setCustomShopifyFetchForTest(null);
      (globalThis as any).window = {};

      const fetchOps: string[] = [];
      globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
        const parsed = JSON.parse(String(init?.body || '{}'));
        fetchOps.push(parsed.operation);
        return new Response('<html>Bad Upstream</html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        });
      }) as typeof fetch;

      const cart = await getOrCreateShopifyCart();
      assert.equal(cart, null);
      assert.equal(fetchOps.includes('CartCreate'), false);
      assert.ok(fetchOps.length >= 1 && fetchOps.every((op) => op === 'GetCart'));
      assert.equal(store.get(CART_STORAGE_KEY), 'gid://shopify/Cart/keep-me-nonjson');
    } finally {
      restoreEnv(origStorage, origFetch, origWindow);
    }
  });

  test('5. Top-level GraphQL errors with data.cart:null, data:null, or partial cart data retain saved ID, make no CartCreate, and return null', async () => {
    const origStorage = (globalThis as any).localStorage;
    const origFetch = globalThis.fetch;
    const origWindow = (globalThis as any).window;

    try {
      const errorCases = [
        {
          label: 'errors with data.cart: null',
          body: {
            data: { cart: null },
            errors: [{ message: 'Storefront request returned an error.', extensions: { code: 'THROTTLED' } }],
          },
        },
        {
          label: 'errors with data: null',
          body: {
            data: null,
            errors: [{ message: 'Storefront request returned an error.' }],
          },
        },
        {
          label: 'errors with partial cart data',
          body: {
            data: { cart: makeRawCart() },
            errors: [{ message: 'Storefront request returned an error.' }],
          },
        },
        {
          label: 'errors without data key',
          body: {
            errors: [{ message: 'Storefront request returned an error.' }],
          },
        },
        {
          label: 'malformed empty errors array with data.cart: null',
          body: {
            data: { cart: null },
            errors: [],
          },
        },
      ];

      for (const ec of errorCases) {
        const { storage, store, ops } = createMockStorage({
          [CART_STORAGE_KEY]: 'gid://shopify/Cart/keep-me-789',
        });
        (globalThis as any).localStorage = storage;
        (globalThis as any).window = {};

        const operations: string[] = [];
        globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
          const parsed = JSON.parse(String(init?.body || '{}'));
          operations.push(parsed.operation);
          return new Response(JSON.stringify(ec.body), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }) as typeof fetch;

        const cart = await getOrCreateShopifyCart();
        assert.equal(cart, null, `${ec.label} must return null`);
        assert.deepEqual(operations, ['GetCart'], `${ec.label} must not call CartCreate`);
        assert.equal(store.get(CART_STORAGE_KEY), 'gid://shopify/Cart/keep-me-789');
        assert.equal(ops.some((o) => o.op === 'remove'), false);
      }
    } finally {
      restoreEnv(origStorage, origFetch, origWindow);
    }
  });

  test('6. When no saved cart ID exists, executes one intentional CartCreate and persists new ID', async () => {
    const origStorage = (globalThis as any).localStorage;
    const origFetch = globalThis.fetch;
    const origWindow = (globalThis as any).window;

    const { storage, store } = createMockStorage({});

    try {
      (globalThis as any).localStorage = storage;
      (globalThis as any).window = {};

      const operations: string[] = [];
      const createdRaw = makeRawCart({
        id: 'gid://shopify/Cart/fresh-001',
        checkoutUrl: 'https://sx71id-uy.myshopify.com/cart/c/fresh-001',
        totalQuantity: 0,
        discountCodes: [],
        lines: { edges: [] },
      });

      globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
        const parsed = JSON.parse(String(init?.body || '{}'));
        operations.push(parsed.operation);
        assert.equal(parsed.operation, 'CartCreate');
        return new Response(
          JSON.stringify({
            data: {
              cartCreate: {
                cart: createdRaw,
                userErrors: [],
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      const cart = await getOrCreateShopifyCart();

      assert.ok(cart);
      assert.equal(cart.id, 'gid://shopify/Cart/fresh-001');
      assert.equal(cart.checkoutUrl, 'https://sx71id-uy.myshopify.com/cart/c/fresh-001');
      assert.deepEqual(operations, ['CartCreate']);
      assert.equal(store.get(CART_STORAGE_KEY), 'gid://shopify/Cart/fresh-001');
    } finally {
      restoreEnv(origStorage, origFetch, origWindow);
    }
  });

  test('7. CartCreate errors, non-empty userErrors, or malformed results persist no ID and make no retries', async () => {
    const origStorage = (globalThis as any).localStorage;
    const origFetch = globalThis.fetch;
    const origWindow = (globalThis as any).window;

    try {
      const badCreateCases: Array<{
        label: string;
        status: number;
        body: unknown;
      }> = [
        {
          label: 'top-level GraphQL errors alongside partial cartCreate',
          status: 200,
          body: {
            data: {
              cartCreate: {
                cart: makeRawCart({ id: 'gid://shopify/Cart/partial-bad' }),
                userErrors: [],
              },
            },
            errors: [{ message: 'Storefront request returned an error.' }],
          },
        },
        {
          label: 'non-empty cartCreate.userErrors with cart object',
          status: 200,
          body: {
            data: {
              cartCreate: {
                cart: makeRawCart({ id: 'gid://shopify/Cart/usererr-bad' }),
                userErrors: [{ field: ['input'], message: 'Invalid buyerIdentity' }],
              },
            },
          },
        },
        {
          label: 'HTTP 502 INVALID_UPSTREAM_RESPONSE',
          status: 502,
          body: {
            error: 'INVALID_UPSTREAM_RESPONSE',
            message: 'Received an invalid response from Shopify Storefront API.',
          },
        },
        {
          label: 'HTTP 503 missing token configured:false',
          status: 503,
          body: { message: 'Token not configured' },
        },
        {
          label: 'malformed missing cartCreate object',
          status: 200,
          body: { data: {} },
        },
        {
          label: 'malformed cartCreate.cart: null',
          status: 200,
          body: { data: { cartCreate: { cart: null, userErrors: [] } } },
        },
        {
          label: 'malformed cartCreate.cart missing id',
          status: 200,
          body: { data: { cartCreate: { cart: { lines: { edges: [] } }, userErrors: [] } } },
        },
        {
          label: 'malformed cartCreate.cart missing lines',
          status: 200,
          body: { data: { cartCreate: { cart: { id: 'gid://shopify/Cart/no-lines' }, userErrors: [] } } },
        },
        {
          label: 'malformed cartCreate.cart lines missing edges',
          status: 200,
          body: { data: { cartCreate: { cart: { id: 'gid://shopify/Cart/no-edges', lines: {} }, userErrors: [] } } },
        },
        {
          label: 'malformed cartCreate.cart lines non-array edges',
          status: 200,
          body: {
            data: { cartCreate: { cart: { id: 'gid://shopify/Cart/bad-edges', lines: { edges: 'bad' } }, userErrors: [] } },
          },
        },
        {
          label: 'malformed cartCreate.cart null edge entry',
          status: 200,
          body: {
            data: { cartCreate: { cart: { id: 'gid://shopify/Cart/null-edge', lines: { edges: [null] } }, userErrors: [] } },
          },
        },
        {
          label: 'malformed cartCreate.cart null node entry',
          status: 200,
          body: {
            data: {
              cartCreate: { cart: { id: 'gid://shopify/Cart/null-node', lines: { edges: [{ node: null }] } }, userErrors: [] },
            },
          },
        },
        {
          label: 'malformed cartCreate.cart malformed node entry',
          status: 200,
          body: {
            data: {
              cartCreate: {
                cart: {
                  id: 'gid://shopify/Cart/bad-node',
                  lines: { edges: [{ node: { id: 'l1', quantity: 1, merchandise: null } }] },
                },
                userErrors: [],
              },
            },
          },
        },
      ];

      for (const bc of badCreateCases) {
        const { storage, store, ops } = createMockStorage({});
        (globalThis as any).localStorage = storage;
        (globalThis as any).window = {};

        let createAttempts = 0;
        globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
          const parsed = JSON.parse(String(init?.body || '{}'));
          assert.equal(parsed.operation, 'CartCreate');
          createAttempts++;
          return new Response(JSON.stringify(bc.body), {
            status: bc.status,
            headers: { 'Content-Type': 'application/json' },
          });
        }) as typeof fetch;

        const cart = await getOrCreateShopifyCart();

        assert.equal(cart, null, `${bc.label} must return null`);
        assert.equal(createAttempts, 1, `${bc.label} must attempt CartCreate strictly once`);
        assert.equal(store.has(CART_STORAGE_KEY), false, `${bc.label} must not persist cart ID`);
        assert.equal(
          ops.some((o) => o.op === 'set'),
          false,
          `${bc.label} must never call localStorage.setItem`
        );
      }
    } finally {
      restoreEnv(origStorage, origFetch, origWindow);
    }
  });

  test('8. Failure preserves previously displayed cart and saved ID through StoreCartCheckoutCoordinator callers without claiming empty bag or add success', async () => {
    const origStorage = (globalThis as any).localStorage;
    const origFetch = globalThis.fetch;
    const origWindow = (globalThis as any).window;

    try {
      // (a) Coordinator already displays an active cart -> transient GetCart error during loadCart must retain displayed cart
      const displayedRaw = makeRawCart({
        id: 'gid://shopify/Cart/displayed-cart-1',
        totalQuantity: 2,
      });
      const displayedCart = {
        id: displayedRaw.id,
        checkoutUrl: displayedRaw.checkoutUrl,
        totalQuantity: displayedRaw.totalQuantity,
        cost: displayedRaw.cost,
        discountCodes: displayedRaw.discountCodes,
        lines: displayedRaw.lines.edges.map((e) => e.node),
      };

      const { storage, store } = createMockStorage({
        [CART_STORAGE_KEY]: 'gid://shopify/Cart/displayed-cart-1',
      });
      (globalThis as any).localStorage = storage;
      (globalThis as any).window = {};

      const operations: string[] = [];
      globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
        const parsed = JSON.parse(String(init?.body || '{}'));
        operations.push(parsed.operation);
        return new Response(
          JSON.stringify({
            data: { cart: null },
            errors: [{ message: 'Storefront request returned an error.', extensions: { code: 'THROTTLED' } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      const coord = createStoreCartCheckoutCoordinator({
        fetchCart: getShopifyCart,
        getOrCreateCart: getOrCreateShopifyCart,
        addLines: addLinesToCart,
        updateLine: updateLineInCart,
        removeLine: removeLineFromCart,
        applyDiscount: applyDiscountToCart,
        initialCart: displayedCart as any,
      });

      const loadResult = await coord.loadCart();

      assert.equal(loadResult, null, 'loadCart must report honest null failure');
      assert.deepEqual(
        coord.getState().cart,
        displayedCart,
        'Previously displayed cart must not be cleared on GetCart failure'
      );
      assert.equal(store.get(CART_STORAGE_KEY), 'gid://shopify/Cart/displayed-cart-1');
      assert.deepEqual(operations, ['GetCart']);

      // (b) Coordinator with no initial cart & saved ID -> GetCart 502 failure must keep state.cart === null (never synthetic empty cart) and fail addToCart honestly
      const notifications: string[] = [];
      globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
        const parsed = JSON.parse(String(init?.body || '{}'));
        operations.push(parsed.operation);
        return new Response(JSON.stringify({ error: 'INVALID_UPSTREAM_RESPONSE', message: 'Invalid' }), {
          status: 502,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as typeof fetch;

      const coldCoord = createStoreCartCheckoutCoordinator({
        fetchCart: getShopifyCart,
        getOrCreateCart: getOrCreateShopifyCart,
        addLines: addLinesToCart,
        updateLine: updateLineInCart,
        removeLine: removeLineFromCart,
        applyDiscount: applyDiscountToCart,
        onNotify: (msg) => notifications.push(msg),
        initialCart: null,
      });

      const coldLoad = await coldCoord.loadCart();
      assert.equal(coldLoad, null);
      assert.equal(coldCoord.getState().cart, null);
      assert.equal(store.get(CART_STORAGE_KEY), 'gid://shopify/Cart/displayed-cart-1');

      const addResult = await coldCoord.addToCart({
        productTitle: 'Heavyweight Crest Tee',
        variantId: 'gid://shopify/ProductVariant/101',
        variantTitle: 'M',
        quantity: 1,
      });
      assert.equal(addResult, null);
      assert.deepEqual(notifications, [ADD_TO_BAG_ERROR_MESSAGE]);
      assert.equal(operations.includes('CartCreate'), false);
      assert.equal(operations.includes('CartLinesAdd'), false);
      assert.equal(store.get(CART_STORAGE_KEY), 'gid://shopify/Cart/displayed-cart-1');
    } finally {
      restoreEnv(origStorage, origFetch, origWindow);
    }
  });

  test('9. localStorage failures (getItem, removeItem, setItem throwing or unavailable) do not lead to duplicate creation or false success', async () => {
    const origStorage = (globalThis as any).localStorage;
    const origFetch = globalThis.fetch;
    const origWindow = (globalThis as any).window;

    try {
      (globalThis as any).window = {};

      // (a) getItem throws -> zero Shopify calls, null return
      let fetchCalls = 0;
      globalThis.fetch = (async () => {
        fetchCalls++;
        return new Response('{}', { status: 200 });
      }) as typeof fetch;

      (globalThis as any).localStorage = {
        getItem() {
          throw new Error('SecurityError: storage blocked');
        },
        setItem() {},
        removeItem() {},
      };

      assert.equal(await getOrCreateShopifyCart(), null);
      assert.equal(fetchCalls, 0);

      // (b) removeItem throws after confirmed data.cart: null -> zero CartCreate calls, null return
      const removeOps: string[] = [];
      (globalThis as any).localStorage = {
        getItem() {
          return 'gid://shopify/Cart/expired-locked';
        },
        removeItem() {
          throw new Error('SecurityError: remove blocked');
        },
        setItem() {
          throw new Error('Should not be reached');
        },
      };
      globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
        const parsed = JSON.parse(String(init?.body || '{}'));
        removeOps.push(parsed.operation);
        return new Response(JSON.stringify({ data: { cart: null } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as typeof fetch;

      assert.equal(await getOrCreateShopifyCart(), null);
      assert.deepEqual(removeOps, ['GetCart']);

      // (c) setItem throws after CartCreate -> returns null (no false success), coordinator addToCart fails without calling CartLinesAdd
      const setOps: string[] = [];
      (globalThis as any).localStorage = {
        getItem() {
          return null;
        },
        removeItem() {},
        setItem() {
          throw new Error('QuotaExceededError');
        },
      };
      globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
        const parsed = JSON.parse(String(init?.body || '{}'));
        setOps.push(parsed.operation);
        return new Response(
          JSON.stringify({
            data: {
              cartCreate: {
                cart: makeRawCart({ id: 'gid://shopify/Cart/unpersisted-1', totalQuantity: 0, lines: { edges: [] } }),
                userErrors: [],
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      const notifications: string[] = [];
      const coord = createStoreCartCheckoutCoordinator({
        fetchCart: getShopifyCart,
        getOrCreateCart: getOrCreateShopifyCart,
        addLines: addLinesToCart,
        updateLine: updateLineInCart,
        removeLine: removeLineFromCart,
        applyDiscount: applyDiscountToCart,
        onNotify: (msg) => notifications.push(msg),
        initialCart: null,
      });

      const addRes = await coord.addToCart({
        productTitle: 'Heavyweight Crest Tee',
        variantId: 'gid://shopify/ProductVariant/101',
        variantTitle: 'M',
        quantity: 1,
      });

      assert.equal(addRes, null, 'Must not report addToCart success when cart ID cannot persist');
      assert.equal(coord.getState().cart, null);
      assert.deepEqual(notifications, [ADD_TO_BAG_ERROR_MESSAGE]);
      assert.deepEqual(setOps, ['CartCreate']);

      // (d) Unavailable localStorage (undefined) -> fails cleanly without throwing or calling fetch
      let undefCalls = 0;
      globalThis.fetch = (async () => {
        undefCalls++;
        return new Response('{}', { status: 200 });
      }) as typeof fetch;
      delete (globalThis as any).localStorage;
      assert.equal(await getOrCreateShopifyCart(), null);
      assert.equal(undefCalls, 0);
    } finally {
      restoreEnv(origStorage, origFetch, origWindow);
    }
  });
});
