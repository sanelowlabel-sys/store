import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { CartDrawer } from '../src/components/CartDrawer';
import { CollectionPage } from '../src/components/CollectionPage';
import { CustomerPortalModal } from '../src/components/CustomerPortalModal';
import { ProductCard } from '../src/components/ProductCard';
import { ProductModal } from '../src/components/ProductModal';
import { ProductPage } from '../src/components/ProductPage';
import { WishlistDrawer } from '../src/components/WishlistDrawer';
import {
  ADD_TO_BAG_ERROR_MESSAGE,
  createStoreCartCheckoutCoordinator,
  isConfirmedAddToCartResult,
  type AddToCartResult,
} from '../src/lib/checkout-prep';
import type { Product, ShopifyCart, ShopifyVariant } from '../src/types';

function createDeferred<T>() {
  let resolve!: (val: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeProduct(overrides: Partial<Product> = {}): Product {
  const variants: ShopifyVariant[] = [
    {
      id: 'gid://shopify/ProductVariant/var-m-black',
      title: 'M / Obsidian Black',
      availableForSale: true,
      sku: 'SNL-HD-M-BLK',
      price: { amount: '85.00', currencyCode: 'USD' },
      compareAtPrice: { amount: '110.00', currencyCode: 'USD' },
      selectedOptions: [
        { name: 'Size', value: 'M' },
        { name: 'Color', value: 'Obsidian Black' },
      ],
      image: { url: 'https://cdn.example.com/hoodie-black.jpg', altText: 'Obsidian Black' },
    },
    {
      id: 'gid://shopify/ProductVariant/var-xl-crimson',
      title: 'XL / Crimson',
      availableForSale: true,
      sku: 'SNL-HD-XL-RED',
      price: { amount: '95.00', currencyCode: 'USD' },
      compareAtPrice: null,
      selectedOptions: [
        { name: 'Size', value: 'XL' },
        { name: 'Color', value: 'Crimson' },
      ],
      image: { url: 'https://cdn.example.com/hoodie-crimson.jpg', altText: 'Crimson' },
    },
    {
      id: 'gid://shopify/ProductVariant/var-s-soldout',
      title: 'S / Obsidian Black',
      availableForSale: false,
      sku: 'SNL-HD-S-BLK',
      price: { amount: '85.00', currencyCode: 'USD' },
      compareAtPrice: null,
      selectedOptions: [
        { name: 'Size', value: 'S' },
        { name: 'Color', value: 'Obsidian Black' },
      ],
      image: { url: 'https://cdn.example.com/hoodie-black.jpg', altText: 'Obsidian Black' },
    },
  ];

  return {
    id: 'gid://shopify/Product/prod-hoodie',
    shopifyId: 'gid://shopify/Product/prod-hoodie',
    handle: 'heavyweight-logo-hoodie',
    title: 'Heavyweight Logo Hoodie',
    tagline: '480gsm French Terry Capsule',
    category: 'hoodies-fleece',
    dropCollection: "Summer '26 Drop",
    sku: 'SNL-HD-001',
    priceAmount: 85,
    compareAtPriceAmount: 110,
    currencyCode: 'USD',
    priceUSD: 85,
    compareAtPriceUSD: 110,
    discountPercent: 23,
    availableForSale: true,
    totalVariantsCount: variants.length,
    isPreOrder: false,
    description: 'Heavyweight fleece crafted for tours.',
    features: ['480gsm cotton'],
    fabricSpecs: [],
    sizingDetails: [],
    sizes: ['M', 'XL', 'S'],
    colors: [
      { name: 'Obsidian Black', hex: '#0f172a' },
      { name: 'Crimson', hex: '#dc2626' },
    ],
    images: [
      'https://cdn.example.com/hoodie-black.jpg',
      'https://cdn.example.com/hoodie-crimson.jpg',
    ],
    variants,
    options: [
      { name: 'Size', values: ['M', 'XL', 'S'] },
      { name: 'Color', values: ['Obsidian Black', 'Crimson'] },
    ],
    tags: ["Summer '26 Drop"],
    reviews: [],
    ...overrides,
  };
}

function makeSecondProduct(): Product {
  return makeProduct({
    id: 'gid://shopify/Product/prod-cap',
    shopifyId: 'gid://shopify/Product/prod-cap',
    handle: 'sanelow-tour-cap',
    title: 'Sanelow Tour Cap',
    tagline: 'Structured 6-Panel Twill',
    category: 'headwear',
    sku: 'SNL-CAP-01',
    priceAmount: 38,
    compareAtPriceAmount: undefined,
    sizes: ['One Size'],
    colors: [{ name: 'Chalk White', hex: '#f8fafc' }],
    images: ['https://cdn.example.com/cap.jpg'],
    variants: [
      {
        id: 'gid://shopify/ProductVariant/var-cap-one',
        title: 'One Size / Chalk White',
        availableForSale: true,
        sku: 'SNL-CAP-01',
        price: { amount: '38.00', currencyCode: 'USD' },
        compareAtPrice: null,
        selectedOptions: [
          { name: 'Size', value: 'One Size' },
          { name: 'Color', value: 'Chalk White' },
        ],
        image: { url: 'https://cdn.example.com/cap.jpg' },
      },
    ],
  });
}

function makeCart(overrides: Partial<ShopifyCart> = {}): ShopifyCart {
  return {
    id: 'gid://shopify/Cart/cart-atb-1',
    checkoutUrl: 'https://sx71id-uy.myshopify.com/cart/c/atb-1',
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
          id: 'gid://shopify/ProductVariant/var-m-black',
          title: 'M / Obsidian Black',
          availableForSale: true,
          sku: 'SNL-HD-M-BLK',
          selectedOptions: [
            { name: 'Size', value: 'M' },
            { name: 'Color', value: 'Obsidian Black' },
          ],
          price: { amount: '85.00', currencyCode: 'USD' },
          product: {
            id: 'gid://shopify/Product/prod-hoodie',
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

class MockNode {
  nodeType: number;
  parentNode: MockNode | null = null;
  childNodes: MockNode[] = [];
  ownerDocument: MockDocument;
  listeners: Record<string, Array<{ fn: (ev: any) => void; capture: boolean }>> = {};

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

  get lastChild(): MockNode | null {
    return this.childNodes[this.childNodes.length - 1] || null;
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
    if (!this.listeners[type]) return;
    this.listeners[type] = this.listeners[type].filter(
      (l) => l.fn !== fn || l.capture !== Boolean(capture)
    );
  }

  dispatchEvent(ev: any): boolean {
    ev.target = ev.target || this;
    ev.preventDefault = ev.preventDefault || (() => { ev.defaultPrevented = true; });
    ev.stopPropagation = ev.stopPropagation || (() => { ev.propagationStopped = true; });

    const pathNodes: MockNode[] = [];
    let cur: MockNode | null = this;
    while (cur) {
      pathNodes.unshift(cur);
      cur = cur.parentNode;
    }

    for (const node of pathNodes) {
      if (ev.propagationStopped) break;
      ev.currentTarget = node;
      const caps = (node.listeners[ev.type] || []).filter((l) => l.capture);
      for (const l of caps) {
        if (ev.propagationStopped) break;
        l.fn(ev);
      }
    }

    if (!ev.propagationStopped) {
      const bubbleList = ev.bubbles ? [...pathNodes].reverse() : [this];
      for (const node of bubbleList) {
        if (ev.propagationStopped) break;
        ev.currentTarget = node;
        const bubs = (node.listeners[ev.type] || []).filter((l) => !l.capture);
        for (const l of bubs) {
          if (ev.propagationStopped) break;
          l.fn(ev);
        }
      }
    }
    return !ev.defaultPrevented;
  }
}

class MockTextNode extends MockNode {
  data: string;
  constructor(text: string, doc: MockDocument) {
    super(3, doc);
    this.data = text;
  }
  get textContent(): string {
    return this.data;
  }
  set textContent(v: string) {
    this.data = String(v ?? '');
  }
  get nodeValue(): string {
    return this.data;
  }
  set nodeValue(v: string) {
    this.data = String(v ?? '');
  }
}

class MockElement extends MockNode {
  tagName: string;
  attributes: Record<string, string> = {};
  style: Record<string, string> = {};
  private _disabled = false;
  private _inert = false;
  private _hidden = false;

  constructor(tagName: string, doc: MockDocument) {
    super(1, doc);
    this.tagName = tagName.toUpperCase();
  }

  get id(): string {
    return this.attributes.id || '';
  }
  set id(v: string) {
    this.attributes.id = v;
  }

  get disabled(): boolean {
    return this._disabled || this.hasAttribute('disabled');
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

  get hidden(): boolean {
    return this._hidden || this.hasAttribute('hidden');
  }
  set hidden(v: boolean) {
    this._hidden = Boolean(v);
    if (this._hidden) this.attributes.hidden = '';
    else delete this.attributes.hidden;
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

  get className(): string {
    return this.attributes.class || '';
  }
  set className(v: string) {
    this.attributes.class = v;
  }

  get textContent(): string {
    return this.childNodes.map((c: any) => c.textContent ?? '').join('');
  }
  set textContent(v: string) {
    this.childNodes = v ? [new MockTextNode(v, this.ownerDocument)] : [];
  }

  hasAttribute(name: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.attributes, name);
  }

  setAttribute(name: string, val: unknown) {
    const strVal = String(val);
    this.attributes[name] = strVal;
    if (name === 'disabled') this._disabled = true;
    if (name === 'inert') this._inert = true;
    if (name === 'hidden') this._hidden = true;
  }

  getAttribute(name: string): string | null {
    return Object.prototype.hasOwnProperty.call(this.attributes, name)
      ? this.attributes[name]
      : null;
  }

  removeAttribute(name: string) {
    delete this.attributes[name];
    if (name === 'disabled') this._disabled = false;
    if (name === 'inert') this._inert = false;
    if (name === 'hidden') this._hidden = false;
  }

  focus() {
    if (!this.isConnected || this.disabled || this.inert || this.hidden) return;
    if (this.ownerDocument.activeElement === this) return;
    this.ownerDocument.activeElement = this;
    this.dispatchEvent({ type: 'focusin', bubbles: true, cancelable: false, target: this });
  }

  blur() {
    if (this.ownerDocument.activeElement === this) {
      this.ownerDocument.activeElement = this.ownerDocument.body;
    }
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
    const results: MockElement[] = [];
    const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
    const walk = (node: MockNode) => {
      for (const child of node.children) {
        if (parts.some((p) => matchesSimpleSelector(child, p))) {
          results.push(child);
        }
        walk(child);
      }
    };
    walk(this);
    return results;
  }

  override dispatchEvent(ev: any): boolean {
    // Native browser buttons ignore user click activations while disabled
    if (ev.type === 'click' && this.disabled) {
      return true;
    }
    return super.dispatchEvent(ev);
  }
}

function matchesSimpleSelector(el: MockElement, sel: string): boolean {
  const s = sel.trim();
  if (!s) return false;
  if (s === '[role="dialog"][aria-modal="true"]') {
    return el.getAttribute('role') === 'dialog' && el.getAttribute('aria-modal') === 'true';
  }
  const hasNotDisabled = s.includes(':not([disabled])');
  const hasNotInert = s.includes(':not([inert])');
  const hasNotHidden = s.includes(':not([hidden])');
  const hasNotAriaHidden = s.includes(':not([aria-hidden="true"])');
  const hasNotNegTab = s.includes(':not([tabindex="-1"])');
  if (hasNotDisabled && el.disabled) return false;
  if (hasNotInert && (el.inert || el.hasAttribute('inert'))) return false;
  if (hasNotHidden && (el.hidden || el.hasAttribute('hidden'))) return false;
  if (hasNotAriaHidden && el.getAttribute('aria-hidden') === 'true') return false;
  if (hasNotNegTab && el.getAttribute('tabindex') === '-1') return false;

  const base = s.split(':')[0].trim();
  if (base === 'a[href]') return el.tagName === 'A' && el.hasAttribute('href');
  if (base === 'button') return el.tagName === 'BUTTON';
  if (base === 'input') return el.tagName === 'INPUT';
  if (base === 'select') return el.tagName === 'SELECT';
  if (base === 'textarea') return el.tagName === 'TEXTAREA';
  if (base === '[tabindex]') return el.hasAttribute('tabindex');
  if (base === '[role="dialog"]') return el.getAttribute('role') === 'dialog';
  if (base === '[aria-modal="true"]') return el.getAttribute('aria-modal') === 'true';
  return false;
}

class MockDocument extends MockNode {
  documentElement: MockElement;
  body: MockElement;
  head: MockElement;
  activeElement: MockElement;
  defaultView: any = null;

  constructor() {
    super(9, null as any);
    this.ownerDocument = this;
    this.documentElement = new MockElement('html', this);
    this.head = new MockElement('head', this);
    this.body = new MockElement('body', this);
    this.appendChild(this.documentElement);
    this.documentElement.appendChild(this.head);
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
  getElementById(id: string): MockElement | null {
    return findElements(this.body, (el) => el.id === id)[0] || null;
  }
  querySelectorAll(selector: string): MockElement[] {
    return this.body.querySelectorAll(selector);
  }
}

function findElements(root: MockNode, pred: (el: MockElement) => boolean): MockElement[] {
  const out: MockElement[] = [];
  for (const child of root.children) {
    if (pred(child)) out.push(child);
    out.push(...findElements(child, pred));
  }
  return out;
}

interface FakeTimerEntry {
  id: number;
  fn: () => void;
  delay: number;
  active: boolean;
}

async function mountDom(
  renderApp: () => React.ReactElement,
  options: { strictMode?: boolean; fakeTimers?: boolean } = {}
) {
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevActEnv = (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
  const prevSetTimeout = globalThis.setTimeout;
  const prevClearTimeout = globalThis.clearTimeout;

  let nextTimerId = 1;
  const timers = new Map<number, FakeTimerEntry>();
  let clearedCount = 0;

  if (options.fakeTimers) {
    (globalThis as any).setTimeout = (fn: () => void, delay = 0) => {
      const id = nextTimerId++;
      timers.set(id, { id, fn, delay, active: true });
      return id as unknown as ReturnType<typeof setTimeout>;
    };
    (globalThis as any).clearTimeout = (rawId: unknown) => {
      const id = Number(rawId);
      const entry = timers.get(id);
      if (entry && entry.active) {
        entry.active = false;
        clearedCount += 1;
      }
      timers.delete(id);
    };
  }

  const doc = new MockDocument();
  const rootEl = doc.createElement('div');
  doc.body.appendChild(rootEl);

  const win: any = {
    document: doc,
    HTMLIFrameElement: class {},
    scrollTo: () => {},
    getComputedStyle(this: any, el: MockElement) {
      if (this !== win) {
        throw new TypeError("Failed to execute 'getComputedStyle' on 'Window': Illegal invocation");
      }
      return {
        display: el.style?.display ?? 'block',
        visibility: el.style?.visibility ?? 'visible',
      };
    },
    getSelection: () => ({
      anchorNode: null,
      anchorOffset: 0,
      focusNode: null,
      focusOffset: 0,
      rangeCount: 0,
      removeAllRanges: () => {},
    }),
    location: { href: 'https://merch.sanelowmusiclabel.co.za/' },
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  doc.defaultView = win;

  (globalThis as any).window = win;
  (globalThis as any).document = doc;
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

  const { createRoot } = await import('react-dom/client');
  const root = createRoot(rootEl as unknown as Element);
  const wrap = (node: React.ReactElement) =>
    options.strictMode ? React.createElement(React.StrictMode, null, node) : node;

  await React.act(async () => {
    root.render(wrap(renderApp()));
  });

  const getById = (id: string) => findElements(doc.body, (el) => el.id === id)[0] || null;
  const getButtonsByText = (text: string) =>
    findElements(doc.body, (el) => el.tagName === 'BUTTON' && el.textContent.includes(text));
  const getByRole = (role: string) =>
    findElements(doc.body, (el) => el.getAttribute('role') === role);

  const click = async (el: MockElement) => {
    el.focus();
    await React.act(async () => {
      el.dispatchEvent({ type: 'click', bubbles: true, cancelable: true });
    });
  };

  const pressKey = async (key: string, target?: MockElement) => {
    const dispatchTarget = target || doc.activeElement || doc.body;
    await React.act(async () => {
      dispatchTarget.dispatchEvent({
        type: 'keydown',
        key,
        bubbles: true,
        cancelable: true,
      });
    });
  };

  const runConfirmationTimers = async () => {
    const pending = Array.from(timers.values()).filter((t) => t.active && t.delay >= 1500);
    await React.act(async () => {
      for (const entry of pending) {
        if (!entry.active) continue;
        entry.active = false;
        timers.delete(entry.id);
        entry.fn();
      }
    });
  };

  const getActiveConfirmationTimerCount = () =>
    Array.from(timers.values()).filter((t) => t.active && t.delay >= 1500).length;

  let unmounted = false;
  const unmount = async () => {
    if (unmounted) return;
    unmounted = true;
    await React.act(async () => {
      root.unmount();
    });
  };

  const cleanup = async () => {
    await unmount();
    if (options.fakeTimers) {
      globalThis.setTimeout = prevSetTimeout;
      globalThis.clearTimeout = prevClearTimeout;
    }
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = prevActEnv;
  };

  return {
    doc,
    rootEl,
    getById,
    getButtonsByText,
    getByRole,
    click,
    pressKey,
    runConfirmationTimers,
    getActiveConfirmationTimerCount,
    getClearedTimerCount: () => clearedCount,
    unmount,
    cleanup,
    rerender: async () => {
      await React.act(async () => {
        root.render(wrap(renderApp()));
      });
    },
  };
}

describe('Add-to-Bag Confirmed Async Feedback Contract & Regression Suite', () => {
  it('1. isConfirmedAddToCartResult and StoreCartCheckoutCoordinator contract distinguish confirmed, failed, rejected, and unconfirmed outcomes', async () => {
    assert.equal(isConfirmedAddToCartResult(undefined), false);
    assert.equal(isConfirmedAddToCartResult(null), false);
    assert.equal(isConfirmedAddToCartResult(false), false);
    assert.equal(isConfirmedAddToCartResult({}), false);
    assert.equal(isConfirmedAddToCartResult({ success: false }), false);
    assert.equal(isConfirmedAddToCartResult({ ok: false }), false);
    assert.equal(isConfirmedAddToCartResult({ id: '', lines: [] }), false);
    assert.equal(isConfirmedAddToCartResult({ id: 'gid://shopify/Cart/1' }), false);

    assert.equal(isConfirmedAddToCartResult(true), true);
    assert.equal(isConfirmedAddToCartResult({ success: true }), true);
    assert.equal(isConfirmedAddToCartResult({ ok: true }), true);
    assert.equal(isConfirmedAddToCartResult(makeCart()), true);

    // Coordinator -> handleAddToCart contract equivalence
    const initialCart = makeCart();
    const updatedCart = makeCart({ totalQuantity: 2 });

    const toOutcome = (cart: ShopifyCart | null): AddToCartResult =>
      cart && typeof cart.id === 'string' && cart.id.trim().length > 0 && Array.isArray(cart.lines)
        ? { success: true, cart }
        : { success: false };

    // A: Success returns confirmed cart -> { success: true }, coordinator tracks isAddPending exclusively for addToCart without blocking unrelated ops
    {
      const deferredAdd = createDeferred<{ cart: ShopifyCart | null; userErrors?: Array<{ message?: string }> }>();
      let updateLineCalls = 0;
      const notifications: string[] = [];

      const coord = createStoreCartCheckoutCoordinator({
        fetchCart: async () => updatedCart,
        getOrCreateCart: async () => initialCart,
        addLines: async () => deferredAdd.promise,
        updateLine: async () => {
          updateLineCalls += 1;
          return { cart: updatedCart };
        },
        removeLine: async () => ({ cart: updatedCart }),
        applyDiscount: async () => ({ cart: updatedCart }),
        onNotify: (msg) => notifications.push(msg),
        initialCart,
      });

      assert.equal(coord.getState().isAddPending, false);
      assert.equal(coord.isAddPending(), false);

      const addPromise = coord.addToCart({
        productTitle: 'Hoodie',
        variantId: 'var-1',
        variantTitle: 'M',
        quantity: 1,
      });
      assert.equal(coord.getState().isAddPending, true);
      assert.equal(coord.isAddPending(), true);

      // Unrelated cart operations are NOT globally blocked while addToCart is pending
      const qtyResult = await coord.updateQuantity('gid://shopify/CartLine/line-1', 2);
      assert.equal(updateLineCalls, 1);
      assert.ok(qtyResult);
      assert.equal(coord.getState().isAddPending, true);

      deferredAdd.resolve({ cart: updatedCart, userErrors: [] });
      const cart = await addPromise;
      assert.equal(coord.getState().isAddPending, false);
      assert.equal(coord.isAddPending(), false);
      assert.equal(isConfirmedAddToCartResult(toOutcome(cart)), true);
      assert.ok(notifications.some((m) => m.includes('Added 1x "Hoodie"')));
    }

    // B: userErrors -> null -> { success: false }, raw userErrors never leak through coordinator global toast
    {
      const notifications: string[] = [];
      const coord = createStoreCartCheckoutCoordinator({
        fetchCart: async () => initialCart,
        getOrCreateCart: async () => initialCart,
        addLines: async () => ({
          cart: initialCart,
          userErrors: [
            {
              message:
                'Merchandise gid://shopify/ProductVariant/secret-999 unavailable at https://sx71id-uy.myshopify.com/token=shpat_secret',
            },
          ],
        }),
        updateLine: async () => ({ cart: initialCart }),
        removeLine: async () => ({ cart: initialCart }),
        applyDiscount: async () => ({ cart: initialCart }),
        onNotify: (msg) => notifications.push(msg),
        initialCart,
      });
      const cart = await coord.addToCart({
        productTitle: 'Hoodie',
        variantId: 'var-1',
        variantTitle: 'M',
        quantity: 1,
      });
      assert.equal(cart, null);
      assert.equal(coord.getState().isAddPending, false);
      assert.equal(isConfirmedAddToCartResult(toOutcome(cart)), false);
      assert.deepEqual(notifications, [ADD_TO_BAG_ERROR_MESSAGE]);
      assert.equal(notifications.join(' ').includes('gid://'), false);
      assert.equal(notifications.join(' ').includes('shpat_'), false);
      assert.equal(notifications.join(' ').includes('https://'), false);
    }

    // C: Rejected addLines -> caught to null -> { success: false } & releases isAddPending
    {
      const notifications: string[] = [];
      const coord = createStoreCartCheckoutCoordinator({
        fetchCart: async () => initialCart,
        getOrCreateCart: async () => initialCart,
        addLines: async () => {
          throw new Error('500 gid://shopify/ProductVariant/secret');
        },
        updateLine: async () => ({ cart: initialCart }),
        removeLine: async () => ({ cart: initialCart }),
        applyDiscount: async () => ({ cart: initialCart }),
        onNotify: (msg) => notifications.push(msg),
        initialCart,
      });
      const cart = await coord.addToCart({
        productTitle: 'Hoodie',
        variantId: 'var-1',
        variantTitle: 'M',
        quantity: 1,
      });
      assert.equal(cart, null);
      assert.equal(coord.getState().isAddPending, false);
      assert.equal(isConfirmedAddToCartResult(toOutcome(cart)), false);
      assert.deepEqual(notifications, [ADD_TO_BAG_ERROR_MESSAGE]);
      assert.equal(notifications.join(' ').includes('gid://'), false);
    }

    // D: Uninitialized cart where getOrCreateCart returns null -> null -> { success: false }
    {
      const notifications: string[] = [];
      const coord = createStoreCartCheckoutCoordinator({
        fetchCart: async () => null,
        getOrCreateCart: async () => null,
        addLines: async () => ({ cart: null }),
        updateLine: async () => ({ cart: null }),
        removeLine: async () => ({ cart: null }),
        applyDiscount: async () => ({ cart: null }),
        onNotify: (msg) => notifications.push(msg),
        initialCart: null,
      });
      const cart = await coord.addToCart({
        productTitle: 'Hoodie',
        variantId: 'var-1',
        variantTitle: 'M',
        quantity: 1,
      });
      assert.equal(cart, null);
      assert.equal(coord.getState().isAddPending, false);
      assert.equal(isConfirmedAddToCartResult(toOutcome(cart)), false);
      assert.deepEqual(notifications, [ADD_TO_BAG_ERROR_MESSAGE]);
    }

    // E: Non-add mutations (loadCart, updateQuantity, removeItem, applyDiscount, revalidateForCheckout) do NOT set isAddPending
    {
      const deferredUpdate = createDeferred<{ cart: ShopifyCart | null }>();
      const coord = createStoreCartCheckoutCoordinator({
        fetchCart: async () => initialCart,
        getOrCreateCart: async () => initialCart,
        addLines: async () => ({ cart: initialCart }),
        updateLine: async () => deferredUpdate.promise,
        removeLine: async () => ({ cart: initialCart }),
        applyDiscount: async () => ({ cart: initialCart }),
        initialCart,
      });
      const pendingUpdate = coord.updateQuantity('gid://shopify/CartLine/line-1', 3);
      assert.equal(coord.getState().isLoading, true);
      assert.equal(coord.getState().isAddPending, false);
      assert.equal(coord.isAddPending(), false);
      deferredUpdate.resolve({ cart: updatedCart });
      await pendingUpdate;
      assert.equal(coord.getState().isAddPending, false);
    }

    // Verify App.tsx returns explicit outcome from handleAddToCart without void masking and wires isAddToCartPending
    const appSource = fs.readFileSync(path.resolve('src/App.tsx'), 'utf-8');
    assert.ok(appSource.includes('Promise<AddToCartResult>'));
    assert.ok(appSource.includes('return { success: true, cart }'));
    assert.ok(appSource.includes('return { success: false }'));
    assert.ok(appSource.includes('isAddToCartPending={cartState.isAddPending}'));
  });

  it('2. ProductModal & ProductPage show "Adding…" while pending, block rapid/keyboard duplicate activation, and show "Added to Bag" only on confirmed resolution', async () => {
    const product = makeProduct();

    for (const surface of ['modal', 'page'] as const) {
      const deferred = createDeferred<AddToCartResult>();
      let calls = 0;

      const dom = await mountDom(
        () =>
          surface === 'modal'
            ? React.createElement(ProductModal, {
                product,
                currency: 'USD',
                isWishlisted: false,
                onToggleWishlist: () => {},
                onAddToCart: () => {
                  calls += 1;
                  return deferred.promise;
                },
                onClose: () => {},
              })
            : React.createElement(ProductPage, {
                product,
                currency: 'USD',
                isWishlisted: false,
                onToggleWishlist: () => {},
                onAddToCart: () => {
                  calls += 1;
                  return deferred.promise;
                },
                onBackToCatalogue: () => {},
              }),
        { fakeTimers: true, strictMode: true }
      );

      try {
        const btnId =
          surface === 'modal' ? 'modal-add-to-cart-btn' : 'product-page-add-to-cart-btn';
        const btn = dom.getById(btnId)!;
        assert.ok(btn);

        // Rapid synchronous multiple clicks + keyboard-style Enter/Space click attempts in one act
        await React.act(async () => {
          btn.dispatchEvent({ type: 'click', bubbles: true, cancelable: true });
          btn.dispatchEvent({ type: 'click', bubbles: true, cancelable: true });
          btn.dispatchEvent({ type: 'keydown', key: 'Enter', bubbles: true, cancelable: true });
        });

        assert.equal(calls, 1, `${surface}: rapid synchronous activation must trigger only 1 request`);
        assert.equal(btn.disabled, true, `${surface}: button must be disabled while pending`);
        assert.equal(btn.getAttribute('aria-busy'), 'true');
        assert.ok(btn.textContent.includes('Adding…'), `${surface}: must show "Adding…" while pending`);
        assert.equal(btn.textContent.includes('Added to Bag'), false, `${surface}: must NOT prematurely show Added to Bag`);

        // Clicking again while disabled / pending must NOT re-invoke onAddToCart
        await dom.click(btn);
        assert.equal(calls, 1, `${surface}: subsequent click while disabled must be ignored`);

        // Resolve with confirmed cart outcome
        await React.act(async () => {
          deferred.resolve({ success: true, cart: makeCart() });
          await deferred.promise;
        });

        assert.equal(btn.disabled, false);
        assert.equal(btn.getAttribute('aria-busy'), null);
        assert.ok(btn.textContent.includes('Added to Bag'), `${surface}: must show Added to Bag after confirmed resolution`);
        assert.equal(dom.getByRole('alert').length, 0);
        assert.equal(dom.getActiveConfirmationTimerCount(), 1);

        // Confirmation timer resets back to normal Add to Bag label
        await dom.runConfirmationTimers();
        assert.equal(btn.textContent.includes('Added to Bag'), false);
        assert.ok(btn.textContent.includes('Add to Bag'));
      } finally {
        await dom.cleanup();
      }
    }
  });

  it('3. Explicit failure, rejection, and unconfirmed results clear pending state, show sanitized accessible inline error, never show success, and allow deliberate retry', async () => {
    const product = makeProduct();

    const failureModes: Array<{
      label: string;
      invoke: () => AddToCartResult | Promise<AddToCartResult>;
    }> = [
      { label: 'explicit { success: false }', invoke: async () => ({ success: false }) },
      { label: 'explicit null', invoke: async () => null },
      { label: 'explicit false', invoke: async () => false },
      { label: 'unconfirmed undefined (void)', invoke: async () => undefined },
      { label: 'unconfirmed empty object', invoke: async () => ({} as AddToCartResult) },
      {
        label: 'rejected raw error with secrets/URLs/IDs',
        invoke: async () => {
          throw new Error(
            '{"errors":[{"id":"gid://shopify/ProductVariant/999"}]} token=shpat_secret_abc https://sx71id-uy.myshopify.com/cart/c/secret-url'
          );
        },
      },
    ];

    for (const surface of ['modal', 'page'] as const) {
      for (const mode of failureModes) {
        let shouldSucceed = false;
        let calls = 0;

        const dom = await mountDom(
          () =>
            surface === 'modal'
              ? React.createElement(ProductModal, {
                  product,
                  currency: 'USD',
                  isWishlisted: false,
                  onToggleWishlist: () => {},
                  onAddToCart: () => {
                    calls += 1;
                    if (!shouldSucceed) return mode.invoke();
                    return Promise.resolve({ success: true, cart: makeCart() });
                  },
                  onClose: () => {},
                })
              : React.createElement(ProductPage, {
                  product,
                  currency: 'USD',
                  isWishlisted: false,
                  onToggleWishlist: () => {},
                  onAddToCart: () => {
                    calls += 1;
                    if (!shouldSucceed) return mode.invoke();
                    return Promise.resolve({ success: true, cart: makeCart() });
                  },
                  onBackToCatalogue: () => {},
                }),
          { fakeTimers: true }
        );

        try {
          const btnId =
            surface === 'modal' ? 'modal-add-to-cart-btn' : 'product-page-add-to-cart-btn';
          const btn = dom.getById(btnId)!;

          await dom.click(btn);
          assert.equal(calls, 1, `${surface} (${mode.label}): must not auto-retry failed request`);
          assert.equal(btn.disabled, false, `${surface} (${mode.label}): pending must clear on failure`);
          assert.equal(btn.textContent.includes('Added to Bag'), false);
          assert.equal(btn.textContent.includes('Adding…'), false);
          assert.equal(dom.getActiveConfirmationTimerCount(), 0);

          const alerts = dom.getByRole('alert');
          assert.equal(alerts.length, 1, `${surface} (${mode.label}): inline accessible error must render`);
          const alertEl = alerts[0];
          assert.equal(alertEl.textContent, ADD_TO_BAG_ERROR_MESSAGE);
          assert.equal(alertEl.getAttribute('aria-live'), 'assertive');
          assert.equal(btn.getAttribute('aria-describedby'), alertEl.id);

          // Confirm zero leakage of raw payloads, identifiers, credentials, or URLs
          assert.equal(alertEl.textContent.includes('gid://'), false);
          assert.equal(alertEl.textContent.includes('shpat_'), false);
          assert.equal(alertEl.textContent.includes('https://'), false);
          assert.equal(alertEl.textContent.includes('{'), false);

          // Deliberate retry succeeds cleanly and clears inline error
          shouldSucceed = true;
          await dom.click(btn);
          assert.equal(calls, 2);
          assert.ok(btn.textContent.includes('Added to Bag'));
          assert.equal(dom.getByRole('alert').length, 0);
        } finally {
          await dom.cleanup();
        }
      }
    }
  });

  it('4. Changing variant or quantity (and switching back) while pending preserves the in-flight lock without confirming stale feedback on resolution', async () => {
    const product = makeProduct();

    for (const surface of ['modal', 'page'] as const) {
      // Subcase A: Change variant M -> XL/Crimson while pending, attempt add, switch back to M, attempt add, then resolve
      {
        const deferredM = createDeferred<AddToCartResult>();
        const captured: Array<{ variantId: string; quantity: number }> = [];

        const dom = await mountDom(
          () =>
            surface === 'modal'
              ? React.createElement(ProductModal, {
                  product,
                  currency: 'USD',
                  isWishlisted: false,
                  onToggleWishlist: () => {},
                  onAddToCart: (_p, variant, qty) => {
                    captured.push({ variantId: variant.id, quantity: qty });
                    return deferredM.promise;
                  },
                  onClose: () => {},
                })
              : React.createElement(ProductPage, {
                  product,
                  currency: 'USD',
                  isWishlisted: false,
                  onToggleWishlist: () => {},
                  onAddToCart: (_p, variant, qty) => {
                    captured.push({ variantId: variant.id, quantity: qty });
                    return deferredM.promise;
                  },
                  onBackToCatalogue: () => {},
                }),
          { fakeTimers: true }
        );

        try {
          const btnId =
            surface === 'modal' ? 'modal-add-to-cart-btn' : 'product-page-add-to-cart-btn';
          const btn = dom.getById(btnId)!;

          await dom.click(btn);
          assert.equal(captured.length, 1);
          assert.deepEqual(captured[0], {
            variantId: 'gid://shopify/ProductVariant/var-m-black',
            quantity: 1,
          });
          assert.equal(btn.disabled, true);
          assert.equal(btn.getAttribute('aria-busy'), 'true');
          assert.ok(btn.textContent.includes('Adding…'));

          // Switch selection to XL / Crimson while request 1 is still unresolved
          await dom.click(dom.getButtonsByText('XL')[0]);
          const crimsonBtn = findElements(
            dom.doc.body,
            (el) => el.getAttribute('aria-label') === 'Select colour Crimson'
          )[0];
          await dom.click(crimsonBtn);

          // Pending lock must remain active; changing selection must NOT re-enable Add
          assert.equal(btn.disabled, true, `${surface}: switching variant must not clear in-flight guard`);
          assert.equal(btn.getAttribute('aria-busy'), 'true');
          assert.ok(btn.textContent.includes('Adding…'));
          assert.equal(btn.textContent.includes('Added to Bag'), false);

          // Attempt duplicate activation on XL / Crimson -> blocked
          await dom.click(btn);
          await dom.pressKey('Enter', btn);
          assert.equal(captured.length, 1);

          // Switch BACK to M / Obsidian Black while request 1 is STILL unresolved
          await dom.click(dom.getButtonsByText('M')[0]);
          const obsidianBtn = findElements(
            dom.doc.body,
            (el) => el.getAttribute('aria-label') === 'Select colour Obsidian Black'
          )[0];
          await dom.click(obsidianBtn);

          assert.equal(btn.disabled, true, `${surface}: switching back must preserve pending lock`);
          assert.ok(btn.textContent.includes('Adding…'));
          await dom.click(btn);
          assert.equal(captured.length, 1, `${surface}: switch-back click before resolution must still be blocked`);

          // Resolve earlier M/Obsidian Black request late with success -> releases lock, must NOT show Added to Bag
          await React.act(async () => {
            deferredM.resolve({ success: true, cart: makeCart() });
            await deferredM.promise;
          });

          assert.equal(btn.disabled, false);
          assert.equal(btn.getAttribute('aria-busy'), null);
          assert.equal(btn.textContent.includes('Added to Bag'), false);
          assert.ok(btn.textContent.includes('Add to Bag'));
          assert.equal(dom.getActiveConfirmationTimerCount(), 0);
        } finally {
          await dom.cleanup();
        }
      }

      // Subcase B: Stay on changed variant XL/Crimson until resolution -> lock releases showing XL price, no Added to Bag
      {
        const deferredM = createDeferred<AddToCartResult>();
        const dom = await mountDom(
          () =>
            surface === 'modal'
              ? React.createElement(ProductModal, {
                  product,
                  currency: 'USD',
                  isWishlisted: false,
                  onToggleWishlist: () => {},
                  onAddToCart: () => deferredM.promise,
                  onClose: () => {},
                })
              : React.createElement(ProductPage, {
                  product,
                  currency: 'USD',
                  isWishlisted: false,
                  onToggleWishlist: () => {},
                  onAddToCart: () => deferredM.promise,
                  onBackToCatalogue: () => {},
                }),
          { fakeTimers: true }
        );

        try {
          const btnId =
            surface === 'modal' ? 'modal-add-to-cart-btn' : 'product-page-add-to-cart-btn';
          const btn = dom.getById(btnId)!;
          await dom.click(btn);

          await dom.click(dom.getButtonsByText('XL')[0]);
          const crimsonBtn = findElements(
            dom.doc.body,
            (el) => el.getAttribute('aria-label') === 'Select colour Crimson'
          )[0];
          await dom.click(crimsonBtn);

          assert.equal(btn.disabled, true);
          assert.ok(btn.textContent.includes('Adding…'));

          await React.act(async () => {
            deferredM.resolve({ success: true, cart: makeCart() });
            await deferredM.promise;
          });

          assert.equal(btn.disabled, false);
          assert.equal(btn.textContent.includes('Added to Bag'), false);
          assert.ok(btn.textContent.includes('$95.00'));
          assert.equal(dom.getActiveConfirmationTimerCount(), 0);
        } finally {
          await dom.cleanup();
        }
      }

      // Subcase C: Change quantity 1 -> 2 -> 1 while pending -> only 1 submission, releases lock without confirming
      {
        const deferredQty1 = createDeferred<AddToCartResult>();
        let qtyCalls = 0;
        const dom = await mountDom(
          () =>
            surface === 'modal'
              ? React.createElement(ProductModal, {
                  product,
                  currency: 'USD',
                  isWishlisted: false,
                  onToggleWishlist: () => {},
                  onAddToCart: () => {
                    qtyCalls += 1;
                    return deferredQty1.promise;
                  },
                  onClose: () => {},
                })
              : React.createElement(ProductPage, {
                  product,
                  currency: 'USD',
                  isWishlisted: false,
                  onToggleWishlist: () => {},
                  onAddToCart: () => {
                    qtyCalls += 1;
                    return deferredQty1.promise;
                  },
                  onBackToCatalogue: () => {},
                }),
          { fakeTimers: true }
        );

        try {
          const btnId =
            surface === 'modal' ? 'modal-add-to-cart-btn' : 'product-page-add-to-cart-btn';
          const btn = dom.getById(btnId)!;
          await dom.click(btn);
          assert.equal(qtyCalls, 1);
          assert.equal(btn.disabled, true);
          assert.ok(btn.textContent.includes('Adding…'));

          const plusBtn = dom.getButtonsByText('+')[0];
          const minusBtn = dom.getButtonsByText('-')[0];
          await dom.click(plusBtn);
          assert.equal(btn.disabled, true, `${surface}: quantity change must not re-enable Add`);
          assert.ok(btn.textContent.includes('Adding…'));
          await dom.click(btn);
          assert.equal(qtyCalls, 1);

          // Switch back to Qty 1 while still pending
          await dom.click(minusBtn);
          assert.equal(btn.disabled, true);
          assert.ok(btn.textContent.includes('Adding…'));
          await dom.click(btn);
          assert.equal(qtyCalls, 1);

          await React.act(async () => {
            deferredQty1.resolve({ success: true, cart: makeCart() });
            await deferredQty1.promise;
          });

          assert.equal(btn.disabled, false);
          assert.equal(btn.textContent.includes('Added to Bag'), false);
          assert.ok(btn.textContent.includes('$85.00'));
          assert.equal(dom.getActiveConfirmationTimerCount(), 0);
        } finally {
          await dom.cleanup();
        }
      }
    }
  });

  it('5. Coordinator-backed pending ownership persists across modal close/reopen, product change, and surface transitions without confirming stale results or leaking timers', async () => {
    const prodA = makeProduct();
    const prodB = makeSecondProduct();

    // A: ProductModal closes (Escape) before completion and reopens on SAME product -> stays pending, blocks duplicate submit, releases without confirming
    {
      const deferred = createDeferred<AddToCartResult>();
      let calls = 0;

      function ModalHost() {
        const [selected, setSelected] = React.useState<Product | null>(null);
        return React.createElement(
          React.Fragment,
          null,
          React.createElement(
            'button',
            { id: 'open-prod-btn', type: 'button', onClick: () => setSelected(prodA) },
            'Open'
          ),
          React.createElement(ProductModal, {
            product: selected,
            currency: 'USD',
            isWishlisted: false,
            onToggleWishlist: () => {},
            onAddToCart: () => {
              calls += 1;
              return deferred.promise;
            },
            onClose: () => setSelected(null),
          })
        );
      }

      const dom = await mountDom(() => React.createElement(ModalHost), {
        strictMode: true,
        fakeTimers: true,
      });

      try {
        const opener = dom.getById('open-prod-btn')!;
        await dom.click(opener);
        await dom.click(dom.getById('modal-add-to-cart-btn')!);
        assert.equal(calls, 1);
        assert.ok(dom.getById('modal-add-to-cart-btn')!.textContent.includes('Adding…'));

        // Close modal via Escape while request is pending (preserves modal accessibility)
        await dom.pressKey('Escape');
        assert.equal(dom.getById('product-modal-container'), null);
        assert.ok(dom.doc.activeElement === opener);

        // Reopen with the SAME product before first request resolves -> must STILL show pending lock
        await dom.click(opener);
        const reopenedBtn = dom.getById('modal-add-to-cart-btn')!;
        assert.equal(reopenedBtn.disabled, true);
        assert.equal(reopenedBtn.getAttribute('aria-busy'), 'true');
        assert.ok(reopenedBtn.textContent.includes('Adding…'));

        // Attempting to add again on reopened modal is blocked
        await dom.click(reopenedBtn);
        assert.equal(calls, 1);

        // Earlier attempt resolves -> releases pending lock without confirming Added to Bag or starting a timer
        await React.act(async () => {
          deferred.resolve({ success: true, cart: makeCart() });
          await deferred.promise;
        });

        assert.equal(reopenedBtn.disabled, false);
        assert.equal(reopenedBtn.getAttribute('aria-busy'), null);
        assert.equal(reopenedBtn.textContent.includes('Added to Bag'), false);
        assert.ok(reopenedBtn.textContent.includes('Add to Bag'));
        assert.equal(dom.getActiveConfirmationTimerCount(), 0);
      } finally {
        await dom.cleanup();
      }
    }

    // B: Coordinator-backed tracking across ProductPage product switch, unmount->ProductModal, and unrelated cart ops
    {
      const initialCart = makeCart();
      const updatedCart = makeCart({ totalQuantity: 2 });
      const deferredAddLines = createDeferred<{ cart: ShopifyCart | null; userErrors?: Array<{ message?: string }> }>();
      const secondAddCart = makeCart({ totalQuantity: 3 });
      let addLinesCalls = 0;
      let updateLineCalls = 0;

      const coord = createStoreCartCheckoutCoordinator({
        fetchCart: async () => initialCart,
        getOrCreateCart: async () => initialCart,
        addLines: async () => {
          addLinesCalls += 1;
          if (addLinesCalls === 1) {
            return deferredAddLines.promise;
          }
          return { cart: secondAddCart, userErrors: [] };
        },
        updateLine: async () => {
          updateLineCalls += 1;
          return { cart: updatedCart };
        },
        removeLine: async () => ({ cart: initialCart }),
        applyDiscount: async () => ({ cart: initialCart }),
        initialCart,
      });

      let setCurrentProd!: (p: Product | null) => void;
      let setModalProd!: (p: Product | null) => void;

      function CoordinatorHost() {
        const [cartState, setCartState] = React.useState(() => coord.getState());
        const [pageProduct, setPageProduct] = React.useState<Product | null>(prodA);
        const [modalProduct, setModalProduct] = React.useState<Product | null>(null);
        setCurrentProd = setPageProduct;
        setModalProd = setModalProduct;

        React.useEffect(() => coord.subscribe(setCartState), []);

        const handleAdd = async (
          prod: Product,
          variant: ShopifyVariant,
          quantity: number
        ): Promise<AddToCartResult> => {
          const cart = await coord.addToCart({
            productTitle: prod.title,
            variantId: variant.id,
            variantTitle: variant.title,
            quantity,
          });
          return cart ? { success: true, cart } : { success: false };
        };

        return React.createElement(
          React.Fragment,
          null,
          pageProduct
            ? React.createElement(ProductPage, {
                product: pageProduct,
                currency: 'USD',
                isWishlisted: false,
                onToggleWishlist: () => {},
                onAddToCart: handleAdd,
                isAddToCartPending: cartState.isAddPending,
                onBackToCatalogue: () => {},
              })
            : null,
          React.createElement(ProductModal, {
            product: modalProduct,
            currency: 'USD',
            isWishlisted: false,
            onToggleWishlist: () => {},
            onAddToCart: handleAdd,
            isAddToCartPending: cartState.isAddPending,
            onClose: () => setModalProduct(null),
          })
        );
      }

      const dom = await mountDom(() => React.createElement(CoordinatorHost), {
        strictMode: true,
        fakeTimers: true,
      });

      try {
        const btnA = dom.getById('product-page-add-to-cart-btn')!;
        await dom.click(btnA);
        assert.equal(addLinesCalls, 1);
        assert.equal(coord.isAddPending(), true);
        assert.equal(btnA.disabled, true);
        assert.ok(btnA.textContent.includes('Adding…'));

        // Switch to prodB on ProductPage while addLines 1 is unresolved
        await React.act(async () => {
          setCurrentProd(prodB);
        });

        const btnB = dom.getById('product-page-add-to-cart-btn')!;
        assert.equal(btnB.disabled, true, 'Coordinator pending lock must keep Add disabled across product changes');
        assert.ok(btnB.textContent.includes('Adding…'));
        await dom.click(btnB);
        assert.equal(addLinesCalls, 1);

        // Unrelated coordinator mutation still runs while addToCart is pending
        await React.act(async () => {
          await coord.updateQuantity('gid://shopify/CartLine/line-1', 2);
        });
        assert.equal(updateLineCalls, 1);
        assert.equal(coord.isAddPending(), true);

        // Unmount ProductPage and mount ProductModal while addLines 1 is STILL unresolved
        await React.act(async () => {
          setCurrentProd(null);
          setModalProd(prodB);
        });

        const modalBtn = dom.getById('modal-add-to-cart-btn')!;
        assert.equal(modalBtn.disabled, true, 'Coordinator pending lock must protect newly mounted ProductModal');
        assert.ok(modalBtn.textContent.includes('Adding…'));
        await dom.click(modalBtn);
        assert.equal(addLinesCalls, 1);

        // Resolve original addLines -> lock releases cleanly without confirming Added to Bag on ProductModal
        await React.act(async () => {
          deferredAddLines.resolve({ cart: updatedCart, userErrors: [] });
          await deferredAddLines.promise;
        });

        assert.equal(coord.isAddPending(), false);
        assert.equal(modalBtn.disabled, false);
        assert.equal(modalBtn.textContent.includes('Added to Bag'), false);
        assert.ok(modalBtn.textContent.includes('Add to Bag'));
        assert.equal(dom.getActiveConfirmationTimerCount(), 0);

        // Now switch back to ProductPage with prodB and perform a fresh confirmed addition + unmount timer cleanup
        await React.act(async () => {
          setModalProd(null);
          setCurrentProd(prodB);
        });
        const freshBtnB = dom.getById('product-page-add-to-cart-btn')!;
        await dom.click(freshBtnB);
        assert.equal(addLinesCalls, 2);
        assert.ok(freshBtnB.textContent.includes('Added to Bag'));
        assert.equal(dom.getActiveConfirmationTimerCount(), 1);

        await dom.unmount();
        assert.equal(
          dom.getActiveConfirmationTimerCount(),
          0,
          'Unmounting ProductPage must clear active confirmation timer'
        );
        assert.ok(dom.getClearedTimerCount() >= 1);
      } finally {
        await dom.cleanup();
      }
    }

    // C: ProductPage unmounted while request is still pending ignores late resolution with zero timers
    {
      const deferred = createDeferred<AddToCartResult>();
      const dom = await mountDom(
        () =>
          React.createElement(ProductPage, {
            product: prodA,
            currency: 'USD',
            isWishlisted: false,
            onToggleWishlist: () => {},
            onAddToCart: () => deferred.promise,
            onBackToCatalogue: () => {},
          }),
        { fakeTimers: true }
      );

      try {
        await dom.click(dom.getById('product-page-add-to-cart-btn')!);
        await dom.unmount();

        await React.act(async () => {
          deferred.resolve({ success: true, cart: makeCart() });
          await deferred.promise;
        });

        assert.equal(dom.getActiveConfirmationTimerCount(), 0);
      } finally {
        await dom.cleanup();
      }
    }
  });

  it('6. ProductModal View bag button shows ONLY while Added to Bag confirmation is active, hides on timeout/selection/failure, triggers no second add, and leaves ProductPage unchanged', async () => {
    const product = makeProduct();

    // A: Confirmed-only visibility, timeout hide, selection-change resets, failed/unconfirmed/stale exclusion, and no second add on click
    {
      let nextOutcome: () => Promise<AddToCartResult> = async () => ({
        success: true,
        cart: makeCart(),
      });
      let addCalls = 0;
      let viewBagCalls = 0;

      const dom = await mountDom(
        () =>
          React.createElement(ProductModal, {
            product,
            currency: 'USD',
            isWishlisted: false,
            onToggleWishlist: () => {},
            onAddToCart: () => {
              addCalls += 1;
              return nextOutcome();
            },
            onViewBag: () => {
              viewBagCalls += 1;
            },
            onClose: () => {},
          }),
        { fakeTimers: true, strictMode: true }
      );

      try {
        const addBtn = dom.getById('modal-add-to-cart-btn')!;

        // 1. Not visible initially
        assert.equal(dom.getById('modal-view-bag-btn'), null);

        // 2. Not visible while pending
        const deferredPending = createDeferred<AddToCartResult>();
        nextOutcome = () => deferredPending.promise;
        await dom.click(addBtn);
        assert.equal(addCalls, 1);
        assert.ok(addBtn.textContent.includes('Adding…'));
        assert.equal(dom.getById('modal-view-bag-btn'), null);

        // 3. Visible on confirmed resolution; clicking View bag triggers NO second add
        await React.act(async () => {
          deferredPending.resolve({ success: true, cart: makeCart() });
          await deferredPending.promise;
        });
        assert.ok(addBtn.textContent.includes('Added to Bag'));
        const viewBagBtn = dom.getById('modal-view-bag-btn')!;
        assert.ok(viewBagBtn);
        assert.equal(viewBagBtn.textContent.trim(), 'View bag');

        await dom.click(viewBagBtn);
        assert.equal(viewBagCalls, 1);
        assert.equal(addCalls, 1, 'Clicking View bag must not trigger another addToCart');

        // 4. Hides automatically when confirmation timeout expires
        await dom.runConfirmationTimers();
        assert.equal(addBtn.textContent.includes('Added to Bag'), false);
        assert.equal(dom.getById('modal-view-bag-btn'), null);

        // 5. Re-confirm, then change variant/size -> View bag hides immediately
        nextOutcome = async () => ({ success: true, cart: makeCart() });
        await dom.click(addBtn);
        assert.ok(dom.getById('modal-view-bag-btn'));
        await dom.click(dom.getButtonsByText('XL')[0]);
        assert.equal(dom.getById('modal-view-bag-btn'), null);

        // 6. Re-confirm on XL, then change quantity -> View bag hides immediately
        await dom.click(addBtn);
        assert.ok(dom.getById('modal-view-bag-btn'));
        await dom.click(dom.getButtonsByText('+')[0]);
        assert.equal(dom.getById('modal-view-bag-btn'), null);

        // 7. Failed, rejected, and unconfirmed additions never show View bag
        for (const badOutcome of [
          async (): Promise<AddToCartResult> => ({ success: false }),
          async (): Promise<AddToCartResult> => null,
          async (): Promise<AddToCartResult> => undefined,
          async (): Promise<AddToCartResult> => {
            throw new Error('Add failed');
          },
        ]) {
          nextOutcome = badOutcome;
          await dom.click(addBtn);
          assert.equal(dom.getById('modal-view-bag-btn'), null);
        }

        // 8. Stale attempt: start deferred add, switch variant/qty before settlement, resolve -> View bag NOT shown
        const deferredStale = createDeferred<AddToCartResult>();
        nextOutcome = () => deferredStale.promise;
        await dom.click(addBtn);
        assert.equal(dom.getById('modal-view-bag-btn'), null);
        await dom.click(dom.getButtonsByText('M')[0]);
        await dom.click(
          findElements(dom.doc.body, (el) => el.getAttribute('aria-label') === 'Select colour Obsidian Black')[0]
        );
        await React.act(async () => {
          deferredStale.resolve({ success: true, cart: makeCart() });
          await deferredStale.promise;
        });
        assert.equal(dom.getById('modal-view-bag-btn'), null);
      } finally {
        await dom.cleanup();
      }
    }

    // B: Verify ProductPage is unchanged (no View bag button/prop) and App.tsx wires handleViewBagFromModal safely
    const productPageSource = fs.readFileSync(path.resolve('src/components/ProductPage.tsx'), 'utf-8');
    assert.equal(productPageSource.includes('View bag'), false);
    assert.equal(productPageSource.includes('onViewBag'), false);

    const appSource = fs.readFileSync(path.resolve('src/App.tsx'), 'utf-8');
    assert.ok(appSource.includes('onViewBag={handleViewBagFromModal}'));
    assert.ok(appSource.includes('fallbackFocusTarget={getCartFallbackFocusTarget}'));
  });

  it('7. ProductModal -> View bag -> CartDrawer transition preserves focus, header restoration, and background restriction ownership without bouncing or creating/replacing carts', async () => {
    const product = makeProduct();
    const existingCart = makeCart({ totalQuantity: 1 });
    const updatedCart = makeCart({ totalQuantity: 2 });

    // A: Full flow WishlistDrawer -> View & Add -> ProductModal -> Add to Bag -> View bag -> CartDrawer -> Escape / Close
    {
      let addLinesCalls = 0;
      let getOrCreateCalls = 0;
      let fetchCartCalls = 0;

      const coord = createStoreCartCheckoutCoordinator({
        fetchCart: async () => {
          fetchCartCalls += 1;
          return updatedCart;
        },
        getOrCreateCart: async () => {
          getOrCreateCalls += 1;
          return existingCart;
        },
        addLines: async () => {
          addLinesCalls += 1;
          return { cart: updatedCart, userErrors: [] };
        },
        updateLine: async () => ({ cart: updatedCart }),
        removeLine: async () => ({ cart: updatedCart }),
        applyDiscount: async () => ({ cart: updatedCart }),
        initialCart: existingCart,
      });

      function TransitionHost() {
        const [cartState, setCartState] = React.useState(() => coord.getState());
        const [isWishlistOpen, setIsWishlistOpen] = React.useState(false);
        const [selectedProduct, setSelectedProduct] = React.useState<Product | null>(null);
        const [modalSource, setModalSource] = React.useState<'wishlist-drawer' | null>(null);
        const [isCartOpen, setIsCartOpen] = React.useState(false);

        React.useEffect(() => coord.subscribe(setCartState), []);

        const getWishlistFallback = React.useCallback(
          () => [
            document.getElementById('wishlist-drawer-btn'),
            document.getElementById('mobile-menu-btn'),
          ],
          []
        );
        const getCartFallback = React.useCallback(
          () => [
            document.getElementById('cart-drawer-btn'),
            document.getElementById('mobile-menu-btn'),
          ],
          []
        );

        const handleAddToCart = async (
          prod: Product,
          variant: ShopifyVariant,
          qty: number
        ): Promise<AddToCartResult> => {
          const cart = await coord.addToCart({
            productTitle: prod.title,
            variantId: variant.id,
            variantTitle: variant.title,
            quantity: qty,
          });
          return cart ? { success: true, cart } : { success: false };
        };

        return React.createElement(
          'div',
          { id: 'app-shell' },
          React.createElement(
            'header',
            { id: 'site-header' },
            React.createElement(
              'button',
              { id: 'mobile-menu-btn', type: 'button' },
              'Menu'
            ),
            React.createElement(
              'button',
              {
                id: 'wishlist-drawer-btn',
                type: 'button',
                onClick: () => setIsWishlistOpen(true),
              },
              'Wishlist'
            ),
            React.createElement(
              'button',
              {
                id: 'cart-drawer-btn',
                type: 'button',
                onClick: () => {
                  setIsCartOpen(true);
                  void coord.loadCart();
                },
              },
              'Bag'
            )
          ),
          React.createElement('main', { id: 'site-main' }, 'Catalogue'),
          React.createElement(WishlistDrawer, {
            isOpen: isWishlistOpen,
            onClose: () => setIsWishlistOpen(false),
            wishlist: [product],
            currency: 'USD',
            onRemoveFromWishlist: () => {},
            onAddToCart: (prod) => {
              setModalSource('wishlist-drawer');
              setSelectedProduct(prod);
            },
            onQuickView: () => {},
            fallbackFocusTarget: getWishlistFallback,
          }),
          React.createElement(ProductModal, {
            product: selectedProduct,
            currency: 'USD',
            isWishlisted: true,
            onToggleWishlist: () => {},
            onAddToCart: handleAddToCart,
            isAddToCartPending: cartState.isAddPending,
            onViewBag: () => {
              setSelectedProduct(null);
              setModalSource(null);
              setIsCartOpen(true);
            },
            onClose: () => {
              setSelectedProduct(null);
              setModalSource(null);
            },
            fallbackFocusTarget:
              modalSource === 'wishlist-drawer' ? getWishlistFallback : undefined,
          }),
          React.createElement(CartDrawer, {
            isOpen: isCartOpen,
            onClose: () => setIsCartOpen(false),
            cart: cartState.cart,
            isLoading: cartState.isLoading,
            cartMutationEpoch: cartState.mutationEpoch,
            lastRefreshCommitToken: cartState.lastRefreshCommitToken,
            getIsMutationPending: () => coord.isMutationPending(),
            onUpdateQuantity: (id, q) => void coord.updateQuantity(id, q),
            onRemoveItem: (id) => void coord.removeItem(id),
            onApplyDiscount: (code) => coord.applyDiscount(code),
            onBrowseProducts: () => {},
            onRevalidateCart: (t) => coord.revalidateForCheckout(t),
            fallbackFocusTarget: getCartFallback,
          })
        );
      }

      const dom = await mountDom(() => React.createElement(TransitionHost), {
        strictMode: true,
        fakeTimers: true,
      });

      try {
        const headerEl = dom.getById('site-header')!;
        const mainEl = dom.getById('site-main')!;
        const wishlistTrigger = dom.getById('wishlist-drawer-btn')!;
        const cartTrigger = dom.getById('cart-drawer-btn')!;
        const initialLocationHref = (globalThis as any).window.location.href;
        dom.doc.body.style.overflow = '';

        // Track every focusin target across transitions to catch any transient bounce to header
        const focusHistory: string[] = [];
        dom.doc.addEventListener('focusin', (e: any) => {
          focusHistory.push(e.target?.id || e.target?.tagName || 'unknown');
        });

        // 1. Open WishlistDrawer -> View & Add -> ProductModal opens cleanly
        await dom.click(wishlistTrigger);
        await dom.click(dom.getButtonsByText('View & Add')[0]);
        assert.equal(dom.getById('wishlist-drawer-container'), null);
        assert.ok(dom.getById('product-modal-container'));
        assert.equal(dom.doc.activeElement, dom.getById('close-product-modal-btn'));

        // 2. Confirmed Add to Bag does NOT auto-open CartDrawer and shows View bag
        await dom.click(dom.getById('modal-add-to-cart-btn')!);
        assert.equal(addLinesCalls, 1);
        assert.equal(dom.getById('cart-drawer-container'), null, 'Add to Bag must not auto-open bag');
        const viewBagBtn = dom.getById('modal-view-bag-btn')!;
        assert.ok(viewBagBtn);

        // 3. Activate View bag -> ProductModal closes, CartDrawer opens with focus on close button and NO header bounce
        focusHistory.length = 0;
        await dom.click(viewBagBtn);

        assert.equal(dom.getById('product-modal-container'), null);
        assert.equal(dom.getById('modal-view-bag-btn'), null);
        assert.ok(dom.getById('cart-drawer-container'));
        assert.equal(dom.doc.activeElement, dom.getById('close-cart-drawer-btn'));
        assert.equal(
          focusHistory.includes('wishlist-drawer-btn'),
          false,
          'Focus must not bounce to wishlist header trigger during View bag transition'
        );
        assert.equal(
          focusHistory.includes('mobile-menu-btn'),
          false,
          'Focus must not bounce to mobile menu trigger during View bag transition'
        );
        assert.equal(
          focusHistory.includes('cart-drawer-btn'),
          false,
          'Focus must move directly to CartDrawer close button without bouncing through header'
        );

        // Cart identity preserved: no second add, no cart creation/replacement, no checkout navigation
        assert.equal(addLinesCalls, 1);
        assert.equal(getOrCreateCalls, 0);
        assert.equal(fetchCartCalls, 0);
        assert.equal(coord.getState().cart?.id, existingCart.id);
        assert.equal((globalThis as any).window.location.href, initialLocationHref);

        // Background restrictions stay cleanly active for CartDrawer
        assert.equal(headerEl.hasAttribute('inert'), true);
        assert.equal(headerEl.getAttribute('aria-hidden'), 'true');
        assert.equal(mainEl.hasAttribute('inert'), true);
        assert.equal(mainEl.getAttribute('aria-hidden'), 'true');
        assert.equal(dom.doc.body.style.overflow, 'hidden');

        // 4. Close CartDrawer via Escape -> restrictions fully clear (no leaked ProductModal owner) & focus restores to header bag trigger
        await dom.pressKey('Escape');
        assert.equal(dom.getById('cart-drawer-container'), null);
        assert.equal(headerEl.hasAttribute('inert'), false);
        assert.equal(headerEl.getAttribute('aria-hidden'), null);
        assert.equal(mainEl.hasAttribute('inert'), false);
        assert.equal(mainEl.getAttribute('aria-hidden'), null);
        assert.equal(dom.doc.body.style.overflow, '');
        assert.equal(dom.doc.activeElement, cartTrigger);
        assert.notEqual(dom.doc.activeElement, viewBagBtn);
      } finally {
        await dom.cleanup();
      }
    }

    // B: Underlying CustomerPortalModal stays open beneath ProductModal -> View bag -> CartDrawer -> close CartDrawer restores into active CustomerPortalModal
    {
      function PortalTransitionHost() {
        const [isPortalOpen, setIsPortalOpen] = React.useState(false);
        const [selectedProduct, setSelectedProduct] = React.useState<Product | null>(null);
        const [isCartOpen, setIsCartOpen] = React.useState(false);

        return React.createElement(
          'div',
          { id: 'portal-shell' },
          React.createElement(
            'header',
            { id: 'portal-header' },
            React.createElement('button', { id: 'cart-drawer-btn', type: 'button' }, 'Bag'),
            React.createElement(
              'button',
              {
                id: 'open-portal-btn',
                type: 'button',
                onClick: () => setIsPortalOpen(true),
              },
              'Portal'
            )
          ),
          React.createElement(CustomerPortalModal, {
            isOpen: isPortalOpen,
            onClose: () => setIsPortalOpen(false),
            savedProducts: [product],
            currency: 'USD',
            onAddToCart: (prod) => setSelectedProduct(prod),
            onRemoveFromWishlist: () => {},
            customerAccountUrl: '',
          }),
          React.createElement(ProductModal, {
            product: selectedProduct,
            currency: 'USD',
            isWishlisted: true,
            onToggleWishlist: () => {},
            onAddToCart: async () => ({ success: true, cart: updatedCart }),
            onViewBag: () => {
              setSelectedProduct(null);
              setIsCartOpen(true);
            },
            onClose: () => setSelectedProduct(null),
          }),
          React.createElement(CartDrawer, {
            isOpen: isCartOpen,
            onClose: () => setIsCartOpen(false),
            cart: updatedCart,
            isLoading: false,
            onUpdateQuantity: () => {},
            onRemoveItem: () => {},
            onApplyDiscount: async () => ({ success: false }),
            onBrowseProducts: () => {},
            fallbackFocusTarget: () => document.getElementById('cart-drawer-btn'),
          })
        );
      }

      const dom = await mountDom(() => React.createElement(PortalTransitionHost), {
        strictMode: true,
        fakeTimers: true,
      });

      try {
        const portalBtn = dom.getById('open-portal-btn')!;
        const headerEl = dom.getById('portal-header')!;

        await dom.click(portalBtn);
        await dom.click(dom.getButtonsByText('Saved Merch')[0]);
        await dom.click(dom.getButtonsByText('Add')[0]);
        assert.ok(dom.getById('product-modal-container'));

        await dom.click(dom.getById('modal-add-to-cart-btn')!);
        await dom.click(dom.getById('modal-view-bag-btn')!);

        assert.equal(dom.getById('product-modal-container'), null);
        assert.ok(dom.getById('cart-drawer-container'));
        assert.equal(dom.doc.activeElement, dom.getById('close-cart-drawer-btn'));
        assert.equal(headerEl.hasAttribute('inert'), true);

        // Close CartDrawer while CustomerPortalModal remains underneath -> restores focus into active CustomerPortalModal and clears CartDrawer's header restriction
        await dom.click(dom.getById('close-cart-drawer-btn')!);
        assert.equal(dom.getById('cart-drawer-container'), null);
        const portalDialog = dom.getByRole('dialog')[0];
        assert.ok(portalDialog && portalDialog.contains(dom.doc.activeElement));
        assert.equal(headerEl.hasAttribute('inert'), false);

        // Close remaining CustomerPortalModal
        const closePortalBtn = findElements(
          portalDialog,
          (el) => el.getAttribute('aria-label') === 'Close dialog'
        )[0];
        await dom.click(closePortalBtn);
        assert.equal(dom.getByRole('dialog').length, 0);
      } finally {
        await dom.cleanup();
      }
    }
  });

  it('8. ProductCard quick-add propagates AddToCartResult across Home & CollectionPage, guards rapid mouse/keyboard activation, and shares coordinator pending state', async () => {
    const prodA = makeProduct();
    const prodB = makeSecondProduct();
    const initialCart = makeCart();
    const updatedCart = makeCart({ totalQuantity: 2 });

    // A: Source wiring check for App and CollectionPage
    const appSource = fs.readFileSync(path.resolve('src/App.tsx'), 'utf-8');
    assert.ok(
      appSource.includes('<CollectionPage') && appSource.includes('isAddToCartPending={cartState.isAddPending}'),
      'App must pass isAddToCartPending={cartState.isAddPending} to CollectionPage and ProductCard'
    );
    const collectionPageSource = fs.readFileSync(path.resolve('src/components/CollectionPage.tsx'), 'utf-8');
    assert.ok(collectionPageSource.includes('isConfirmedAddToCartResult') === false);
    assert.ok(collectionPageSource.includes('isAddToCartPending={isAddToCartPending}'));

    // B: Mounted CollectionPage + Coordinator end-to-end quick-add flow
    {
      const deferredAdd = createDeferred<{ cart: ShopifyCart | null; userErrors?: Array<{ message?: string }> }>();
      const capturedAdds: Array<{ merchandiseId: string; quantity: number }> = [];
      let quickViewCalls = 0;
      let wrapperClicks = 0;

      const coord = createStoreCartCheckoutCoordinator({
        fetchCart: async () => initialCart,
        getOrCreateCart: async () => initialCart,
        addLines: async (_cartId, lines) => {
          capturedAdds.push(...lines);
          return deferredAdd.promise;
        },
        updateLine: async () => ({ cart: initialCart }),
        removeLine: async () => ({ cart: initialCart }),
        applyDiscount: async () => ({ cart: initialCart }),
        initialCart,
      });

      function CollectionHost() {
        const [cartState, setCartState] = React.useState(() => coord.getState());
        React.useEffect(() => coord.subscribe(setCartState), []);

        const handleAdd = async (prod: Product, variant: ShopifyVariant): Promise<AddToCartResult> => {
          const cart = await coord.addToCart({
            productTitle: prod.title,
            variantId: variant.id,
            variantTitle: variant.title,
            quantity: 1,
          });
          return cart ? { success: true, cart } : { success: false };
        };

        return React.createElement(
          'div',
          { onClick: () => { wrapperClicks += 1; } },
          React.createElement(CollectionPage, {
            collection: {
              id: 'gid://shopify/Collection/col-1',
              title: 'Core Capsule',
              handle: 'core-capsule',
              description: 'Official tour pieces.',
              products: [prodA, prodB],
            },
            currency: 'USD',
            isWishlisted: () => false,
            onToggleWishlist: () => {},
            onQuickView: () => {
              quickViewCalls += 1;
            },
            onAddToCart: handleAdd,
            isAddToCartPending: cartState.isAddPending,
            onBackToHome: () => {},
          })
        );
      }

      const dom = await mountDom(() => React.createElement(CollectionHost), {
        strictMode: true,
        fakeTimers: true,
      });

      try {
        const btnA = dom.getById(`product-card-add-btn-${prodA.id}`)!;
        const btnB = dom.getById(`product-card-add-btn-${prodB.id}`)!;
        assert.ok(btnA && btnB);

        // Rapid mouse + keyboard activation in one act triggers only 1 request and stops propagation
        await React.act(async () => {
          btnA.dispatchEvent({ type: 'click', bubbles: true, cancelable: true });
          btnA.dispatchEvent({ type: 'click', bubbles: true, cancelable: true });
          btnA.dispatchEvent({ type: 'keydown', key: 'Enter', bubbles: true, cancelable: true });
        });

        assert.equal(capturedAdds.length, 1);
        assert.deepEqual(capturedAdds[0], {
          merchandiseId: 'gid://shopify/ProductVariant/var-m-black',
          quantity: 1,
        });
        assert.equal(quickViewCalls, 0, 'Quick-add must not open ProductPage');
        assert.equal(wrapperClicks, 0, 'Quick-add must stop propagation');

        // Initiating Card A shows Adding… + aria-busy; Sibling Card B stays disabled with normal Add to Bag label
        assert.equal(btnA.disabled, true);
        assert.equal(btnA.getAttribute('aria-busy'), 'true');
        assert.ok(btnA.textContent.includes('Adding…'));
        assert.equal(btnA.textContent.includes('Added to Bag'), false);

        assert.equal(btnB.disabled, true, 'Other cards in grid must remain disabled during shared pending state');
        assert.equal(btnB.getAttribute('aria-busy'), null, 'Sibling cards must not set aria-busy');
        assert.equal(btnB.textContent.includes('Adding…'), false, 'Sibling cards must not display Adding…');
        assert.ok(btnB.textContent.includes('Add to Bag'), 'Sibling cards must keep Add to Bag label');
        await dom.click(btnB);
        assert.equal(capturedAdds.length, 1, 'Pending Card B must block add submission');

        // Confirmed resolution -> ONLY Card A shows Added to Bag; Card B unlocks cleanly with Add to Bag
        await React.act(async () => {
          deferredAdd.resolve({ cart: updatedCart, userErrors: [] });
          await deferredAdd.promise;
        });

        assert.equal(btnA.disabled, false);
        assert.equal(btnA.getAttribute('aria-busy'), null);
        assert.ok(btnA.textContent.includes('Added to Bag'));
        assert.equal(dom.getByRole('alert').length, 0);
        assert.equal(dom.getActiveConfirmationTimerCount(), 1);

        assert.equal(btnB.disabled, false);
        assert.equal(btnB.getAttribute('aria-busy'), null);
        assert.equal(btnB.textContent.includes('Added to Bag'), false);
        assert.ok(btnB.textContent.includes('Add to Bag'));

        await dom.runConfirmationTimers();
        assert.equal(btnA.textContent.includes('Added to Bag'), false);
        assert.ok(btnA.textContent.includes('Add to Bag'));
      } finally {
        await dom.cleanup();
      }
    }

    // C: Home-style multi-card grid (with available + unavailable siblings) shares lock cleanly on success & failure
    {
      const prodUnavailable = makeProduct({
        id: 'gid://shopify/Product/prod-soldout',
        handle: 'sold-out-piece',
        title: 'Sold Out Piece',
        availableForSale: false,
        variants: [
          {
            id: 'gid://shopify/ProductVariant/var-soldout',
            title: 'One Size / Black',
            availableForSale: false,
            sku: 'SNL-SO-1',
            price: { amount: '55.00', currencyCode: 'USD' },
            compareAtPrice: null,
            selectedOptions: [],
          },
        ],
      });

      const deferredHome1 = createDeferred<{ cart: ShopifyCart | null; userErrors?: Array<{ message?: string }> }>();
      const deferredHome2 = createDeferred<{ cart: ShopifyCart | null; userErrors?: Array<{ message?: string }> }>();
      let homeCalls = 0;

      const coord = createStoreCartCheckoutCoordinator({
        fetchCart: async () => initialCart,
        getOrCreateCart: async () => initialCart,
        addLines: async () => {
          homeCalls += 1;
          return homeCalls === 1 ? deferredHome1.promise : deferredHome2.promise;
        },
        updateLine: async () => ({ cart: initialCart }),
        removeLine: async () => ({ cart: initialCart }),
        applyDiscount: async () => ({ cart: initialCart }),
        initialCart,
      });

      function HomeGridHost() {
        const [cartState, setCartState] = React.useState(() => coord.getState());
        React.useEffect(() => coord.subscribe(setCartState), []);

        const handleAdd = async (prod: Product, variant: ShopifyVariant): Promise<AddToCartResult> => {
          const cart = await coord.addToCart({
            productTitle: prod.title,
            variantId: variant.id,
            variantTitle: variant.title,
            quantity: 1,
          });
          return cart ? { success: true, cart } : { success: false };
        };

        return React.createElement(
          'div',
          null,
          [prodA, prodB, prodUnavailable].map((prod) =>
            React.createElement(ProductCard, {
              key: prod.id,
              product: prod,
              currency: 'USD',
              isWishlisted: false,
              onToggleWishlist: () => {},
              onQuickView: () => {},
              onAddToCart: handleAdd,
              isAddToCartPending: cartState.isAddPending,
            })
          )
        );
      }

      const dom = await mountDom(() => React.createElement(HomeGridHost), {
        strictMode: true,
        fakeTimers: true,
      });

      try {
        const btnA = dom.getById(`product-card-add-btn-${prodA.id}`)!;
        const btnB = dom.getById(`product-card-add-btn-${prodB.id}`)!;
        const btnSoldOut = dom.getById(`product-card-add-btn-${prodUnavailable.id}`)!;

        // 1. Confirmed attempt on Card B
        await dom.click(btnB);
        assert.equal(homeCalls, 1);

        assert.equal(btnB.disabled, true);
        assert.equal(btnB.getAttribute('aria-busy'), 'true');
        assert.ok(btnB.textContent.includes('Adding…'));

        assert.equal(btnA.disabled, true);
        assert.equal(btnA.getAttribute('aria-busy'), null);
        assert.equal(btnA.textContent.includes('Adding…'), false);
        assert.ok(btnA.textContent.includes('Add to Bag'));

        assert.equal(btnSoldOut.disabled, true);
        assert.equal(btnSoldOut.getAttribute('aria-busy'), null);
        assert.equal(btnSoldOut.textContent.includes('Adding…'), false);
        assert.ok(btnSoldOut.textContent.includes('Unavailable'));

        // Attempting sibling while pending submits nothing
        await dom.click(btnA);
        assert.equal(homeCalls, 1);

        await React.act(async () => {
          deferredHome1.resolve({ cart: updatedCart, userErrors: [] });
          await deferredHome1.promise;
        });

        assert.ok(btnB.textContent.includes('Added to Bag'));
        assert.equal(btnB.disabled, false);
        assert.equal(btnA.disabled, false);
        assert.equal(btnA.textContent.includes('Added to Bag'), false);
        assert.ok(btnA.textContent.includes('Add to Bag'));
        assert.equal(btnSoldOut.disabled, true);
        assert.ok(btnSoldOut.textContent.includes('Unavailable'));

        // 2. Failed attempt on Card A -> ONLY Card A gets inline error; Card B unlocks cleanly
        await dom.click(btnA);
        assert.equal(homeCalls, 2);
        assert.equal(btnA.disabled, true);
        assert.equal(btnA.getAttribute('aria-busy'), 'true');
        assert.ok(btnA.textContent.includes('Adding…'));
        assert.equal(btnB.disabled, true);
        assert.equal(btnB.getAttribute('aria-busy'), null);
        assert.equal(btnB.textContent.includes('Adding…'), false);

        await React.act(async () => {
          deferredHome2.resolve({ cart: initialCart, userErrors: [{ message: 'Sold out' }] });
          await deferredHome2.promise;
        });

        assert.equal(btnA.disabled, false);
        assert.equal(btnA.getAttribute('aria-busy'), null);
        assert.equal(btnB.disabled, false);
        assert.equal(btnB.getAttribute('aria-busy'), null);
        const alerts = dom.getByRole('alert');
        assert.equal(alerts.length, 1);
        assert.equal(alerts[0].id, `product-card-add-error-${prodA.id}`);
        assert.equal(alerts[0].textContent, ADD_TO_BAG_ERROR_MESSAGE);
        assert.equal(btnB.getAttribute('aria-describedby'), null);
      } finally {
        await dom.cleanup();
      }
    }
  });

  it('9. ProductCard handles failure, rejection, unconfirmed/void results, and missing callback without false success and allows deliberate retry', async () => {
    const product = makeProduct();

    const failureModes: Array<{
      label: string;
      invoke: () => AddToCartResult | Promise<AddToCartResult>;
    }> = [
      { label: 'explicit { success: false }', invoke: async () => ({ success: false }) },
      { label: 'explicit null', invoke: async () => null },
      { label: 'explicit false', invoke: async () => false },
      { label: 'unconfirmed undefined (void)', invoke: async () => undefined },
      { label: 'unconfirmed empty object', invoke: async () => ({} as AddToCartResult) },
      {
        label: 'rejected error with sensitive details',
        invoke: async () => {
          throw new Error(
            'gid://shopify/ProductVariant/999 shpat_secret_123 https://sx71id-uy.myshopify.com/cart/c/abc'
          );
        },
      },
    ];

    for (const mode of failureModes) {
      let shouldSucceed = false;
      let calls = 0;

      const dom = await mountDom(
        () =>
          React.createElement(ProductCard, {
            product,
            currency: 'USD',
            isWishlisted: false,
            onToggleWishlist: () => {},
            onQuickView: () => {},
            onAddToCart: () => {
              calls += 1;
              if (!shouldSucceed) return mode.invoke();
              return Promise.resolve({ success: true, cart: makeCart() });
            },
          }),
        { fakeTimers: true, strictMode: true }
      );

      try {
        const btn = dom.getById(`product-card-add-btn-${product.id}`)!;
        await dom.click(btn);

        assert.equal(calls, 1, `${mode.label}: must not auto-retry`);
        assert.equal(btn.disabled, false);
        assert.equal(btn.textContent.includes('Added to Bag'), false);
        assert.equal(btn.textContent.includes('Adding…'), false);
        assert.equal(dom.getActiveConfirmationTimerCount(), 0);

        const alerts = dom.getByRole('alert');
        assert.equal(alerts.length, 1, `${mode.label}: accessible inline alert expected`);
        const alertEl = alerts[0];
        assert.equal(alertEl.textContent, ADD_TO_BAG_ERROR_MESSAGE);
        assert.equal(alertEl.getAttribute('aria-live'), 'assertive');
        assert.equal(btn.getAttribute('aria-describedby'), alertEl.id);
        assert.equal(alertEl.textContent.includes('gid://'), false);
        assert.equal(alertEl.textContent.includes('shpat_'), false);
        assert.equal(alertEl.textContent.includes('https://'), false);

        // Deliberate retry succeeds and clears error
        shouldSucceed = true;
        await dom.click(btn);
        assert.equal(calls, 2);
        assert.ok(btn.textContent.includes('Added to Bag'));
        assert.equal(dom.getByRole('alert').length, 0);
      } finally {
        await dom.cleanup();
      }
    }

    // Missing onAddToCart callback does not show false success
    {
      const dom = await mountDom(
        () =>
          React.createElement(ProductCard, {
            product,
            currency: 'USD',
            isWishlisted: false,
            onToggleWishlist: () => {},
            onQuickView: () => {},
          }),
        { fakeTimers: true, strictMode: true }
      );

      try {
        const btn = dom.getById(`product-card-add-btn-${product.id}`)!;
        await dom.click(btn);
        assert.equal(btn.disabled, false);
        assert.equal(btn.textContent.includes('Added to Bag'), false);
        assert.equal(btn.textContent.includes('Adding…'), false);
        assert.equal(dom.getActiveConfirmationTimerCount(), 0);
        const alerts = dom.getByRole('alert');
        assert.equal(alerts.length, 1);
        assert.equal(alerts[0].textContent, ADD_TO_BAG_ERROR_MESSAGE);
      } finally {
        await dom.cleanup();
      }
    }
  });

  it('10. ProductCard handles selection switch-and-back, filtering unmount/remount, product changes, and confirmation-timer cleanup without stale feedback', async () => {
    const prodA = makeProduct();
    const prodB = makeSecondProduct();

    // A: Selection change & switch-back while pending keeps lock without reviving stale confirmation
    {
      const deferredM = createDeferred<AddToCartResult>();
      const captured: Array<{ variantId: string }> = [];

      const dom = await mountDom(
        () =>
          React.createElement(ProductCard, {
            product: prodA,
            currency: 'USD',
            isWishlisted: false,
            onToggleWishlist: () => {},
            onQuickView: () => {},
            onAddToCart: (_p, variant) => {
              captured.push({ variantId: variant.id });
              return deferredM.promise;
            },
          }),
        { fakeTimers: true, strictMode: true }
      );

      try {
        const btn = dom.getById(`product-card-add-btn-${prodA.id}`)!;
        await dom.click(btn);
        assert.equal(captured.length, 1);
        assert.equal(captured[0].variantId, 'gid://shopify/ProductVariant/var-m-black');
        assert.equal(btn.disabled, true);
        assert.ok(btn.textContent.includes('Adding…'));

        // Switch away to XL / Crimson while still pending -> lock stays active
        await dom.click(dom.getButtonsByText('XL')[0]);
        await dom.click(
          findElements(dom.doc.body, (el) => el.getAttribute('aria-label') === 'Select colour Crimson')[0]
        );
        assert.equal(btn.disabled, true);
        assert.ok(btn.textContent.includes('Adding…'));
        await dom.click(btn);
        assert.equal(captured.length, 1);

        // Switch back to M / Obsidian Black while STILL pending -> lock stays active
        await dom.click(dom.getButtonsByText('M')[0]);
        await dom.click(
          findElements(
            dom.doc.body,
            (el) => el.getAttribute('aria-label') === 'Select colour Obsidian Black'
          )[0]
        );
        assert.equal(btn.disabled, true);
        assert.ok(btn.textContent.includes('Adding…'));
        await dom.click(btn);
        assert.equal(captured.length, 1);

        // Resolve original deferred M request -> unlocks without confirming stale attempt
        await React.act(async () => {
          deferredM.resolve({ success: true, cart: makeCart() });
          await deferredM.promise;
        });

        assert.equal(btn.disabled, false);
        assert.equal(btn.textContent.includes('Added to Bag'), false);
        assert.ok(btn.textContent.includes('Add to Bag'));
        assert.equal(dom.getActiveConfirmationTimerCount(), 0);
      } finally {
        await dom.cleanup();
      }
    }

    // B: Confirmed Added to Bag -> switch selection -> switch back -> does NOT revive stale confirmation
    {
      const dom = await mountDom(
        () =>
          React.createElement(ProductCard, {
            product: prodA,
            currency: 'USD',
            isWishlisted: false,
            onToggleWishlist: () => {},
            onQuickView: () => {},
            onAddToCart: async () => ({ success: true, cart: makeCart() }),
          }),
        { fakeTimers: true, strictMode: true }
      );

      try {
        const btn = dom.getById(`product-card-add-btn-${prodA.id}`)!;
        await dom.click(btn);
        assert.ok(btn.textContent.includes('Added to Bag'));
        assert.equal(dom.getActiveConfirmationTimerCount(), 1);

        // Switch to XL clears confirmation & timer
        await dom.click(dom.getButtonsByText('XL')[0]);
        assert.equal(btn.textContent.includes('Added to Bag'), false);
        assert.equal(dom.getActiveConfirmationTimerCount(), 0);

        // Switch back to M keeps confirmation cleared
        await dom.click(dom.getButtonsByText('M')[0]);
        assert.equal(btn.textContent.includes('Added to Bag'), false);
        assert.ok(btn.textContent.includes('Add to Bag'));
      } finally {
        await dom.cleanup();
      }
    }

    // C: Filtering unmount & remount before coordinator completion preserves shared pending lock and leaks zero timers
    {
      const initialCart = makeCart();
      const updatedCart = makeCart({ totalQuantity: 2 });
      const deferredFilterAdd = createDeferred<{
        cart: ShopifyCart | null;
        userErrors?: Array<{ message?: string }>;
      }>();
      let filterAddCalls = 0;

      const coord = createStoreCartCheckoutCoordinator({
        fetchCart: async () => initialCart,
        getOrCreateCart: async () => initialCart,
        addLines: async () => {
          filterAddCalls += 1;
          return deferredFilterAdd.promise;
        },
        updateLine: async () => ({ cart: initialCart }),
        removeLine: async () => ({ cart: initialCart }),
        applyDiscount: async () => ({ cart: initialCart }),
        initialCart,
      });

      let setShowCard!: (v: boolean) => void;

      function FilterHost() {
        const [cartState, setCartState] = React.useState(() => coord.getState());
        const [showCard, setShow] = React.useState(true);
        setShowCard = setShow;
        React.useEffect(() => coord.subscribe(setCartState), []);

        if (!showCard) return null;
        return React.createElement(ProductCard, {
          key: prodA.id,
          product: prodA,
          currency: 'USD',
          isWishlisted: false,
          onToggleWishlist: () => {},
          onQuickView: () => {},
          onAddToCart: async (p, v) => {
            const cart = await coord.addToCart({
              productTitle: p.title,
              variantId: v.id,
              variantTitle: v.title,
              quantity: 1,
            });
            return cart ? { success: true, cart } : { success: false };
          },
          isAddToCartPending: cartState.isAddPending,
        });
      }

      const dom = await mountDom(() => React.createElement(FilterHost), {
        strictMode: true,
        fakeTimers: true,
      });

      try {
        await dom.click(dom.getById(`product-card-add-btn-${prodA.id}`)!);
        assert.equal(filterAddCalls, 1);

        // Filter out -> unmounts card while add is pending
        await React.act(async () => {
          setShowCard(false);
        });
        assert.equal(dom.getById(`product-card-add-btn-${prodA.id}`), null);

        // Clear filter -> remounts card while coordinator add is STILL unresolved:
        // Remounted card lacks local ownership -> stays disabled by shared lock without claiming Adding… or aria-busy
        await React.act(async () => {
          setShowCard(true);
        });
        const remountedBtn = dom.getById(`product-card-add-btn-${prodA.id}`)!;
        assert.equal(remountedBtn.disabled, true);
        assert.equal(remountedBtn.getAttribute('aria-busy'), null);
        assert.equal(remountedBtn.textContent.includes('Adding…'), false);
        assert.ok(remountedBtn.textContent.includes('Add to Bag'));
        await dom.click(remountedBtn);
        assert.equal(filterAddCalls, 1);

        // Resolve original attempt -> remounted card unlocks cleanly without showing Added to Bag
        await React.act(async () => {
          deferredFilterAdd.resolve({ cart: updatedCart, userErrors: [] });
          await deferredFilterAdd.promise;
        });

        assert.equal(remountedBtn.disabled, false);
        assert.equal(remountedBtn.textContent.includes('Added to Bag'), false);
        assert.ok(remountedBtn.textContent.includes('Add to Bag'));
        assert.equal(dom.getActiveConfirmationTimerCount(), 0);
      } finally {
        await dom.cleanup();
      }
    }

    // D: Unmounting during active confirmation timer OR pending request cleans up timers & ignores late settlement
    {
      const deferredUnmount = createDeferred<AddToCartResult>();
      const domPending = await mountDom(
        () =>
          React.createElement(ProductCard, {
            product: prodA,
            currency: 'USD',
            isWishlisted: false,
            onToggleWishlist: () => {},
            onQuickView: () => {},
            onAddToCart: () => deferredUnmount.promise,
          }),
        { fakeTimers: true, strictMode: true }
      );

      try {
        await domPending.click(domPending.getById(`product-card-add-btn-${prodA.id}`)!);
        await domPending.unmount();

        await React.act(async () => {
          deferredUnmount.resolve({ success: true, cart: makeCart() });
          await deferredUnmount.promise;
        });
        assert.equal(domPending.getActiveConfirmationTimerCount(), 0);
      } finally {
        await domPending.cleanup();
      }

      const domTimer = await mountDom(
        () =>
          React.createElement(ProductCard, {
            product: prodA,
            currency: 'USD',
            isWishlisted: false,
            onToggleWishlist: () => {},
            onQuickView: () => {},
            onAddToCart: async () => ({ success: true, cart: makeCart() }),
          }),
        { fakeTimers: true, strictMode: true }
      );

      try {
        await domTimer.click(domTimer.getById(`product-card-add-btn-${prodA.id}`)!);
        assert.equal(domTimer.getActiveConfirmationTimerCount(), 1);
        await domTimer.unmount();
        assert.equal(domTimer.getActiveConfirmationTimerCount(), 0);
        assert.ok(domTimer.getClearedTimerCount() >= 1);
      } finally {
        await domTimer.cleanup();
      }
    }

    // E: Product prop swap on reused instance while pending does not apply late feedback to new product
    {
      const deferredSwap = createDeferred<AddToCartResult>();
      let setProd!: (p: Product) => void;

      function SwapHost() {
        const [prod, setP] = React.useState<Product>(prodA);
        setProd = setP;
        return React.createElement(ProductCard, {
          product: prod,
          currency: 'USD',
          isWishlisted: false,
          onToggleWishlist: () => {},
          onQuickView: () => {},
          onAddToCart: () => deferredSwap.promise,
        });
      }

      const dom = await mountDom(() => React.createElement(SwapHost), {
        fakeTimers: true,
        strictMode: true,
      });

      try {
        await dom.click(dom.getById(`product-card-add-btn-${prodA.id}`)!);
        await React.act(async () => {
          setProd(prodB);
        });
        const swappedBtn = dom.getById(`product-card-add-btn-${prodB.id}`)!;
        assert.equal(swappedBtn.disabled, true);
        assert.equal(swappedBtn.getAttribute('aria-busy'), null);
        assert.equal(swappedBtn.textContent.includes('Adding…'), false);
        assert.ok(swappedBtn.textContent.includes('Add to Bag'));

        await React.act(async () => {
          deferredSwap.resolve({ success: true, cart: makeCart() });
          await deferredSwap.promise;
        });

        assert.equal(swappedBtn.disabled, false);
        assert.equal(swappedBtn.textContent.includes('Added to Bag'), false);
        assert.ok(swappedBtn.textContent.includes('Add to Bag'));
        assert.equal(dom.getActiveConfirmationTimerCount(), 0);
      } finally {
        await dom.cleanup();
      }
    }
  });
});
