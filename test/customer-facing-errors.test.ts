import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import module from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ShopifySetupBanner } from '../src/components/ShopifySetupBanner';
import { CustomerPortalModal } from '../src/components/CustomerPortalModal';
import { TrackOrderModal } from '../src/components/TrackOrderModal';
import {
  defaultSessionCoordinator,
  setCustomShopifyFetchForTest,
} from '../src/lib/shopify';

const gHooks = globalThis as { __sanelowTestAssetLoaderRegistered?: boolean };
if (!gHooks.__sanelowTestAssetLoaderRegistered && typeof (module as any).registerHooks === 'function') {
  gHooks.__sanelowTestAssetLoaderRegistered = true;
  (module as any).registerHooks({
    load(url: string, context: unknown, nextLoad: (u: string, c: unknown) => unknown) {
      if (/\.(?:webp|jpe?g|png|svg)(?:$|\?)/i.test(url)) {
        const filename = url.split('/').pop() || url;
        return {
          format: 'module',
          shortCircuit: true,
          source: `export default ${JSON.stringify(`/assets/__test__/${filename}`)};`,
        };
      }
      return nextLoad(url, context);
    },
  });
}

let App: typeof import('../src/App').default;

const FORBIDDEN_DEV_COPY_PATTERNS = [
  /SHOPIFY_STOREFRONT_ACCESS_TOKEN/i,
  /SHOPIFY_CUSTOMER_ACCOUNT_URL/i,
  /Vercel/i,
  /\.env\.local/i,
  /environment variable/i,
  /Shopify Admin/i,
  /Open Shopify Admin/i,
  /Setup Guide/i,
  /Add Headless Channel/i,
  /sx71id-uy\.myshopify\.com/i,
  /ECONNREFUSED/i,
  /RAW_UPSTREAM/i,
  /custom React storefront/i,
  /Printify/i,
  /registers dispatch/i,
];

function assertNoDeveloperOrRawCopy(text: string, label: string) {
  for (const pattern of FORBIDDEN_DEV_COPY_PATTERNS) {
    assert.doesNotMatch(
      text,
      pattern,
      `${label} must not contain developer/raw copy matching ${pattern}`
    );
  }
}

class MiniTextNode {
  nodeType = 3;
  data: string;
  parentElement: MiniElement | null = null;
  parentNode: MiniElement | null = null;
  ownerDocument: MiniDocument;
  constructor(data: string, ownerDocument: MiniDocument) {
    this.data = data;
    this.ownerDocument = ownerDocument;
  }
  get nodeValue() {
    return this.data;
  }
  set nodeValue(val: string) {
    this.data = String(val);
  }
  get textContent() {
    return this.data;
  }
  set textContent(val: string) {
    this.data = String(val);
  }
}

class MiniElement {
  nodeType = 1;
  tagName: string;
  attributes: Record<string, string> = {};
  childNodes: Array<MiniElement | MiniTextNode> = [];
  parentElement: MiniElement | null = null;
  parentNode: MiniElement | null = null;
  ownerDocument: MiniDocument;
  style: Record<string, string> = {};
  listeners: Record<string, Array<(ev: any) => void>> = {};
  disabled = false;
  value = '';
  checked = false;
  selected = false;
  scrollTop = 0;

  constructor(tagName: string, ownerDocument: MiniDocument) {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDocument;
  }

  get options(): MiniElement[] {
    return this.childNodes.filter(
      (c): c is MiniElement => c instanceof MiniElement && c.tagName === 'OPTION'
    );
  }

  get id() {
    return this.attributes.id || '';
  }
  set id(val: string) {
    this.attributes.id = String(val);
  }
  get className() {
    return this.attributes.class || '';
  }
  set className(val: string) {
    this.attributes.class = String(val);
  }
  get tabIndex() {
    if (this.attributes.tabindex !== undefined) return Number(this.attributes.tabindex);
    if (['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA'].includes(this.tagName)) return 0;
    return -1;
  }
  set tabIndex(v: number) {
    this.attributes.tabindex = String(v);
  }

  setAttribute(name: string, value: string) {
    const k = name.toLowerCase();
    this.attributes[k] = String(value);
    if (k === 'disabled') this.disabled = true;
  }
  removeAttribute(name: string) {
    const k = name.toLowerCase();
    delete this.attributes[k];
    if (k === 'disabled') this.disabled = false;
  }
  getAttribute(name: string) {
    return this.attributes[name.toLowerCase()] ?? null;
  }
  hasAttribute(name: string) {
    return name.toLowerCase() in this.attributes;
  }

