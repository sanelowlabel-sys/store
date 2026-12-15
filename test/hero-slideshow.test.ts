import './helpers/register-webp-loader';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { GALLERY_ITEMS, GALLERY_COPY } from '../src/data/gallery-data';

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

  get src(): string {
    return this.attributes.src || '';
  }
  set src(v: string) {
    this.attributes.src = v;
  }

  get alt(): string {
    return this.attributes.alt || '';
  }
  set alt(v: string) {
    this.attributes.alt = v;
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

  focus() {
    if (!this.isConnected) return;
    if (this.disabled || this.hasAttribute('disabled')) return;
    let cur: MockElement | null = this;
    while (cur) {
      if (cur.inert || cur.hasAttribute('inert') || cur.hasAttribute('hidden')) {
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

    const prevFocus = this.ownerDocument.activeElement;
    this.ownerDocument.activeElement = this;
    if (prevFocus && prevFocus !== this.ownerDocument.body) {
      prevFocus.dispatchEvent({
        type: 'focusout',
        bubbles: true,
        cancelable: false,
        relatedTarget: this,
      });
    }
    this.dispatchEvent({
      type: 'focusin',
      bubbles: true,
      cancelable: false,
      relatedTarget: prevFocus,
    });
    this.dispatchEvent({
      type: 'focus',
      bubbles: false,
      cancelable: false,
      relatedTarget: prevFocus,
    });
  }

  dispatchEvent(ev: Record<string, any>): boolean {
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
}

function findElements(
  root: MockNode,
  predicate: (el: MockElement) => boolean,
  out: MockElement[] = []
): MockElement[] {
  for (const child of root.childNodes) {
    if (child instanceof MockElement) {
      if (predicate(child)) out.push(child);
      findElements(child, predicate, out);
    }
  }
  return out;
}

interface HeroTestOptions {
  strictMode?: boolean;
  prefersReducedMotion?: boolean;
}

async function mountHeroDom(
  renderNode: () => React.ReactElement,
  options: HeroTestOptions = {}
) {
  const doc = new MockDocument();
  const rootEl = doc.createElement('div');
  rootEl.id = 'react-root';
  doc.body.appendChild(rootEl);

  let currentReducedMotion = Boolean(options.prefersReducedMotion);
  const mediaListeners: Array<(ev: { matches: boolean; media: string }) => void> = [];
  const winListeners: Record<string, Array<(ev: any) => void>> = {};

  interface TimerEntry {
    id: number;
    fn: () => void;
    runAt: number;
    kind: 'timeout' | 'interval';
    intervalMs?: number;
  }
  let nowMs = 0;
  let nextTimerId = 1;
  const activeTimers = new Map<number, TimerEntry>();
  let intervalCreateCount = 0;

  const mockWindow: any = {
    document: doc,
    HTMLIFrameElement: class {},
    location: { pathname: '/', search: '' },
    matchMedia: (query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? currentReducedMotion : false,
      media: query,
      addEventListener: (_type: string, fn: (ev: any) => void) => {
        mediaListeners.push(fn);
      },
      removeEventListener: (_type: string, fn: (ev: any) => void) => {
        const idx = mediaListeners.indexOf(fn);
        if (idx !== -1) mediaListeners.splice(idx, 1);
      },
    }),
    addEventListener: (type: string, fn: (ev: any) => void) => {
      (winListeners[type] ||= []).push(fn);
    },
    removeEventListener: (type: string, fn: (ev: any) => void) => {
      winListeners[type] = (winListeners[type] || []).filter((h) => h !== fn);
    },
    dispatchEvent: (ev: any) => {
      for (const fn of [...(winListeners[ev.type] || [])]) {
        fn(ev);
      }
      return !ev.defaultPrevented;
    },
  };
  doc.defaultView = mockWindow;
  (doc as any).hidden = false;
  (doc as any).visibilityState = 'visible';

  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevActEnv = (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
  const prevSetTimeout = globalThis.setTimeout;
  const prevClearTimeout = globalThis.clearTimeout;
  const prevSetInterval = globalThis.setInterval;
  const prevClearInterval = globalThis.clearInterval;

  (globalThis as any).window = mockWindow;
  (globalThis as any).document = doc;
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.setTimeout = ((fn: () => void, ms = 0) => {
    const id = nextTimerId++;
    activeTimers.set(id, { id, fn, runAt: nowMs + (Number(ms) || 0), kind: 'timeout' });
    return id as unknown as ReturnType<typeof setTimeout>;
  }) as typeof setTimeout;
  globalThis.clearTimeout = ((id: unknown) => {
    activeTimers.delete(Number(id));
  }) as typeof clearTimeout;
  globalThis.setInterval = ((fn: () => void, ms = 0) => {
    intervalCreateCount += 1;
    const id = nextTimerId++;
    const intervalMs = Math.max(1, Number(ms) || 0);
    activeTimers.set(id, { id, fn, runAt: nowMs + intervalMs, kind: 'interval', intervalMs });
    return id as unknown as ReturnType<typeof setInterval>;
  }) as typeof setInterval;
  globalThis.clearInterval = ((id: unknown) => {
    activeTimers.delete(Number(id));
  }) as typeof clearInterval;

  const { createRoot } = await import('react-dom/client');
  const root = createRoot(rootEl as unknown as Element);

  const wrap = (node: React.ReactElement) =>
    options.strictMode ? React.createElement(React.StrictMode, null, node) : node;

  await React.act(async () => {
    root.render(wrap(renderNode()));
  });

  const getById = (id: string) =>
    findElements(doc.body, (el) => el.id === id)[0] || null;
  const getAllByTag = (tag: string) =>
    findElements(doc.body, (el) => el.tagName === tag.toUpperCase());

  const click = async (el: MockElement) => {
    await React.act(async () => {
      el.dispatchEvent({ type: 'pointerdown', bubbles: true, cancelable: true, button: 0 });
      el.dispatchEvent({ type: 'mousedown', bubbles: true, cancelable: true, button: 0 });
      el.focus();
      el.dispatchEvent({ type: 'mouseup', bubbles: true, cancelable: true, button: 0 });
      el.dispatchEvent({
        type: 'click',
        bubbles: true,
        cancelable: true,
        button: 0,
      });
    });
  };

  const touchTap = async (el: MockElement) => {
    await React.act(async () => {
      const touch = { clientX: 100, clientY: 100 };
      el.dispatchEvent({
        type: 'touchstart',
        bubbles: true,
        cancelable: true,
        touches: [touch],
        changedTouches: [touch],
      });
      el.focus();
      el.dispatchEvent({
        type: 'touchend',
        bubbles: true,
        cancelable: true,
        touches: [],
        changedTouches: [touch],
      });
      el.dispatchEvent({
        type: 'click',
        bubbles: true,
        cancelable: true,
        button: 0,
      });
    });
  };

  const hover = async (el: MockElement, hovered: boolean) => {
    await React.act(async () => {
      el.dispatchEvent({
        type: hovered ? 'mouseover' : 'mouseout',
        bubbles: true,
        cancelable: true,
        relatedTarget: doc.body,
      });
    });
  };

  const setTabHidden = async (hidden: boolean) => {
    (doc as any).hidden = hidden;
    (doc as any).visibilityState = hidden ? 'hidden' : 'visible';
    await React.act(async () => {
      for (const entry of [...(doc.listeners['visibilitychange'] || [])]) {
        entry.fn({ type: 'visibilitychange', target: doc, currentTarget: doc });
      }
    });
  };

  const focusEl = async (el: MockElement) => {
    await React.act(async () => {
      el.focus();
    });
  };

  const pressKey = async (
    el: MockElement,
    key: string,
    opts?: { isComposing?: boolean; keyCode?: number; metaKey?: boolean; ctrlKey?: boolean }
  ) => {
    await React.act(async () => {
      el.dispatchEvent({
        type: 'keydown',
        key,
        keyCode: opts?.keyCode,
        isComposing: Boolean(opts?.isComposing),
        metaKey: Boolean(opts?.metaKey),
        ctrlKey: Boolean(opts?.ctrlKey),
        bubbles: true,
        cancelable: true,
      });
    });
  };

  const swipe = async (
    el: MockElement,
    start: { x: number; y: number },
    end: { x: number; y: number },
    optionsSwipe: { touchCount?: number } = {}
  ) => {
    const touchCount = optionsSwipe.touchCount ?? 1;
    const touches = Array.from({ length: touchCount }, (_, i) => ({
      clientX: start.x + i * 20,
      clientY: start.y + i * 20,
    }));
    await React.act(async () => {
      el.dispatchEvent({
        type: 'touchstart',
        bubbles: true,
        cancelable: true,
        touches,
        changedTouches: [touches[0]],
      });
    });
    await React.act(async () => {
      el.dispatchEvent({
        type: 'touchend',
        bubbles: true,
        cancelable: true,
        touches: [],
        changedTouches: [{ clientX: end.x, clientY: end.y }],
      });
    });
  };

  const setReducedMotion = async (matches: boolean) => {
    currentReducedMotion = matches;
    await React.act(async () => {
      for (const fn of [...mediaListeners]) {
        fn({ matches, media: '(prefers-reduced-motion: reduce)' });
      }
    });
  };

  const advanceMs = async (ms: number) => {
    const target = nowMs + ms;
    while (true) {
      let due: TimerEntry | null = null;
      for (const entry of activeTimers.values()) {
        if (entry.runAt <= target && (!due || entry.runAt < due.runAt)) {
          due = entry;
        }
      }
      if (!due) break;
      nowMs = due.runAt;
      if (due.kind === 'timeout') {
        activeTimers.delete(due.id);
      } else {
        due.runAt = nowMs + (due.intervalMs || 1);
      }
      await React.act(async () => {
        due!.fn();
      });
    }
    nowMs = target;
  };

  const unmount = async () => {
    await React.act(async () => {
      root.unmount();
    });
  };

  const cleanup = async () => {
    await unmount();
    globalThis.setTimeout = prevSetTimeout;
    globalThis.clearTimeout = prevClearTimeout;
    globalThis.setInterval = prevSetInterval;
    globalThis.clearInterval = prevClearInterval;
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = prevActEnv;
  };

  return {
    doc,
    activeTimers,
    get intervalCreateCount() {
      return intervalCreateCount;
    },
    mediaListeners,
    getById,
    getAllByTag,
    click,
    touchTap,
    hover,
    setTabHidden,
    focusEl,
    pressKey,
    swipe,
    setReducedMotion,
    advanceMs,
    unmount,
    cleanup,
  };
}

describe('HeroBanner full-width editorial slideshow & overlay CTAs (MockDocument, StrictMode)', () => {
  it('1. Renders full-width hero with navy gradient overlay copy, both CTAs, supporting labels, qualification, and no removed UI', async () => {
    const { HeroBanner } = await import('../src/components/HeroBanner');
    let catalogClicks = 0;
    let trackOrderClicks = 0;

    const dom = await mountHeroDom(
      () =>
        React.createElement(HeroBanner, {
          onScrollToCatalog: () => {
            catalogClicks += 1;
          },
          onOpenTrackOrder: () => {
            trackOrderClicks += 1;
          },
        }),
      { strictMode: true }
    );

    try {
      const section = dom.getById('hero-look-slideshow')!;
      assert.ok(section.className.includes('w-full'), 'Hero must span full viewport width');
      assert.ok(section.className.includes('bg-[#0f172a]'), 'Hero must use unified navy canvas without contrasting pale stage strip');
      assert.ok(!section.className.includes('bg-[#f8fafc]'), 'Hero must not have contrasting pale background');
      assert.ok(section.className.includes('touch-pan-y'), 'Hero must allow vertical page scrolling');
      assert.equal(section.getAttribute('role'), 'region');
      assert.equal(section.getAttribute('aria-roledescription'), 'carousel');

      const heroText = dom.doc.body.textContent;
      assert.ok(heroText.includes('Music-inspired style.'));
      assert.ok(heroText.includes('Sanelow accessories.'));
      assert.ok(
        heroText.includes(
          'Explore graphic tops, layers, and accessories from Sanelow. View each product’s available sizes, colours, and details to find your next favourite.'
        )
      );
      assert.ok(heroText.includes('Explore the collection'));
      assert.ok(heroText.includes('Track An Order'));
      assert.ok(heroText.includes('Browse the collection'));
      assert.ok(heroText.includes('Delivery options at checkout'));
      assert.ok(heroText.includes('View product details'));
      assert.ok(heroText.includes(GALLERY_COPY.discreetNote));

      // Verify removed eyebrow, look indicators, and gallery CTA remain absent; verify discreet icon-only Pause/Play control
      const lowerText = heroText.toLowerCase();
      assert.equal(lowerText.includes('sanelow music group merch'), false);
      assert.equal(lowerText.includes('south africa'), false);
      assert.equal(lowerText.includes('sanelow studio editorial'), false);
      assert.equal(lowerText.includes('view gallery'), false);
      assert.equal(lowerText.includes('pause'), false, 'No visible Pause label should appear');
      assert.equal(lowerText.includes('play'), false, 'No visible Play label should appear');
      assert.equal(lowerText.includes('look 01'), false);
      assert.equal(lowerText.includes('1 / 23'), false);
      assert.equal(dom.getById('hero-view-gallery-btn'), null);
      assert.equal(dom.getById('hero-slide-look-label'), null);
      assert.equal(dom.getById('hero-slide-counter'), null);

      const toggleBtn = dom.getById('hero-slide-toggle-btn')!;
      assert.ok(toggleBtn, 'Discreet pause/play toggle button must render beside navigation controls');
      assert.equal(toggleBtn.textContent.trim(), '', 'Toggle button must be icon-only with no visible text');
      assert.equal(toggleBtn.getAttribute('aria-label'), 'Pause slideshow');
      assert.equal(toggleBtn.getAttribute('aria-pressed'), 'false');
      assert.ok(
        toggleBtn.className.includes('min-w-[44px]') && toggleBtn.className.includes('min-h-[44px]'),
        'Toggle button must meet minimum 44px touch target'
      );
      const prevBtn = dom.getById('hero-slide-prev-btn')!;
      const nextBtn = dom.getById('hero-slide-next-btn')!;
      const controlsRow = toggleBtn.parentElement!;
      assert.ok(
        controlsRow.className.includes('gap-2') &&
          controlsRow.className.includes('justify-start') &&
          controlsRow.className.includes('md:justify-end') &&
          controlsRow.className.includes('md:bottom-5') &&
          controlsRow.className.includes('md:right-6'),
        'Controls row must use >=8px gap (gap-2), left-aligned mobile grouping, and preserved desktop bottom-right placement'
      );
      assert.ok(
        prevBtn.className.includes('order-1') && prevBtn.className.includes('md:order-none'),
        'Previous arrow stays first on mobile left and restores DOM order on desktop'
      );
      assert.ok(
        toggleBtn.className.includes('order-2') &&
          toggleBtn.className.includes('md:order-none') &&
          !toggleBtn.className.includes('absolute') &&
          !toggleBtn.className.includes('top-[156px]') &&
          !toggleBtn.className.includes('right-2'),
        'Pause/Play sits beside left Previous arrow on mobile rather than absolute bottom-right'
      );
      assert.ok(
        nextBtn.className.includes('order-3') &&
          nextBtn.className.includes('md:order-none') &&
          nextBtn.className.includes('ml-auto') &&
          nextBtn.className.includes('md:ml-0'),
        'Next arrow stays pushed to right on mobile and restores desktop grouping at md+'
      );
      assert.equal(
        findElements(section, (el) => el.hasAttribute('aria-live')).length,
        0,
        'Autoplay carousel must not repeatedly announce slide changes with aria-live'
      );

      // Single active slide URL fetched upfront: ambient studio backdrop + crisp foreground portrait share the same URL
      const imgs = dom.getAllByTag('img');
      assert.equal(imgs.length, 2, 'Hero renders 1 ambient studio backdrop img and 1 crisp portrait img');
      assert.equal(
        new Set(imgs.map((img) => img.src)).size,
        1,
        'Only the single active slide URL may be loaded upfront'
      );

      const backdropImg = imgs.find((img) => img.getAttribute('aria-hidden') === 'true');
      const activeImg = dom.getById('hero-slide-active-image')!;
      assert.ok(backdropImg, 'Ambient blurred studio backdrop img must exist and be aria-hidden');
      assert.equal(backdropImg.getAttribute('alt'), '');
      assert.equal(backdropImg.getAttribute('tabindex'), '-1');
      assert.ok(backdropImg.className.includes('blur-3xl'));
      assert.ok(backdropImg.className.includes('object-cover'));
      assert.ok(backdropImg.className.includes('opacity-100'));

      const imgWrapper = activeImg.parentElement!;
      assert.ok(!imgWrapper.className.includes('px-14'), 'Portrait wrapper must not inset image with pale strip padding');
      assert.ok(!imgWrapper.className.includes('border'), 'Portrait wrapper must not draw frame border');
      assert.ok(!imgWrapper.className.includes('rounded'), 'Portrait wrapper must not draw rounded card corners');
      assert.ok(!imgWrapper.className.includes('shadow'), 'Portrait wrapper must not draw card shadow');
      assert.ok(
        imgWrapper.className.includes('[mask-image:linear-gradient(90deg,transparent_0%,black_6%,black_94%,transparent_100%)]'),
        'Portrait wrapper must softly feather left/right edges into the matching studio backdrop'
      );
      assert.ok(activeImg.className.includes('object-contain'));
      assert.equal(activeImg.getAttribute('width'), '600');
      assert.equal(activeImg.getAttribute('height'), '894');
      assert.equal(activeImg.getAttribute('loading'), 'eager');
      assert.equal(
        activeImg.getAttribute('fetchpriority') ?? activeImg.getAttribute('fetchPriority'),
        'high'
      );

      // Wide desktop image stage + hero-wide multi-stop linear gradient (36% -> 75%) + mobile bottom blend
      const stageEl = backdropImg.parentElement!;
      assert.ok(stageEl.className.includes('md:w-[68%]') && stageEl.className.includes('lg:w-[66%]'));
      assert.ok(stageEl.className.includes('md:pr-[5%]'));

      const desktopScrims = findElements(
        section,
        (el) =>
          el.getAttribute('aria-hidden') === 'true' &&
          el.className.includes(
            'md:bg-[linear-gradient(90deg,#0f172a_0%,#0f172a_36%,rgba(15,23,42,0.88)_47%,rgba(15,23,42,0.52)_58%,rgba(15,23,42,0.16)_68%,rgba(15,23,42,0)_75%)]'
          )
      );
      assert.equal(desktopScrims.length, 1, 'Hero must use a single hero-wide multi-stop desktop gradient');

      const mobileScrims = findElements(
        section,
        (el) =>
          el.getAttribute('aria-hidden') === 'true' &&
          el.className.includes('md:hidden') &&
          el.className.includes('bg-gradient-to-t')
      );
      assert.equal(mobileScrims.length, 1, 'Hero must include an adapted bottom-up mobile gradient');

      // Ensure old narrow edge-mask strips and abrupt from-[#0f172a] gradient are absent
      const allHeroEls = findElements(section, () => true);
      for (const el of allHeroEls) {
        assert.ok(
          !el.className.includes('bg-gradient-to-r from-[#0f172a]'),
          'Abrupt edge-hugging horizontal gradient must be removed'
        );
        assert.ok(
          !(el.className.includes('inset-y-0 left-0') && el.className.includes('w-16')),
          'Narrow dark portrait edge mask must be removed'
        );
      }

      // Overlay CTAs execute wired actions
      await dom.click(dom.getById('hero-shop-catalog-btn')!);
      await dom.click(dom.getById('hero-track-order-btn')!);
      assert.equal(catalogClicks, 1);
      assert.equal(trackOrderClicks, 1);
    } finally {
      await dom.cleanup();
    }
  });

  it('2. Supports manual Previous/Next cycling across all 23 Gallery looks (skipping Look 18), autoplays at 9,000ms without moving focus, and preserves click focus', async () => {
    const { HeroBanner } = await import('../src/components/HeroBanner');

    const dom = await mountHeroDom(
      () =>
        React.createElement('div', null, [
          React.createElement(HeroBanner, {
            key: 'hero',
            onScrollToCatalog: () => {},
            onOpenTrackOrder: () => {},
          }),
          React.createElement('button', { key: 'ext', id: 'outside-btn', type: 'button' }, 'Outside'),
        ]),
      { strictMode: true }
    );

    try {
      const toggleBtn = dom.getById('hero-slide-toggle-btn')!;
      const prevBtn = dom.getById('hero-slide-prev-btn')!;
      const nextBtn = dom.getById('hero-slide-next-btn')!;
      const outsideBtn = dom.getById('outside-btn')!;

      for (const btn of [toggleBtn, prevBtn, nextBtn]) {
        assert.ok(btn.className.includes('min-w-[44px]') && btn.className.includes('min-h-[44px]'));
        assert.ok(btn.className.includes('focus-visible:ring-'));
      }

      const initialSrc = dom.getById('hero-slide-active-image')!.src;
      assert.ok(initialSrc.includes(GALLERY_ITEMS[0].derivativeFilename));

      // Moving focus outside allows 9s autoplay to advance silently without stealing focus
      await dom.focusEl(outsideBtn);
      await dom.advanceMs(30000);
      assert.ok(
        dom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[3].derivativeFilename),
        '30,000ms should complete three 9,000ms autoplay steps (index 0 -> index 3)'
      );
      assert.equal(dom.doc.activeElement, outsideBtn, 'Autoplay must never steal focus');

      // Click Prev back to index 0, then wrap 0 -> index 22 (Look 24)
      await dom.click(prevBtn);
      await dom.click(prevBtn);
      await dom.click(prevBtn);
      assert.ok(dom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[0].derivativeFilename));
      await dom.click(prevBtn);
      assert.ok(dom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[22].derivativeFilename));
      assert.equal(dom.doc.activeElement, prevBtn, 'Manual navigation must preserve clicked button focus');

      // Next wraps back from index 22 -> index 0
      await dom.click(nextBtn);
      assert.ok(dom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[0].derivativeFilename));
      assert.equal(dom.doc.activeElement, nextBtn);

      // Advance from index 0 to index 16 (Look 17) then 17 (Look 19), confirming Look 18 exclusion
      for (let i = 0; i < 16; i++) {
        await dom.click(nextBtn);
      }
      assert.equal(GALLERY_ITEMS[16].lookNumber, 17);
      assert.ok(dom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[16].derivativeFilename));

      await dom.click(nextBtn);
      assert.equal(GALLERY_ITEMS[17].lookNumber, 19);
      assert.ok(dom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[17].derivativeFilename));
    } finally {
      await dom.cleanup();
    }
  });

  it('3. Supports horizontal touch swipe without breaking vertical page scroll and supports Arrow keys with IME/modifier guards', async () => {
    const { HeroBanner } = await import('../src/components/HeroBanner');

    const dom = await mountHeroDom(
      () =>
        React.createElement(HeroBanner, {
          onScrollToCatalog: () => {},
          onOpenTrackOrder: () => {},
        }),
      { strictMode: true }
    );

    try {
      const section = dom.getById('hero-look-slideshow')!;
      const nextBtn = dom.getById('hero-slide-next-btn')!;

      // Vertical scroll gesture (large dy, small dx) must NOT switch slides
      await dom.swipe(section, { x: 180, y: 120 }, { x: 165, y: 340 });
      assert.ok(dom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[0].derivativeFilename));

      // Small accidental horizontal jitter (< 48px) must NOT switch slides
      await dom.swipe(section, { x: 180, y: 200 }, { x: 150, y: 202 });
      assert.ok(dom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[0].derivativeFilename));

      // Multi-touch gesture must NOT switch slides
      await dom.swipe(section, { x: 240, y: 200 }, { x: 120, y: 205 }, { touchCount: 2 });
      assert.ok(dom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[0].derivativeFilename));

      // Swipe left advances to Look 02; swipe right returns to Look 01
      await dom.swipe(section, { x: 240, y: 200 }, { x: 120, y: 205 });
      assert.ok(dom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[1].derivativeFilename));

      await dom.swipe(section, { x: 120, y: 200 }, { x: 240, y: 208 });
      assert.ok(dom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[0].derivativeFilename));

      // Arrow keys navigate manually without stealing focus, ignoring IME/modifiers
      await dom.focusEl(nextBtn);
      await dom.pressKey(nextBtn, 'ArrowRight', { isComposing: true });
      assert.ok(dom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[0].derivativeFilename));

      await dom.pressKey(nextBtn, 'ArrowRight', { metaKey: true });
      assert.ok(dom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[0].derivativeFilename));

      await dom.pressKey(nextBtn, 'ArrowRight');
      assert.ok(dom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[1].derivativeFilename));
      assert.equal(dom.doc.activeElement, nextBtn);

      await dom.pressKey(nextBtn, 'ArrowLeft');
      assert.ok(dom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[0].derivativeFilename));
      assert.equal(dom.doc.activeElement, nextBtn);
    } finally {
      await dom.cleanup();
    }
  });

  it('4. Keeps outgoing transition slides inert/hidden, honors prefers-reduced-motion, and cleans up timers/listeners on unmount', async () => {
    const { HeroBanner } = await import('../src/components/HeroBanner');

    // Standard motion mode: transition creates temporary inert+aria-hidden outgoing layer that clears after 260ms
    const motionDom = await mountHeroDom(
      () =>
        React.createElement('div', null, [
          React.createElement(HeroBanner, {
            key: 'hero',
            onScrollToCatalog: () => {},
            onOpenTrackOrder: () => {},
          }),
          React.createElement('button', { key: 'ext', id: 'outside-btn', type: 'button' }, 'Outside'),
        ]),
      { strictMode: true, prefersReducedMotion: false }
    );

    try {
      // StrictMode mount schedules exactly 1 autoplay timer (never duplicates)
      assert.equal(motionDom.activeTimers.size, 1, 'StrictMode mount must keep a single active autoplay timer');

      const nextBtn = motionDom.getById('hero-slide-next-btn')!;
      const outsideBtn = motionDom.getById('outside-btn')!;
      await motionDom.click(nextBtn);
      await motionDom.focusEl(outsideBtn);

      const hiddenWrappers = findElements(
        motionDom.doc.body,
        (el) => el.getAttribute('aria-hidden') === 'true' && el.hasAttribute('inert')
      );
      assert.equal(hiddenWrappers.length, 1, 'Outgoing transition slide must be aria-hidden and inert');
      const hiddenImgs = findElements(hiddenWrappers[0], (el) => el.tagName === 'IMG');
      assert.equal(hiddenImgs[0]?.getAttribute('tabindex'), '-1');
      // 1 active autoplay timer + 1 outgoing transition timer
      assert.equal(motionDom.activeTimers.size, 2);

      // Unmounting mid-transition cleans up autoplay timer, pending transition timer, matchMedia listener, and visibility listener
      await motionDom.unmount();
      assert.equal(motionDom.activeTimers.size, 0, 'All autoplay and transition timers must clear on unmount');
      assert.equal(motionDom.mediaListeners.length, 0, 'matchMedia listener must clear on unmount');
      assert.equal(
        (motionDom.doc.listeners['visibilitychange'] || []).length,
        0,
        'visibilitychange listener must clear on unmount'
      );
    } finally {
      await motionDom.cleanup();
    }

    // Reduced-motion mode: starts paused with no autoplay or transition timers
    const reducedDom = await mountHeroDom(
      () =>
        React.createElement(HeroBanner, {
          onScrollToCatalog: () => {},
          onOpenTrackOrder: () => {},
        }),
      { strictMode: true, prefersReducedMotion: true }
    );

    try {
      const img = reducedDom.getById('hero-slide-active-image')!;
      assert.equal(
        img.className.includes('transition-'),
        false,
        'Reduced motion should omit animated transition classes'
      );
      assert.equal(reducedDom.activeTimers.size, 0, 'Reduced motion must start paused with zero timers');

      await reducedDom.click(reducedDom.getById('hero-slide-next-btn')!);
      assert.ok(reducedDom.getById('hero-slide-active-image')!.src.includes(GALLERY_ITEMS[1].derivativeFilename));
      assert.equal(reducedDom.activeTimers.size, 0, 'Reduced motion must skip crossfade timers and stay paused');

      await reducedDom.unmount();
      assert.equal(reducedDom.mediaListeners.length, 0);
      assert.equal((reducedDom.doc.listeners['visibilitychange'] || []).length, 0);
    } finally {
      await reducedDom.cleanup();
    }
  });

  it('5. Syncs ambient studio backdrop and uncropped portrait across light and dark Gallery outfits without loading extra slides', async () => {
    const { HeroBanner } = await import('../src/components/HeroBanner');

    const dom = await mountHeroDom(
      () =>
        React.createElement(HeroBanner, {
          onScrollToCatalog: () => {},
          onOpenTrackOrder: () => {},
        }),
      { strictMode: true }
    );

    try {
      const nextBtn = dom.getById('hero-slide-next-btn')!;
      const lightAndDarkCheckpoints: Array<{ index: number; lookNumber: number; tone: 'light' | 'dark' }> = [
        { index: 0, lookNumber: 1, tone: 'light' },
        { index: 2, lookNumber: 3, tone: 'dark' },
        { index: 3, lookNumber: 4, tone: 'light' },
        { index: 7, lookNumber: 8, tone: 'dark' },
        { index: 9, lookNumber: 10, tone: 'light' },
        { index: 15, lookNumber: 16, tone: 'dark' },
        { index: 20, lookNumber: 22, tone: 'light' },
        { index: 22, lookNumber: 24, tone: 'dark' },
      ];

      let currentStep = 0;
      for (const checkpoint of lightAndDarkCheckpoints) {
        while (currentStep < checkpoint.index) {
          await dom.click(nextBtn);
          await dom.advanceMs(300);
          currentStep += 1;
        }

        const expectedItem = GALLERY_ITEMS[checkpoint.index];
        assert.equal(expectedItem.lookNumber, checkpoint.lookNumber);

        const activeImg = dom.getById('hero-slide-active-image')!;
        const imgs = dom.getAllByTag('img');
        assert.equal(imgs.length, 2, `Settled ${checkpoint.tone} Look ${checkpoint.lookNumber} must have backdrop + active img`);
        assert.equal(
          new Set(imgs.map((img) => img.src)).size,
          1,
          `Look ${checkpoint.lookNumber} backdrop and foreground must reference identical derivative URL`
        );
        assert.ok(activeImg.src.includes(expectedItem.derivativeFilename));
        assert.ok(activeImg.className.includes('object-contain'));
        assert.equal(activeImg.getAttribute('width'), String(expectedItem.width));
        assert.equal(activeImg.getAttribute('height'), String(expectedItem.height));
      }
    } finally {
      await dom.cleanup();
    }
  });

  it('6. Autoplays strictly at 9,000ms, loops all 23 Gallery items, and resets full 9,000ms interval on manual navigation unless paused', async () => {
    const { HeroBanner } = await import('../src/components/HeroBanner');

    const dom = await mountHeroDom(
      () =>
        React.createElement('div', null, [
          React.createElement(HeroBanner, {
            key: 'hero',
            onScrollToCatalog: () => {},
            onOpenTrackOrder: () => {},
          }),
          React.createElement('button', { key: 'ext', id: 'outside-btn', type: 'button' }, 'Outside'),
        ]),
      { strictMode: true }
    );

    try {
      const activeSrc = () => dom.getById('hero-slide-active-image')!.src;
      const section = dom.getById('hero-look-slideshow')!;
      const nextBtn = dom.getById('hero-slide-next-btn')!;
      const prevBtn = dom.getById('hero-slide-prev-btn')!;
      const toggleBtn = dom.getById('hero-slide-toggle-btn')!;
      const outsideBtn = dom.getById('outside-btn')!;

      // Exact 9,000ms boundary check: no advance at 8,999ms, 1 advance at 9,000ms
      assert.ok(activeSrc().includes(GALLERY_ITEMS[0].derivativeFilename));
      await dom.advanceMs(8999);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[0].derivativeFilename), 'Must not advance before 9,000ms');

      await dom.advanceMs(1);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[1].derivativeFilename), 'Must advance one slide at exactly 9,000ms');

      // Loop through remaining slides (index 1 -> index 22 -> wrap to index 0)
      for (let idx = 2; idx < GALLERY_ITEMS.length; idx++) {
        await dom.advanceMs(9000);
        assert.ok(activeSrc().includes(GALLERY_ITEMS[idx].derivativeFilename));
      }
      assert.ok(activeSrc().includes(GALLERY_ITEMS[22].derivativeFilename));
      await dom.advanceMs(9000);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[0].derivativeFilename), 'Autoplay must wrap from index 22 back to index 0');

      // Manual button click navigates immediately, suspends while button retains focus, and restarts a full 9,000ms interval once focus clears
      await dom.advanceMs(5000);
      await dom.click(nextBtn);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[1].derivativeFilename));
      await dom.advanceMs(9500);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[1].derivativeFilename), 'Pointer focus on control must keep autoplay suspended');
      await dom.focusEl(outsideBtn);
      await dom.advanceMs(8999);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[1].derivativeFilename), 'Clearing focus after manual click must run full 9,000ms interval');
      await dom.advanceMs(1);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[2].derivativeFilename));

      // Touch swipe navigation restarts a full 9,000ms interval
      await dom.advanceMs(6000);
      await dom.swipe(section, { x: 240, y: 200 }, { x: 120, y: 204 });
      assert.ok(activeSrc().includes(GALLERY_ITEMS[3].derivativeFilename));
      await dom.advanceMs(8999);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[3].derivativeFilename), 'Swipe must reset full 9,000ms interval');
      await dom.advanceMs(1);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[4].derivativeFilename));

      // Manual navigation while explicitly paused does NOT restart autoplay
      await dom.click(toggleBtn);
      assert.equal(toggleBtn.getAttribute('aria-pressed'), 'true');
      await dom.click(prevBtn);
      await dom.focusEl(outsideBtn);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[3].derivativeFilename));
      await dom.advanceMs(27000);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[3].derivativeFilename), 'Paused slideshow must stay paused after manual navigation');
    } finally {
      await dom.cleanup();
    }
  });

  it('7. Persists explicit pause, suspends/resumes cleanly on hover, keyboard focus, and hidden tab, and starts paused under reduced motion with Play opt-in', async () => {
    const { HeroBanner } = await import('../src/components/HeroBanner');

    const dom = await mountHeroDom(
      () =>
        React.createElement('div', null, [
          React.createElement(HeroBanner, {
            key: 'hero',
            onScrollToCatalog: () => {},
            onOpenTrackOrder: () => {},
          }),
          React.createElement('button', { key: 'ext', id: 'outside-btn', type: 'button' }, 'Outside'),
        ]),
      { strictMode: true }
    );

    try {
      const section = dom.getById('hero-look-slideshow')!;
      const toggleBtn = dom.getById('hero-slide-toggle-btn')!;
      const shopBtn = dom.getById('hero-shop-catalog-btn')!;
      const outsideBtn = dom.getById('outside-btn')!;
      const activeSrc = () => dom.getById('hero-slide-active-image')!.src;

      // 1. Hover suspends temporarily and resumes with fresh 9,000ms interval on leave
      await dom.advanceMs(5000);
      await dom.hover(section, true);
      await dom.advanceMs(25000);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[0].derivativeFilename), 'Hover must suspend autoplay');
      await dom.hover(section, false);
      await dom.advanceMs(8999);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[0].derivativeFilename), 'Unhover must start fresh 9,000ms interval');
      await dom.advanceMs(1);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[1].derivativeFilename));

      // 2. Keyboard focus inside hero suspends temporarily and resumes with fresh 9,000ms interval on exit
      await dom.advanceMs(5000);
      await dom.focusEl(shopBtn);
      await dom.advanceMs(25000);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[1].derivativeFilename), 'Keyboard focus inside hero must suspend autoplay');
      await dom.focusEl(outsideBtn);
      await dom.advanceMs(8999);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[1].derivativeFilename), 'Leaving focus must start fresh 9,000ms interval');
      await dom.advanceMs(1);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[2].derivativeFilename));
      assert.equal(dom.doc.activeElement, outsideBtn);

      // 3. Hidden tab suspends temporarily and resumes with fresh 9,000ms interval on visible
      await dom.advanceMs(5000);
      await dom.setTabHidden(true);
      await dom.advanceMs(25000);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[2].derivativeFilename), 'Hidden tab must suspend autoplay');
      await dom.setTabHidden(false);
      await dom.advanceMs(8999);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[2].derivativeFilename), 'Visible tab must start fresh 9,000ms interval');
      await dom.advanceMs(1);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[3].derivativeFilename));

      // 4. Explicit pause persists across clearing of hover, focus, and tab-hidden until Play is clicked
      await dom.click(toggleBtn);
      assert.equal(toggleBtn.getAttribute('aria-label'), 'Play slideshow');
      assert.equal(toggleBtn.getAttribute('aria-pressed'), 'true');

      await dom.hover(section, true);
      await dom.hover(section, false);
      await dom.focusEl(shopBtn);
      await dom.focusEl(outsideBtn);
      await dom.setTabHidden(true);
      await dom.setTabHidden(false);
      await dom.advanceMs(30000);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[3].derivativeFilename), 'Explicit pause must persist after temporary suspensions clear');

      // Explicit Play resumes rotation once focus leaves hero
      await dom.click(toggleBtn);
      assert.equal(toggleBtn.getAttribute('aria-label'), 'Pause slideshow');
      assert.equal(toggleBtn.getAttribute('aria-pressed'), 'false');
      await dom.advanceMs(15000);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[3].derivativeFilename), 'Pointer focus on toggleBtn keeps rotation suspended until focus leaves hero');
      await dom.focusEl(outsideBtn);
      await dom.advanceMs(8999);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[3].derivativeFilename));
      await dom.advanceMs(1);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[4].derivativeFilename));
    } finally {
      await dom.cleanup();
    }

    // 5. Reduced motion starts paused, and explicit Play enables 9s rotation without animated crossfade
    const reducedDom = await mountHeroDom(
      () =>
        React.createElement('div', null, [
          React.createElement(HeroBanner, {
            key: 'hero',
            onScrollToCatalog: () => {},
            onOpenTrackOrder: () => {},
          }),
          React.createElement('button', { key: 'ext', id: 'outside-btn', type: 'button' }, 'Outside'),
        ]),
      { strictMode: true, prefersReducedMotion: true }
    );

    try {
      const toggleBtn = reducedDom.getById('hero-slide-toggle-btn')!;
      const outsideBtn = reducedDom.getById('outside-btn')!;
      const activeSrc = () => reducedDom.getById('hero-slide-active-image')!.src;

      assert.equal(toggleBtn.getAttribute('aria-label'), 'Play slideshow');
      assert.equal(toggleBtn.getAttribute('aria-pressed'), 'true');
      await reducedDom.advanceMs(25000);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[0].derivativeFilename), 'Reduced motion must start paused');

      // Explicit Play enables 9s rotation while keeping transitions disabled
      await reducedDom.click(toggleBtn);
      assert.equal(toggleBtn.getAttribute('aria-label'), 'Pause slideshow');
      assert.equal(toggleBtn.getAttribute('aria-pressed'), 'false');
      await reducedDom.focusEl(outsideBtn);

      await reducedDom.advanceMs(8999);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[0].derivativeFilename));
      await reducedDom.advanceMs(1);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[1].derivativeFilename), 'Explicit Play must allow 9s rotation under reduced motion');
      assert.equal(reducedDom.getById('hero-slide-active-image')!.className.includes('transition-'), false);

      const hiddenWrappers = findElements(
        reducedDom.doc.body,
        (el) => el.getAttribute('aria-hidden') === 'true' && el.hasAttribute('inert')
      );
      assert.equal(hiddenWrappers.length, 0, 'Reduced motion must not mount animated outgoing transition layer');
    } finally {
      await reducedDom.cleanup();
    }
  });

  it('8. Suspends autoplay on pointer/touch-focused controls, stays suspended across focus movement inside hero, and keeps explicit pause paused after suspension clears', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const heroSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/HeroBanner.tsx'),
      'utf-8'
    );
    assert.equal(
      heroSource.includes('pointerFocusPendingRef'),
      false,
      'HeroBanner.tsx must not bypass focus suspension for pointer/touch input'
    );
    assert.equal(
      heroSource.includes('onPointerDownCapture'),
      false,
      'HeroBanner.tsx must not capture pointer/touch events to skip focus suspension'
    );

    const { HeroBanner } = await import('../src/components/HeroBanner');

    const dom = await mountHeroDom(
      () =>
        React.createElement('div', null, [
          React.createElement(HeroBanner, {
            key: 'hero',
            onScrollToCatalog: () => {},
            onOpenTrackOrder: () => {},
          }),
          React.createElement('button', { key: 'ext', id: 'outside-btn', type: 'button' }, 'Outside'),
        ]),
      { strictMode: true }
    );

    try {
      const section = dom.getById('hero-look-slideshow')!;
      const toggleBtn = dom.getById('hero-slide-toggle-btn')!;
      const prevBtn = dom.getById('hero-slide-prev-btn')!;
      const nextBtn = dom.getById('hero-slide-next-btn')!;
      const shopBtn = dom.getById('hero-shop-catalog-btn')!;
      const trackBtn = dom.getById('hero-track-order-btn')!;
      const outsideBtn = dom.getById('outside-btn')!;
      const activeSrc = () => dom.getById('hero-slide-active-image')!.src;

      // 1. Pointer focus on hero controls suspends autoplay immediately
      await dom.click(nextBtn);
      await dom.advanceMs(300); // settle outgoing transition timer
      assert.ok(activeSrc().includes(GALLERY_ITEMS[1].derivativeFilename));
      assert.equal(dom.doc.activeElement, nextBtn);
      assert.equal(dom.activeTimers.size, 0, 'Pointer focus inside hero must suspend autoplay');
      await dom.advanceMs(25000);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[1].derivativeFilename), 'Autoplay must stay suspended while pointer-focused');

      // 2. Moving focus between hero controls (keyboard and touch) never resumes playback or schedules an interval
      await dom.focusEl(shopBtn);
      assert.equal(dom.doc.activeElement, shopBtn);
      assert.equal(dom.activeTimers.size, 0, 'Moving focus from nextBtn to shopBtn must not resume playback');
      await dom.advanceMs(12000);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[1].derivativeFilename));

      await dom.focusEl(trackBtn);
      assert.equal(dom.doc.activeElement, trackBtn);
      assert.equal(dom.activeTimers.size, 0, 'Moving focus from shopBtn to trackBtn must not resume playback');
      await dom.advanceMs(12000);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[1].derivativeFilename));

      await dom.touchTap(prevBtn);
      await dom.advanceMs(300);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[0].derivativeFilename));
      assert.equal(dom.doc.activeElement, prevBtn);
      assert.equal(dom.activeTimers.size, 0, 'Touch-focused hero control must keep autoplay suspended');
      await dom.advanceMs(25000);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[0].derivativeFilename));

      // Moving focus to toggleBtn via keyboard without clicking keeps suspended
      await dom.focusEl(toggleBtn);
      assert.equal(dom.doc.activeElement, toggleBtn);
      assert.equal(dom.activeTimers.size, 0);
      await dom.advanceMs(15000);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[0].derivativeFilename));

      // 3. Leaving hero restores fresh 9,000ms autoplay
      await dom.focusEl(outsideBtn);
      assert.equal(dom.activeTimers.size, 1, 'Leaving hero resumes autoplay when not explicitly paused');
      await dom.advanceMs(8999);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[0].derivativeFilename));
      await dom.advanceMs(1);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[1].derivativeFilename));
      await dom.advanceMs(300); // settle outgoing transition timer

      // 4. Explicit pause stays paused after moving focus inside hero, leaving hero, hover leave, and visibility return
      await dom.click(toggleBtn);
      assert.equal(toggleBtn.getAttribute('aria-pressed'), 'true');
      await dom.focusEl(shopBtn);
      await dom.hover(section, true);
      await dom.setTabHidden(true);
      await dom.setTabHidden(false);
      await dom.hover(section, false);
      await dom.focusEl(outsideBtn);
      assert.equal(dom.activeTimers.size, 0, 'Explicit pause must not schedule autoplay when suspensions clear');
      await dom.advanceMs(30000);
      assert.ok(activeSrc().includes(GALLERY_ITEMS[1].derivativeFilename), 'Explicit pause must remain paused after all suspensions clear');
    } finally {
      await dom.cleanup();
    }
  });
});
