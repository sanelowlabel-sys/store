import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CartDrawer } from '../src/components/CartDrawer';
import {
  CART_LOAD_ERROR_MESSAGE,
  createCheckoutPreparationController,
  createStoreCartCheckoutCoordinator,
} from '../src/lib/checkout-prep';
import {
  getOrCreateShopifyCart,
  setCustomShopifyFetchForTest,
} from '../src/lib/shopify';
import type { ShopifyCart } from '../src/types';

const CART_STORAGE_KEY = 'sanelow_shopify_cart_id';

function createDeferred<T>() {
  let resolve!: (val: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeCart(overrides: Partial<ShopifyCart> = {}): ShopifyCart {
  return {
    id: 'gid://shopify/Cart/cart-ui-1',
    checkoutUrl: 'https://sx71id-uy.myshopify.com/cart/c/cart-ui-1',
    totalQuantity: 1,
    cost: {
      subtotalAmount: { amount: '85.00', currencyCode: 'USD' },
      totalAmount: { amount: '85.00', currencyCode: 'USD' },
      totalTaxAmount: null,
      totalDutyAmount: null,
    },
    discountCodes: [],
    lines: [
      {
        id: 'gid://shopify/CartLine/line-1',
        quantity: 1,
        cost: {
          amountPerQuantity: { amount: '85.00', currencyCode: 'USD' },
          subtotalAmount: { amount: '85.00', currencyCode: 'USD' },
          totalAmount: { amount: '85.00', currencyCode: 'USD' },
        },
        merchandise: {
          id: 'gid://shopify/ProductVariant/var-1',
          title: 'M / Obsidian Black',
          availableForSale: true,
          sku: 'SNL-HD-M-BLK',
          selectedOptions: [
            { name: 'Size', value: 'M' },
            { name: 'Color', value: 'Obsidian Black' },
          ],
          price: { amount: '85.00', currencyCode: 'USD' },
          product: {
            id: 'gid://shopify/Product/prod-1',
            title: 'Heavyweight Logo Hoodie',
            handle: 'heavyweight-logo-hoodie',
          },
        },
        discountAllocations: [],
      },
    ],
    ...overrides,
  };
}

function makeEmptyCart(id = 'gid://shopify/Cart/cart-empty-1'): ShopifyCart {
  return makeCart({
    id,
    checkoutUrl: `https://sx71id-uy.myshopify.com/cart/c/${id.split('/').pop()}`,
    totalQuantity: 0,
    cost: {
      subtotalAmount: { amount: '0.00', currencyCode: 'USD' },
      totalAmount: { amount: '0.00', currencyCode: 'USD' },
      totalTaxAmount: null,
      totalDutyAmount: null,
    },
    lines: [],
  });
}

// ============================================================================
// Lightweight Mock DOM for Mounted React CartDrawer Integration Tests
// ============================================================================

interface MockDomListenerEntry {
  fn: (ev: any) => void;
  capture: boolean;
}

class MockNode {
  nodeType: number;
  parentNode: MockNode | null = null;
  childNodes: MockNode[] = [];
  ownerDocument: MockDocument;
  listeners: Record<string, MockDomListenerEntry[]> = {};

  constructor(nodeType: number, ownerDocument: MockDocument) {
    this.nodeType = nodeType;
    this.ownerDocument = ownerDocument;
  }

  get parentElement(): MockElement | null {
    return this.parentNode instanceof MockElement ? this.parentNode : null;
  }

  get children(): MockElement[] {
    return this.childNodes.filter((n): n is MockElement => n instanceof MockElement);
  }

  get firstChild(): MockNode | null {
    return this.childNodes[0] || null;
  }

  get nextSibling(): MockNode | null {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    return idx >= 0 ? this.parentNode.childNodes[idx + 1] || null : null;
  }

  get isConnected(): boolean {
    let cur: MockNode | null = this;
    while (cur) {
      if (cur === this.ownerDocument) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  appendChild(child: MockNode): MockNode {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }

  insertBefore(child: MockNode, ref: MockNode | null): MockNode {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    if (!ref) {
      this.childNodes.push(child);
      return child;
    }
    const idx = this.childNodes.indexOf(ref);
    if (idx === -1) this.childNodes.push(child);
    else this.childNodes.splice(idx, 0, child);
    return child;
  }

  removeChild(child: MockNode): MockNode {
    const idx = this.childNodes.indexOf(child);
    if (idx !== -1) {
      if (this.ownerDocument && child.contains(this.ownerDocument.activeElement)) {
        this.ownerDocument.activeElement = this.ownerDocument.body;
      }
      this.childNodes.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }

  contains(other: MockNode | null): boolean {
    let cur: MockNode | null = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  addEventListener(type: string, fn: (ev: any) => void, capture = false) {
    (this.listeners[type] ||= []).push({ fn, capture: Boolean(capture) });
  }

  removeEventListener(type: string, fn: (ev: any) => void, capture = false) {
    const arr = this.listeners[type];
    if (!arr) return;
    this.listeners[type] = arr.filter(
      (entry) => !(entry.fn === fn && entry.capture === Boolean(capture))
    );
  }
}

class MockTextNode extends MockNode {
  private _text: string;
  constructor(text: string, ownerDocument: MockDocument) {
    super(3, ownerDocument);
    this._text = String(text ?? '');
  }
  get nodeValue(): string {
    return this._text;
  }
  set nodeValue(v: string) {
    this._text = String(v ?? '');
  }
  get data(): string {
    return this._text;
  }
  set data(v: string) {
    this._text = String(v ?? '');
  }
  get textContent(): string {
    return this._text;
  }
  set textContent(v: string) {
    this._text = String(v ?? '');
  }
}

class MockElement extends MockNode {
  tagName: string;
  nodeName: string;
  attributes: Record<string, string> = {};
  style: Record<string, string> = {};
  private _disabled = false;
  private _inert = false;
  private _value = '';

  constructor(tagName: string, ownerDocument: MockDocument) {
    super(1, ownerDocument);
    this.tagName = tagName.toUpperCase();
    this.nodeName = this.tagName;
  }

  get id(): string {
    return this.attributes.id || '';
  }
  set id(v: string) {
    this.attributes.id = v;
  }

  get disabled(): boolean {
    return this._disabled;
  }
  set disabled(v: boolean) {
    this._disabled = Boolean(v);
    if (this._disabled) this.attributes.disabled = '';
    else delete this.attributes.disabled;
  }

  get inert(): boolean {
    return this._inert || this.hasAttribute('inert');
  }
  set inert(v: boolean) {
    this._inert = Boolean(v);
    if (this._inert) this.attributes.inert = '';
    else delete this.attributes.inert;
  }

  get tabIndex(): number {
    if (this.hasAttribute('tabindex')) {
      const parsed = Number(this.attributes.tabindex);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    if (
      this.tagName === 'BUTTON' ||
      this.tagName === 'INPUT' ||
      this.tagName === 'SELECT' ||
      this.tagName === 'TEXTAREA' ||
      (this.tagName === 'A' && this.hasAttribute('href'))
    ) {
      return 0;
    }
    return -1;
  }
  set tabIndex(v: number) {
    this.setAttribute('tabindex', String(v));
  }

  get value(): string {
    return this._value;
  }
  set value(v: string) {
    this._value = String(v ?? '');
  }

  get className(): string {
    return this.attributes.class || '';
  }
  set className(v: string) {
    this.attributes.class = v;
  }

  get textContent(): string {
    return this.childNodes.map((c: any) => c.textContent || '').join('');
  }
  set textContent(v: string) {
    this.childNodes = v ? [new MockTextNode(v, this.ownerDocument)] : [];
  }

  setAttribute(name: string, value: string) {
    const key = name.toLowerCase();
    this.attributes[key] = String(value);
    if (key === 'disabled') this._disabled = true;
    if (key === 'inert') this._inert = true;
  }

  removeAttribute(name: string) {
    const key = name.toLowerCase();
    delete this.attributes[key];
    if (key === 'disabled') this._disabled = false;
    if (key === 'inert') this._inert = false;
  }

  getAttribute(name: string): string | null {
    const key = name.toLowerCase();
    return key in this.attributes ? this.attributes[key] : null;
  }

  hasAttribute(name: string): boolean {
    return name.toLowerCase() in this.attributes;
  }

  getClientRects(): any[] {
    return [{ top: 0, left: 0, width: 100, height: 32 }];
  }

  focus() {
    this.ownerDocument.activeElement = this;
  }

  closest(selector: string): MockElement | null {
    let cur: MockElement | null = this;
    while (cur) {
      if (matchesSimpleSelector(cur, selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelectorAll(selector: string): MockElement[] {
    const parts = selector
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return findElements(this, (el) => parts.some((part) => matchesSimpleSelector(el, part)));
  }

  querySelector(selector: string): MockElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  dispatchEvent(ev: any): boolean {
    ev.target ??= this;
    ev.preventDefault ??= () => {
      ev.defaultPrevented = true;
    };
    ev.stopPropagation ??= () => {
      ev.propagationStopped = true;
    };

    const pathNodes: MockNode[] = [];
    let cur: MockNode | null = this;
    while (cur) {
      pathNodes.push(cur);
      cur = cur.parentNode;
    }

    for (let i = pathNodes.length - 1; i >= 0; i--) {
      if (ev.propagationStopped) break;
      const node = pathNodes[i];
      for (const h of (node.listeners[ev.type] || []).filter((e) => e.capture)) {
        ev.currentTarget = node;
        h.fn(ev);
      }
    }

    for (let i = 0; i < pathNodes.length; i++) {
      if (ev.propagationStopped) break;
      if (i > 0 && !ev.bubbles) break;
      const node = pathNodes[i];
      for (const h of (node.listeners[ev.type] || []).filter((e) => !e.capture)) {
        ev.currentTarget = node;
        h.fn(ev);
      }
    }

    return !ev.defaultPrevented;
  }
}

function matchesSimpleSelector(el: MockElement, selector: string): boolean {
  if (selector.startsWith('#')) return el.id === selector.slice(1);
  if (selector === 'a[href]') return el.tagName === 'A' && el.hasAttribute('href');
  if (selector === 'button') return el.tagName === 'BUTTON';
  if (selector === 'input') return el.tagName === 'INPUT';
  if (selector === 'select') return el.tagName === 'SELECT';
  if (selector === 'textarea') return el.tagName === 'TEXTAREA';
  if (selector === '[tabindex]') return el.hasAttribute('tabindex');
  if (selector === '[role="dialog"]') return el.getAttribute('role') === 'dialog';
  if (selector === '[role="alertdialog"]') return el.getAttribute('role') === 'alertdialog';
  if (selector === '[role="dialog"][aria-modal="true"]') {
    return el.getAttribute('role') === 'dialog' && el.getAttribute('aria-modal') === 'true';
  }
  return false;
}

function findElements(root: MockNode, predicate: (el: MockElement) => boolean): MockElement[] {
  const results: MockElement[] = [];
  for (const child of root.childNodes) {
    if (child instanceof MockElement) {
      if (predicate(child)) results.push(child);
      results.push(...findElements(child, predicate));
    }
  }
  return results;
}

class MockDocument extends MockNode {
  documentElement: MockElement;
  body: MockElement;
  defaultView: any = null;
  activeElement: MockElement;

  constructor() {
    super(9, undefined as unknown as MockDocument);
    this.ownerDocument = this;
    this.documentElement = new MockElement('html', this);
    this.body = new MockElement('body', this);
    this.appendChild(this.documentElement);
    this.documentElement.appendChild(this.body);
    this.activeElement = this.body;
  }

  createElement(tag: string) {
    return new MockElement(tag, this);
  }
  createElementNS(_ns: string, tag: string) {
    return new MockElement(tag, this);
  }
  createTextNode(text: string) {
    return new MockTextNode(text, this);
  }
  createComment(text: string) {
    return new MockTextNode(text, this);
  }
  querySelectorAll(selector: string): MockElement[] {
    return this.documentElement.querySelectorAll(selector);
  }
}

async function flushReactMicrotasks() {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
}

async function setupMountedCartDrawerHarness(options: {
  initialCart?: ShopifyCart | null;
  initialOpen?: boolean;
  isEmbedded?: boolean;
  getOrCreateCart: () => Promise<ShopifyCart | null>;
  fetchCart?: (cartId: string) => Promise<ShopifyCart | null>;
  addLines?: (
    cartId: string,
    lines: Array<{ merchandiseId: string; quantity: number }>
  ) => Promise<{ cart: ShopifyCart | null; userErrors?: Array<{ message?: string }> }>;
  updateLine?: (
    cartId: string,
    lineId: string,
    quantity: number
  ) => Promise<{ cart: ShopifyCart | null; userErrors?: Array<{ message?: string }> }>;
  removeLine?: (
    cartId: string,
    lineId: string
  ) => Promise<{ cart: ShopifyCart | null; userErrors?: Array<{ message?: string }> }>;
  applyDiscount?: (
    cartId: string,
    discountCodes: string[]
  ) => Promise<{ cart: ShopifyCart | null; userErrors?: Array<{ message?: string }> }>;
}) {
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevActEnv = (globalThis as any).IS_REACT_ACT_ENVIRONMENT;

  const doc = new MockDocument();
  const rootEl = doc.createElement('div');
  doc.body.appendChild(rootEl);

  const navigatedUrls: string[] = [];
  const win: any = {
    document: doc,
    HTMLIFrameElement: class {},
    __MOCK_EMBEDDED_PREVIEW__: Boolean(options.isEmbedded),
    getSelection: () => ({
      anchorNode: null,
      anchorOffset: 0,
      focusNode: null,
      focusOffset: 0,
      rangeCount: 0,
      removeAllRanges: () => {},
    }),
    location: {
      _href: 'https://merch.sanelowmusiclabel.co.za/',
      get href() {
        return this._href;
      },
      set href(v: string) {
        this._href = v;
        navigatedUrls.push(v);
      },
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  doc.defaultView = win;

  (globalThis as any).window = win;
  (globalThis as any).document = doc;
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

  const { createRoot } = await import('react-dom/client');

  const coordinator = createStoreCartCheckoutCoordinator({
    initialCart: options.initialCart ?? null,
    fetchCart: options.fetchCart ?? (async () => null),
    getOrCreateCart: options.getOrCreateCart,
    addLines: options.addLines ?? (async () => ({ cart: null })),
    updateLine: options.updateLine ?? (async () => ({ cart: null })),
    removeLine: options.removeLine ?? (async () => ({ cart: null })),
    applyDiscount: options.applyDiscount ?? (async () => ({ cart: null })),
  });

  let setOpenExternal: ((open: boolean) => void) | null = null;
  let openerButtonEl: MockElement | null = null;

  function Harness() {
    const [cartState, setCartState] = React.useState(() => coordinator.getState());
    const [isOpen, setIsOpen] = React.useState(options.initialOpen ?? true);

    React.useEffect(() => {
      setCartState(coordinator.getState());
      return coordinator.subscribe((next) => setCartState({ ...next }));
    }, []);

    setOpenExternal = setIsOpen;

    return React.createElement(
      React.Fragment,
      null,
      React.createElement(
        'button',
        {
          id: 'bag-opener-btn',
          type: 'button',
          ref: (el: any) => {
            openerButtonEl = el;
          },
          onClick: () => setIsOpen(true),
        },
        'Open bag'
      ),
      React.createElement(CartDrawer, {
        isOpen,
        onClose: () => setIsOpen(false),
        cart: cartState.cart,
        isLoading: cartState.isLoading,
        cartLoadStatus: cartState.cartLoadStatus,
        cartLoadError: cartState.cartLoadError,
        onRetryLoadCart: () => coordinator.loadCart(),
        cartMutationEpoch: cartState.mutationEpoch,
        lastRefreshCommitToken: cartState.lastRefreshCommitToken,
        getIsMutationPending: () => coordinator.isMutationPending(),
        onUpdateQuantity: (lineId: string, qty: number) =>
          void coordinator.updateQuantity(lineId, qty),
        onRemoveItem: (lineId: string) => void coordinator.removeItem(lineId),
        onApplyDiscount: (code: string) => coordinator.applyDiscount(code),
        onBrowseProducts: () => {},
        onRevalidateCart: (refreshToken?: number) =>
          coordinator.revalidateForCheckout(refreshToken),
      })
    );
  }

  const root = createRoot(rootEl as any);
  await React.act(async () => {
    root.render(React.createElement(Harness));
  });
  await flushReactMicrotasks();

  const findById = (id: string): MockElement | null =>
    findElements(rootEl, (el) => el.id === id)[0] ?? null;

  const findButtonByText = (label: string): MockElement | null =>
    findElements(
      rootEl,
      (el) => el.tagName === 'BUTTON' && el.textContent.includes(label)
    )[0] ?? null;

  const clickElement = async (el: MockElement) => {
    await React.act(async () => {
      el.dispatchEvent({
        type: 'click',
        bubbles: true,
        cancelable: true,
        target: el,
      });
    });
    await flushReactMicrotasks();
  };

  const cleanup = async () => {
    await React.act(async () => {
      root.unmount();
    });
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = prevActEnv;
  };

  return {
    doc,
    rootEl,
    coordinator,
    navigatedUrls,
    getOpenerButton: () => openerButtonEl,
    setOpen: async (open: boolean) => {
      await React.act(async () => {
        setOpenExternal?.(open);
      });
      await flushReactMicrotasks();
    },
    findById,
    findButtonByText,
    clickElement,
    cleanup,
    getDrawerText: () => findById('cart-drawer-container')?.textContent ?? '',
  };
}

describe('Cart-Load UI Follow-Up & Saved-Cart Recovery Contract', () => {
  it('1. Cold loading states (idle and loading) render honest loading UI and NEVER "Your bag is empty"', async () => {
    const idleHtml = renderToStaticMarkup(
      React.createElement(CartDrawer, {
        isOpen: true,
        onClose: () => {},
        cart: null,
        isLoading: false,
        cartLoadStatus: 'idle',
        cartLoadError: null,
        onUpdateQuantity: () => {},
        onRemoveItem: () => {},
        onApplyDiscount: async () => ({ success: false }),
        onBrowseProducts: () => {},
      })
    );
    assert.ok(idleHtml.includes('Loading your bag...'));
    assert.ok(!idleHtml.includes('Your bag is empty'));
    assert.ok(!idleHtml.includes('Explore merch'));

    const deferredLoad = createDeferred<ShopifyCart | null>();
    const harness = await setupMountedCartDrawerHarness({
      getOrCreateCart: () => deferredLoad.promise,
    });
    try {
      assert.equal(harness.coordinator.getState().cartLoadStatus, 'idle');
      assert.ok(harness.getDrawerText().includes('Loading your bag...'));
      assert.ok(!harness.getDrawerText().includes('Your bag is empty'));

      let loadPromise!: Promise<ShopifyCart | null>;
      await React.act(async () => {
        loadPromise = harness.coordinator.loadCart();
      });
      assert.equal(harness.coordinator.getState().cartLoadStatus, 'loading');
      assert.equal(harness.coordinator.getState().isLoading, true);
      assert.ok(harness.getDrawerText().includes('Loading your bag...'));
      assert.ok(!harness.getDrawerText().includes('Your bag is empty'));

      await React.act(async () => {
        deferredLoad.resolve(makeEmptyCart());
        await loadPromise;
      });
      assert.equal(harness.coordinator.getState().cartLoadStatus, 'ready');
    } finally {
      await harness.cleanup();
    }
  });

  it('2. Cold failure renders fixed shopper-safe error + Retry, never raw exception text, and preserves saved cart ID', async () => {
    const prevStorage = (globalThis as any).localStorage;
    const store: Record<string, string> = {
      [CART_STORAGE_KEY]: 'gid://shopify/Cart/saved-cold-fail',
    };
    (globalThis as any).localStorage = {
      getItem: (k: string) => (k in store ? store[k] : null),
      setItem: (k: string, v: string) => {
        store[k] = v;
      },
      removeItem: (k: string) => {
        delete store[k];
      },
    };
    setCustomShopifyFetchForTest(async () => {
      throw new Error('ECONNREFUSED 10.0.0.42:8443 SHOPIFY_SECRET_LEAK');
    });

    const harness = await setupMountedCartDrawerHarness({
      getOrCreateCart: () => getOrCreateShopifyCart(),
    });

    try {
      await React.act(async () => {
        await harness.coordinator.loadCart();
      });
      await flushReactMicrotasks();

      const state = harness.coordinator.getState();
      assert.equal(state.cartLoadStatus, 'error');
      assert.equal(state.cartLoadError, CART_LOAD_ERROR_MESSAGE);
      assert.equal(state.cart, null);
      assert.equal(store[CART_STORAGE_KEY], 'gid://shopify/Cart/saved-cold-fail');

      const text = harness.getDrawerText();
      assert.ok(text.includes('Your bag is temporarily unavailable. Please try again.'));
      assert.ok(!text.includes('Your bag is empty'));
      assert.ok(!text.includes('ECONNREFUSED'));
      assert.ok(!text.includes('SHOPIFY_SECRET_LEAK'));
      const retryBtn = harness.findById('retry-cart-load-btn');
      assert.ok(retryBtn, 'Retry button must render on cold-load error');
      assert.equal(retryBtn.disabled, false);
    } finally {
      await harness.cleanup();
      setCustomShopifyFetchForTest(null);
      (globalThis as any).localStorage = prevStorage;
    }
  });

  it('3. Shows "Your bag is empty" ONLY when cartLoadStatus is ready AND a confirmed non-null cart has zero lines', async () => {
    // ready + cart === null must be treated as error/retry, never "Your bag is empty"
    const nullReadyHtml = renderToStaticMarkup(
      React.createElement(CartDrawer, {
        isOpen: true,
        onClose: () => {},
        cart: null,
        isLoading: false,
        cartLoadStatus: 'ready',
        cartLoadError: null,
        onUpdateQuantity: () => {},
        onRemoveItem: () => {},
        onApplyDiscount: async () => ({ success: false }),
        onBrowseProducts: () => {},
      })
    );
    assert.ok(!nullReadyHtml.includes('Your bag is empty'));
    assert.ok(nullReadyHtml.includes(CART_LOAD_ERROR_MESSAGE));

    const harness = await setupMountedCartDrawerHarness({
      getOrCreateCart: async () => makeEmptyCart(),
    });
    try {
      await React.act(async () => {
        await harness.coordinator.loadCart();
      });
      await flushReactMicrotasks();

      assert.equal(harness.coordinator.getState().cartLoadStatus, 'ready');
      assert.equal(harness.coordinator.getState().cart?.lines.length, 0);
      assert.ok(harness.getDrawerText().includes('Your bag is empty'));
      assert.ok(harness.getDrawerText().includes('Explore merch'));
    } finally {
      await harness.cleanup();
    }
  });

  it('4. Existing cart items and checkout gate are preserved on refresh failure with non-destructive warning + Retry', async () => {
    const populatedCart = makeCart();
    let getOrCreateCalls = 0;
    let fetchCartCalls = 0;

    const harness = await setupMountedCartDrawerHarness({
      initialCart: populatedCart,
      isEmbedded: true,
      getOrCreateCart: async () => {
        getOrCreateCalls += 1;
        return null;
      },
      fetchCart: async () => {
        fetchCartCalls += 1;
        return null;
      },
    });

    try {
      // Simulate failing background refresh of existing loaded cart
      await React.act(async () => {
        await harness.coordinator.loadCart();
      });
      await flushReactMicrotasks();

      assert.equal(getOrCreateCalls, 1);
      const state = harness.coordinator.getState();
      assert.equal(state.cartLoadStatus, 'error');
      assert.equal(state.cartLoadError, CART_LOAD_ERROR_MESSAGE);
      assert.equal(state.cart?.id, populatedCart.id);
      assert.equal(state.cart?.lines.length, 1);

      const text = harness.getDrawerText();
      assert.ok(text.includes('Heavyweight Logo Hoodie'), 'Existing cart item must remain visible');
      assert.ok(text.includes('$85.00'), 'Existing totals must remain visible');
      assert.ok(text.includes('Your bag is temporarily unavailable. Please try again.'));
      assert.ok(harness.findById('cart-load-error-banner'));
      assert.ok(harness.findById('retry-cart-load-btn'));

      // Fresh checkout validation gate still refuses to authorize checkout while Shopify refresh fails
      const checkoutBtn = harness.findById('proceed-to-checkout-btn');
      assert.ok(checkoutBtn);
      await harness.clickElement(checkoutBtn);
      assert.equal(fetchCartCalls, 1);
      assert.equal(harness.findById('open-secure-checkout-btn'), null);
      assert.ok(harness.findById('cart-checkout-error'));
      assert.equal(harness.navigatedUrls.length, 0);
    } finally {
      await harness.cleanup();
    }
  });

  it('5. Previously prepared checkout URL is invalidated if loadCart fails afterward', async () => {
    const controller = createCheckoutPreparationController({
      initialIsOpen: true,
      initialCart: makeCart(),
      initialMutationEpoch: 0,
    });
    controller.mount();

    const coordinator = createStoreCartCheckoutCoordinator({
      initialCart: makeCart(),
      fetchCart: async () => makeCart(),
      getOrCreateCart: async () => null,
      addLines: async () => ({ cart: null }),
      updateLine: async () => ({ cart: null }),
      removeLine: async () => ({ cart: null }),
      applyDiscount: async () => ({ cart: null }),
    });

    const outcome = await controller.prepareCheckout({
      cart: coordinator.getState().cart,
      isOpen: true,
      isMutationPending: false,
      mutationEpoch: coordinator.getState().mutationEpoch,
      isEmbedded: true,
      refreshCart: async () => coordinator.revalidateForCheckout(),
      navigate: () => {},
    });
    assert.equal(outcome.outcome, 'prepared_embedded');
    assert.ok(controller.getState().verifiedCheckoutUrl);

    // Failed loadCart increments mutationEpoch -> controller sync invalidates verifiedCheckoutUrl
    await coordinator.loadCart();
    const afterFailure = coordinator.getState();
    assert.equal(afterFailure.cartLoadStatus, 'error');
    controller.syncContext({
      isOpen: true,
      cart: afterFailure.cart,
      isMutationPending: afterFailure.isLoading,
      mutationEpoch: afterFailure.mutationEpoch,
      refreshCommitToken: afterFailure.lastRefreshCommitToken,
    });
    assert.equal(controller.getState().verifiedCheckoutUrl, null);
    assert.equal(
      controller.canFollowPreparedLink({
        isOpen: true,
        isMutationPending: afterFailure.isLoading,
        mutationEpoch: afterFailure.mutationEpoch,
      }),
      false
    );
    controller.unmount();
  });

  it('6. Retry transitions error -> loading -> ready, locks while pending (no double invoke), and never replays cart mutations', async () => {
    const mutationCounts = { add: 0, update: 0, remove: 0, discount: 0 };
    const retryDeferred = createDeferred<ShopifyCart | null>();
    let loadAttempt = 0;

    const harness = await setupMountedCartDrawerHarness({
      getOrCreateCart: async () => {
        loadAttempt += 1;
        if (loadAttempt === 1) return null;
        return retryDeferred.promise;
      },
      addLines: async () => {
        mutationCounts.add += 1;
        return { cart: null };
      },
      updateLine: async () => {
        mutationCounts.update += 1;
        return { cart: null };
      },
      removeLine: async () => {
        mutationCounts.remove += 1;
        return { cart: null };
      },
      applyDiscount: async () => {
        mutationCounts.discount += 1;
        return { cart: null };
      },
    });

    try {
      // Initial failed cold load
      await React.act(async () => {
        await harness.coordinator.loadCart();
      });
      await flushReactMicrotasks();
      assert.equal(harness.coordinator.getState().cartLoadStatus, 'error');

      const retryBtn = harness.findById('retry-cart-load-btn');
      assert.ok(retryBtn);
      assert.equal(retryBtn.disabled, false);

      // Click Retry once -> enters loading, disables Retry button, prevents duplicate second click
      await harness.clickElement(retryBtn);
      assert.equal(loadAttempt, 2);
      assert.equal(harness.coordinator.getState().cartLoadStatus, 'loading');
      const pendingRetryBtn = harness.findById('retry-cart-load-btn');
      assert.ok(pendingRetryBtn, 'Retry button stays visible in disabled pending state while retrying');
      assert.equal(pendingRetryBtn.disabled, true);
      assert.ok(pendingRetryBtn.textContent.includes('Retrying...'));

      // Second click while pending must NOT trigger another loadCart call
      await harness.clickElement(pendingRetryBtn);
      assert.equal(loadAttempt, 2);

      // Resolve Retry with real populated cart -> ready, clears error
      await React.act(async () => {
        retryDeferred.resolve(makeCart());
      });
      await flushReactMicrotasks();

      assert.equal(harness.coordinator.getState().cartLoadStatus, 'ready');
      assert.equal(harness.coordinator.getState().cartLoadError, null);
      assert.ok(harness.getDrawerText().includes('Heavyweight Logo Hoodie'));
      assert.equal(harness.findById('cart-load-error-panel'), null);
      assert.equal(harness.findById('cart-load-error-banner'), null);
      assert.deepEqual(mutationCounts, { add: 0, update: 0, remove: 0, discount: 0 });
    } finally {
      await harness.cleanup();
    }
  });

  it('7. Stale load results never overwrite newer cart mutations or newer loads; mutations leave ready status', async () => {
    const load1 = createDeferred<ShopifyCart | null>();
    const load2 = createDeferred<ShopifyCart | null>();
    const cartFromAdd = makeCart({ id: 'gid://shopify/Cart/cart-added', totalQuantity: 2 });
    const cartFromUpdate = makeCart({ id: 'gid://shopify/Cart/cart-added', totalQuantity: 3 });
    const cartFromLoad2 = makeCart({ id: 'gid://shopify/Cart/cart-load-2', totalQuantity: 5 });

    let loadCalls = 0;
    const coordinator = createStoreCartCheckoutCoordinator({
      fetchCart: async () => cartFromAdd,
      getOrCreateCart: async () => {
        loadCalls += 1;
        if (loadCalls === 1) return load1.promise;
        if (loadCalls === 2) return load2.promise;
        return cartFromAdd;
      },
      addLines: async () => ({ cart: cartFromAdd }),
      updateLine: async () => ({ cart: cartFromUpdate }),
      removeLine: async () => ({ cart: makeEmptyCart('gid://shopify/Cart/cart-added') }),
      applyDiscount: async () => ({ cart: cartFromUpdate }),
    });

    // Race A: loadCart #1 starts slow, then loadCart #2 supersedes and resolves first, then #1 rejects
    const p1 = coordinator.loadCart();
    assert.equal(coordinator.getState().cartLoadStatus, 'loading');
    const p2 = coordinator.loadCart();
    load2.resolve(cartFromLoad2);
    await p2;
    assert.equal(coordinator.getState().cart?.id, 'gid://shopify/Cart/cart-load-2');
    assert.equal(coordinator.getState().cartLoadStatus, 'ready');

    load1.reject(new Error('late network timeout'));
    await p1;
    assert.equal(coordinator.getState().cart?.id, 'gid://shopify/Cart/cart-load-2');
    assert.equal(coordinator.getState().cartLoadStatus, 'ready');
    assert.equal(coordinator.getState().cartLoadError, null);

    // Race B: loadCart #3 slow, then addToCart completes while #3 is pending, then #3 resolves stale cart
    const load3 = createDeferred<ShopifyCart | null>();
    const coordinator2 = createStoreCartCheckoutCoordinator({
      fetchCart: async () => cartFromAdd,
      getOrCreateCart: async () => load3.promise,
      addLines: async () => ({ cart: cartFromAdd }),
      updateLine: async () => ({ cart: cartFromUpdate }),
      removeLine: async () => ({ cart: makeEmptyCart('gid://shopify/Cart/cart-added') }),
      applyDiscount: async () => ({ cart: cartFromUpdate }),
    });
    // Seed initial cart so addToCart does not await load3
    const pInit = coordinator2.loadCart();
    load3.resolve(makeCart({ id: 'gid://shopify/Cart/cart-seed' }));
    await pInit;

    const load4 = createDeferred<ShopifyCart | null>();
    const coordinator3 = createStoreCartCheckoutCoordinator({
      initialCart: makeCart({ id: 'gid://shopify/Cart/cart-seed' }),
      fetchCart: async () => cartFromAdd,
      getOrCreateCart: async () => load4.promise,
      addLines: async () => ({ cart: cartFromAdd }),
      updateLine: async () => ({ cart: cartFromUpdate }),
      removeLine: async () => ({ cart: makeEmptyCart('gid://shopify/Cart/cart-added') }),
      applyDiscount: async () => ({ cart: cartFromUpdate }),
    });

    const slowLoad = coordinator3.loadCart();
    const added = await coordinator3.addToCart({
      productTitle: 'Heavyweight Logo Hoodie',
      variantId: 'gid://shopify/ProductVariant/var-1',
      variantTitle: 'M',
      quantity: 1,
    });
    assert.equal(added?.id, 'gid://shopify/Cart/cart-added');
    assert.equal(coordinator3.getState().cartLoadStatus, 'ready');

    // Late resolution from stale slowLoad with null or older cart must NOT overwrite addToCart result
    load4.resolve(null);
    await slowLoad;
    assert.equal(coordinator3.getState().cart?.id, 'gid://shopify/Cart/cart-added');
    assert.equal(coordinator3.getState().cartLoadStatus, 'ready');
    assert.equal(coordinator3.getState().cartLoadError, null);

    // Subsequent updateQuantity & removeItem keep cartLoadStatus: 'ready'
    await coordinator3.updateQuantity('gid://shopify/CartLine/line-1', 3);
    assert.equal(coordinator3.getState().cartLoadStatus, 'ready');
    await coordinator3.removeItem('gid://shopify/CartLine/line-1');
    assert.equal(coordinator3.getState().cartLoadStatus, 'ready');
    assert.equal(coordinator3.getState().cart?.lines.length, 0);
  });

  it('8. Drawer keyboard Escape and focus restoration still work in cold-load error state and App wiring is minimal', async () => {
    const harness = await setupMountedCartDrawerHarness({
      initialOpen: false,
      getOrCreateCart: async () => null,
    });

    try {
      await React.act(async () => {
        await harness.coordinator.loadCart();
      });
      await flushReactMicrotasks();

      const opener = harness.getOpenerButton();
      assert.ok(opener);
      opener.focus();
      assert.equal(harness.doc.activeElement, opener);

      await harness.clickElement(opener);
      assert.ok(harness.findById('cart-drawer-container'));
      assert.ok(harness.findById('cart-load-error-panel'));
      assert.ok(harness.findById('retry-cart-load-btn'));

      // Escape closes drawer and restores focus to opener
      await React.act(async () => {
        harness.doc.activeElement.dispatchEvent({
          type: 'keydown',
          key: 'Escape',
          bubbles: true,
          cancelable: true,
          target: harness.doc.activeElement,
        });
      });
      await flushReactMicrotasks();

      assert.equal(harness.findById('cart-drawer-container'), null);
      assert.equal(harness.doc.activeElement, opener);
    } finally {
      await harness.cleanup();
    }

    // Verify App.tsx wiring passes only the coordinator load props and keeps existing load triggers
    const appSource = fs.readFileSync(path.resolve('src/App.tsx'), 'utf-8');
    assert.ok(appSource.includes('cartLoadStatus={cartState.cartLoadStatus}'));
    assert.ok(appSource.includes('cartLoadError={cartState.cartLoadError}'));
    assert.ok(appSource.includes('onRetryLoadCart={loadCart}'));
  });

  it('9. Abandoned load finishing before a newer mutation fails settles to error (with and without existing cart)', async () => {
    // 9A. Without existing cart: loadCart resolves stale cart while addToCart is pending, then addToCart fails
    const loadDeferred = createDeferred<ShopifyCart | null>();
    const addCreateDeferred = createDeferred<ShopifyCart | null>();
    let getOrCreateCalls = 0;
    let addLinesCalls = 0;

    const coldCoordinator = createStoreCartCheckoutCoordinator({
      fetchCart: async () => null,
      getOrCreateCart: () => {
        getOrCreateCalls += 1;
        return getOrCreateCalls === 1 ? loadDeferred.promise : addCreateDeferred.promise;
      },
      addLines: async () => {
        addLinesCalls += 1;
        return { cart: null };
      },
      updateLine: async () => ({ cart: null }),
      removeLine: async () => ({ cart: null }),
      applyDiscount: async () => ({ cart: null }),
    });

    const coldLoadPromise = coldCoordinator.loadCart();
    assert.equal(coldCoordinator.getState().cartLoadStatus, 'loading');
    const coldEpoch = coldCoordinator.getState().mutationEpoch;

    const coldAddPromise = coldCoordinator.addToCart({
      productTitle: 'Heavyweight Logo Hoodie',
      variantId: 'gid://shopify/ProductVariant/var-1',
      variantTitle: 'M',
      quantity: 1,
    });
    assert.ok(coldCoordinator.getState().mutationEpoch > coldEpoch);

    // Load resolves FIRST with a cart while addToCart is still pending -> stale load is ignored
    loadDeferred.resolve(makeCart({ id: 'gid://shopify/Cart/stale-cold-load' }));
    const coldLoadResult = await coldLoadPromise;
    assert.equal(coldLoadResult, null);
    assert.equal(coldCoordinator.getState().cart, null);
    assert.equal(coldCoordinator.getState().isLoading, true);
    assert.equal(coldCoordinator.getState().cartLoadStatus, 'loading');

    // Now addToCart fails without committing -> must settle out of 'loading' to honest 'error'
    addCreateDeferred.reject(new Error('network timeout'));
    const coldAddResult = await coldAddPromise;
    assert.equal(coldAddResult, null);
    assert.equal(coldCoordinator.getState().cart, null);
    assert.equal(coldCoordinator.getState().isLoading, false);
    assert.equal(coldCoordinator.getState().isAddPending, false);
    assert.equal(coldCoordinator.getState().cartLoadStatus, 'error');
    assert.equal(coldCoordinator.getState().cartLoadError, CART_LOAD_ERROR_MESSAGE);
    assert.equal(getOrCreateCalls, 2);
    assert.equal(addLinesCalls, 0);

    // 9B. With existing cart: loadCart resolves stale cart while updateQuantity is pending, then updateQuantity fails
    const existingCart = makeCart({ id: 'gid://shopify/Cart/existing-9b', totalQuantity: 1 });
    const warmLoadDeferred = createDeferred<ShopifyCart | null>();
    const updateDeferred = createDeferred<{ cart: ShopifyCart | null }>();
    let warmLoadCalls = 0;
    let updateCalls = 0;

    const warmCoordinator = createStoreCartCheckoutCoordinator({
      initialCart: existingCart,
      fetchCart: async () => null,
      getOrCreateCart: () => {
        warmLoadCalls += 1;
        return warmLoadDeferred.promise;
      },
      addLines: async () => ({ cart: null }),
      updateLine: async () => {
        updateCalls += 1;
        return updateDeferred.promise;
      },
      removeLine: async () => ({ cart: null }),
      applyDiscount: async () => ({ cart: null }),
    });

    const warmLoadPromise = warmCoordinator.loadCart();
    assert.equal(warmCoordinator.getState().cartLoadStatus, 'loading');
    const warmUpdatePromise = warmCoordinator.updateQuantity('gid://shopify/CartLine/line-1', 2);

    warmLoadDeferred.resolve(makeCart({ id: 'gid://shopify/Cart/stale-warm-load', totalQuantity: 9 }));
    assert.equal(await warmLoadPromise, null);
    assert.equal(warmCoordinator.getState().isLoading, true);
    assert.equal(warmCoordinator.getState().cartLoadStatus, 'loading');
    assert.equal(warmCoordinator.getState().cart?.id, existingCart.id);

    // Update fails -> must retain existing cart, clear isLoading, and settle to 'error' (NOT 'ready')
    updateDeferred.resolve({ cart: null });
    assert.equal(await warmUpdatePromise, null);
    assert.equal(warmCoordinator.getState().isLoading, false);
    assert.equal(warmCoordinator.getState().cart?.id, existingCart.id);
    assert.equal(warmCoordinator.getState().cartLoadStatus, 'error');
    assert.equal(warmCoordinator.getState().cartLoadError, CART_LOAD_ERROR_MESSAGE);
    assert.equal(warmLoadCalls, 1);
    assert.equal(updateCalls, 1);
  });

  it('10. Newer mutation failing before stale load finishes settles to error without committing stale cart (with and without existing cart)', async () => {
    // 10A. Without existing cart: addToCart fails BEFORE slow loadCart finishes with a cart
    const slowColdLoad = createDeferred<ShopifyCart | null>();
    const failingColdAdd = createDeferred<ShopifyCart | null>();
    let coldGetCalls = 0;

    const coldCoordinator = createStoreCartCheckoutCoordinator({
      fetchCart: async () => null,
      getOrCreateCart: () => {
        coldGetCalls += 1;
        return coldGetCalls === 1 ? slowColdLoad.promise : failingColdAdd.promise;
      },
      addLines: async () => ({ cart: null }),
      updateLine: async () => ({ cart: null }),
      removeLine: async () => ({ cart: null }),
      applyDiscount: async () => ({ cart: null }),
    });

    const coldLoadPromise = coldCoordinator.loadCart();
    const coldAddPromise = coldCoordinator.addToCart({
      productTitle: 'Heavyweight Logo Hoodie',
      variantId: 'gid://shopify/ProductVariant/var-1',
      variantTitle: 'M',
      quantity: 1,
    });

    // Mutation fails FIRST
    failingColdAdd.resolve(null);
    assert.equal(await coldAddPromise, null);
    assert.equal(coldCoordinator.getState().isAddPending, false);
    assert.equal(coldCoordinator.getState().isLoading, true);

    // Stale load finishes AFTER with a cart -> must NOT commit stale cart; settles to error
    slowColdLoad.resolve(makeCart({ id: 'gid://shopify/Cart/stale-after-fail-10a' }));
    assert.equal(await coldLoadPromise, null);
    assert.equal(coldCoordinator.getState().cart, null);
    assert.equal(coldCoordinator.getState().isLoading, false);
    assert.equal(coldCoordinator.getState().cartLoadStatus, 'error');
    assert.equal(coldCoordinator.getState().cartLoadError, CART_LOAD_ERROR_MESSAGE);
    assert.equal(coldGetCalls, 2);

    // 10B. With existing cart: updateQuantity fails BEFORE slow loadCart finishes with a cart
    const existingCart = makeCart({ id: 'gid://shopify/Cart/existing-10b', totalQuantity: 1 });
    const slowWarmLoad = createDeferred<ShopifyCart | null>();
    const failingWarmUpdate = createDeferred<{ cart: ShopifyCart | null }>();
    let warmLoadCalls = 0;
    let warmUpdateCalls = 0;

    const warmCoordinator = createStoreCartCheckoutCoordinator({
      initialCart: existingCart,
      fetchCart: async () => null,
      getOrCreateCart: () => {
        warmLoadCalls += 1;
        return slowWarmLoad.promise;
      },
      addLines: async () => ({ cart: null }),
      updateLine: async () => {
        warmUpdateCalls += 1;
        return failingWarmUpdate.promise;
      },
      removeLine: async () => ({ cart: null }),
      applyDiscount: async () => ({ cart: null }),
    });

    const warmLoadPromise = warmCoordinator.loadCart();
    const warmUpdatePromise = warmCoordinator.updateQuantity('gid://shopify/CartLine/line-1', 4);

    // Mutation rejects FIRST
    failingWarmUpdate.reject(new Error('502 upstream'));
    assert.equal(await warmUpdatePromise, null);
    assert.equal(warmCoordinator.getState().isLoading, true);
    assert.equal(warmCoordinator.getState().cartLoadStatus, 'loading');

    // Stale load finishes AFTER with another cart -> ignored; retains existing cart, settles to 'error' (NOT 'ready')
    slowWarmLoad.resolve(makeCart({ id: 'gid://shopify/Cart/stale-after-fail-10b', totalQuantity: 7 }));
    assert.equal(await warmLoadPromise, null);
    assert.equal(warmCoordinator.getState().isLoading, false);
    assert.equal(warmCoordinator.getState().cart?.id, existingCart.id);
    assert.equal(warmCoordinator.getState().cartLoadStatus, 'error');
    assert.equal(warmCoordinator.getState().cartLoadError, CART_LOAD_ERROR_MESSAGE);
    assert.equal(warmLoadCalls, 1);
    assert.equal(warmUpdateCalls, 1);
  });

  it('11. Newer successful mutation or load remains ready despite older failure cleanup and preserves checkout invalidation', async () => {
    // 11A. Older load rejects AFTER newer successful updateQuantity committed
    const existingCart = makeCart({ id: 'gid://shopify/Cart/existing-11a', totalQuantity: 1 });
    const updatedCart = makeCart({ id: 'gid://shopify/Cart/existing-11a', totalQuantity: 3 });
    const staleLoad = createDeferred<ShopifyCart | null>();
    const updateOk = createDeferred<{ cart: ShopifyCart | null }>();

    const controller = createCheckoutPreparationController({
      initialIsOpen: true,
      initialCart: existingCart,
      initialMutationEpoch: 0,
    });
    controller.mount();

    const coordinator = createStoreCartCheckoutCoordinator({
      initialCart: existingCart,
      fetchCart: async () => existingCart,
      getOrCreateCart: () => staleLoad.promise,
      addLines: async () => ({ cart: null }),
      updateLine: () => updateOk.promise,
      removeLine: async () => ({ cart: null }),
      applyDiscount: async () => ({ cart: null }),
    });

    // Prepare checkout before load starts so we also verify checkout invalidation stays intact
    const prepOutcome = await controller.prepareCheckout({
      cart: coordinator.getState().cart,
      isOpen: true,
      isMutationPending: false,
      mutationEpoch: coordinator.getState().mutationEpoch,
      isEmbedded: true,
      refreshCart: async () => coordinator.revalidateForCheckout(),
      navigate: () => {},
    });
    assert.equal(prepOutcome.outcome, 'prepared_embedded');
    assert.ok(controller.getState().verifiedCheckoutUrl);

    const oldLoadPromise = coordinator.loadCart();
    controller.syncContext({
      isOpen: true,
      cart: coordinator.getState().cart,
      isMutationPending: coordinator.getState().isLoading,
      mutationEpoch: coordinator.getState().mutationEpoch,
      refreshCommitToken: coordinator.getState().lastRefreshCommitToken,
    });
    assert.equal(controller.getState().verifiedCheckoutUrl, null);

    const updatePromise = coordinator.updateQuantity('gid://shopify/CartLine/line-1', 3);
    updateOk.resolve({ cart: updatedCart });
    assert.equal((await updatePromise)?.totalQuantity, 3);
    assert.equal(coordinator.getState().cartLoadStatus, 'ready');
    assert.equal(coordinator.getState().cartLoadError, null);

    // Older load now rejects and runs finally cleanup -> must preserve 'ready' and updatedCart
    staleLoad.reject(new Error('late load failure'));
    assert.equal(await oldLoadPromise, null);
    assert.equal(coordinator.getState().isLoading, false);
    assert.equal(coordinator.getState().cart?.totalQuantity, 3);
    assert.equal(coordinator.getState().cartLoadStatus, 'ready');
    assert.equal(coordinator.getState().cartLoadError, null);

    // 11B. Older failing mutation finishes AFTER a newer successful loadCart
    const loadA = createDeferred<ShopifyCart | null>();
    const loadB = createDeferred<ShopifyCart | null>();
    const failMutation = createDeferred<{ cart: ShopifyCart | null }>();
    const freshCart = makeCart({ id: 'gid://shopify/Cart/fresh-11b', totalQuantity: 5 });
    let loadCount = 0;

    const coordinatorB = createStoreCartCheckoutCoordinator({
      initialCart: existingCart,
      fetchCart: async () => freshCart,
      getOrCreateCart: () => {
        loadCount += 1;
        return loadCount === 1 ? loadA.promise : loadB.promise;
      },
      addLines: async () => ({ cart: null }),
      updateLine: () => failMutation.promise,
      removeLine: async () => ({ cart: null }),
      applyDiscount: async () => ({ cart: null }),
    });

    const pLoadA = coordinatorB.loadCart();
    const pFailMut = coordinatorB.updateQuantity('gid://shopify/CartLine/line-1', 2);
    const pLoadB = coordinatorB.loadCart();

    // Newest loadB succeeds first
    loadB.resolve(freshCart);
    assert.equal((await pLoadB)?.id, freshCart.id);
    assert.equal(coordinatorB.getState().cartLoadStatus, 'ready');

    // Older mutation & older loadA fail/resolve afterward -> must leave loadB 'ready' intact
    failMutation.reject(new Error('stale mutation error'));
    loadA.resolve(null);
    await Promise.all([pFailMut, pLoadA]);

    assert.equal(coordinatorB.getState().isLoading, false);
    assert.equal(coordinatorB.getState().cart?.id, freshCart.id);
    assert.equal(coordinatorB.getState().cartLoadStatus, 'ready');
    assert.equal(coordinatorB.getState().cartLoadError, null);
    assert.equal(loadCount, 2);
    controller.unmount();
  });

  it('12. Mounted CartDrawer transitions cleanly from pending abandoned load+mutation failure to honest Retry UI with zero retries or replays', async () => {
    const existingCart = makeCart({ id: 'gid://shopify/Cart/drawer-race-12' });
    const deferredLoad = createDeferred<ShopifyCart | null>();
    const deferredUpdate = createDeferred<{ cart: ShopifyCart | null }>();
    let loadCalls = 0;
    let updateCalls = 0;
    let addCalls = 0;
    let removeCalls = 0;
    let discountCalls = 0;

    const harness = await setupMountedCartDrawerHarness({
      initialCart: existingCart,
      getOrCreateCart: async () => {
        loadCalls += 1;
        return deferredLoad.promise;
      },
      updateLine: async () => {
        updateCalls += 1;
        return deferredUpdate.promise;
      },
      addLines: async () => {
        addCalls += 1;
        return { cart: null };
      },
      removeLine: async () => {
        removeCalls += 1;
        return { cart: null };
      },
      applyDiscount: async () => {
        discountCalls += 1;
        return { cart: null };
      },
    });

    try {
      let loadPromise!: Promise<ShopifyCart | null>;
      let updatePromise!: Promise<ShopifyCart | null>;
      await React.act(async () => {
        loadPromise = harness.coordinator.loadCart();
        updatePromise = harness.coordinator.updateQuantity('gid://shopify/CartLine/line-1', 2);
      });
      assert.equal(harness.coordinator.getState().cartLoadStatus, 'loading');

      await React.act(async () => {
        deferredLoad.resolve(makeCart({ id: 'gid://shopify/Cart/stale-ignored' }));
        await loadPromise;
      });
      await flushReactMicrotasks();
      assert.equal(harness.coordinator.getState().cartLoadStatus, 'loading');

      await React.act(async () => {
        deferredUpdate.resolve({ cart: null });
        await updatePromise;
      });
      await flushReactMicrotasks();

      assert.equal(harness.coordinator.getState().isLoading, false);
      assert.equal(harness.coordinator.getState().cartLoadStatus, 'error');
      assert.ok(harness.findById('cart-load-error-banner'));
      assert.ok(harness.findById('retry-cart-load-btn'));
      assert.ok(harness.getDrawerText().includes('Heavyweight Logo Hoodie'));
      assert.equal(loadCalls, 1);
      assert.equal(updateCalls, 1);
      assert.deepEqual({ addCalls, removeCalls, discountCalls }, { addCalls: 0, removeCalls: 0, discountCalls: 0 });
    } finally {
      await harness.cleanup();
    }
  });
});
