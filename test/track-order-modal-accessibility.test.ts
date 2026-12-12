import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { TrackOrderModal } from '../src/components/TrackOrderModal';
import { ProductModal } from '../src/components/ProductModal';
import { HeroBanner } from '../src/components/HeroBanner';
import type { Product } from '../src/types';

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
  private _disabled = false;
  private _inert = false;
  private _hidden = false;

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

function getTabbablesInside(container: MockElement, doc: MockDocument): MockElement[] {
  const defaultView = doc.defaultView;
  return container
    .querySelectorAll('a[href], button, input, select, textarea, [tabindex]')
    .filter((el) => {
      if (el.disabled || el.hasAttribute('disabled')) return false;
      if (el.tabIndex < 0) return false;
      let cur: MockElement | null = el;
      while (cur && cur !== container) {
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

async function mountTrackOrderDom(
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
      for (const fn of winListeners[ev.type] || []) {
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
        const canceler = (e: any) => e.preventDefault();
        doc.addEventListener('keydown', canceler, true);
        dispatchTarget.dispatchEvent(ev);
        doc.removeEventListener('keydown', canceler, true);
      } else {
        dispatchTarget.dispatchEvent(ev);
      }
    });
  };

  const simulateTab = async (shiftKey = false) => {
    const dialog = getById('track-order-dialog');
    const dispatchTarget = doc.activeElement || doc.body;
    let prevented = false;
    await React.act(async () => {
      const allowed = dispatchTarget.dispatchEvent({
        type: 'keydown',
        key: 'Tab',
        shiftKey,
        bubbles: true,
        cancelable: true,
      });
      prevented = !allowed;
    });
    if (!prevented && dialog) {
      const tabbables = getTabbablesInside(dialog, doc);
      const idx = tabbables.indexOf(doc.activeElement);
      if (idx !== -1) {
        const nextIdx = shiftKey
          ? (idx - 1 + tabbables.length) % tabbables.length
          : (idx + 1) % tabbables.length;
        tabbables[nextIdx].focus();
      }
    }
  };

  const cleanup = async () => {
    await React.act(async () => {
      root.unmount();
    });
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = prevActEnv;
  };

  return { doc, rootEl, getById, getByAriaLabel, click, pressKey, simulateTab, cleanup };
}

function makeTestProduct(): Product {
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
    currencyCode: 'USD',
    priceUSD: 85,
    compareAtPriceUSD: 85,
    discountPercent: 0,
    availableForSale: true,
    totalVariantsCount: 1,
    isPreOrder: false,
    description: 'Official drop hoodie.',
    features: ['Heavyweight fleece'],
    fabricSpecs: [],
    sizingDetails: [],
    sizes: ['M'],
    colors: [{ name: 'Obsidian Black', hex: '#0f172a' }],
    images: ['https://cdn.example.com/hoodie-black.jpg'],
    variants: [
      {
        id: 'gid://shopify/ProductVariant/var-m-black',
        title: 'M / Obsidian Black',
        availableForSale: true,
        sku: 'SNL-HD-M-BLK',
        price: { amount: '85.00', currencyCode: 'USD' },
        compareAtPrice: null,
        selectedOptions: [
          { name: 'Size', value: 'M' },
          { name: 'Color', value: 'Obsidian Black' },
        ],
        image: { url: 'https://cdn.example.com/hoodie-black.jpg', altText: 'Obsidian Black' },
      },
    ],
    options: [{ name: 'Size', values: ['M'] }],
    tags: [],
    reviews: [],
  };
}

