export interface RestrictionHandle {
  release: () => void;
}

interface InertEntry {
  owners: Set<symbol>;
  hadAttributeBefore: boolean;
  wasPropertyTrueBefore: boolean;
}

interface AriaHiddenEntry {
  owners: Set<symbol>;
  previousValue: string | null;
}

interface ScrollLockEntry {
  owners: Set<symbol>;
  previousOverflow: string;
}

const inertEntries = new WeakMap<HTMLElement, InertEntry>();
const ariaHiddenEntries = new WeakMap<HTMLElement, AriaHiddenEntry>();
const scrollLockEntries = new WeakMap<HTMLElement, ScrollLockEntry>();

function isOrContainsModalDialog(el: HTMLElement): boolean {
  if (
    el.getAttribute?.('role') === 'dialog' &&
    el.getAttribute?.('aria-modal') === 'true'
  ) {
    return true;
  }
  if (typeof el.querySelectorAll === 'function') {
    return el.querySelectorAll('[role="dialog"][aria-modal="true"]').length > 0;
  }
  return false;
}

export function acquireInertRestriction(
  el: HTMLElement,
  owner: symbol = Symbol('inert-owner')
): RestrictionHandle {
  let entry = inertEntries.get(el);
  if (!entry) {
    const hadAttributeBefore = Boolean(el.hasAttribute?.('inert'));
    const wasPropertyTrueBefore = (el as unknown as { inert?: boolean }).inert === true;
    entry = {
      owners: new Set(),
      hadAttributeBefore,
      wasPropertyTrueBefore,
    };
    inertEntries.set(el, entry);
  }

  entry.owners.add(owner);
  if (!el.hasAttribute?.('inert')) {
    el.setAttribute?.('inert', '');
  }
  try {
    if ((el as unknown as { inert?: boolean }).inert !== true) {
      (el as unknown as { inert?: boolean }).inert = true;
    }
  } catch {
    // Ignore read-only inert environments
  }

  let released = false;
  return {
    release: () => {
      if (released) return;
      released = true;

      const current = inertEntries.get(el);
      if (!current) return;
      current.owners.delete(owner);
      if (current.owners.size > 0) return;

      inertEntries.delete(el);
      if (!current.hadAttributeBefore && !current.wasPropertyTrueBefore) {
        el.removeAttribute?.('inert');
        try {
          (el as unknown as { inert?: boolean }).inert = false;
        } catch {
          // Ignore read-only inert environments
        }
      }
    },
  };
}

export function acquireAriaHiddenRestriction(
  el: HTMLElement,
  owner: symbol = Symbol('aria-hidden-owner')
): RestrictionHandle {
  let entry = ariaHiddenEntries.get(el);
  if (!entry) {
    const previousValue = el.getAttribute?.('aria-hidden') ?? null;
    entry = {
      owners: new Set(),
      previousValue,
    };
    ariaHiddenEntries.set(el, entry);
  }

  entry.owners.add(owner);
  if (el.getAttribute?.('aria-hidden') !== 'true') {
    el.setAttribute?.('aria-hidden', 'true');
  }

  let released = false;
  return {
    release: () => {
      if (released) return;
      released = true;

      const current = ariaHiddenEntries.get(el);
      if (!current) return;
      current.owners.delete(owner);
      if (current.owners.size > 0) return;

      ariaHiddenEntries.delete(el);
      if (current.previousValue === null) {
        if (el.getAttribute?.('aria-hidden') === 'true') {
          el.removeAttribute?.('aria-hidden');
        }
      } else {
        el.setAttribute?.('aria-hidden', current.previousValue);
      }
    },
  };
}

