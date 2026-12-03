export interface RouteState {
  view: 'home' | 'product' | 'collection' | 'account' | 'gallery';
  handle?: string;
  accountSection?: 'overview' | 'orders' | 'order-detail' | 'saved' | 'profile';
  orderId?: string;
}

export function buildOrderDetailPath(orderId: string): string {
  const trimmed = typeof orderId === 'string' ? orderId.trim() : '';
  if (!trimmed) {
    return '/account/orders';
  }
  return `/account/orders/${encodeURIComponent(trimmed)}`;
}

export function parseUrlRoute(pathnameInput?: string): RouteState {
  if (pathnameInput === undefined && typeof window === 'undefined') {
    return { view: 'home' };
  }
  const pathname = pathnameInput !== undefined ? pathnameInput : window.location.pathname;

  if (/^\/gallery\/?$/.test(pathname)) return { view: 'gallery' };
  if (/^\/lookbook\/?$/.test(pathname)) return { view: 'gallery' };

  const prodMatch = pathname.match(/^\/products\/([a-zA-Z0-9_\-]+)\/?$/);
  if (prodMatch) return { view: 'product', handle: prodMatch[1] };

  const colMatch = pathname.match(/^\/collections\/([a-zA-Z0-9_\-]+)\/?$/);
  if (colMatch) return { view: 'collection', handle: colMatch[1] };

  if (/^\/account\/orders\/?$/.test(pathname)) {
    return { view: 'account', accountSection: 'orders' };
  }

  const orderDetailMatch = pathname.match(/^\/account\/orders\/([^/]+)$/);
  if (orderDetailMatch) {
    try {
      const decodedOrderId = decodeURIComponent(orderDetailMatch[1]);
      if (!decodedOrderId.trim()) {
        return { view: 'home' };
      }
      return {
        view: 'account',
        accountSection: 'order-detail',
        orderId: decodedOrderId,
      };
    } catch {
      return { view: 'home' };
    }
  }

  if (/^\/account\/saved\/?$/.test(pathname)) {
    return { view: 'account', accountSection: 'saved' };
  }
  if (/^\/account\/profile\/?$/.test(pathname)) {
    return { view: 'account', accountSection: 'profile' };
  }
  if (/^\/account\/?$/.test(pathname)) {
    return { view: 'account', accountSection: 'overview' };
  }

  return { view: 'home' };
}

export interface PopStateWindowTarget {
  location?: Pick<Location, 'pathname'>;
  addEventListener: (type: 'popstate', listener: () => void) => void;
  removeEventListener: (type: 'popstate', listener: () => void) => void;
}

export function bindBrowserPopState(
  onRouteChange: (nextRoute: RouteState) => void,
  targetWindow: PopStateWindowTarget | undefined = typeof window !== 'undefined' ? window : undefined
): () => void {
  if (!targetWindow) return () => {};
  const handlePopState = () => {
    onRouteChange(parseUrlRoute(targetWindow.location?.pathname));
  };
  targetWindow.addEventListener('popstate', handlePopState);
  return () => {
    targetWindow.removeEventListener('popstate', handlePopState);
  };
}
