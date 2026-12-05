export interface RouteState {
  view: 'home' | 'product' | 'collection' | 'account' | 'gallery' | 'not-found';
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
  const rawInput = pathnameInput !== undefined ? pathnameInput : window.location.pathname;
  if (typeof rawInput !== 'string') {
    return { view: 'not-found' };
  }

  // Strip query string and fragment before route matching without letting
  // unrecognized paths + query strings silently match the homepage.
  const pathname = rawInput.split('#')[0].split('?')[0];

  if (pathname === '/') {
    return { view: 'home' };
  }

  if (/^\/gallery\/?$/.test(pathname)) return { view: 'gallery' };
  if (/^\/lookbook\/?$/.test(pathname)) return { view: 'gallery' };

  const prodMatch = pathname.match(/^\/products\/([a-zA-Z0-9_\-]+)\/?$/);
  if (prodMatch) return { view: 'product', handle: prodMatch[1] };

  const colMatch = pathname.match(/^\/collections\/([a-zA-Z0-9_\-]+)\/?$/);
  if (colMatch) return { view: 'collection', handle: colMatch[1] };

  if (/^\/account\/orders\/?$/.test(pathname)) {
    return { view: 'account', accountSection: 'orders' };
  }

  const orderDetailMatch = pathname.match(/^\/account\/orders\/([^/]+)\/?$/);
  if (orderDetailMatch) {
    try {
      const decodedOrderId = decodeURIComponent(orderDetailMatch[1]);
      if (!decodedOrderId.trim()) {
        return { view: 'not-found' };
      }
      return {
        view: 'account',
        accountSection: 'order-detail',
        orderId: decodedOrderId,
      };
    } catch {
      return { view: 'not-found' };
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

  return { view: 'not-found' };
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

export interface ClientRobotsContext {
  isPreview: boolean;
  baselineContent: string | null;
}

export function isPreviewClientHost(hostname?: string): boolean {
  const target =
    typeof hostname === 'string'
      ? hostname
      : typeof window !== 'undefined'
      ? window.location.hostname
      : '';
  const cleanHost = target.trim().toLowerCase().split(':')[0];
  if (!cleanHost) return false;
  if (cleanHost === 'localhost' || cleanHost === '127.0.0.1') return true;
  return (
    cleanHost.includes('-git-') ||
    cleanHost.includes('preview') ||
    cleanHost.includes('ais-dev') ||
    cleanHost.endsWith('.vercel.app')
  );
}

export function detectClientRobotsContext(
  hostname?: string,
  initialRobotsContent?: string | null,
  hasServerIndexablePayload: boolean = false
): ClientRobotsContext {
  const normalizedInitial =
    typeof initialRobotsContent === 'string' && initialRobotsContent.trim()
      ? initialRobotsContent.trim()
      : null;
  const lowerInitial = normalizedInitial?.toLowerCase() || '';
  const serverMarkedIndexable =
    lowerInitial.includes('index') && !lowerInitial.includes('noindex');
  const serverMarkedNoIndexOnIndexableRoute =
    hasServerIndexablePayload && lowerInitial.includes('noindex');

  const isPreview =
    !serverMarkedIndexable &&
    (serverMarkedNoIndexOnIndexableRoute || isPreviewClientHost(hostname));

  return {
    isPreview,
    baselineContent: isPreview
      ? 'noindex, nofollow'
      : serverMarkedIndexable
      ? normalizedInitial
      : null,
  };
}

export function resolveClientRobotsDirective(
  options: {
    view: RouteState['view'];
    pageNotFound?: boolean;
  },
  context: ClientRobotsContext
): string | null {
  if (
    options.view === 'not-found' ||
    options.view === 'account' ||
    options.pageNotFound
  ) {
    return 'noindex, nofollow';
  }
  if (context.isPreview) {
    return 'noindex, nofollow';
  }
  return context.baselineContent || 'index, follow';
}

export function setDocumentRobotsMeta(
  content: string,
  createIfMissing: boolean = true,
  doc:
    | Pick<Document, 'querySelector' | 'createElement' | 'head'>
    | undefined = typeof document !== 'undefined' ? document : undefined
): void {
  if (!doc) return;
  let metaRobots = doc.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
  if (!metaRobots) {
    if (!createIfMissing) return;
    metaRobots = doc.createElement('meta');
    metaRobots.name = 'robots';
    doc.head.appendChild(metaRobots);
  }
  metaRobots.content = content;
}