export function acquireBodyScrollLock(
  bodyEl: HTMLElement | null | undefined =
    typeof document !== 'undefined' ? document.body : null,
  owner: symbol = Symbol('scroll-lock-owner')
): RestrictionHandle {
  if (!bodyEl || !bodyEl.style) {
    return { release: () => {} };
  }

  let entry = scrollLockEntries.get(bodyEl);
  if (!entry) {
    entry = {
      owners: new Set(),
      previousOverflow: bodyEl.style.overflow,
    };
    scrollLockEntries.set(bodyEl, entry);
  }

  entry.owners.add(owner);
  if (bodyEl.style.overflow !== 'hidden') {
    bodyEl.style.overflow = 'hidden';
  }

  let released = false;
  return {
    release: () => {
      if (released) return;
      released = true;

      const current = scrollLockEntries.get(bodyEl);
      if (!current) return;
      current.owners.delete(owner);
      if (current.owners.size > 0) return;

      scrollLockEntries.delete(bodyEl);
      if (bodyEl.style.overflow === 'hidden') {
        bodyEl.style.overflow = current.previousOverflow;
      }
    },
  };
}

export interface OverlayRestrictionsOptions {
  overlayEl: HTMLElement;
  doc?: Document | null;
  lockScroll?: boolean;
  ownerLabel?: string;
}

export function acquireOverlayRestrictions({
  overlayEl,
  doc = typeof document !== 'undefined' ? document : null,
  lockScroll = true,
  ownerLabel = 'overlay',
}: OverlayRestrictionsOptions): RestrictionHandle {
  const owner = Symbol(ownerLabel);
  const handles: RestrictionHandle[] = [];

  if (doc?.body) {
    let cur: HTMLElement | null = overlayEl;
    while (cur && cur !== doc.body) {
      const parent = cur.parentElement;
      if (!parent) break;
      const siblings = parent.children ? Array.from(parent.children) : [];
      for (const sibling of siblings) {
        if (sibling === cur || sibling.nodeType !== 1) continue;
        const el = sibling as HTMLElement;
        const tag = el.tagName?.toUpperCase();
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK') continue;
        if (isOrContainsModalDialog(el)) continue;

        handles.push(acquireInertRestriction(el, owner));
        handles.push(acquireAriaHiddenRestriction(el, owner));
      }
      cur = parent;
    }

    if (lockScroll) {
      handles.push(acquireBodyScrollLock(doc.body, owner));
    }
  }

  let released = false;
  return {
    release: () => {
      if (released) return;
      released = true;
      for (const handle of handles) {
        handle.release();
      }
    },
  };
}

export type FallbackFocusTarget =
  | HTMLElement
  | null
  | (() => HTMLElement | null | Array<HTMLElement | null>);

export function isElementHiddenOrInert(
  el: HTMLElement,
  stopAt?: HTMLElement | null
): boolean {
  const canComputeStyle =
    typeof window !== 'undefined' && typeof window.getComputedStyle === 'function';

  let cur: HTMLElement | null = el;
  while (cur && cur !== stopAt) {
    if (
      cur.hasAttribute?.('hidden') ||
      (cur as unknown as { hidden?: boolean }).hidden === true ||
      cur.getAttribute?.('aria-hidden') === 'true' ||
      cur.hasAttribute?.('inert') ||
      (cur as unknown as { inert?: boolean }).inert === true ||
      cur.style?.display === 'none' ||
      cur.style?.visibility === 'hidden'
    ) {
      return true;
    }
    if (canComputeStyle) {
      try {
        // Call as a method on window; detaching getComputedStyle throws TypeError: Illegal invocation in browsers.
        const computed = window.getComputedStyle(cur);
        if (computed && (computed.display === 'none' || computed.visibility === 'hidden')) {
          return true;
        }
      } catch {
        // Ignore non-Element or detached computed style lookup failures
      }
    }
    cur = cur.parentElement;
  }
  return false;
}

