import React, { useEffect, useRef, useCallback } from 'react';
import {
  X,
  Truck,
  Mail,
  ExternalLink,
  ShieldCheck,
  Package,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import { SHOPIFY_CUSTOMER_ACCOUNT_URL, STORE_CONTACT_EMAIL } from '../lib/shopify';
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

interface TrackOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  customerAccountUrl?: string;
  onOpenCustomerPortal?: () => void;
  fallbackFocusTarget?: FallbackFocusTarget;
}

export const TrackOrderModal: React.FC<TrackOrderModalProps> = ({
  isOpen,
  onClose,
  customerAccountUrl = SHOPIFY_CUSTOMER_ACCOUNT_URL,
  onOpenCustomerPortal: _onOpenCustomerPortal,
  fallbackFocusTarget,
}) => {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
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

    const modalEl = modalRef.current;
    const overlayEl = overlayRef.current;
    if (!modalEl || !overlayEl) return;

    const activeBeforeOpen = document.activeElement as HTMLElement | null;
    if (
      activeBeforeOpen &&
      activeBeforeOpen !== document.body &&
      activeBeforeOpen !== document.documentElement &&
      !modalEl.contains(activeBeforeOpen)
    ) {
      previousFocusRef.current = activeBeforeOpen;
    } else if (
      !activeBeforeOpen ||
      activeBeforeOpen === document.body ||
      activeBeforeOpen === document.documentElement
    ) {
      previousFocusRef.current = null;
    }

    const initialStack = getActiveModalStack();
    const selfIdx = initialStack.indexOf(modalEl);
    const existingUnderlyingModals = new Set<HTMLElement>(
      selfIdx !== -1
        ? initialStack.slice(0, selfIdx)
        : initialStack.filter((m) => m !== modalEl && !modalEl.contains(m))
    );

    const restrictionsHandle = acquireOverlayRestrictions({
      overlayEl,
      doc: document,
      lockScroll: true,
      ownerLabel: 'track-order-modal',
    });

    const moveInitialFocus = () => {
      const closeBtn = closeButtonRef.current;
      if (closeBtn && !closeBtn.disabled && !isElementHiddenOrInert(closeBtn, modalEl)) {
        closeBtn.focus();
        return;
      }
      const tabbables = getTabbableElements(modalEl);
      if (tabbables.length > 0) {
        tabbables[0].focus();
        return;
      }
      modalEl.focus();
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
      if (!isModalTopmost(modalEl)) {
        return;
      }

      if (e.key === 'Escape') {
        const target = e.target as HTMLElement | null;
        const activeEl = document.activeElement as HTMLElement | null;
        const targetDialog = findClosestDialog(target);
        if (targetDialog && targetDialog !== modalEl) {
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
        const tabbables = getTabbableElements(modalEl);
        if (tabbables.length === 0) {
          e.preventDefault();
          modalEl.focus();
          return;
        }

        const activeEl = document.activeElement as HTMLElement | null;
        const first = tabbables[0];
        const last = tabbables[tabbables.length - 1];

        if (!activeEl || !modalEl.contains(activeEl)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
          return;
        }

        if (e.shiftKey) {
          if (activeEl === first || activeEl === modalEl) {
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
      if (modalEl.contains(target)) return;
      if (!isModalTopmost(modalEl)) return;
      const targetDialog = findClosestDialog(target);
      if (targetDialog && targetDialog !== modalEl) return;
      moveInitialFocus();
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('focusin', handleFocusIn);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('focusin', handleFocusIn);

      restrictionsHandle.release();

      // During StrictMode simulated cleanup while still mounted & visible, preserve opener ref without bouncing focus.
      if (isDialogStillMountedAndVisible(modalEl)) {
        return;
      }

      const opener = previousFocusRef.current;
      previousFocusRef.current = null;
      const fallbackResolver = fallbackFocusTargetRef.current;

      if (hasHigherActiveModal(modalEl, existingUnderlyingModals)) {
        return;
      }

      if (opener && isUsableFocusRestoreTarget(opener, modalEl)) {
        opener.focus();
        return;
      }

      const activeModals = getActiveModalStack();
      const remainingModals = activeModals.filter((m) => m !== modalEl && !modalEl.contains(m));
      const topRemainingModal = remainingModals[remainingModals.length - 1];
      if (topRemainingModal) {
        const nextFocusTarget =
          getTabbableElements(topRemainingModal)[0] ||
          (topRemainingModal.tabIndex >= 0 ? topRemainingModal : null);
        nextFocusTarget?.focus();
        return;
      }

      const rawFallback =
        typeof fallbackResolver === 'function' ? fallbackResolver() : fallbackResolver;
      const candidates = Array.isArray(rawFallback) ? rawFallback : [rawFallback];
      for (const candidate of candidates) {
        if (candidate && isUsableFocusRestoreTarget(candidate, modalEl)) {
          candidate.focus();
          return;
        }
      }
    };
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  const isConfigured = Boolean(customerAccountUrl && customerAccountUrl.trim().length > 0);

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 lg:p-8 bg-black/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200"
    >
      <div
        ref={modalRef}
        id="track-order-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="track-order-title"
        tabIndex={-1}
        className="relative w-full max-w-lg rounded-2xl sm:rounded-3xl bg-white border border-[#e2e8f0] text-[#0f172a] p-6 sm:p-8 shadow-2xl space-y-6 my-auto font-sans focus-visible:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#e2e8f0]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center text-red-600">
              <Truck className="w-4 h-4" />
            </div>
            <div>
              <h3 id="track-order-title" className="text-base font-heading font-extrabold text-[#0f172a] uppercase tracking-wider">
                Order Tracking & History
              </h3>
              <p className="text-xs text-[#64748b] font-mono">
                Official Shopify Fulfillment Tracking
              </p>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            id="close-track-order-modal-btn"
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-[#64748b] hover:text-[#0f172a] hover:bg-[#f8fafc] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Primary Method 1: Email Confirmation Order Status Link */}
        <div className="p-4 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0] space-y-2.5 text-xs text-[#64748b] shadow-xs">
          <div className="font-bold text-[#0f172a] flex items-center gap-1.5">
            <Mail className="w-4 h-4 text-red-600 shrink-0" />
            <span>Method 1: Your Order Confirmation Email</span>
          </div>
          <p className="leading-relaxed">
            Your order confirmation email includes a link to view your order status page.
          </p>
          <div className="p-3 rounded-xl bg-white border border-[#e2e8f0] space-y-1.5 text-[11px] font-mono text-[#64748b] shadow-xs">
            <div className="flex items-center gap-2 text-[#0f172a] font-bold">
              <Package className="w-3.5 h-3.5 text-emerald-600" />
              <span>Checking your order email:</span>
            </div>
            <div>1. Open your confirmation email from Sanelow Music.</div>
            <div>2. Select <strong>&ldquo;View your order&rdquo;</strong> to open your order page.</div>
            <div>3. Any available shipment or tracking information for your order will appear there.</div>
          </div>
        </div>

        {/* Method 2: Shopify-Hosted Customer Account */}
        <div className="p-4 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0] space-y-2.5 text-xs text-[#64748b] shadow-xs">
          <div className="font-bold text-[#0f172a] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Method 2: Customer Account</span>
          </div>

          {isConfigured ? (
            <>
              <p className="leading-relaxed">
                Sign in with a one-time email verification code to view your past orders and saved delivery addresses.
              </p>
              <div className="pt-1">
                <a
                  id="track-order-open-account-btn"
                  href={customerAccountUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-red-600 hover:bg-[#b91c1c] text-white text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 motion-reduce:transition-none"
                >
                  <span>Open Shopify Account & Orders</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </>
          ) : (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Order tracking is temporarily unavailable. Check your order emails for any tracking information, or contact us for help.
                </p>
              </div>
              <div>
                <a
                  href={`mailto:${STORE_CONTACT_EMAIL}`}
                  className="inline-flex items-center gap-1.5 font-semibold text-red-700 underline hover:text-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 rounded"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span>{STORE_CONTACT_EMAIL}</span>
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Truth in Logistics Notice */}
        <div className="p-3.5 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] text-[11px] text-[#64748b] space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-[#0f172a]">
            <Clock className="w-3.5 h-3.5 text-[#64748b]" />
            <span>Authentic Tracking Policy</span>
          </div>
          <p className="leading-relaxed">
            Tracking details depend on the shipping method for your order and are only displayed when provided by the carrier.
          </p>
        </div>

        {/* Support Footer */}
        <div className="pt-2 border-t border-[#e2e8f0] flex flex-col sm:flex-row gap-2">
          {isConfigured && (
            <a
              href={customerAccountUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 py-3 px-4 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold uppercase tracking-wider text-center flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 motion-reduce:transition-none"
            >
              <span>Go to Account Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}

          <a
            href={`mailto:${STORE_CONTACT_EMAIL}`}
            className="flex-1 py-3 px-4 rounded-xl border border-[#e2e8f0] hover:border-red-600 text-[#0f172a] text-xs font-mono font-semibold uppercase text-center flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 motion-reduce:transition-none"
          >
            <Mail className="w-3.5 h-3.5 text-red-600" />
            <span>Email Support</span>
          </a>
        </div>
      </div>
    </div>
  );
};