  appendChild<T extends MiniElement | MiniTextNode>(node: T): T {
    if (node.parentNode) node.parentNode.removeChild(node);
    node.parentNode = this;
    if (node instanceof MiniElement || node instanceof MiniTextNode) {
      node.parentElement = this;
    }
    this.childNodes.push(node);
    return node;
  }

  insertBefore<T extends MiniElement | MiniTextNode>(node: T, ref: MiniElement | MiniTextNode | null): T {
    if (!ref) return this.appendChild(node);
    if (node.parentNode) node.parentNode.removeChild(node);
    const idx = this.childNodes.indexOf(ref);
    if (idx === -1) return this.appendChild(node);
    node.parentNode = this;
    node.parentElement = this;
    this.childNodes.splice(idx, 0, node);
    return node;
  }

  removeChild<T extends MiniElement | MiniTextNode>(node: T): T {
    const idx = this.childNodes.indexOf(node);
    if (idx !== -1) {
      this.childNodes.splice(idx, 1);
      node.parentNode = null;
      node.parentElement = null;
    }
    return node;
  }

  get firstChild() {
    return this.childNodes[0] || null;
  }

  get textContent(): string {
    return this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(val: string) {
    this.childNodes = [];
    if (val) {
      this.appendChild(this.ownerDocument.createTextNode(String(val)));
    }
  }

  addEventListener(type: string, fn: (ev: any) => void) {
    (this.listeners[type] ||= []).push(fn);
  }
  removeEventListener(type: string, fn: (ev: any) => void) {
    this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn);
  }
  dispatchEvent(ev: any) {
    ev.target = ev.target || this;
    const list = this.listeners[ev.type] || [];
    for (const fn of list) {
      ev.currentTarget = this;
      fn(ev);
    }
    if (ev.bubbles && this.parentElement) {
      this.parentElement.dispatchEvent(ev);
    }
    return !ev.defaultPrevented;
  }
  focus() {
    this.ownerDocument.activeElement = this;
  }
  scrollIntoView() {}
  querySelectorAll(selector: string): MiniElement[] {
    const out: MiniElement[] = [];
    for (const child of this.childNodes) {
      if (child instanceof MiniElement) {
        if (selector === 'button' && child.tagName === 'BUTTON') out.push(child);
        else if (selector === 'a[href]' && child.tagName === 'A' && child.hasAttribute('href')) out.push(child);
        else if (child.getAttribute('id') && `#${child.getAttribute('id')}` === selector) out.push(child);
        out.push(...child.querySelectorAll(selector));
      }
    }
    return out;
  }
  querySelector(selector: string): MiniElement | null {
    return this.querySelectorAll(selector)[0] || null;
  }
}

class MiniDocument {
  nodeType = 9;
  documentElement: MiniElement;
  head: MiniElement;
  body: MiniElement;
  activeElement: MiniElement;
  defaultView: any = null;
  title = '';
  visibilityState = 'visible';
  listeners: Record<string, Array<(ev: any) => void>> = {};

  constructor() {
    this.documentElement = new MiniElement('html', this);
    this.head = new MiniElement('head', this);
    this.body = new MiniElement('body', this);
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
    this.activeElement = this.body;
  }
  createElement(tag: string) {
    return new MiniElement(tag, this);
  }
  createElementNS(_ns: string, tag: string) {
    return new MiniElement(tag, this);
  }
  createTextNode(text: string) {
    return new MiniTextNode(text, this);
  }
  createComment(text: string) {
    return new MiniTextNode(text, this);
  }
  getElementById(id: string): MiniElement | null {
    return findMiniElements(this.documentElement, (el) => el.id === id)[0] || null;
  }
  querySelectorAll(selector: string) {
    return this.documentElement.querySelectorAll(selector);
  }
  querySelector(selector: string) {
    return this.documentElement.querySelector(selector);
  }
  addEventListener(type: string, fn: (ev: any) => void) {
    (this.listeners[type] ||= []).push(fn);
  }
  removeEventListener(type: string, fn: (ev: any) => void) {
    this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn);
  }
}