describe('TrackOrderModal keyboard & overlay accessibility regressions (StrictMode, MockDocument)', () => {
  it('1. Escape closes TrackOrderModal from HeroBanner opener, restores focus, cleans up scroll/inert/aria-hidden, and respects IME/defaultPrevented', async () => {
    function HeroTrackHost() {
      const [isOpen, setIsOpen] = React.useState(false);

      return React.createElement(
        React.Fragment,
        null,
        React.createElement(HeroBanner, {
          featuredProduct: null,
          onQuickView: () => {},
          onScrollToCatalog: () => {},
          onOpenTrackOrder: () => setIsOpen(true),
        }),
        React.createElement(
          'main',
          { id: 'host-main' },
          React.createElement('button', { id: 'background-action', type: 'button' }, 'Background Action')
        ),
        React.createElement(TrackOrderModal, {
          isOpen,
          onClose: () => setIsOpen(false),
          customerAccountUrl: 'https://account.sanelow.example/orders',
        })
      );
    }

    const dom = await mountTrackOrderDom(() => React.createElement(HeroTrackHost), {
      strictMode: true,
      initialOverflow: 'auto',
    });

    try {
      const opener = dom.getById('hero-track-order-btn')!;
      const mainEl = dom.getById('host-main')!;
      const bgBtn = dom.getById('background-action')!;
      assert.ok(opener, '#hero-track-order-btn must be rendered');
      assert.equal(dom.getById('track-order-dialog'), null);
      assert.equal(dom.doc.body.style.overflow, 'auto');

      // Open via HeroBanner "Track An Order" button
      await dom.click(opener);
      const dialog = dom.getById('track-order-dialog')!;
      const closeBtn = dom.getById('close-track-order-modal-btn')!;
      assert.ok(dialog, '#track-order-dialog must mount when opened');
      assert.equal(dialog.getAttribute('role'), 'dialog');
      assert.equal(dialog.getAttribute('aria-modal'), 'true');
      assert.equal(dialog.getAttribute('aria-labelledby'), 'track-order-title');
      assert.equal(dom.doc.activeElement, closeBtn, 'Initial focus must land on close button');
      assert.equal(dom.doc.body.style.overflow, 'hidden', 'Opening modal must lock body scroll');
      assert.equal(mainEl.hasAttribute('inert'), true, 'Background main landmark must be inert');
      assert.equal(mainEl.getAttribute('aria-hidden'), 'true', 'Background main must be aria-hidden');

      // Focus escape attempt outside modal must be trapped back inside TrackOrderModal
      bgBtn.inert = false;
      bgBtn.focus();
      assert.ok(
        dialog.contains(dom.doc.activeElement),
        'focusin containment must pull external focus back into TrackOrderModal'
      );

      // Composing / keyCode 229 / defaultPrevented Escape must NOT close the modal
      await dom.pressKey('Escape', { isComposing: true });
      assert.ok(dom.getById('track-order-dialog'), 'Composing Escape must not dismiss modal');
      await dom.pressKey('Escape', { keyCode: 229 });
      assert.ok(dom.getById('track-order-dialog'), 'IME 229 Escape must not dismiss modal');
      await dom.pressKey('Escape', { preventDefaultBefore: true });
      assert.ok(dom.getById('track-order-dialog'), 'Already-prevented Escape must not dismiss modal');

      // Non-Escape key inside dialog does not dismiss
      await dom.pressKey('Enter');
      assert.ok(dom.getById('track-order-dialog'));

      // Real Escape closes modal and restores focus to #hero-track-order-btn
      await dom.pressKey('Escape');
      assert.equal(dom.getById('track-order-dialog'), null, 'Escape must close TrackOrderModal');
      assert.equal(dom.doc.activeElement, opener, 'Closing must restore focus to #hero-track-order-btn');
      assert.equal(dom.doc.body.style.overflow, 'auto', 'Body scroll overflow must be restored');
      assert.equal(mainEl.hasAttribute('inert'), false, 'Background inert must be released');
      assert.equal(mainEl.getAttribute('aria-hidden'), null, 'Background aria-hidden must be released');
      assert.equal((dom.doc.listeners.keydown || []).length, 0, 'keydown listener must be removed');
      assert.equal((dom.doc.listeners.focusin || []).length, 0, 'focusin listener must be removed');
    } finally {
      await dom.cleanup();
    }
  });

  it('2. Close (X) button dismissal closes TrackOrderModal, cleans up restrictions, and restores focus to the opener', async () => {
    function CloseButtonHost() {
      const [isOpen, setIsOpen] = React.useState(false);

      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          'div',
          { id: 'page-shell' },
          React.createElement(
            'button',
            {
              id: 'footer-track-order-btn',
              type: 'button',
              onClick: () => setIsOpen(true),
            },
            'Track Order'
          )
        ),
        React.createElement(TrackOrderModal, {
          isOpen,
          onClose: () => setIsOpen(false),
          customerAccountUrl: '',
        })
      );
    }

    const dom = await mountTrackOrderDom(() => React.createElement(CloseButtonHost), {
      strictMode: true,
      initialOverflow: 'scroll',
    });

    try {
      const footerBtn = dom.getById('footer-track-order-btn')!;
      const shell = dom.getById('page-shell')!;
      await dom.click(footerBtn);

      const dialog = dom.getById('track-order-dialog')!;
      assert.ok(dialog);
      assert.ok(
        dialog.textContent.includes(
          'Order tracking is temporarily unavailable. Check your order emails for any tracking information, or contact us for help.'
        )
      );
      assert.ok(dialog.textContent.includes('merch@sanelowmusiclabel.co.za'));
      assert.equal(dom.doc.body.style.overflow, 'hidden');
      assert.equal(shell.hasAttribute('inert'), true);

      const closeBtn = dom.getById('close-track-order-modal-btn')!;
      assert.equal(closeBtn.getAttribute('aria-label'), 'Close dialog');
      await dom.click(closeBtn);

      assert.equal(dom.getById('track-order-dialog'), null, 'Clicking X button must close modal');
      assert.equal(dom.doc.activeElement, footerBtn, 'X dismissal must restore focus to opener');
      assert.equal(dom.doc.body.style.overflow, 'scroll');
      assert.equal(shell.hasAttribute('inert'), false);
    } finally {
      await dom.cleanup();
    }
  });

  it('3. Repeated opening and closing across different openers restores focus to each actual opener and survives parent re-renders', async () => {
    let bumpTick!: React.Dispatch<React.SetStateAction<number>>;

    function RepeatedOpenCloseHost() {
      const [isOpen, setIsOpen] = React.useState(false);
      const [, setTick] = React.useState(0);
      bumpTick = setTick;

      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          'div',
          { id: 'openers-shell' },
          React.createElement(
            'button',
            { id: 'opener-hero', type: 'button', onClick: () => setIsOpen(true) },
            'Hero Track'
          ),
          React.createElement(
            'button',
            { id: 'opener-footer', type: 'button', onClick: () => setIsOpen(true) },
            'Footer Track'
          )
        ),
        React.createElement(TrackOrderModal, {
          isOpen,
          // Inline arrow intentionally changes identity on parent re-render
          onClose: () => setIsOpen(false),
          customerAccountUrl: 'https://account.sanelow.example/orders',
        })
      );
    }

    const dom = await mountTrackOrderDom(() => React.createElement(RepeatedOpenCloseHost), {
      strictMode: true,
      initialOverflow: 'auto',
    });

    try {
      const openerHero = dom.getById('opener-hero')!;
      const openerFooter = dom.getById('opener-footer')!;
      const shell = dom.getById('openers-shell')!;

      // Cycle 1: Hero opener -> Escape -> restores to Hero opener
      await dom.click(openerHero);
      assert.ok(dom.getById('track-order-dialog'));
      assert.equal(dom.doc.activeElement, dom.getById('close-track-order-modal-btn'));
      await dom.pressKey('Escape');
      assert.equal(dom.getById('track-order-dialog'), null);
      assert.equal(dom.doc.activeElement, openerHero);
      assert.equal(shell.hasAttribute('inert'), false);
      assert.equal(dom.doc.body.style.overflow, 'auto');

      // Cycle 2: Footer opener -> X button -> restores to Footer opener (not stale Hero opener)
      await dom.click(openerFooter);
      assert.ok(dom.getById('track-order-dialog'));
      await dom.click(dom.getById('close-track-order-modal-btn')!);
      assert.equal(dom.getById('track-order-dialog'), null);
      assert.equal(dom.doc.activeElement, openerFooter);
      assert.equal(shell.hasAttribute('inert'), false);
      assert.equal(dom.doc.body.style.overflow, 'auto');

      // Cycle 3: Reopen from Hero -> parent re-renders while open -> Escape dispatched from body still restores Hero opener
      await dom.click(openerHero);
      const dialog = dom.getById('track-order-dialog')!;
      assert.ok(dialog);
      await React.act(async () => {
        bumpTick((n) => n + 1);
      });
      assert.ok(dom.getById('track-order-dialog'), 'Parent re-render must keep dialog open');
      await React.act(async () => {
        dom.doc.body.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true, cancelable: true });
      });
      assert.equal(dom.getById('track-order-dialog'), null);
      assert.equal(dom.doc.activeElement, openerHero);
      assert.equal(shell.hasAttribute('inert'), false);
      assert.equal(dom.doc.body.style.overflow, 'auto');
      assert.equal((dom.doc.listeners.keydown || []).length, 0);
      assert.equal((dom.doc.listeners.focusin || []).length, 0);
    } finally {
      await dom.cleanup();
    }
  });

  it('4. Topmost-overlay Escape: closing stacked TrackOrderModal leaves underlying modal open and restores focus; higher modal blocks TrackOrderModal Escape', async () => {
    const product = makeTestProduct();

    // Case A: TrackOrderModal stacked above ProductModal -> first Escape closes only TrackOrderModal
    {
      let setTrackOpen!: React.Dispatch<React.SetStateAction<boolean>>;
      let setSelectedProduct!: React.Dispatch<React.SetStateAction<Product | null>>;

      function StackedBelowHost() {
        const [selectedProduct, setProd] = React.useState<Product | null>(null);
        const [isTrackOpen, setTrack] = React.useState(false);
        setSelectedProduct = setProd;
        setTrackOpen = setTrack;

        return React.createElement(
          React.Fragment,
          null,
          React.createElement(
            'button',
            {
              id: 'product-opener-btn',
              type: 'button',
              onClick: () => setProd(product),
            },
            'Open Product'
          ),
          React.createElement(ProductModal, {
            product: selectedProduct,
            isWishlisted: false,
            onToggleWishlist: () => {},
            onAddToCart: () => {},
            onClose: () => setProd(null),
          }),
          React.createElement(TrackOrderModal, {
            isOpen: isTrackOpen,
            onClose: () => setTrack(false),
            customerAccountUrl: 'https://account.sanelow.example/orders',
          })
        );
      }

      const dom = await mountTrackOrderDom(() => React.createElement(StackedBelowHost), {
        strictMode: true,
        initialOverflow: 'auto',
      });

      try {
        const productOpener = dom.getById('product-opener-btn')!;
        await dom.click(productOpener);
        const productDialog = dom.getById('product-modal-container')!;
        const productCloseBtn = dom.getById('close-product-modal-btn')!;
        assert.ok(productDialog);
        assert.equal(dom.doc.activeElement, productCloseBtn);
        assert.equal(dom.doc.body.style.overflow, 'hidden');

        // Open TrackOrderModal on top while focus is on a control inside ProductModal
        await React.act(async () => {
          setTrackOpen(true);
        });
        const trackDialog = dom.getById('track-order-dialog')!;
        const trackCloseBtn = dom.getById('close-track-order-modal-btn')!;
        assert.ok(trackDialog);
        assert.equal(dom.doc.activeElement, trackCloseBtn);
        assert.equal(
          productDialog.hasAttribute('inert'),
          false,
          'Concurrent underlying dialog must not be marked inert'
        );

        // Press Escape: ONLY topmost TrackOrderModal closes; ProductModal stays open & receives focus back
        await dom.pressKey('Escape');
        assert.equal(dom.getById('track-order-dialog'), null, 'Topmost TrackOrderModal must close on first Escape');
        assert.ok(dom.getById('product-modal-container'), 'Underlying ProductModal must remain open');
        assert.equal(dom.doc.activeElement, productCloseBtn, 'Focus must return to underlying ProductModal control');
        assert.equal(dom.doc.body.style.overflow, 'hidden', 'Scroll lock must remain while ProductModal is open');

        // Second Escape closes ProductModal cleanly and restores opener focus + scroll
        await dom.pressKey('Escape');
        assert.equal(dom.getById('product-modal-container'), null);
        assert.equal(dom.doc.activeElement, productOpener);
        assert.equal(dom.doc.body.style.overflow, 'auto');

        void setSelectedProduct;
      } finally {
        await dom.cleanup();
      }
    }

    // Case B: TrackOrderModal opened first, then a higher dialog mounted after it in DOM
    {
      let trackCloseCalls = 0;

      function StackedAboveHost() {
        const [isTrackOpen, setTrackOpen] = React.useState(false);
        const [isUpperOpen, setUpperOpen] = React.useState(false);

        React.useEffect(() => {
          if (!isUpperOpen) return;
          const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setUpperOpen(false);
            }
          };
          document.addEventListener('keydown', onKey);
          return () => document.removeEventListener('keydown', onKey);
        }, [isUpperOpen]);

        return React.createElement(
          React.Fragment,
          null,
          React.createElement(
            'button',
            {
              id: 'open-track-btn',
              type: 'button',
              onClick: () => setTrackOpen(true),
            },
            'Track Order'
          ),
          React.createElement(TrackOrderModal, {
            isOpen: isTrackOpen,
            onClose: () => {
              trackCloseCalls += 1;
              setTrackOpen(false);
            },
            customerAccountUrl: '',
          }),
          React.createElement(
            'button',
            {
              id: 'open-upper-btn',
              type: 'button',
              onClick: () => setUpperOpen(true),
            },
            'Open Upper'
          ),
          isUpperOpen
            ? React.createElement(
                'div',
                { id: 'upper-overlay' },
                React.createElement(
                  'div',
                  {
                    id: 'upper-dialog',
                    role: 'dialog',
                    'aria-modal': 'true',
                    tabIndex: -1,
                  },
                  React.createElement(
                    'button',
                    {
                      id: 'upper-close-btn',
                      type: 'button',
                      onClick: () => setUpperOpen(false),
                    },
                    'Close Upper'
                  )
                )
              )
            : null
        );
      }

      const dom = await mountTrackOrderDom(() => React.createElement(StackedAboveHost), {
        strictMode: true,
      });

      try {
        const trackOpener = dom.getById('open-track-btn')!;
        const openUpperBtn = dom.getById('open-upper-btn')!;

        await dom.click(trackOpener);
        assert.ok(dom.getById('track-order-dialog'));

        await dom.click(openUpperBtn);
        assert.ok(dom.getById('upper-dialog'));
        const upperCloseBtn = dom.getById('upper-close-btn')!;
        upperCloseBtn.focus();

        // Escape while upper-dialog is topmost must close ONLY upper-dialog, not TrackOrderModal
        await dom.pressKey('Escape', { target: upperCloseBtn });
        assert.equal(dom.getById('upper-dialog'), null);
        assert.ok(dom.getById('track-order-dialog'), 'TrackOrderModal must stay open when higher dialog is dismissed');
        assert.equal(trackCloseCalls, 0, 'TrackOrderModal onClose must not run when higher dialog was topmost');

        // Return focus inside TrackOrderModal and press Escape again -> now TrackOrderModal closes
        dom.getById('close-track-order-modal-btn')!.focus();
        await dom.pressKey('Escape');
        assert.equal(dom.getById('track-order-dialog'), null);
        assert.equal(trackCloseCalls, 1);
        assert.equal(dom.doc.activeElement, trackOpener);
      } finally {
        await dom.cleanup();
      }
    }
  });

  it('5. Tab and Shift+Tab trap cycles cleanly inside TrackOrderModal for both configured and unconfigured states', async () => {
    for (const accountUrl of ['https://account.sanelow.example/orders', '']) {
      function TabTrapHost() {
        const [isOpen, setIsOpen] = React.useState(true);
        return React.createElement(TrackOrderModal, {
          isOpen,
          onClose: () => setIsOpen(false),
          customerAccountUrl: accountUrl,
        });
      }

      const dom = await mountTrackOrderDom(() => React.createElement(TabTrapHost), {
        strictMode: true,
      });

      try {
        const dialog = dom.getById('track-order-dialog')!;
        const closeBtn = dom.getById('close-track-order-modal-btn')!;
        const tabbables = getTabbableElementsInside(dialog, dom.doc);
        assert.ok(tabbables.length >= 2, 'TrackOrderModal must contain multiple tabbable controls');
        assert.equal(dom.doc.activeElement, closeBtn);

        // Shift+Tab from first control wraps to last tabbable link
        await dom.simulateTab(true);
        assert.equal(
          dom.doc.activeElement,
          tabbables[tabbables.length - 1],
          'Shift+Tab on first focusable element must wrap to last link'
        );

        // Tab from last control wraps back to close button
        await dom.simulateTab(false);
        assert.equal(
          dom.doc.activeElement,
          tabbables[0],
          'Tab on last focusable element must wrap back to first control'
        );

        // Verify hosted link vs contact copy preservation
        if (accountUrl) {
          assert.ok(dom.getById('track-order-open-account-btn'));
        } else {
          assert.equal(dom.getById('track-order-open-account-btn'), null);
          assert.ok(
            dialog.textContent.includes(
              'Order tracking is temporarily unavailable. Check your order emails for any tracking information, or contact us for help.'
            )
          );
        }
      } finally {
        await dom.cleanup();
      }
    }
  });
});

function getTabbableElementsInside(container: MockElement, doc: MockDocument): MockElement[] {
  return getTabbablesInside(container, doc);
}
