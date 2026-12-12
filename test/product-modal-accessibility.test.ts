import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ProductModal, type FallbackFocusTarget } from '../src/components/ProductModal';
import { ProductPage } from '../src/components/ProductPage';
import { WishlistDrawer } from '../src/components/WishlistDrawer';
import { CartDrawer } from '../src/components/CartDrawer';
import { CustomerPortalModal } from '../src/components/CustomerPortalModal';
import { Navbar } from '../src/components/Navbar';
import type { Product, ShopifyCart, ShopifyVariant } from '../src/types';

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
    id: 'gid://shopify/Cart/cart-pm-1',
    checkoutUrl: 'https://sx71id-uy.myshopify.com/cart/c/pm-1',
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
    if (child.parentNode) {
      child.parentNode.removeChild(child);
    }
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }

  insertBefore(child: MockNode, ref: MockNode | null): MockNode {
    if (child.parentNode) {
      child.parentNode.removeChild(child);
    }
    child.parentNode = this;
    if (!ref) {
      this.childNodes.push(child);
      return child;
    }
    const idx = this.childNodes.indexOf(ref);
    if (idx === -1) {
      this.childNodes.push(child);
    } else {
      this.childNodes.splice(idx, 0, child);
    }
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
    this._text = String(text);
  }
  get nodeValue(): string {
    return this._text;
  }
  set nodeValue(val: string) {
    this._text = String(val ?? '');
  }
  get data(): string {
    return this._text;
  }
  set data(val: string) {
    this._text = String(val ?? '');
  }
  get textContent(): string {
    return this._text;
  }
  set textContent(val: string) {
    this._text = String(val ?? '');
  }
}

class MockElement extends MockNode {
  tagName: string;
  nodeName: string;
  attributes: Record<string, string> = {};
  style: Record<string, string> = {};
  computedStyleOverride: { display?: string; visibility?: string } | null = null;
  oninput: ((ev: any) => void) | null = null;
  private _disabled = false;
  private _inert = false;
  private _hidden = false;
  private _value = '';

  constructor(tagName: string, ownerDocument: MockDocument) {
    super(1, ownerDocument);
    this.tagName = tagName.toUpperCase();
    this.nodeName = this.tagName;
    if (this.tagName === 'INPUT' || this.tagName === 'TEXTAREA') {
      (this as any).selectionStart = 0;
      (this as any).selectionEnd = 0;
    }
  }

  get id(): string {
    return this.attributes.id || '';
  }
  set id(v: string) {
    this.attributes.id = v;
  }

  get href(): string {
    return this.attributes.href || '';
  }
  set href(v: string) {
    this.attributes.href = v;
  }

  get disabled(): boolean {
    return this._disabled;
  }
  set disabled(v: boolean) {
    this._disabled = Boolean(v);
    if (this._disabled) {
      this.attributes.disabled = '';
    } else {
      delete this.attributes.disabled;
    }
  }

  get inert(): boolean {
    return this._inert || this.hasAttribute('inert');
  }
  set inert(v: boolean) {
    this._inert = Boolean(v);
    if (this._inert) {
      this.attributes.inert = '';
    } else {
      delete this.attributes.inert;
    }
  }

  get hidden(): boolean {
    return this._hidden || this.hasAttribute('hidden');
  }
  set hidden(v: boolean) {
    this._hidden = Boolean(v);
    if (this._hidden) {
      this.attributes.hidden = '';
    } else {
      delete this.attributes.hidden;
    }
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
    if (name === 'disabled') {
      this._disabled = true;
    } else if (name === 'inert') {
      this._inert = true;
    }
  }

  removeAttribute(name: string) {
    delete this.attributes[name];
    if (name === 'disabled') {
      this._disabled = false;
    } else if (name === 'inert') {
      this._inert = false;
    }
  }

  getAttribute(name: string): string | null {
    return Object.prototype.hasOwnProperty.call(this.attributes, name)
      ? this.attributes[name]
      : null;
  }