function findMiniElements(root: MiniElement, pred: (el: MiniElement) => boolean): MiniElement[] {
  const results: MiniElement[] = [];
  for (const child of root.childNodes) {
    if (child instanceof MiniElement) {
      if (pred(child)) results.push(child);
      results.push(...findMiniElements(child, pred));
    }
  }
  return results;
}

async function mountAppTestDom(renderNode: () => React.ReactElement) {
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevNavigator = (globalThis as any).navigator;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevFetch = globalThis.fetch;
  const prevSetTimeout = globalThis.setTimeout;
  const prevClearTimeout = globalThis.clearTimeout;
  const prevActEnv = (globalThis as any).IS_REACT_ACT_ENVIRONMENT;

  const activeTimeouts = new Set<ReturnType<typeof setTimeout>>();
  globalThis.setTimeout = ((fn: (...args: any[]) => void, delay?: number, ...args: any[]) => {
    const id = prevSetTimeout((...cbArgs: any[]) => {
      activeTimeouts.delete(id);
      fn(...cbArgs);
    }, delay, ...args);
    activeTimeouts.add(id);
    return id;
  }) as typeof setTimeout;
  globalThis.clearTimeout = ((id: ReturnType<typeof setTimeout>) => {
    activeTimeouts.delete(id);
    return prevClearTimeout(id);
  }) as typeof clearTimeout;

  const doc = new MiniDocument();
  const rootEl = doc.createElement('div');
  doc.body.appendChild(rootEl);

  const storageMap = new Map<string, string>();
  const localStorageMock = {
    getItem: (k: string) => storageMap.get(k) ?? null,
    setItem: (k: string, v: string) => storageMap.set(k, String(v)),
    removeItem: (k: string) => storageMap.delete(k),
    clear: () => storageMap.clear(),
  };

  const winListeners: Record<string, Array<(ev: any) => void>> = {};
  const navMock = { onLine: true, userAgent: 'Mozilla/5.0 (NodeTest)' };
  const win: any = {
    document: doc,
    navigator: navMock,
    HTMLIFrameElement: class {},
    location: {
      href: 'https://shop.sanelowmusiclabel.co.za/',
      pathname: '/',
      search: '',
      hostname: 'shop.sanelowmusiclabel.co.za',
    },
    history: {
      pushState: () => {},
      replaceState: () => {},
    },
    scrollTo: () => {},
    localStorage: localStorageMock,
    getComputedStyle: () => ({ display: 'block', visibility: 'visible' }),
    addEventListener: (type: string, fn: (ev: any) => void) => {
      (winListeners[type] ||= []).push(fn);
    },
    removeEventListener: (type: string, fn: (ev: any) => void) => {
      winListeners[type] = (winListeners[type] || []).filter((f) => f !== fn);
    },
    dispatchEvent: (ev: any) => {
      for (const fn of winListeners[ev.type] || []) fn(ev);
    },
  };
  doc.defaultView = win;

  (globalThis as any).window = win;
  (globalThis as any).document = doc;
  (globalThis as any).localStorage = localStorageMock;
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(globalThis, 'navigator', {
    value: navMock,
    configurable: true,
    writable: true,
  });
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({}), { status: 404 })) as any;

  const { createRoot } = await import('react-dom/client');
  const root = createRoot(rootEl as unknown as Element);

  await React.act(async () => {
    root.render(renderNode());
  });

  const flush = async () => {
    await React.act(async () => {
      await new Promise((r) => prevSetTimeout(r, 10));
    });
  };

  await flush();

  const cleanup = async () => {
    await React.act(async () => {
      root.unmount();
    });
    for (const id of activeTimeouts) {
      prevClearTimeout(id);
    }
    activeTimeouts.clear();
    globalThis.setTimeout = prevSetTimeout;
    globalThis.clearTimeout = prevClearTimeout;
    setCustomShopifyFetchForTest(null);
    globalThis.fetch = prevFetch;
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).localStorage = prevLocalStorage;
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = prevActEnv;
    Object.defineProperty(globalThis, 'navigator', {
      value: prevNavigator,
      configurable: true,
      writable: true,
    });
  };

  return { doc, rootEl, flush, cleanup };
}