export function isTabbableElement(el: HTMLElement, container: HTMLElement): boolean {
  if ((el as HTMLButtonElement).disabled || el.hasAttribute?.('disabled')) return false;
  const tag = el.tagName?.toUpperCase();
  if (tag === 'INPUT' && el.getAttribute?.('type') === 'hidden') return false;
  const tabIndexAttr = el.getAttribute?.('tabindex');
  if (tabIndexAttr !== null && tabIndexAttr !== undefined) {
    const parsed = Number(tabIndexAttr);
    if (!Number.isFinite(parsed) || parsed < 0) return false;
  } else {
    const isNativelyTabbable =
      tag === 'BUTTON' ||
      tag === 'INPUT' ||
      tag === 'SELECT' ||
      tag === 'TEXTAREA' ||
      (tag === 'A' && el.hasAttribute?.('href'));
    if (!isNativelyTabbable) return false;
  }
  return !isElementHiddenOrInert(el, container);
}

export function getTabbableElements(container: HTMLElement): HTMLElement[] {
  const candidates: HTMLElement[] =
    typeof container.querySelectorAll === 'function'
      ? (Array.from(
          container.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')
        ) as HTMLElement[])
      : (() => {
          const collected: HTMLElement[] = [];
          const walk = (node: Node) => {
            const children = (node as HTMLElement).children
              ? Array.from((node as HTMLElement).children)
              : Array.from(node.childNodes || []);
            for (const child of children) {
              if (child.nodeType === 1) {
                collected.push(child as HTMLElement);
                walk(child);
              }
            }
          };
          walk(container);
          return collected;
        })();

  return candidates.filter((el) => isTabbableElement(el, container));
}

export function isUsableFocusRestoreTarget(el: HTMLElement, dialogEl: HTMLElement): boolean {
  if (!el || typeof el.focus !== 'function') return false;
  if (typeof document === 'undefined') return false;
  if (el === document.body || el === document.documentElement) return false;
  if (dialogEl.contains(el)) return false;
  if ('isConnected' in el && el.isConnected === false) return false;
  if (document.body && typeof document.body.contains === 'function' && !document.body.contains(el)) {
    return false;
  }
  if ((el as HTMLButtonElement).disabled || el.hasAttribute?.('disabled')) return false;
  if (isElementHiddenOrInert(el)) return false;
  return true;
}

export function findClosestDialog(el: HTMLElement | null): HTMLElement | null {
  let cur: HTMLElement | null = el;
  while (cur) {
    const role = cur.getAttribute?.('role');
    if (role === 'dialog' || role === 'alertdialog') return cur;
    cur = cur.parentElement;
  }
  return null;
}

export function getActiveModalStack(): HTMLElement[] {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') {
    return [];
  }
  const modals = Array.from(
    document.querySelectorAll('[role="dialog"][aria-modal="true"]')
  ) as HTMLElement[];
  return modals.filter(
    (m) => !('isConnected' in m && m.isConnected === false) && !isElementHiddenOrInert(m)
  );
}

export function isModalTopmost(dialogEl: HTMLElement): boolean {
  if (typeof document === 'undefined') return true;
  if ('isConnected' in dialogEl && dialogEl.isConnected === false) return false;
  if (isElementHiddenOrInert(dialogEl)) return false;

  const activeModals = getActiveModalStack();
  const idx = activeModals.indexOf(dialogEl);
  if (idx !== -1) {
    return idx === activeModals.length - 1;
  }

  return activeModals.length === 0;
}

export function hasHigherActiveModal(
  dialogEl: HTMLElement,
  existingUnderlyingModals?: Set<HTMLElement>
): boolean {
  if (typeof document === 'undefined') return false;
  const activeModals = getActiveModalStack();
  const idx = activeModals.indexOf(dialogEl);
  if (idx !== -1) {
    return idx < activeModals.length - 1;
  }
  return activeModals.some(
    (m) =>
      m !== dialogEl &&
      !dialogEl.contains(m) &&
      !(existingUnderlyingModals && existingUnderlyingModals.has(m))
  );
}

export function isDialogStillMountedAndVisible(dialogEl: HTMLElement): boolean {
  const isConnected = !('isConnected' in dialogEl && dialogEl.isConnected === false);
  return isConnected && !isElementHiddenOrInert(dialogEl);
}