  closest(selector: string): MockElement | null {
    const parts = selector.split(',').map((s) => s.trim());
    let cur: MockElement | null = this;
    while (cur) {
      if (parts.some((p) => matchesSimpleSelector(cur!, p))) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  querySelectorAll(selector: string): MockElement[] {
    const parts = selector.split(',').map((s) => s.trim());
    return findElements(this, (el) => parts.some((p) => matchesSimpleSelector(el, p)));
  }

  focus() {
    if (!this.isConnected) return;
    if (this.disabled || this.hasAttribute('disabled')) return;
    const defaultView = this.ownerDocument?.defaultView;
    let cur: MockElement | null = this;
    while (cur) {
      const comp =
        defaultView && typeof defaultView.getComputedStyle === 'function'
          ? defaultView.getComputedStyle(cur)
          : null;
      if (
        cur.inert ||
        cur.hasAttribute('inert') ||
        cur.hasAttribute('hidden') ||
        cur.style.display === 'none' ||
        cur.style.visibility === 'hidden' ||
        comp?.display === 'none' ||
        comp?.visibility === 'hidden'
      ) {
        return;
      }
      cur = cur.parentElement;
    }
    const isFocusable =
      this.tagName === 'BUTTON' ||
      this.tagName === 'INPUT' ||
      this.tagName === 'SELECT' ||
      this.tagName === 'TEXTAREA' ||
      (this.tagName === 'A' && this.hasAttribute('href')) ||
      this.hasAttribute('tabindex');
    if (!isFocusable) return;
    if (this.ownerDocument.activeElement === this) return;
    this.ownerDocument.activeElement = this;
    this.dispatchEvent({ type: 'focusin', bubbles: true, cancelable: false });
    this.dispatchEvent({ type: 'focus', bubbles: false, cancelable: false });
  }

  dispatchEvent(ev: {
    type: string;
    key?: string;
    keyCode?: number;
    shiftKey?: boolean;
    altKey?: boolean;
    ctrlKey?: boolean;
    metaKey?: boolean;
    isComposing?: boolean;
    target?: any;
    currentTarget?: any;
    bubbles?: boolean;
    cancelable?: boolean;
    defaultPrevented?: boolean;
    propagationStopped?: boolean;
    preventDefault?: () => void;
    stopPropagation?: () => void;
    stopImmediatePropagation?: () => void;
  }): boolean {
    ev.target = ev.target || this;
    if (ev.bubbles === undefined) ev.bubbles = true;
    if (ev.cancelable === undefined) ev.cancelable = true;
    ev.defaultPrevented = false;
    ev.propagationStopped = false;
    ev.preventDefault = () => {
      if (ev.cancelable) ev.defaultPrevented = true;
    };
    ev.stopPropagation = () => {
      ev.propagationStopped = true;
    };
    ev.stopImmediatePropagation = () => {
      ev.propagationStopped = true;
    };

    const pathNodes: MockNode[] = [];
    let cur: MockNode | null = this;
    while (cur) {
      pathNodes.push(cur);
      cur = cur.parentNode;
    }
    if (pathNodes[pathNodes.length - 1] !== (this.ownerDocument as unknown as MockNode)) {
      pathNodes.push(this.ownerDocument as unknown as MockNode);
    }

    for (let i = pathNodes.length - 1; i >= 0; i--) {
      if (ev.propagationStopped) break;
      const node = pathNodes[i];
      const handlers = (node.listeners[ev.type] || []).filter((h) => h.capture);
      for (const h of handlers) {
        ev.currentTarget = node;
        h.fn(ev);
      }
    }

    for (let i = 0; i < pathNodes.length; i++) {
      if (ev.propagationStopped) break;
      if (i > 0 && !ev.bubbles) break;
      const node = pathNodes[i];
      const handlers = (node.listeners[ev.type] || []).filter((h) => !h.capture);
      for (const h of handlers) {
        ev.currentTarget = node;
        h.fn(ev);
      }
    }

    if (
      ev.bubbles &&
      !ev.propagationStopped &&
      this.ownerDocument?.defaultView &&
      typeof this.ownerDocument.defaultView.dispatchEvent === 'function'
    ) {
      this.ownerDocument.defaultView.dispatchEvent(ev);
    }

    return !ev.defaultPrevented;
  }
}

function matchesSimpleSelector(el: MockElement, selector: string): boolean {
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

class MockDocument extends MockNode {
  documentElement: MockElement;
  body: MockElement;
  defaultView: any = null;
  activeElement: MockElement;
  oninput: ((ev: any) => void) | null = null;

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
  getElementById(id: string): MockElement | null {
    return findElements(this.documentElement, (el) => el.id === id)[0] || null;
  }
  querySelectorAll(selector: string): MockElement[] {
    return this.documentElement.querySelectorAll(selector);
  }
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

function getDocumentTabbableElements(doc: MockDocument): MockElement[] {
  const defaultView = doc.defaultView;
  return doc.body
    .querySelectorAll('a[href], button, input, select, textarea, [tabindex]')
    .filter((el) => {
      if (el.disabled || el.hasAttribute('disabled')) return false;
      if (el.tagName === 'INPUT' && el.getAttribute('type') === 'hidden') return false;
      if (el.tabIndex < 0) return false;
      let cur: MockElement | null = el;
      while (cur) {
        const comp =
          defaultView && typeof defaultView.getComputedStyle === 'function'
            ? defaultView.getComputedStyle(cur)
            : null;
        if (
          cur.inert ||
          cur.hasAttribute('inert') ||
          cur.hasAttribute('hidden') ||
          cur.style.display === 'none' ||
          cur.style.visibility === 'hidden' ||
          comp?.display === 'none' ||
          comp?.visibility === 'hidden'
        ) {
          return false;
        }
        cur = cur.parentElement;
      }
      return true;
    });
}

async function mountTestDom(
  renderApp: () => React.ReactElement,
  options: { strictMode?: boolean; initialOverflow?: string } = {}
) {
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevActEnv = (globalThis as any).IS_REACT_ACT_ENVIRONMENT;

  const doc = new MockDocument();
  if (options.initialOverflow !== undefined) {
    doc.body.style.overflow = options.initialOverflow;
  }
  const rootEl = doc.createElement('div');
  doc.body.appendChild(rootEl);

  const winListeners: Record<string, Array<(ev: any) => void>> = {};
  const win: any = {
    document: doc,
    HTMLIFrameElement: class {},
    getComputedStyle(this: any, el: MockElement) {
      if (this !== win) {
        throw new TypeError("Failed to execute 'getComputedStyle' on 'Window': Illegal invocation");
      }
      return {
        display: el.computedStyleOverride?.display ?? el.style?.display ?? 'block',
        visibility: el.computedStyleOverride?.visibility ?? el.style?.visibility ?? 'visible',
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
    location: {
      href: 'https://merch.sanelowmusiclabel.co.za/',
    },
    addEventListener: (type: string, fn: (ev: any) => void) => {
      (winListeners[type] ||= []).push(fn);
    },
    removeEventListener: (type: string, fn: (ev: any) => void) => {
      if (!winListeners[type]) return;
      winListeners[type] = winListeners[type].filter((f) => f !== fn);
    },
    dispatchEvent: (ev: any) => {
      const list = winListeners[ev.type] || [];
      for (const fn of list) {
        if (ev.propagationStopped) break;
        fn(ev);
      }
    },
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

  const getById = (id: string) =>
    findElements(doc.body, (el) => el.id === id)[0] || null;
  const getByAriaLabel = (label: string) =>
    findElements(doc.body, (el) => el.getAttribute('aria-label') === label)[0] || null;
  const getButtonsByText = (text: string) =>
    findElements(
      doc.body,
      (el) => el.tagName === 'BUTTON' && el.textContent.includes(text)
    );

  const click = async (el: MockElement) => {
    el.focus();
    await React.act(async () => {
      el.dispatchEvent({ type: 'click', bubbles: true, cancelable: true });
    });
  };

  const pressKey = async (
    key: string,
    opts?: {
      shiftKey?: boolean;
      target?: MockElement;
      isComposing?: boolean;
      keyCode?: number;
      preventDefaultBefore?: boolean;
    }
  ) => {
    const dispatchTarget = opts?.target || doc.activeElement || doc.body;
    await React.act(async () => {
      const ev: any = {
        type: 'keydown',
        key,
        keyCode: opts?.keyCode,
        shiftKey: Boolean(opts?.shiftKey),
        isComposing: Boolean(opts?.isComposing),
        bubbles: true,
        cancelable: true,
      };
      if (opts?.preventDefaultBefore) {
        // Dispatch via capture listener on document that cancels first
        const canceler = (e: any) => e.preventDefault();
        doc.addEventListener('keydown', canceler, true);
        dispatchTarget.dispatchEvent(ev);
        doc.removeEventListener('keydown', canceler, true);
      } else {
        dispatchTarget.dispatchEvent(ev);
      }

      if (key === 'Tab' && !ev.defaultPrevented) {
        const tabbables = getDocumentTabbableElements(doc);
        if (tabbables.length > 0) {
          const curIdx = tabbables.indexOf(doc.activeElement);
          if (opts?.shiftKey) {
            const prevIdx = curIdx <= 0 ? tabbables.length - 1 : curIdx - 1;
            tabbables[prevIdx].focus();
          } else {
            const nextIdx = curIdx === -1 || curIdx + 1 >= tabbables.length ? 0 : curIdx + 1;
            tabbables[nextIdx].focus();
          }
        }
      }
    });
  };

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
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = prevActEnv;
  };

  return {
    doc,
    win,
    rootEl,
    getById,
    getByAriaLabel,
    getButtonsByText,
    click,
    pressKey,
    unmount,
    cleanup,
    rerender: async () => {
      await React.act(async () => {
        root.render(wrap(renderApp()));
      });
    },
  };
}

describe('ProductModal Keyboard Accessibility & Focus Management', () => {
  it('1. Dialog semantics, aria-labelledby heading link, initial focus to close button, and background restrictions', async () => {
    const product = makeProduct();
    let setSelected: ((p: Product | null) => void) | null = null;

    function Host() {
      const [selected, setSelectedState] = React.useState<Product | null>(null);
      setSelected = setSelectedState;
      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          'header',
          { id: 'site-header' },
          React.createElement(
            'button',
            { id: 'open-quick-view', type: 'button', onClick: () => setSelectedState(product) },
            'Open Options'
          )
        ),
        React.createElement('main', { id: 'site-main' }, 'Catalogue'),
        React.createElement(ProductModal, {
          product: selected,
          isWishlisted: false,
          onToggleWishlist: () => {},
          onAddToCart: () => {},
          onClose: () => setSelectedState(null),
        })
      );
    }

    const dom = await mountTestDom(() => React.createElement(Host), {
      initialOverflow: 'scroll',
    });

    try {
      const opener = dom.getById('open-quick-view')!;
      const header = dom.getById('site-header')!;
      const main = dom.getById('site-main')!;

      await dom.click(opener);

      const dialog = dom.getById('product-modal-container');
      assert.ok(dialog, 'ProductModal dialog must mount when product is set');
      assert.equal(dialog.getAttribute('role'), 'dialog');
      assert.equal(dialog.getAttribute('aria-modal'), 'true');
      assert.equal(dialog.getAttribute('aria-labelledby'), 'product-modal-heading');
      assert.equal(dialog.getAttribute('tabindex'), '-1');

      const heading = dom.getById('product-modal-heading');
      assert.ok(heading, 'Visible H1 product heading must have id="product-modal-heading"');
      assert.equal(heading.tagName, 'H1');
      assert.equal(heading.textContent, product.title);

      const closeBtn = dom.getById('close-product-modal-btn')!;
      assert.ok(dom.doc.activeElement === closeBtn, 'Initial focus must move to #close-product-modal-btn');

      assert.equal(header.hasAttribute('inert'), true);
      assert.equal(header.getAttribute('aria-hidden'), 'true');
      assert.equal(main.hasAttribute('inert'), true);
      assert.equal(main.getAttribute('aria-hidden'), 'true');
      assert.equal(dom.doc.body.style.overflow, 'hidden');

      // Closing via × restores background, overflow, and focus to opener
      await dom.click(closeBtn);
      assert.equal(dom.getById('product-modal-container'), null);
      assert.equal(header.hasAttribute('inert'), false);
      assert.equal(header.getAttribute('aria-hidden'), null);
      assert.equal(main.hasAttribute('inert'), false);
      assert.equal(main.getAttribute('aria-hidden'), null);
      assert.equal(dom.doc.body.style.overflow, 'scroll');
      assert.ok(dom.doc.activeElement === opener, 'Focus must return to opener button');

      // Confirm unused helper ref does not affect cleanup
      assert.ok(setSelected);
    } finally {
      await dom.cleanup();
    }
  });

  it('2. Tab & Shift+Tab wrap cleanly within ProductModal and focusin outside dialog is pulled back', async () => {
    const product = makeProduct();

    function Host() {
      const [selected, setSelected] = React.useState<Product | null>(product);
      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          'main',
          { id: 'bg-main' },
          React.createElement('button', { id: 'outside-btn', type: 'button' }, 'Outside')
        ),
        React.createElement(ProductModal, {
          product: selected,
          isWishlisted: false,
          onToggleWishlist: () => {},
          onAddToCart: () => {},
          onClose: () => setSelected(null),
        })
      );
    }

    const dom = await mountTestDom(() => React.createElement(Host));

    try {
      const closeBtn = dom.getById('close-product-modal-btn')!;
      const wishlistBtn = dom.getByAriaLabel('Wishlist item')!;
      assert.ok(dom.doc.activeElement === closeBtn);

      // Shift+Tab from first tabbable (#close-product-modal-btn) wraps to last tabbable (Wishlist item)
      await dom.pressKey('Tab', { shiftKey: true });
      assert.ok(
        dom.doc.activeElement === wishlistBtn,
        `Shift+Tab from close must wrap to last tabbable button, got ${dom.doc.activeElement?.id || dom.doc.activeElement?.getAttribute?.('aria-label')}`
      );

      // Forward Tab from last tabbable wraps back to first tabbable (#close-product-modal-btn)
      await dom.pressKey('Tab');
      assert.ok(
        dom.doc.activeElement === closeBtn,
        'Tab from last tabbable button must wrap back to #close-product-modal-btn'
      );

      // Simulate focus escaping to dialog container itself then Shift+Tab -> wraps to last tabbable
      const dialog = dom.getById('product-modal-container')!;
      dialog.focus();
      assert.ok(dom.doc.activeElement === dialog);
      await dom.pressKey('Tab', { shiftKey: true });
      assert.ok(dom.doc.activeElement === wishlistBtn);

      // Simulate focusin landing on an un-inerted external node -> pulled back into ProductModal
      const externalFocusable = dom.doc.createElement('button');
      externalFocusable.id = 'rogue-external-btn';
      dom.doc.body.appendChild(externalFocusable);
      await React.act(async () => {
        externalFocusable.focus();
      });
      assert.ok(
        dom.doc.activeElement === closeBtn,
        'focusin landing outside active ProductModal must redirect back into dialog'
      );
    } finally {
      await dom.cleanup();
    }
  });

  it('3. Saved items (WishlistDrawer) -> View & Add -> ProductModal closes cleanly via Escape and returns focus without touching detached/hidden elements', async () => {
    const product = makeProduct();
    let closeCalls = 0;

    function SavedItemsAppShell({ hideWishlistBtn }: { hideWishlistBtn?: boolean }) {
      const [isWishlistOpen, setIsWishlistOpen] = React.useState(false);
      const [selectedProduct, setSelectedProduct] = React.useState<Product | null>(null);
      const [modalSource, setModalSource] = React.useState<'wishlist-drawer' | null>(null);

      const getFallback = React.useCallback<() => Array<HTMLElement | null>>(() => {
        return [
          document.getElementById('wishlist-drawer-btn'),
          document.getElementById('mobile-menu-btn'),
        ];
      }, []);

      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          'header',
          { id: 'nav-header' },
          React.createElement(
            'button',
            {
              id: 'mobile-menu-btn',
              type: 'button',
              onClick: () => setIsWishlistOpen(true),
            },
            'Menu'
          ),
          React.createElement(
            'button',
            {
              id: 'wishlist-drawer-btn',
              type: 'button',
              style: hideWishlistBtn ? { display: 'none' } : undefined,
              onClick: () => setIsWishlistOpen(true),
            },
            'Saved'
          )
        ),
        React.createElement('main', { id: 'store-main' }, 'Catalogue'),
        React.createElement(WishlistDrawer, {
          isOpen: isWishlistOpen,
          onClose: () => setIsWishlistOpen(false),
          wishlist: [product],
          onRemoveFromWishlist: () => {},
          onAddToCart: (prod) => {
            setModalSource('wishlist-drawer');
            setSelectedProduct(prod);
          },
          onQuickView: () => {},
        }),
        React.createElement(ProductModal, {
          product: selectedProduct,
          isWishlisted: true,
          onToggleWishlist: () => {},
          onAddToCart: () => {},
          onClose: () => {
            closeCalls += 1;
            setSelectedProduct(null);
            setModalSource(null);
          },
          fallbackFocusTarget:
            modalSource === 'wishlist-drawer' ? (getFallback as FallbackFocusTarget) : undefined,
        })
      );
    }

    // Subcase A: Standard viewport where #wishlist-drawer-btn is visible
    {
      const dom = await mountTestDom(() => React.createElement(SavedItemsAppShell, { hideWishlistBtn: false }));
      try {
        const wishlistNavBtn = dom.getById('wishlist-drawer-btn')!;
        await dom.click(wishlistNavBtn);
        assert.ok(dom.getById('wishlist-drawer-container'), 'WishlistDrawer must open');

        const viewAddBtn = dom.getButtonsByText('View & Add')[0];
        assert.ok(viewAddBtn, 'View & Add button must exist inside WishlistDrawer');
        await dom.click(viewAddBtn);

        // WishlistDrawer closed -> detached View & Add, ProductModal opened & focused close button
        assert.equal(dom.getById('wishlist-drawer-container'), null);
        assert.equal(viewAddBtn.isConnected, false, 'View & Add opener must be detached after closing WishlistDrawer');
        assert.ok(dom.getById('product-modal-container'));
        assert.ok(dom.doc.activeElement === dom.getById('close-product-modal-btn'));

        // Escape closes ProductModal through the same handler and focuses connected #wishlist-drawer-btn
        await dom.pressKey('Escape');
        assert.equal(dom.getById('product-modal-container'), null);
        assert.equal(closeCalls, 1);
        assert.ok(
          dom.doc.activeElement === wishlistNavBtn,
          `Expected focus to return to #wishlist-drawer-btn, got ${dom.doc.activeElement?.tagName}#${dom.doc.activeElement?.id}`
        );
        assert.equal(dom.doc.activeElement?.isConnected, true);
      } finally {
        await dom.cleanup();
      }
    }

    // Subcase B: Narrow viewport (<380px) where #wishlist-drawer-btn has computed display:none -> falls back to visible #mobile-menu-btn
    {
      const dom = await mountTestDom(() => React.createElement(SavedItemsAppShell, { hideWishlistBtn: true }));
      try {
        const menuBtn = dom.getById('mobile-menu-btn')!;
        const hiddenWishlistBtn = dom.getById('wishlist-drawer-btn')!;
        await dom.click(menuBtn);

        const viewAddBtn = dom.getButtonsByText('View & Add')[0];
        await dom.click(viewAddBtn);
        assert.ok(dom.getById('product-modal-container'));

        await dom.pressKey('Escape');
        assert.equal(dom.getById('product-modal-container'), null);
        assert.ok(
          dom.doc.activeElement !== hiddenWishlistBtn,
          'Must NEVER focus hidden #wishlist-drawer-btn'
        );
        assert.ok(
          dom.doc.activeElement === menuBtn,
          'Must fall back to visible #mobile-menu-btn when #wishlist-drawer-btn is hidden'
        );
      } finally {
        await dom.cleanup();
      }
    }

    // Subcase C: Detached/hidden fallback targets -> focus is never forced onto hidden/detached elements
    {
      let closeCb: (() => void) | null = null;
      function HiddenFallbackHost() {
        const [prod, setProd] = React.useState<Product | null>(product);
        const hiddenTargetRef = React.useRef<HTMLButtonElement | null>(null);
        closeCb = () => setProd(null);
        return React.createElement(
          React.Fragment,
          null,
          React.createElement(
            'button',
            {
              ref: hiddenTargetRef,
              id: 'hidden-fallback',
              type: 'button',
              style: { display: 'none' },
            },
            'Hidden'
          ),
          React.createElement(ProductModal, {
            product: prod,
            isWishlisted: false,
            onToggleWishlist: () => {},
            onAddToCart: () => {},
            onClose: () => setProd(null),
            fallbackFocusTarget: () => hiddenTargetRef.current,
          })
        );
      }
      const dom = await mountTestDom(() => React.createElement(HiddenFallbackHost));
      try {
        assert.ok(dom.getById('product-modal-container'));
        await dom.pressKey('Escape');
        assert.equal(dom.getById('product-modal-container'), null);
        assert.ok(
          dom.doc.activeElement !== dom.getById('hidden-fallback'),
          'Must never focus a hidden fallback target'
        );
        assert.ok(closeCb);
      } finally {
        await dom.cleanup();
      }
    }

    // Subcase D: Saved items -> View & Add -> ProductModal under React.StrictMode
    {
      const dom = await mountTestDom(
        () => React.createElement(SavedItemsAppShell, { hideWishlistBtn: false }),
        { strictMode: true }
      );
      try {
        const wishlistNavBtn = dom.getById('wishlist-drawer-btn')!;
        await dom.click(wishlistNavBtn);
        const viewAddBtn = dom.getButtonsByText('View & Add')[0];
        await dom.click(viewAddBtn);
        assert.ok(dom.getById('product-modal-container'));
        assert.ok(dom.doc.activeElement === dom.getById('close-product-modal-btn'));
        await dom.pressKey('Escape');
        assert.equal(dom.getById('product-modal-container'), null);
        assert.ok(
          dom.doc.activeElement === wishlistNavBtn,
          'StrictMode WishlistDrawer -> View & Add -> Escape must return focus to #wishlist-drawer-btn'
        );
      } finally {
        await dom.cleanup();
      }
    }
  });

  it('4. CustomerPortalModal stacked opener stays connected underneath ProductModal, reclaims escaped focus into underlying dialog, ignores hidden dialogs, and restores focus to portal opener on Escape', async () => {
    const product = makeProduct();

    function StackedPortalHost() {
      const [portalOpen, setPortalOpen] = React.useState(false);
      const [selected, setSelected] = React.useState<Product | null>(null);

      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          'button',
          { id: 'open-portal-btn', type: 'button', onClick: () => setPortalOpen(true) },
          'Account'
        ),
        React.createElement(CustomerPortalModal, {
          isOpen: portalOpen,
          onClose: () => setPortalOpen(false),
          savedProducts: [product],
          initialTab: 'wishlist',
          onAddToCart: (prod) => setSelected(prod),
        }),
        React.createElement(ProductModal, {
          product: selected,
          isWishlisted: true,
          onToggleWishlist: () => {},
          onAddToCart: () => {},
          onClose: () => setSelected(null),
        }),
        // Hidden/inactive dialogs mounted later in DOM order must be ignored by active stack detection
        React.createElement(
          'div',
          { id: 'inactive-hidden-modal', role: 'dialog', 'aria-modal': 'true', hidden: true },
          React.createElement('button', { id: 'inactive-modal-btn', type: 'button' }, 'Hidden Modal')
        ),
        React.createElement(
          'div',
          { id: 'inactive-aria-hidden-modal', role: 'dialog', 'aria-modal': 'true', 'aria-hidden': 'true' },
          'Inactive Aria Hidden Modal'
        )
      );
    }

    const dom = await mountTestDom(() => React.createElement(StackedPortalHost));

    try {
      await dom.click(dom.getById('open-portal-btn')!);
      const addSavedBtn = dom.getButtonsByText('Add')[0];
      const portalCloseBtn = dom.getByAriaLabel('Close dialog')!;
      assert.ok(addSavedBtn, 'CustomerPortalModal saved-item Add button must exist');
      assert.ok(portalCloseBtn, 'CustomerPortalModal close button must exist');

      await dom.click(addSavedBtn);
      assert.ok(dom.getById('customer-portal-dialog'), 'CustomerPortalModal must stay open');
      const productModalEl = dom.getById('product-modal-container')!;
      assert.ok(productModalEl, 'ProductModal must open above CustomerPortalModal');
      const productCloseBtn = dom.getById('close-product-modal-btn')!;
      assert.ok(dom.doc.activeElement === productCloseBtn);

      // Attempt to focus controls inside the older, underlying CustomerPortalModal:
      // ProductModal is topmost (ignoring hidden/inactive modals) and must reclaim focus immediately!
      await React.act(async () => {
        portalCloseBtn.focus();
      });
      assert.ok(
        productModalEl.contains(dom.doc.activeElement),
        `Focus escaping into underlying CustomerPortalModal must return to ProductModal, got ${dom.doc.activeElement?.tagName}#${dom.doc.activeElement?.id}`
      );
      assert.ok(dom.doc.activeElement === productCloseBtn);

      await React.act(async () => {
        addSavedBtn.focus();
      });
      assert.ok(
        productModalEl.contains(dom.doc.activeElement),
        'Attempting to focus opener inside underlying CustomerPortalModal must return focus to ProductModal'
      );

      // Escape closes ONLY ProductModal (topmost) and restores focus to Add button inside CustomerPortalModal
      await dom.pressKey('Escape');
      assert.equal(dom.getById('product-modal-container'), null);
      assert.ok(dom.getById('customer-portal-dialog'), 'CustomerPortalModal must remain open');
      assert.ok(
        dom.doc.activeElement === addSavedBtn,
        'Focus must return to Add button inside CustomerPortalModal'
      );
    } finally {
      await dom.cleanup();
    }
  });

  it('5. Hook consistency across null <-> product transitions, preserved selections during ordinary rerenders, variant mapping, currency/availability, and Add to Bag args (without auto-opening CartDrawer)', async () => {
    const prodA = makeProduct();
    const prodB = makeSecondProduct();
    const addedCalls: Array<{ product: Product; variant: ShopifyVariant; quantity: number }> = [];
    let isCartOpenAfterAdd = false;

    let setProd!: (p: Product | null) => void;
    let setWish!: (w: boolean) => void;
    let setCurrencyState!: (c: string) => void;

    function HookTransitionHost() {
      const [prod, setProdState] = React.useState<Product | null>(null);
      const [wishlisted, setWishState] = React.useState(false);
      const [currency, setCurrency] = React.useState('USD');
      setProd = setProdState;
      setWish = setWishState;
      setCurrencyState = setCurrency;

      return React.createElement(ProductModal, {
        product: prod,
        currency,
        isWishlisted: wishlisted,
        onToggleWishlist: () => setWishState((prev) => !prev),
        onAddToCart: (p, v, qty) => {
          addedCalls.push({ product: p, variant: v, quantity: qty });
        },
        onClose: () => setProdState(null),
      });
    }

    const dom = await mountTestDom(() => React.createElement(HookTransitionHost));

    try {
      // Initially null -> renders nothing, zero errors
      assert.equal(dom.getById('product-modal-container'), null);

      // Transition null -> prodA
      await React.act(async () => {
        setProd(prodA);
      });
      assert.ok(dom.getById('product-modal-container'));
      assert.ok(dom.rootEl.textContent.includes('In stock'));
      assert.ok(dom.rootEl.textContent.includes('$85.00'));

      // Choose size XL & colorway Crimson & increase quantity to 3
      const xlBtn = dom.getButtonsByText('XL')[0];
      await dom.click(xlBtn);
      const crimsonBtn = dom.getByAriaLabel('Select colour Crimson')!;
      await dom.click(crimsonBtn);
      const plusBtn = dom.getButtonsByText('+')[0];
      await dom.click(plusBtn);
      await dom.click(plusBtn);

      assert.ok(dom.rootEl.textContent.includes('SNL-HD-XL-RED'), 'Selected variant SKU should update');
      assert.ok(dom.rootEl.textContent.includes('$285.00'), '3 * $95 = $285.00 must render cleanly');

      // Select sold-out size S + Obsidian Black briefly to check Unavailable, then switch back to XL + Crimson
      await dom.click(dom.getByAriaLabel('Select colour Obsidian Black')!);
      await dom.click(dom.getButtonsByText('S')[0]);
      assert.ok(dom.rootEl.textContent.includes('Unavailable'));
      assert.equal(dom.getById('modal-add-to-cart-btn')?.disabled, true);

      // Back to XL + Crimson
      await dom.click(xlBtn);
      await dom.click(crimsonBtn);
      assert.ok(dom.rootEl.textContent.includes('In stock'));
      assert.equal(dom.getById('modal-add-to-cart-btn')?.disabled, false);

      // Ordinary rerender while modal stays open on same product (toggle wishlist + cloned object + currency prop change)
      await React.act(async () => {
        setWish(true);
        setCurrencyState('EUR');
        setProd({ ...prodA });
      });
      assert.ok(
        dom.rootEl.textContent.includes('SNL-HD-XL-RED'),
        'Chosen size XL + Crimson must NOT reset on ordinary rerenders'
      );
      assert.ok(
        dom.rootEl.textContent.includes('$285.00'),
        'Chosen quantity (3) must NOT reset on ordinary rerenders'
      );

      // Add to Bag passes exact product, variant, quantity, and does NOT open CartDrawer
      await dom.click(dom.getById('modal-add-to-cart-btn')!);
      assert.equal(addedCalls.length, 1);
      assert.equal(addedCalls[0].product.id, prodA.id);
      assert.equal(addedCalls[0].variant.id, 'gid://shopify/ProductVariant/var-xl-crimson');
      assert.equal(addedCalls[0].quantity, 3);
      assert.equal(isCartOpenAfterAdd, false);
      assert.equal(dom.getById('cart-drawer-container'), null);

      // Close (prodA -> null) then open prodB (null -> prodB): resets cleanly to prodB defaults
      await dom.pressKey('Escape');
      assert.equal(dom.getById('product-modal-container'), null);

      await React.act(async () => {
        setProd(prodB);
      });
      assert.ok(dom.getById('product-modal-container'));
      assert.equal(dom.getById('product-modal-heading')?.textContent, prodB.title);
      assert.ok(dom.rootEl.textContent.includes('$38.00'));
    } finally {
      await dom.cleanup();
    }
  });

  it('6. Scoped Escape ignores aria-expanded="true", IME composing, defaultPrevented, and external targets', async () => {
    const product = makeProduct();
    let closeCount = 0;

    const dom = await mountTestDom(() =>
      React.createElement(
        React.Fragment,
        null,
        React.createElement('button', { id: 'external-target', type: 'button' }, 'External'),
        React.createElement(ProductModal, {
          product,
          isWishlisted: false,
          onToggleWishlist: () => {},
          onAddToCart: () => {},
          onClose: () => {
            closeCount += 1;
          },
        })
      )
    );

    try {
      const addBtn = dom.getById('modal-add-to-cart-btn')!;

      // defaultPrevented Escape
      await dom.pressKey('Escape', { preventDefaultBefore: true });
      assert.equal(closeCount, 0);

      // IME composition Escape
      await dom.pressKey('Escape', { isComposing: true });
      await dom.pressKey('Escape', { keyCode: 229 });
      assert.equal(closeCount, 0);

      // Expanded control handling Escape
      addBtn.setAttribute('aria-expanded', 'true');
      addBtn.focus();
      await dom.pressKey('Escape', { target: addBtn });
      assert.equal(closeCount, 0);
      addBtn.removeAttribute('aria-expanded');

      // External element outside overlay
      await dom.pressKey('Escape', { target: dom.getById('external-target')! });
      assert.equal(closeCount, 0);

      // Normal Escape inside modal closes via handleClose
      await dom.pressKey('Escape', { target: addBtn });
      assert.equal(closeCount, 1);
    } finally {
      await dom.cleanup();
    }
  });

  it('7. React.StrictMode setup/cleanup leaves zero leaked listeners and restores restrictions & focus', async () => {
    const product = makeProduct();

    function StrictHost() {
      const [selected, setSelected] = React.useState<Product | null>(null);
      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          'main',
          { id: 'strict-main' },
          React.createElement(
            'button',
            { id: 'strict-open-btn', type: 'button', onClick: () => setSelected(product) },
            'Select options'
          )
        ),
        React.createElement(ProductModal, {
          product: selected,
          isWishlisted: false,
          onToggleWishlist: () => {},
          onAddToCart: () => {},
          onClose: () => setSelected(null),
        })
      );
    }

    const dom = await mountTestDom(() => React.createElement(StrictHost), {
      strictMode: true,
      initialOverflow: 'auto',
    });

    try {
      const opener = dom.getById('strict-open-btn')!;
      const main = dom.getById('strict-main')!;

      await dom.click(opener);
      assert.ok(dom.getById('product-modal-container'));
      assert.ok(dom.doc.activeElement === dom.getById('close-product-modal-btn'));
      assert.equal((dom.doc.listeners.keydown || []).length, 1);
      assert.equal((dom.doc.listeners.focusin || []).length, 1);
      assert.equal(main.hasAttribute('inert'), true);
      assert.equal(dom.doc.body.style.overflow, 'hidden');

      await dom.pressKey('Escape');
      assert.equal(dom.getById('product-modal-container'), null);
      assert.equal((dom.doc.listeners.keydown || []).length, 0);
      assert.equal((dom.doc.listeners.focusin || []).length, 0);
      assert.equal(main.hasAttribute('inert'), false);
      assert.equal(dom.doc.body.style.overflow, 'auto');
      assert.ok(dom.doc.activeElement === opener);
    } finally {
      await dom.cleanup();
    }
  });

  it('8. Coordination & shared overlay restriction ownership with CartDrawer (topmost Escape, non-competing focus traps, partial close order)', async () => {
    const product = makeProduct();
    const cart = makeCart();
    let setCartOpenFn!: (open: boolean) => void;
    let setSelectedFn!: (p: Product | null) => void;

    function DualOverlayHost() {
      const [selected, setSelected] = React.useState<Product | null>(null);
      const [cartOpen, setCartOpen] = React.useState(false);
      setSelectedFn = setSelected;
      setCartOpenFn = setCartOpen;

      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          'header',
          { id: 'dual-header' },
          React.createElement(
            'button',
            { id: 'dual-open-prod', type: 'button', onClick: () => setSelected(product) },
            'Open Product'
          ),
          React.createElement(
            'button',
            { id: 'dual-open-cart', type: 'button', onClick: () => setCartOpen(true) },
            'Open Cart'
          )
        ),
        React.createElement('main', { id: 'dual-main' }, 'Catalogue'),
        React.createElement(ProductModal, {
          product: selected,
          isWishlisted: false,
          onToggleWishlist: () => {},
          onAddToCart: () => {},
          onClose: () => setSelected(null),
        }),
        React.createElement(CartDrawer, {
          isOpen: cartOpen,
          onClose: () => setCartOpen(false),
          cart,
          isLoading: false,
          onUpdateQuantity: () => {},
          onRemoveItem: () => {},
          onApplyDiscount: async () => ({ success: false }),
          onBrowseProducts: () => {},
        })
      );
    }

    const dom = await mountTestDom(() => React.createElement(DualOverlayHost), {
      initialOverflow: 'visible',
    });

    try {
      const header = dom.getById('dual-header')!;
      const main = dom.getById('dual-main')!;
      const opener = dom.getById('dual-open-prod')!;

      // Step 1: Open ProductModal first
      await dom.click(opener);
      assert.ok(dom.getById('product-modal-container'));
      assert.equal(header.hasAttribute('inert'), true);
      assert.equal(dom.doc.body.style.overflow, 'hidden');

      // Step 2: Open CartDrawer on top while ProductModal stays open
      await React.act(async () => {
        setCartOpenFn(true);
      });
      assert.ok(dom.getById('cart-drawer-container'));
      assert.ok(
        dom.doc.activeElement === dom.getById('close-cart-drawer-btn'),
        'Topmost CartDrawer should own initial focus without fighting ProductModal'
      );

      // Tab inside CartDrawer must stay inside CartDrawer (ProductModal trap must not compete)
      await dom.pressKey('Tab');
      assert.ok(
        dom.getById('cart-drawer-container')!.contains(dom.doc.activeElement),
        'Tab must stay inside topmost CartDrawer'
      );

      // Escape must close ONLY topmost CartDrawer, keep ProductModal open & background still restricted,
      // AND automatically return focus to a usable control inside the still-open ProductModal!
      await dom.pressKey('Escape');
      assert.equal(dom.getById('cart-drawer-container'), null);
      const stillOpenProductModal = dom.getById('product-modal-container')!;
      assert.ok(stillOpenProductModal, 'ProductModal must remain open when CartDrawer closes');
      assert.equal(header.hasAttribute('inert'), true, 'Background must stay inert while ProductModal remains open');
      assert.equal(main.getAttribute('aria-hidden'), 'true');
      assert.equal(dom.doc.body.style.overflow, 'hidden');

      const restoredInProduct = dom.doc.activeElement;
      assert.ok(
        stillOpenProductModal.contains(restoredInProduct),
        `Focus must automatically return inside still-open ProductModal after CartDrawer Escape close, got ${restoredInProduct?.tagName}#${restoredInProduct?.id}`
      );
      assert.equal(restoredInProduct?.disabled, false);

      // Without any manual focus step, Escape immediately closes the now-topmost ProductModal
      await dom.pressKey('Escape');
      assert.equal(dom.getById('product-modal-container'), null);
      assert.equal(header.hasAttribute('inert'), false);
      assert.equal(main.getAttribute('aria-hidden'), null);
      assert.equal(dom.doc.body.style.overflow, 'visible');
      assert.ok(dom.doc.activeElement === opener);

      // Step 2b: When CartDrawer opens while activeElement is body (no direct opener in ProductModal),
      // closing CartDrawer via Escape must still focus a usable control inside still-open ProductModal!
      await dom.click(opener);
      assert.ok(dom.getById('product-modal-container'));
      dom.doc.activeElement = dom.doc.body;
      await React.act(async () => {
        setCartOpenFn(true);
      });
      assert.ok(dom.doc.activeElement === dom.getById('close-cart-drawer-btn'));
      await dom.pressKey('Escape');
      assert.equal(dom.getById('cart-drawer-container'), null);
      assert.ok(
        dom.getById('product-modal-container')!.contains(dom.doc.activeElement),
        'Closing CartDrawer opened without usable opener must still move focus to a usable control inside ProductModal'
      );
      await dom.pressKey('Escape');
      assert.equal(dom.getById('product-modal-container'), null);

      // Step 3: Reverse close order — ProductModal closes while CartDrawer remains topmost on top
      await dom.click(opener);
      await React.act(async () => {
        setCartOpenFn(true);
      });
      const cartCloseBtn = dom.getById('close-cart-drawer-btn')!;
      assert.ok(dom.doc.activeElement === cartCloseBtn);

      await React.act(async () => {
        setSelectedFn(null);
      });
      assert.equal(dom.getById('product-modal-container'), null);
      assert.ok(dom.getById('cart-drawer-container'));
      assert.ok(
        dom.doc.activeElement === cartCloseBtn,
        'Closing underlying ProductModal must NOT steal focus away from active CartDrawer'
      );
      assert.equal(header.hasAttribute('inert'), true, 'Background must stay inert while CartDrawer remains open');
      assert.equal(dom.doc.body.style.overflow, 'hidden');

      // Now close remaining CartDrawer -> restrictions cleanly release
      await dom.pressKey('Escape');
      assert.equal(dom.getById('cart-drawer-container'), null);
      assert.equal(header.hasAttribute('inert'), false);
      assert.equal(dom.doc.body.style.overflow, 'visible');
    } finally {
      await dom.cleanup();
    }
  });

  it('9. App.tsx preserves ProductModal stacking order after WishlistDrawer/CustomerPortalModal and before CartDrawer without auto-opening CartDrawer on add', () => {
    const appSource = fs.readFileSync(path.resolve('src/App.tsx'), 'utf-8');
    const wishlistIdx = appSource.indexOf('<WishlistDrawer');
    const portalIdx = appSource.indexOf('<CustomerPortalModal');
    const productModalIdx = appSource.indexOf('<ProductModal');
    const cartIdx = appSource.indexOf('<CartDrawer');

    assert.ok(wishlistIdx !== -1 && portalIdx !== -1 && productModalIdx !== -1 && cartIdx !== -1);
    assert.ok(wishlistIdx < productModalIdx, 'ProductModal must render after WishlistDrawer');
    assert.ok(portalIdx < productModalIdx, 'ProductModal must render after CustomerPortalModal');
    assert.ok(productModalIdx < cartIdx, 'CartDrawer must render after ProductModal so it stacks above ProductModal');

    // Verify ProductPage does not have Escape close listener added
    const productPageSource = fs.readFileSync(path.resolve('src/components/ProductPage.tsx'), 'utf-8');
    assert.equal(
      productPageSource.includes("e.key === 'Escape'"),
      false,
      'ProductPage must not close on Escape'
    );
  });

  it('10. WishlistDrawer dialog semantics, initial focus, Tab/Shift+Tab containment, scoped Escape, background isolation, and StrictMode cleanup', async () => {
    const product = makeProduct();

    function WishlistHost() {
      const [isWishlistOpen, setIsWishlistOpen] = React.useState(false);
      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          'header',
          { id: 'wl-header' },
          React.createElement('button', { id: 'wl-nav-btn', type: 'button' }, 'Nav'),
          React.createElement(
            'button',
            {
              id: 'wishlist-drawer-btn',
              type: 'button',
              onClick: () => setIsWishlistOpen(true),
            },
            'Saved items'
          )
        ),
        React.createElement(
          'main',
          { id: 'wl-main' },
          React.createElement('button', { id: 'wl-main-btn', type: 'button' }, 'Background CTA')
        ),
        React.createElement(WishlistDrawer, {
          isOpen: isWishlistOpen,
          onClose: () => setIsWishlistOpen(false),
          wishlist: [product],
          onRemoveFromWishlist: () => {},
          onAddToCart: () => {},
          onQuickView: () => {},
        })
      );
    }

    const dom = await mountTestDom(() => React.createElement(WishlistHost), {
      strictMode: true,
      initialOverflow: 'scroll',
    });

    try {
      const header = dom.getById('wl-header')!;
      const main = dom.getById('wl-main')!;
      const heartBtn = dom.getById('wishlist-drawer-btn')!;

      // Activate heart button via keyboard-style click
      await dom.click(heartBtn);

      const drawer = dom.getById('wishlist-drawer-container');
      assert.ok(drawer, 'WishlistDrawer must open');
      assert.equal(drawer.getAttribute('role'), 'dialog');
      assert.equal(drawer.getAttribute('aria-modal'), 'true');
      assert.equal(drawer.getAttribute('aria-labelledby'), 'wishlist-drawer-heading');
      assert.equal(drawer.getAttribute('tabindex'), '-1');

      const heading = dom.getById('wishlist-drawer-heading');
      assert.ok(heading && heading.textContent.includes('Saved Merch (1)'));

      const closeBtn = dom.getById('close-wishlist-drawer-btn')!;
      const removeBtn = dom.getByAriaLabel('Remove')!;
      const viewAddBtn = dom.getButtonsByText('View & Add')[0];

      assert.ok(
        dom.doc.activeElement === closeBtn,
        'Initial focus must move into WishlistDrawer close button'
      );
      assert.equal(header.hasAttribute('inert'), true);
      assert.equal(header.getAttribute('aria-hidden'), 'true');
      assert.equal(main.hasAttribute('inert'), true);
      assert.equal(main.getAttribute('aria-hidden'), 'true');
      assert.equal(dom.doc.body.style.overflow, 'hidden');

      // Forward Tab cycles strictly within WishlistDrawer (never reaching background)
      await dom.pressKey('Tab');
      assert.ok(dom.doc.activeElement === removeBtn);
      await dom.pressKey('Tab');
      assert.ok(dom.doc.activeElement === viewAddBtn);
      await dom.pressKey('Tab');
      assert.ok(
        dom.doc.activeElement === closeBtn,
        'Forward Tab from last control in WishlistDrawer must wrap to close button'
      );

      // Reverse Shift+Tab wraps cleanly back to View & Add
      await dom.pressKey('Tab', { shiftKey: true });
      assert.ok(dom.doc.activeElement === viewAddBtn);

      // Escape on aria-expanded="true" control does not close drawer
      viewAddBtn.setAttribute('aria-expanded', 'true');
      await dom.pressKey('Escape', { target: viewAddBtn });
      assert.ok(dom.getById('wishlist-drawer-container'));
      viewAddBtn.removeAttribute('aria-expanded');

      // Normal Escape closes WishlistDrawer, releases restrictions & listeners, and restores focus to heartBtn
      await dom.pressKey('Escape');
      assert.equal(dom.getById('wishlist-drawer-container'), null);
      assert.equal(header.hasAttribute('inert'), false);
      assert.equal(header.getAttribute('aria-hidden'), null);
      assert.equal(main.hasAttribute('inert'), false);
      assert.equal(main.getAttribute('aria-hidden'), null);
      assert.equal(dom.doc.body.style.overflow, 'scroll');
      assert.equal((dom.doc.listeners.keydown || []).length, 0);
      assert.equal((dom.doc.listeners.focusin || []).length, 0);
      assert.ok(
        dom.doc.activeElement === heartBtn,
        'Focus must return to #wishlist-drawer-btn after closing WishlistDrawer with Escape'
      );
    } finally {
      await dom.cleanup();
    }
  });

  it('11. Full Saved items -> View & Add -> ProductModal -> Escape flow in StrictMode and CSS-hidden mobile heart fallback', async () => {
    const product = makeProduct();

    function FullTransitionHost() {
      const [isWishlistOpen, setIsWishlistOpen] = React.useState(false);
      const [selectedProduct, setSelectedProduct] = React.useState<Product | null>(null);
      const [productModalSource, setProductModalSource] = React.useState<'wishlist-drawer' | null>(
        null
      );

      const getFallback = React.useCallback<() => Array<HTMLElement | null>>(() => {
        return [
          document.getElementById('wishlist-drawer-btn'),
          document.getElementById('mobile-menu-btn'),
        ];
      }, []);

      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          'header',
          { id: 'full-header' },
          React.createElement(
            'button',
            {
              id: 'mobile-menu-btn',
              type: 'button',
              onClick: () => setIsWishlistOpen(true),
            },
            'Menu'
          ),
          React.createElement(
            'button',
            {
              id: 'wishlist-drawer-btn',
              type: 'button',
              onClick: () => setIsWishlistOpen(true),
            },
            'Saved'
          )
        ),
        React.createElement(
          'main',
          { id: 'full-main' },
          React.createElement('button', { id: 'full-bg-btn', type: 'button' }, 'Shop')
        ),
        React.createElement(WishlistDrawer, {
          isOpen: isWishlistOpen,
          onClose: () => setIsWishlistOpen(false),
          wishlist: [product],
          onRemoveFromWishlist: () => {},
          onAddToCart: (prod) => {
            setProductModalSource('wishlist-drawer');
            setSelectedProduct(prod);
          },
          onQuickView: () => {},
          fallbackFocusTarget: getFallback as FallbackFocusTarget,
        }),
        React.createElement(ProductModal, {
          product: selectedProduct,
          isWishlisted: true,
          onToggleWishlist: () => {},
          onAddToCart: () => {},
          onClose: () => {
            setSelectedProduct(null);
            setProductModalSource(null);
          },
          fallbackFocusTarget:
            productModalSource === 'wishlist-drawer' ? (getFallback as FallbackFocusTarget) : undefined,
        })
      );
    }

    // Desktop viewport (StrictMode): #wishlist-drawer-btn visible
    {
      const dom = await mountTestDom(() => React.createElement(FullTransitionHost), {
        strictMode: true,
        initialOverflow: 'auto',
      });

      try {
        const header = dom.getById('full-header')!;
        const main = dom.getById('full-main')!;
        const heartBtn = dom.getById('wishlist-drawer-btn')!;

        await dom.click(heartBtn);
        assert.ok(dom.doc.activeElement === dom.getById('close-wishlist-drawer-btn'));

        // Tab to View & Add inside WishlistDrawer, then activate it
        await dom.pressKey('Tab');
        await dom.pressKey('Tab');
        const viewAddBtn = dom.getButtonsByText('View & Add')[0];
        assert.ok(dom.doc.activeElement === viewAddBtn);
        await dom.click(viewAddBtn);

        // WishlistDrawer must close without restoring focus to background; ProductModal takes focus & ownership
        assert.equal(dom.getById('wishlist-drawer-container'), null);
        const productModal = dom.getById('product-modal-container');
        assert.ok(productModal, 'ProductModal must be open');
        const closeProdBtn = dom.getById('close-product-modal-btn')!;
        assert.ok(
          dom.doc.activeElement === closeProdBtn,
          'Focus must sit directly on #close-product-modal-btn after View & Add'
        );
        assert.equal(header.hasAttribute('inert'), true, 'Background header must stay inert during transition');
        assert.equal(main.getAttribute('aria-hidden'), 'true');
        assert.equal(dom.doc.body.style.overflow, 'hidden');
        assert.equal((dom.doc.listeners.keydown || []).length, 1, 'Only ProductModal listener should remain active');

        // Press Escape while focus is on #close-product-modal-btn
        await dom.pressKey('Escape');
        assert.equal(dom.getById('product-modal-container'), null, 'Escape must close ProductModal');
        assert.equal(header.hasAttribute('inert'), false);
        assert.equal(main.getAttribute('aria-hidden'), null);
        assert.equal(dom.doc.body.style.overflow, 'auto');
        assert.equal((dom.doc.listeners.keydown || []).length, 0);
        assert.equal((dom.doc.listeners.focusin || []).length, 0);
        assert.ok(
          dom.doc.activeElement === heartBtn,
          'Closing ProductModal opened from Saved items must return focus to visible #wishlist-drawer-btn'
        );

        // Also confirm Escape dispatched at document level while ProductModal is topmost closes cleanly
        await dom.click(heartBtn);
        await dom.click(dom.getButtonsByText('View & Add')[0]);
        assert.ok(dom.getById('product-modal-container'));
        await React.act(async () => {
          dom.doc.body.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true, cancelable: true });
        });
        assert.equal(dom.getById('product-modal-container'), null);
        assert.ok(dom.doc.activeElement === heartBtn);
      } finally {
        await dom.cleanup();
      }
    }

    // Mobile narrow viewport (<380px, StrictMode): #wishlist-drawer-btn hidden via computed display:none (CSS class)
    {
      const dom = await mountTestDom(() => React.createElement(FullTransitionHost), {
        strictMode: true,
      });

      try {
        const heartBtn = dom.getById('wishlist-drawer-btn')!;
        const menuBtn = dom.getById('mobile-menu-btn')!;
        // Simulate Tailwind `hidden min-[380px]:flex` (no inline style, only computed display: none)
        heartBtn.computedStyleOverride = { display: 'none' };

        await dom.click(menuBtn);
        assert.ok(dom.getById('wishlist-drawer-container'));

        const viewAddBtn = dom.getButtonsByText('View & Add')[0];
        await dom.click(viewAddBtn);
        assert.ok(dom.getById('product-modal-container'));
        assert.ok(dom.doc.activeElement === dom.getById('close-product-modal-btn'));

        await dom.pressKey('Escape');
        assert.equal(dom.getById('product-modal-container'), null);
        assert.ok(
          dom.doc.activeElement === menuBtn,
          'Must detect computed display:none via bound window.getComputedStyle and fall back to #mobile-menu-btn'
        );
      } finally {
        await dom.cleanup();
      }
    }
  });

  it('12. Static copy regression: ProductPage and ProductModal render neutral delivery/checkout copy without removed claims', () => {
    const product = makeProduct({
      features: ['100% heavyweight cotton', 'Custom woven label'],
    });

    const pageHtml = renderToStaticMarkup(
      React.createElement(ProductPage, {
        product,
        currency: 'USD',
        isWishlisted: false,
        onToggleWishlist: () => {},
        onAddToCart: () => {},
        onBackToCatalogue: () => {},
      })
    );

    assert.ok(pageHtml.includes('Delivery options at checkout'));
    assert.ok(pageHtml.includes('Continue to checkout from your bag'));
    assert.ok(pageHtml.includes('Product details'));
    assert.ok(pageHtml.includes('100% heavyweight cotton'));
    assert.ok(!pageHtml.includes('South Africa Dispatch'));
    assert.ok(!pageHtml.includes('Shopify Certified Checkout'));
    assert.ok(!pageHtml.includes('Verified Fabric &amp; Craft'));
    assert.ok(!pageHtml.includes('Verified Fabric & Craft'));

    const modalHtml = renderToStaticMarkup(
      React.createElement(ProductModal, {
        product,
        currency: 'USD',
        isWishlisted: false,
        onToggleWishlist: () => {},
        onAddToCart: () => {},
        onClose: () => {},
      })
    );

    assert.ok(modalHtml.includes('Delivery information'));
    assert.ok(modalHtml.includes('Review available delivery options and charges at checkout.'));
    assert.ok(modalHtml.includes('Sanelow Music Group Merch'));
    assert.ok(modalHtml.includes('100% heavyweight cotton'));
    assert.ok(!modalHtml.includes('Shopify Fulfilled &amp; Shipped'));
    assert.ok(!modalHtml.includes('Shopify Fulfilled & Shipped'));
    assert.ok(
      !modalHtml.includes(
        'Real-time shipping rates and courier options for your delivery address are calculated securely at Shopify checkout.'
      )
    );
    assert.ok(!modalHtml.includes('South Africa Dispatch'));
    assert.ok(!modalHtml.includes('Authentic Sanelow Merch'));
  });

  it('13. Mounted Navbar header heart below 380px opens WishlistDrawer and receives restored focus after ProductModal Escape', async () => {
    const product = makeProduct();

    function NavbarTransitionHost() {
      const [isWishlistOpen, setIsWishlistOpen] = React.useState(false);
      const [selectedProduct, setSelectedProduct] = React.useState<Product | null>(null);
      const [productModalSource, setProductModalSource] = React.useState<'wishlist-drawer' | null>(
        null
      );

      const getFallback = React.useCallback<() => Array<HTMLElement | null>>(() => {
        return [
          document.getElementById('wishlist-drawer-btn'),
          document.getElementById('mobile-menu-btn'),
        ];
      }, []);

      return React.createElement(
        React.Fragment,
        null,
        React.createElement(Navbar, {
          currentCategory: 'all',
          onSelectCategory: () => {},
          currency: 'USD',
          onSelectCurrency: () => {},
          cartCount: 1,
          cartTotal: { amount: '85.00', currencyCode: 'USD' },
          wishlistCount: 1,
          onOpenCart: () => {},
          onOpenWishlist: () => setIsWishlistOpen(true),
          onOpenTrackOrder: () => {},
          onOpenCustomerPortal: () => {},
          onNavigateAccount: () => {},
          searchQuery: '',
          onSearchChange: () => {},
          onNavigateGallery: () => {},
        }),
        React.createElement(WishlistDrawer, {
          isOpen: isWishlistOpen,
          onClose: () => setIsWishlistOpen(false),
          wishlist: [product],
          onRemoveFromWishlist: () => {},
          onAddToCart: (prod) => {
            setProductModalSource('wishlist-drawer');
            setSelectedProduct(prod);
          },
          onQuickView: () => {},
          fallbackFocusTarget: getFallback as FallbackFocusTarget,
        }),
        React.createElement(ProductModal, {
          product: selectedProduct,
          isWishlisted: true,
          onToggleWishlist: () => {},
          onAddToCart: () => {},
          onClose: () => {
            setSelectedProduct(null);
            setProductModalSource(null);
          },
          fallbackFocusTarget:
            productModalSource === 'wishlist-drawer' ? (getFallback as FallbackFocusTarget) : undefined,
        })
      );
    }

    const dom = await mountTestDom(() => React.createElement(NavbarTransitionHost), {
      strictMode: true,
      initialOverflow: 'auto',
    });

    try {
      const heartBtn = dom.getById('wishlist-drawer-btn')!;
      const cartBtn = dom.getById('cart-drawer-btn')!;
      let header: MockElement | null = heartBtn.parentElement;
      while (header && header.tagName !== 'HEADER') {
        header = header.parentElement;
      }

      assert.ok(heartBtn, 'Mounted Navbar must expose #wishlist-drawer-btn');
      assert.ok(cartBtn, 'Mounted Navbar must expose #cart-drawer-btn');
      assert.ok(header, 'Mounted Navbar must render a <header> landmark');
      assert.ok(
        !(heartBtn.getAttribute('class') || '').includes('hidden'),
        'Header heart button must not carry hidden classes that suppress it below 380px'
      );
      assert.equal(heartBtn.getAttribute('aria-label'), 'View Wishlist');
      const headerWishlistButtons = header!
        .querySelectorAll('button')
        .filter((el) => el.id === 'wishlist-drawer-btn');
      assert.equal(
        headerWishlistButtons.length,
        1,
        'Header must contain a single #wishlist-drawer-btn without duplicates'
      );
      const heartParentChildren = heartBtn.parentElement!.children;
      assert.equal(
        heartParentChildren.indexOf(cartBtn),
        heartParentChildren.indexOf(heartBtn) + 1,
        '#wishlist-drawer-btn must sit immediately beside #cart-drawer-btn'
      );

      // Click header heart -> WishlistDrawer opens
      await dom.click(heartBtn);
      assert.ok(dom.getById('wishlist-drawer-container'), 'Clicking #wishlist-drawer-btn must open WishlistDrawer');

      // Transition via View & Add -> ProductModal opens cleanly and header becomes inert
      await dom.click(dom.getButtonsByText('View & Add')[0]);
      assert.equal(dom.getById('wishlist-drawer-container'), null);
      assert.ok(dom.getById('product-modal-container'));
      assert.equal(header.hasAttribute('inert'), true);

      // Escape closes ProductModal and restores focus to the visible header heart (#wishlist-drawer-btn)
      await dom.pressKey('Escape');
      assert.equal(dom.getById('product-modal-container'), null);
      assert.equal(header.hasAttribute('inert'), false);
      assert.ok(
        dom.doc.activeElement === heartBtn,
        'Focus fallback must prefer visible #wishlist-drawer-btn over #mobile-menu-btn'
      );
    } finally {
      await dom.cleanup();
    }
  });

  it('14. Mounted Navbar preserves USD and ZAR bag totals independently when switching UI currency selector', async () => {
    const { formatPrice } = await import('../src/lib/shopify');
    let setCartState!: React.Dispatch<
      React.SetStateAction<{ count: number; total: { amount: string; currencyCode: string } | null }>
    >;

    function CurrencySwitchHost() {
      const [uiCurrency, setUiCurrency] = React.useState('USD');
      const [cartState, setCart] = React.useState<{
        count: number;
        total: { amount: string; currencyCode: string } | null;
      }>({
        count: 2,
        total: { amount: '90.00', currencyCode: 'USD' },
      });
      setCartState = setCart;

      return React.createElement(Navbar, {
        currentCategory: 'all',
        onSelectCategory: () => {},
        currency: uiCurrency,
        onSelectCurrency: setUiCurrency,
        cartCount: cartState.count,
        cartTotal: cartState.total,
        wishlistCount: 0,
        onOpenCart: () => {},
        onOpenWishlist: () => {},
        onOpenTrackOrder: () => {},
        onOpenCustomerPortal: () => {},
        onNavigateAccount: () => {},
        searchQuery: '',
        onSearchChange: () => {},
        onNavigateGallery: () => {},
      });
    }

    const dom = await mountTestDom(() => React.createElement(CurrencySwitchHost), {
      strictMode: true,
    });

    try {
      const cartBtn = dom.getById('cart-drawer-btn')!;
      const currencyToggle = dom.getById('currency-dropdown-toggle')!;

      assert.equal(cartBtn.getAttribute('aria-label'), 'View Cart');
      assert.ok(cartBtn.textContent.includes(formatPrice(90, 'USD')));
      assert.ok(cartBtn.textContent.includes('2'));

      // Switch UI currency USD -> ZAR without changing USD cart total
      await dom.click(currencyToggle);
      await dom.click(dom.getById('curr-select-ZAR')!);
      assert.ok(currencyToggle.textContent.includes('ZAR'));
      assert.ok(
        cartBtn.textContent.includes(formatPrice(90, 'USD')),
        'USD cart total must stay USD when UI currency switches to ZAR'
      );
      assert.equal(cartBtn.textContent.includes(formatPrice(90, 'ZAR')), false);

      // Switch UI currency ZAR -> EUR
      await dom.click(currencyToggle);
      await dom.click(dom.getById('curr-select-EUR')!);
      assert.ok(currencyToggle.textContent.includes('EUR'));
      assert.ok(cartBtn.textContent.includes(formatPrice(90, 'USD')));

      // Update cart to ZAR total while UI currency is USD -> shows ZAR, never USD
      await dom.click(currencyToggle);
      await dom.click(dom.getById('curr-select-USD')!);
      await React.act(async () => {
        setCartState({ count: 3, total: { amount: '1650.00', currencyCode: 'ZAR' } });
      });
      assert.ok(cartBtn.textContent.includes(formatPrice(1650, 'ZAR')));
      assert.ok(cartBtn.textContent.includes('3'));
      assert.equal(cartBtn.textContent.includes('USD'), false);

      // Switch UI currency USD -> GBP -> ZAR cart total remains ZAR
      await dom.click(currencyToggle);
      await dom.click(dom.getById('curr-select-GBP')!);
      assert.ok(currencyToggle.textContent.includes('GBP'));
      assert.ok(cartBtn.textContent.includes(formatPrice(1650, 'ZAR')));
      assert.equal(cartBtn.textContent.includes('GBP'), false);
    } finally {
      await dom.cleanup();
    }
  });

  it('15. CustomerPortalModal StrictMode lifecycle: closed -> open -> closed -> reopen, tab persistence while open, initialTab initialization on reopen, and callbacks', async () => {
    const prod = makeProduct();
    const addedProducts: Product[] = [];
    const removedProducts: Product[] = [];
    let closeCalls = 0;

    let setPortalOpen!: React.Dispatch<React.SetStateAction<boolean>>;
    let setInitialTab!: React.Dispatch<React.SetStateAction<'account' | 'wishlist'>>;
    let bumpHostRender!: React.Dispatch<React.SetStateAction<number>>;

    function PortalLifecycleHost() {
      const [isOpen, setIsOpen] = React.useState(false);
      const [initialTab, setInitTab] = React.useState<'account' | 'wishlist'>('account');
      const [, setTick] = React.useState(0);

      setPortalOpen = setIsOpen;
      setInitialTab = setInitTab;
      bumpHostRender = setTick;

      return React.createElement(CustomerPortalModal, {
        isOpen,
        onClose: () => {
          closeCalls += 1;
          setIsOpen(false);
        },
        savedProducts: [prod],
        currency: 'USD',
        initialTab,
        onAddToCart: (p) => addedProducts.push(p),
        onRemoveFromWishlist: (p) => removedProducts.push(p),
        customerAccountUrl: '',
      });
    }

    const capturedErrors: string[] = [];
    const capturedWarnings: string[] = [];
    const origConsoleError = console.error;
    const origConsoleWarn = console.warn;
    console.error = (...args: unknown[]) => {
      capturedErrors.push(args.map(String).join(' '));
      origConsoleError(...args);
    };
    console.warn = (...args: unknown[]) => {
      capturedWarnings.push(args.map(String).join(' '));
      origConsoleWarn(...args);
    };

    const dom = await mountTestDom(() => React.createElement(PortalLifecycleHost), {
      strictMode: true,
    });

    try {
      const isAccountBodyVisible = () =>
        findElements(dom.doc.body, (el) =>
          el.textContent.includes('Account access is temporarily unavailable. Please try again later.')
        ).length > 0;
      const isWishlistBodyVisible = () =>
        findElements(dom.doc.body, (el) =>
          el.textContent.includes('Wishlist items are saved locally in your browser')
        ).length > 0;

      // 1. Starts closed
      assert.equal(dom.getById('customer-portal-dialog'), null);

      // 2. Open 1 (initialTab='account'): initializes to account tab
      await React.act(async () => {
        setPortalOpen(true);
      });
      assert.ok(dom.getById('customer-portal-dialog'));
      assert.equal(isAccountBodyVisible(), true);
      assert.equal(isWishlistBodyVisible(), false);

      // Switch to Saved Merch (wishlist) tab
      await dom.click(dom.getButtonsByText('Saved Merch')[0]);
      assert.equal(isWishlistBodyVisible(), true);
      assert.equal(isAccountBodyVisible(), false);

      // Ordinary parent rerender while open must preserve selected wishlist tab
      await React.act(async () => {
        bumpHostRender((n) => n + 1);
      });
      assert.equal(isWishlistBodyVisible(), true);
      assert.equal(isAccountBodyVisible(), false);

      // 3. Close -> unmounts inner content
      await React.act(async () => {
        setPortalOpen(false);
      });
      assert.equal(dom.getById('customer-portal-dialog'), null);

      // 4. Reopen with latest initialTab='wishlist' -> initializes to wishlist
      await React.act(async () => {
        setInitialTab('wishlist');
        setPortalOpen(true);
      });
      assert.ok(dom.getById('customer-portal-dialog'));
      assert.equal(isWishlistBodyVisible(), true);
      assert.equal(isAccountBodyVisible(), false);

      // User selects account tab while open
      await dom.click(dom.getButtonsByText('Shopify Account & Orders')[0]);
      assert.equal(isAccountBodyVisible(), true);
      assert.equal(isWishlistBodyVisible(), false);

      // Changing initialTab while open must NOT override the user-selected tab
      await React.act(async () => {
        setInitialTab('account');
      });
      await React.act(async () => {
        setInitialTab('wishlist');
      });
      assert.equal(isAccountBodyVisible(), true);
      assert.equal(isWishlistBodyVisible(), false);

      // 5. Close and reopen with initialTab='account' -> resets cleanly to account
      await React.act(async () => {
        setInitialTab('account');
        setPortalOpen(false);
      });
      assert.equal(dom.getById('customer-portal-dialog'), null);

      await React.act(async () => {
        setPortalOpen(true);
      });
      assert.ok(dom.getById('customer-portal-dialog'));
      assert.equal(isAccountBodyVisible(), true);
      assert.equal(isWishlistBodyVisible(), false);

      // 6. After reopening, switching to Saved Merch and triggering Add, Remove, and Close invokes callbacks with expected args
      await dom.click(dom.getButtonsByText('Saved Merch')[0]);
      assert.equal(isWishlistBodyVisible(), true);

      await dom.click(dom.getButtonsByText('Add')[0]);
      assert.equal(addedProducts.length, 1);
      assert.equal(addedProducts[0].id, prod.id);

      await dom.click(dom.getByAriaLabel('Remove')!);
      assert.equal(removedProducts.length, 1);
      assert.equal(removedProducts[0].id, prod.id);

      await dom.click(dom.getByAriaLabel('Close dialog')!);
      assert.equal(closeCalls, 1);
      assert.equal(dom.getById('customer-portal-dialog'), null);

      // Runtime silence alone does not prove Rules-of-Hooks compliance (enforced structurally by unconditional hooks in CustomerPortalModalContent),
      // but no hook-order errors or React warnings may occur during StrictMode open/close/reopen cycles.
      const combinedLogs = [...capturedErrors, ...capturedWarnings].join('\n');
      assert.doesNotMatch(
        combinedLogs,
        /hook|Rendered more hooks|Rendered fewer hooks|Invalid hook call/i,
        `Unexpected React hook error/warning: ${combinedLogs}`
      );
      assert.equal(capturedErrors.length, 0, `Unexpected console.error: ${capturedErrors.join(' | ')}`);
      assert.equal(capturedWarnings.length, 0, `Unexpected console.warn: ${capturedWarnings.join(' | ')}`);
    } finally {
      console.error = origConsoleError;
      console.warn = origConsoleWarn;
      await dom.cleanup();
    }
  });
});



