import React, { useEffect, useRef, useCallback } from 'react';
import { X, Heart, Trash2, ShoppingBag, Info, RefreshCw } from 'lucide-react';
import { Product } from '../types';
import { formatPrice } from '../lib/shopify';
import {
  acquireOverlayRestrictions,
  findClosestDialog,
  getActiveModalStack,
  getTabbableElements,
  hasHigherActiveModal,
  isDialogStillMountedAndVisible,
  isElementHiddenOrInert,
  isModalTopmost,
  isUsableFocusRestoreTarget,
  type FallbackFocusTarget,
} from '../lib/overlay-restrictions';

interface WishlistDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  wishlist: Product[];
  currency?: string;
  onRemoveFromWishlist: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onQuickView: (product: Product) => void;
  isWishlistDisabled?: boolean;
  isSessionVerifying?: boolean;
  onRetrySession?: () => void;
  fallbackFocusTarget?: FallbackFocusTarget;
}

export const WishlistDrawer: React.FC<WishlistDrawerProps> = ({
  isOpen,
  onClose,
  wishlist,
  currency = 'USD',
  onRemoveFromWishlist,
  onAddToCart,
  onQuickView,
  isWishlistDisabled,
  isSessionVerifying = false,
  onRetrySession,
  fallbackFocusTarget,
}) => {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const fallbackFocusTargetRef = useRef<FallbackFocusTarget | undefined>(fallbackFocusTarget);
  if (isOpen) {
    fallbackFocusTargetRef.current = fallbackFocusTarget;
  }

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const handleClose = useCallback(() => {
    onCloseRef.current();
  }, []);

  // Modal dialog focus management, scoped Escape, Tab containment, and background isolation
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const drawerEl = drawerRef.current;
    const overlayEl = overlayRef.current;
    if (!drawerEl || !overlayEl) return;

    const activeBeforeOpen = document.activeElement as HTMLElement | null;
    if (
      activeBeforeOpen &&
      activeBeforeOpen !== document.body &&
      activeBeforeOpen !== document.documentElement &&
      !drawerEl.contains(activeBeforeOpen)
    ) {
      previousFocusRef.current = activeBeforeOpen;
    }

    const initialStack = getActiveModalStack();
    const selfIdx = initialStack.indexOf(drawerEl);
    const existingUnderlyingModals = new Set<HTMLElement>(
      selfIdx !== -1
        ? initialStack.slice(0, selfIdx)
        : initialStack.filter((m) => m !== drawerEl && !drawerEl.contains(m))
    );

    const restrictionsHandle = acquireOverlayRestrictions({
      overlayEl,
      doc: document,
      lockScroll: true,
      ownerLabel: 'wishlist-drawer',
    });

    const moveInitialFocus = () => {
      const closeBtn = closeButtonRef.current;
      if (closeBtn && !closeBtn.disabled && !isElementHiddenOrInert(closeBtn, drawerEl)) {
        closeBtn.focus();
        return;
      }
      const tabbables = getTabbableElements(drawerEl);
      if (tabbables.length > 0) {
        tabbables[0].focus();
        return;
      }
      drawerEl.focus();
    };
    moveInitialFocus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        (e as unknown as { isComposing?: boolean }).isComposing ||
        e.keyCode === 229
      ) {
        return;
      }
      if (!isModalTopmost(drawerEl)) {
        return;
      }

      if (e.key === 'Escape') {
        const target = e.target as HTMLElement | null;
        const activeEl = document.activeElement as HTMLElement | null;
        const targetDialog = findClosestDialog(target);
        if (targetDialog && targetDialog !== drawerEl) {
          return;
        }
        const isDocumentTarget =
          target === document.body ||
          target === document.documentElement ||
          (target as unknown) === document;
        if (target && !overlayEl.contains(target) && !isDocumentTarget) {
          return;
        }
        if (
          target?.getAttribute?.('aria-expanded') === 'true' ||
          activeEl?.getAttribute?.('aria-expanded') === 'true'
        ) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        handleClose();
        return;
      }

      if (e.key === 'Tab') {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const tabbables = getTabbableElements(drawerEl);
        if (tabbables.length === 0) {
          e.preventDefault();
          drawerEl.focus();
          return;
        }

        const activeEl = document.activeElement as HTMLElement | null;
        const first = tabbables[0];
        const last = tabbables[tabbables.length - 1];

        if (!activeEl || !drawerEl.contains(activeEl)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
          return;
        }

        if (e.shiftKey) {
          if (activeEl === first || activeEl === drawerEl) {
            e.preventDefault();
            last.focus();
          }
        } else if (activeEl === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (drawerEl.contains(target)) return;
      if (!isModalTopmost(drawerEl)) return;
      moveInitialFocus();
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('focusin', handleFocusIn);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('focusin', handleFocusIn);

      restrictionsHandle.release();

      // During StrictMode simulated cleanup while still mounted & visible, preserve opener ref without bouncing focus.
      if (isDialogStillMountedAndVisible(drawerEl)) {
        return;
      }

      const opener = previousFocusRef.current;
      previousFocusRef.current = null;
      const fallbackResolver = fallbackFocusTargetRef.current;

      if (hasHigherActiveModal(drawerEl, existingUnderlyingModals)) {
        return;
      }

      if (opener && isUsableFocusRestoreTarget(opener, drawerEl)) {
        opener.focus();
        return;
      }

      const rawFallback =
        typeof fallbackResolver === 'function' ? fallbackResolver() : fallbackResolver;
      const candidates = Array.isArray(rawFallback) ? rawFallback : [rawFallback];
      for (const candidate of candidates) {
        if (candidate && isUsableFocusRestoreTarget(candidate, drawerEl)) {
          candidate.focus();
          return;
        }
      }
    };
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div className="fixed inset-0" onClick={handleClose} />

      <div
        ref={drawerRef}
        id="wishlist-drawer-container"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wishlist-drawer-heading"
        tabIndex={-1}
        className="relative z-10 w-full max-w-md bg-white border-l border-[#e2e8f0] h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-300 text-[#0f172a] font-sans focus-visible:outline-none"
      >
        {/* Header */}
        <div className="p-5 border-b border-[#e2e8f0] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Heart className="w-5 h-5 text-red-600 fill-current" />
            <h2
              id="wishlist-drawer-heading"
              className="text-base font-heading font-extrabold text-[#0f172a] uppercase tracking-wider"
            >
              Saved Merch ({isWishlistDisabled ? '—' : wishlist.length})
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            id="close-wishlist-drawer-btn"
            type="button"
            onClick={handleClose}
            className="p-2 rounded-lg text-[#64748b] hover:text-[#0f172a] hover:bg-[#f8fafc] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Local device storage indicator */}
        <div className="px-5 py-2.5 bg-[#f8fafc] border-b border-[#e2e8f0] text-[11px] font-mono text-[#64748b] flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-[#64748b] shrink-0" />
          <span>Saved locally on this device in your browser.</span>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {isWishlistDisabled ? (
            isSessionVerifying ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
                <div className="w-16 h-16 rounded-full bg-[#f8fafc] border border-[#e2e8f0] flex items-center justify-center text-[#475569] shadow-xs">
                  <RefreshCw className="w-7 h-7 animate-spin" />
                </div>
                <div>
                  <h3 className="text-base font-heading font-extrabold text-[#0f172a]">
                    Verifying account…
                  </h3>
                  <p className="text-xs text-[#64748b] mt-1 max-w-xs leading-relaxed">
                    Checking your customer identity. Saved items are temporarily hidden until confirmed.
                  </p>
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
                <div className="w-16 h-16 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shadow-xs">
                  <Info className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-base font-heading font-extrabold text-[#0f172a]">
                    Session Unresolved
                  </h3>
                  <p className="text-xs text-[#64748b] mt-1 max-w-xs leading-relaxed">
                    Your customer session could not be verified. Saved items remain hidden until confirmed.
                  </p>
                  {onRetrySession && (
                    <button
                      type="button"
                      onClick={onRetrySession}
                      className="mt-3 px-3 py-1.5 rounded-lg bg-[#0f172a] text-white text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Retry Verification
                    </button>
                  )}
                </div>
              </div>
            )
          ) : wishlist.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
              <div className="w-16 h-16 rounded-full bg-[#f8fafc] border border-[#e2e8f0] flex items-center justify-center text-[#64748b] shadow-xs">
                <Heart className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-base font-heading font-extrabold text-[#0f172a]">
                  No saved merch
                </h3>
                <p className="text-xs text-[#64748b] mt-1 max-w-xs leading-relaxed">
                  Tap the heart icon on any drop or collection piece to bookmark it on this device.
                </p>
              </div>
            </div>
          ) : (
            wishlist.map((prod) => (
              <div
                key={prod.id}
                className="p-3.5 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0] hover:border-red-600 transition-colors flex gap-3.5 relative group shadow-xs"
              >
                {/* Thumbnail */}
                <div
                  className="w-20 h-24 rounded-xl overflow-hidden bg-white shrink-0 border border-[#e2e8f0] cursor-pointer"
                  onClick={() => {
                    onClose();
                    onQuickView(prod);
                  }}
                >
                  <img
                    src={prod.images[0]}
                    alt={prod.title}
                    className="w-full h-full object-cover"
                  />
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h4
                        onClick={() => {
                          onClose();
                          onQuickView(prod);
                        }}
                        className="text-xs font-heading font-bold text-[#0f172a] line-clamp-1 hover:text-red-600 cursor-pointer"
                      >
                        {prod.title}
                      </h4>
                      <button
                        type="button"
                        onClick={() => onRemoveFromWishlist(prod)}
                        className="text-[#64748b] hover:text-red-600 p-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 rounded"
                        aria-label="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-[10px] text-[#64748b] font-mono mt-0.5 line-clamp-1">
                      {prod.dropCollection}
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-2 pt-2 border-t border-[#e2e8f0]">
                    <span className="text-xs font-mono font-bold text-red-600">
                      {formatPrice(prod.priceAmount, prod.currencyCode || currency)}
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        onAddToCart(prod);
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-[#b91c1c] text-white text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 motion-reduce:transition-none"
                    >
                      <ShoppingBag className="w-3 h-3" />
                      <span>View & Add</span>
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