function makeRawShopifyProductEdge(idSuffix: string, title: string, handle: string) {
  return {
    node: {
      id: `gid://shopify/Product/${idSuffix}`,
      title,
      handle,
      productType: 'Hoodies',
      tags: ['heavyweight'],
      availableForSale: true,
      description: 'Official drop hoodie.',
      priceRange: { minVariantPrice: { amount: '95.00', currencyCode: 'USD' } },
      images: { edges: [{ node: { url: `https://cdn.example.com/${handle}.jpg` } }] },
      options: [{ id: 'opt-1', name: 'Size', values: ['M'] }],
      variants: {
        pageInfo: { hasNextPage: false },
        edges: [
          {
            node: {
              id: `gid://shopify/ProductVariant/${idSuffix}1`,
              title: 'M',
              availableForSale: true,
              sku: `SKU-${idSuffix}`,
              price: { amount: '95.00', currencyCode: 'USD' },
              selectedOptions: [{ name: 'Size', value: 'M' }],
            },
          },
        ],
      },
      collections: { edges: [] },
    },
  };
}

describe('Customer-facing setup & error-copy regressions', () => {
  before(async () => {
    const mod = await import('../src/App');
    App = mod.default;
  });

  it('1. ShopifySetupBanner hides when healthy and renders sanitized copy + pending-locked Retry on error or missing config', async () => {
    const healthyHtml = renderToStaticMarkup(
      React.createElement(ShopifySetupBanner, {
        storeDomain: 'sx71id-uy.myshopify.com',
        isConfigured: true,
        onRetry: () => {},
        isRefreshing: false,
      })
    );
    assert.equal(healthyHtml, '');

    let retryClicks = 0;
    const dom = await mountAppTestDom(() =>
      React.createElement(ShopifySetupBanner, {
        storeDomain: 'sx71id-uy.myshopify.com',
        isConfigured: false,
        errorMessage: 'RAW_UPSTREAM_500 ECONNREFUSED sx71id-uy.myshopify.com',
        onRetry: () => {
          retryClicks++;
        },
        isRefreshing: false,
      })
    );

    try {
      const text = dom.doc.body.textContent;
      assert.ok(text.includes('Products are temporarily unavailable. Please try again.'));
      assertNoDeveloperOrRawCopy(text, 'ShopifySetupBanner unconfigured/error');

      const retryBtn = findMiniElements(
        dom.doc.body,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'Retry'
      )[0];
      assert.ok(retryBtn, 'Enabled Retry button must render');
      assert.equal(retryBtn.disabled, false);

      await React.act(async () => {
        retryBtn.dispatchEvent({ type: 'click', bubbles: true, cancelable: true });
      });
      assert.equal(retryClicks, 1);
    } finally {
      await dom.cleanup();
    }

    const pendingHtml = renderToStaticMarkup(
      React.createElement(ShopifySetupBanner, {
        storeDomain: 'sx71id-uy.myshopify.com',
        isConfigured: true,
        errorMessage: 'Network failure',
        onRetry: () => {},
        isRefreshing: true,
      })
    );
    assert.ok(pendingHtml.includes('disabled'));
    assert.ok(pendingHtml.includes('Retrying...'));
  });

  it('2. CustomerPortalModal distinguishes configured hosted link from unconfigured unavailable state without developer setup guides', () => {
    const unconfiguredHtml = renderToStaticMarkup(
      React.createElement(CustomerPortalModal, {
        isOpen: true,
        onClose: () => {},
        customerAccountUrl: '',
      })
    );

    assert.ok(
      unconfiguredHtml.includes('Account access is temporarily unavailable. Please try again later.')
    );
    assert.equal(unconfiguredHtml.includes('customer-portal-open-link'), false);
    assertNoDeveloperOrRawCopy(unconfiguredHtml, 'CustomerPortalModal unconfigured');

    const configuredHtml = renderToStaticMarkup(
      React.createElement(CustomerPortalModal, {
        isOpen: true,
        onClose: () => {},
        customerAccountUrl: 'https://account.sanelow.example/account',
      })
    );

    assert.ok(configuredHtml.includes('id="customer-portal-open-link"'));
    assert.ok(configuredHtml.includes('href="https://account.sanelow.example/account"'));
    assert.equal(
      configuredHtml.includes('Account access is temporarily unavailable. Please try again later.'),
      false
    );
    assertNoDeveloperOrRawCopy(configuredHtml, 'CustomerPortalModal configured');
  });

  it('3. TrackOrderModal distinguishes configured hosted tracking link from unconfigured unavailable state with merch@sanelowmusiclabel.co.za contact link', () => {
    const unconfiguredHtml = renderToStaticMarkup(
      React.createElement(TrackOrderModal, {
        isOpen: true,
        onClose: () => {},
        customerAccountUrl: '',
        onOpenCustomerPortal: () => {},
      })
    );

    assert.ok(
      unconfiguredHtml.includes(
        'Order tracking is temporarily unavailable. Check your order emails for any tracking information, or contact us for help.'
      )
    );
    assert.ok(unconfiguredHtml.includes('href="mailto:merch@sanelowmusiclabel.co.za"'));
    assert.ok(unconfiguredHtml.includes('merch@sanelowmusiclabel.co.za'));
    assert.equal(unconfiguredHtml.includes('View Setup Instructions'), false);
    assert.equal(unconfiguredHtml.includes('track-order-open-account-btn'), false);
    assertNoDeveloperOrRawCopy(unconfiguredHtml, 'TrackOrderModal unconfigured');

    const configuredHtml = renderToStaticMarkup(
      React.createElement(TrackOrderModal, {
        isOpen: true,
        onClose: () => {},
        customerAccountUrl: 'https://account.sanelow.example/orders',
      })
    );

    assert.ok(configuredHtml.includes('id="track-order-open-account-btn"'));
    assert.ok(configuredHtml.includes('href="https://account.sanelow.example/orders"'));
    assert.ok(configuredHtml.includes('href="mailto:merch@sanelowmusiclabel.co.za"'));
    assert.equal(
      configuredHtml.includes(
        'Order tracking is temporarily unavailable. Check your order emails for any tracking information, or contact us for help.'
      ),
      false
    );
    assertNoDeveloperOrRawCopy(configuredHtml, 'TrackOrderModal configured');
  });

  it('4. App renders catalogue connection/config failure with sanitized copy, pending-locked Retry, recovery on retry, and never calls it empty', async () => {
    let resolvePendingRetry: ((val: any) => void) | null = null;
    let callCount = 0;

    setCustomShopifyFetchForTest(async ({ operation }: { operation: string }) => {
      if (operation === 'GetProducts') {
        callCount++;
        if (callCount === 1) {
          return {
            configured: false,
            message: 'RAW_UPSTREAM Shopify Storefront Access Token is not configured in Vercel',
          };
        }
        return await new Promise((resolve) => {
          resolvePendingRetry = resolve;
        });
      }
      return { configured: true, data: {} };
    });

    const dom = await mountAppTestDom(() => React.createElement(App));

    try {
      const initialText = dom.doc.body.textContent;
      assert.ok(initialText.includes('Products are temporarily unavailable. Please try again.'));
      assert.equal(initialText.includes('No products are available right now.'), false);
      assertNoDeveloperOrRawCopy(initialText, 'App initial catalogue failure');

      const retryButtons = findMiniElements(
        dom.doc.body,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'Retry'
      );
      assert.ok(retryButtons.length >= 1, 'Enabled Retry button must be rendered on failure');
      assert.equal(retryButtons[0].disabled, false);

      // Click Retry -> enters pending lock while fetch is in-flight
      await React.act(async () => {
        retryButtons[0].dispatchEvent({ type: 'click', bubbles: true, cancelable: true });
      });

      const retryingButtons = findMiniElements(
        dom.doc.body,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('Retrying...')
      );
      assert.ok(retryingButtons.length >= 1, 'Retry button must display Retrying... while locked');
      assert.equal(retryingButtons[0].disabled, true, 'Pending lock must disable Retry while refreshing');

      // Resolving retry with products restores catalogue & clears failure banner
      await React.act(async () => {
        resolvePendingRetry?.({
          configured: true,
          data: {
            products: {
              pageInfo: { hasNextPage: false, endCursor: null },
              edges: [makeRawShopifyProductEdge('101', 'Sanelow Tour Hoodie', 'sanelow-tour-hoodie')],
            },
          },
        });
      });
      await dom.flush();

      const recoveredText = dom.doc.body.textContent;
      assert.ok(recoveredText.includes('Sanelow Tour Hoodie'));
      assert.equal(
        recoveredText.includes('Products are temporarily unavailable. Please try again.'),
        false
      );
    } finally {
      await dom.cleanup();
    }
  });

  it('5. App distinguishes a genuinely successful empty catalogue with "No products are available right now."', async () => {
    setCustomShopifyFetchForTest(async ({ operation }: { operation: string }) => {
      if (operation === 'GetProducts') {
        return {
          configured: true,
          data: {
            products: {
              pageInfo: { hasNextPage: false, endCursor: null },
              edges: [],
            },
          },
        };
      }
      return { configured: true, data: {} };
    });

    const dom = await mountAppTestDom(() => React.createElement(App));

    try {
      const text = dom.doc.body.textContent;
      assert.ok(text.includes('No products are available right now.'));
      assert.equal(text.includes('Products are temporarily unavailable. Please try again.'), false);
      assertNoDeveloperOrRawCopy(text, 'App successful empty catalogue');
    } finally {
      await dom.cleanup();
    }
  });

  it('6. App retains already-loaded products when refresh fails and hides raw upstream error details', async () => {
    let productCalls = 0;
    setCustomShopifyFetchForTest(async ({ operation }: { operation: string }) => {
      if (operation === 'GetProducts') {
        productCalls++;
        if (productCalls === 1) {
          return {
            configured: true,
            data: {
              products: {
                pageInfo: { hasNextPage: false, endCursor: null },
                edges: [
                  makeRawShopifyProductEdge('201', 'Heavyweight Crest Hoodie', 'heavyweight-crest-hoodie'),
                  makeRawShopifyProductEdge('202', 'Studio Track Jacket', 'studio-track-jacket'),
                ],
              },
            },
          };
        }
        return {
          configured: true,
          errors: [{ message: 'RAW_UPSTREAM ECONNREFUSED internal-proxy-502' }],
        };
      }
      return { configured: true, data: {} };
    });

    const dom = await mountAppTestDom(() => React.createElement(App));

    try {
      assert.ok(dom.doc.body.textContent.includes('Heavyweight Crest Hoodie'));
      assert.ok(dom.doc.body.textContent.includes('Studio Track Jacket'));

      // Trigger manual refresh via Sync button
      const syncBtn = findMiniElements(
        dom.doc.body,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('Sync')
      )[0];
      assert.ok(syncBtn, 'Sync button must exist');

      await React.act(async () => {
        syncBtn.dispatchEvent({ type: 'click', bubbles: true, cancelable: true });
      });
      await dom.flush();

      const afterFailText = dom.doc.body.textContent;
      assert.ok(afterFailText.includes('Heavyweight Crest Hoodie'), 'Loaded product 1 must be retained');
      assert.ok(afterFailText.includes('Studio Track Jacket'), 'Loaded product 2 must be retained');
      assert.ok(
        afterFailText.includes('Products are temporarily unavailable. Please try again.'),
        'Retained-products failure must display sanitized copy'
      );
      assert.ok(
        afterFailText.includes('Temporarily unavailable'),
        'Connection indicator must report Temporarily unavailable on refresh failure'
      );
      assert.equal(
        /Live sync active|Refreshed\b/.test(afterFailText),
        false,
        'Connection indicator must not appear healthy while catalogue refresh is failed'
      );
      const dismissButtons = findMiniElements(
        dom.doc.body,
        (el) => el.tagName === 'BUTTON' && /dismiss/i.test(el.textContent)
      );
      assert.equal(
        dismissButtons.length,
        0,
        'Catalogue failure notice must not offer a Dismiss action that clears failure state'
      );
      assertNoDeveloperOrRawCopy(afterFailText, 'App retained stale products failure');
    } finally {
      await dom.cleanup();
    }
  });

  it('7. App sanitizes unresolved session banner copy instead of displaying raw sessionError details', async () => {
    setCustomShopifyFetchForTest(async () => ({
      configured: true,
      data: { products: { pageInfo: { hasNextPage: false, endCursor: null }, edges: [] } },
    }));

    const dom = await mountAppTestDom(() => React.createElement(App));

    try {
      globalThis.fetch = (async () =>
        new Response('Internal Error', { status: 503 })) as any;

      await React.act(async () => {
        await defaultSessionCoordinator.verify('retry');
      });
      await dom.flush();

      const text = dom.doc.body.textContent;
      assert.ok(
        text.includes('Account access is temporarily unavailable. Please try again later.')
      );
      assert.ok(text.includes('Retry Verification'));
      assert.equal(text.includes('HTTP 503'), false);
      assert.equal(text.includes('Account session unresolved'), false);

      // Reset coordinator cleanly to guest state
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ authenticated: false, configured: false }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })) as any;
      await React.act(async () => {
        await defaultSessionCoordinator.verify('retry');
      });
    } finally {
      await dom.cleanup();
    }
  });

  it('8. App keeps failure state on initial 0-product GraphQL/network error without Dismiss turning it empty or healthy before Retry succeeds', async () => {
    let resolvePendingRetry: ((val: any) => void) | null = null;
    let callCount = 0;

    setCustomShopifyFetchForTest(async ({ operation }: { operation: string }) => {
      if (operation === 'GetProducts') {
        callCount++;
        if (callCount === 1) {
          return {
            configured: true,
            errors: [{ message: 'RAW_UPSTREAM_503 Storefront GraphQL timeout' }],
          };
        }
        return await new Promise((resolve) => {
          resolvePendingRetry = resolve;
        });
      }
      return { configured: true, data: {} };
    });

    const dom = await mountAppTestDom(() => React.createElement(App));

    try {
      const initialFailText = dom.doc.body.textContent;
      assert.ok(
        initialFailText.includes('Products are temporarily unavailable. Please try again.'),
        'Initial configured 0-product failure must render unavailable message'
      );
      assert.ok(
        initialFailText.includes('Temporarily unavailable'),
        'Connection indicator must show Temporarily unavailable'
      );
      assert.equal(
        initialFailText.includes('No products are available right now.'),
        false,
        'Initial failed load must not display empty-catalogue copy'
      );
      assert.equal(
        /Live sync active|Refreshed\b/.test(initialFailText),
        false,
        'Initial failed load must not display a healthy connection indicator'
      );
      assertNoDeveloperOrRawCopy(initialFailText, 'App initial configured failure');

      // No catalogue Dismiss action may exist (and if one were rendered, clicking it must never flip to empty or healthy)
      const dismissButtons = findMiniElements(
        dom.doc.body,
        (el) => el.tagName === 'BUTTON' && /dismiss/i.test(el.textContent)
      );
      assert.equal(
        dismissButtons.length,
        0,
        'Initial failed catalogue state must not render a Dismiss button'
      );

      // Click Retry -> pending lock activates while request is in-flight, and failure/empty states do not falsely become healthy
      const retryButtons = findMiniElements(
        dom.doc.body,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'Retry'
      );
      assert.ok(retryButtons.length >= 1, 'Enabled Retry button must be available');
      assert.equal(retryButtons[0].disabled, false);

      await React.act(async () => {
        retryButtons[0].dispatchEvent({ type: 'click', bubbles: true, cancelable: true });
      });

      const pendingText = dom.doc.body.textContent;
      const retryingButtons = findMiniElements(
        dom.doc.body,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('Retrying...')
      );
      assert.ok(retryingButtons.length >= 1, 'Pending Retry lock must display Retrying...');
      assert.equal(retryingButtons[0].disabled, true, 'Retry must remain disabled while pending');
      assert.equal(
        pendingText.includes('No products are available right now.'),
        false,
        'In-flight retry with no products must not display empty-catalogue copy before response'
      );
      assert.equal(
        /Live sync active|Refreshed\b/.test(pendingText),
        false,
        'In-flight retry must not display a healthy connection indicator before response'
      );

      // Only after a successful response arrives (here genuinely empty edges: []) does empty-catalogue + healthy indicator render
      await React.act(async () => {
        resolvePendingRetry?.({
          configured: true,
          data: {
            products: {
              pageInfo: { hasNextPage: false, endCursor: null },
              edges: [],
            },
          },
        });
      });
      await dom.flush();

      const resolvedEmptyText = dom.doc.body.textContent;
      assert.ok(
        resolvedEmptyText.includes('No products are available right now.'),
        'Genuine empty response after successful retry must show empty-catalogue copy'
      );
      assert.equal(
        resolvedEmptyText.includes('Products are temporarily unavailable. Please try again.'),
        false
      );
      assert.ok(
        /Live sync active|Refreshed\b/.test(resolvedEmptyText),
        'Successful response must clear failure state and show healthy connection indicator'
      );
    } finally {
      await dom.cleanup();
    }
  });
});
