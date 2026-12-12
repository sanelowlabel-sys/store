import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Navbar } from './components/Navbar';
import { HeroBanner } from './components/HeroBanner';
import { ProductCard } from './components/ProductCard';
import { ProductModal } from './components/ProductModal';
import { ProductPage } from './components/ProductPage';
import { CollectionPage } from './components/CollectionPage';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { WishlistDrawer } from './components/WishlistDrawer';
import { BrandStorySection } from './components/BrandStorySection';
import { Footer } from './components/Footer';
import { FaqModal } from './components/FaqModal';
import { TrackOrderModal } from './components/TrackOrderModal';
import { CustomerPortalModal } from './components/CustomerPortalModal';
import { CustomerDashboard } from './components/CustomerDashboard';
import {
  type RouteState,
  type ClientRobotsContext,
  parseUrlRoute,
  bindBrowserPopState,
  buildOrderDetailPath,
  detectClientRobotsContext,
  resolveClientRobotsDirective,
  setDocumentRobotsMeta,
} from './lib/routes';
import { GalleryPage } from './components/GalleryPage';
import { GALLERY_COPY } from './data/gallery-data';
import { NotFoundPage } from './components/NotFoundPage';
import { MerchLoader, MerchProductSkeleton } from './components/MerchLoader';
import { ShopifySetupBanner } from './components/ShopifySetupBanner';
import {
  createStoreCartCheckoutCoordinator,
  type AddToCartResult,
  type StoreCartCheckoutCoordinator,
  type StoreCartState,
} from './lib/checkout-prep';

import {
  Product,
  Category,
  ShopifyCart,
  ShopifyVariant,
  ShopifyCollection,
  CustomerSession,
} from './types';
import {
  fetchLiveCatalogue,
  fetchProductByHandle,
  fetchCollectionByHandle,
  getOrCreateShopifyCart,
  getShopifyCart,
  addLinesToCart,
  updateLineInCart,
  removeLineFromCart,
  applyDiscountToCart,
  SHOPIFY_STORE_DOMAIN,
  SHOPIFY_CUSTOMER_ACCOUNT_URL,
  ENABLE_CUSTOM_CUSTOMER_ACCOUNTS,
  DEFAULT_CURRENCY,
  WishlistScope,
  WishlistState,
  WishlistTransitionResult,
  WishlistAction,
  WishlistListener,
  WishlistStorageAdapter,
  GUEST_WISHLIST_STORAGE_KEY,
  getWishlistStorageKey,
  loadWishlistForScope,
  saveWishlistForScope,
  getWishlistNotificationMessage,
  applyWishlistToggle,
  wishlistReducer,
  executeWishlistToggle,
  WishlistCoordinator,
  createWishlistCoordinator,
  defaultWishlistCoordinator,
  type SessionVerificationStatus,
  type SessionVerificationTrigger,
  type SessionVerificationState,
  SessionVerificationCoordinator,
  createSessionVerificationCoordinator,
  defaultSessionCoordinator,
  TabReturnTracker,
  bindBrowserSessionSync,
  broadcastCrossTabSessionInvalidation,
} from './lib/shopify';

export {
  type WishlistScope,
  type WishlistState,
  type WishlistTransitionResult,
  type WishlistAction,
  type WishlistListener,
  type WishlistStorageAdapter,
  GUEST_WISHLIST_STORAGE_KEY,
  getWishlistStorageKey,
  loadWishlistForScope,
  saveWishlistForScope,
  getWishlistNotificationMessage,
  applyWishlistToggle,
  wishlistReducer,
  executeWishlistToggle,
  WishlistCoordinator,
  createWishlistCoordinator,
  defaultWishlistCoordinator,
  type SessionVerificationStatus,
  type SessionVerificationTrigger,
  type SessionVerificationState,
  SessionVerificationCoordinator,
  createSessionVerificationCoordinator,
  defaultSessionCoordinator,
  TabReturnTracker,
  bindBrowserSessionSync,
  broadcastCrossTabSessionInvalidation,
  type RouteState,
  parseUrlRoute,
  bindBrowserPopState,
  buildOrderDetailPath,
};

import {
  Filter,
  ChevronDown,
  Flame,
  Scissors,
  RefreshCw,
  ShoppingBag,
  ArrowLeft,
} from 'lucide-react';



export default function App() {
  // App initialization loader
  const [isInitialLoading, setIsInitialLoading] = useState(true);

  // Routing State
  const [route, setRoute] = useState<RouteState>(parseUrlRoute);
  const [activeProductPage, setActiveProductPage] = useState<Product | null>(null);
  const [activeCollectionPage, setActiveCollectionPage] = useState<ShopifyCollection | null>(null);
  const [pageLoading, setPageLoading] = useState(false);
  const [pageNotFound, setPageNotFound] = useState(() => parseUrlRoute().view === 'not-found');
  const clientRobotsContextRef = useRef<ClientRobotsContext | null>(null);
  if (!clientRobotsContextRef.current && typeof document !== 'undefined') {
    const initialRobotsEl = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    const initialData = (window as unknown as { __INITIAL_DATA__?: { type?: string } }).__INITIAL_DATA__;
    const hasServerIndexablePayload =
      initialData?.type === 'product' ||
      initialData?.type === 'collection' ||
      initialData?.type === 'gallery';
    clientRobotsContextRef.current = detectClientRobotsContext(
      window.location.hostname,
      initialRobotsEl?.content,
      hasServerIndexablePayload
    );
  }

  // Live Shopify Storefront State
  const [products, setProducts] = useState<Product[]>([]);
  const [isConfigured, setIsConfigured] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [isRefreshingCatalog, setIsRefreshingCatalog] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [isCatalogueTruncated, setIsCatalogueTruncated] = useState(false);

  // Shopify Cart State (managed by authoritative StoreCartCheckoutCoordinator)
  const cartCoordinatorRef = useRef<StoreCartCheckoutCoordinator | null>(null);
  if (!cartCoordinatorRef.current) {
    cartCoordinatorRef.current = createStoreCartCheckoutCoordinator({
      fetchCart: getShopifyCart,
      getOrCreateCart: getOrCreateShopifyCart,
      addLines: addLinesToCart,
      updateLine: updateLineInCart,
      removeLine: removeLineFromCart,
      applyDiscount: applyDiscountToCart,
    });
  }
  const [cartState, setCartState] = useState<StoreCartState>(() =>
    cartCoordinatorRef.current!.getState()
  );
  const shopifyCart = cartState.cart;
  const isCartLoading = cartState.isLoading;

  useEffect(() => {
    const coordinator = cartCoordinatorRef.current;
    if (!coordinator) return;
    coordinator.setOnNotify((msg) => showToast(msg));
    setCartState(coordinator.getState());
    return coordinator.subscribe(setCartState);
  }, []);

  // Navigation & Filtering State
  const [currentCategory, setCurrentCategory] = useState<Category>('all');
  const [currency, setCurrency] = useState<string>(DEFAULT_CURRENCY);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOption, setSortOption] = useState<'featured' | 'price-asc' | 'price-desc' | 'title'>('featured');
  const [onlyDrop26, setOnlyDrop26] = useState(false);
  const [onlyUnderThreshold, setOnlyUnderThreshold] = useState(false); // Under R1,000
  const [onlyInStock, setOnlyInStock] = useState(false);

  // Modals & Drawers State
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isFaqOpen, setIsFaqOpen] = useState(false);
  const [isTrackOrderOpen, setIsTrackOrderOpen] = useState(false);
  const [isCustomerPortalOpen, setIsCustomerPortalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [productModalSource, setProductModalSource] = useState<'wishlist-drawer' | null>(null);

  const getWishlistFallbackFocusTarget = useCallback(() => {
    if (typeof document === 'undefined') return null;
    return [
      document.getElementById('wishlist-drawer-btn'),
      document.getElementById('mobile-menu-btn'),
    ];
  }, []);

  const getCartFallbackFocusTarget = useCallback(() => {
    if (typeof document === 'undefined') return null;
    return [
      document.getElementById('cart-drawer-btn'),
      document.getElementById('mobile-menu-btn'),
    ];
  }, []);

  const handleViewBagFromModal = useCallback(() => {
    setSelectedProduct(null);
    setProductModalSource(null);
    setIsCartOpen(true);
  }, []);

  useEffect(() => {
    if (!selectedProduct) {
      setProductModalSource(null);
    }
  }, [selectedProduct]);

  // Authenticated Shopify Customer Session State (managed by authoritative SessionVerificationCoordinator)
  const [sessionVerifState, setSessionVerifState] = useState<SessionVerificationState>(() =>
    defaultSessionCoordinator.getState()
  );
  const isLogoutInProgressRef = useRef<boolean>(defaultSessionCoordinator.getState().isLogoutInProgress);
  isLogoutInProgressRef.current = sessionVerifState.isLogoutInProgress;

  const customerSession = sessionVerifState.customerSession;
  const sessionStatus = sessionVerifState.sessionStatus;
  const sessionError = sessionVerifState.sessionError;
  const isVerifyingSession = sessionVerifState.isVerifying;

  // Determine active customer ID for isolated wishlist storage
  const activeCustomerId: string | null =
    customerSession?.authenticated &&
    customerSession.customer?.id &&
    typeof customerSession.customer.id === 'string' &&
    customerSession.customer.id.trim()
      ? customerSession.customer.id.trim()
      : null;

  // Confirmed customer scope:
  // - If logout in progress or verification pending -> undefined (hidden & locked)
  // - If sessionStatus is 'authenticated' and valid customer ID -> activeCustomerId (exact string)
  // - If sessionStatus is 'guest' -> null (confirmed guest)
  // - If sessionStatus is 'unresolved' -> undefined (identity unresolved or actively changing)
  const confirmedScope: WishlistScope =
    !isLogoutInProgressRef.current && !isVerifyingSession && sessionStatus === 'authenticated' && activeCustomerId
      ? activeCustomerId
      : !isLogoutInProgressRef.current && !isVerifyingSession && sessionStatus === 'guest'
        ? null
        : undefined;

  // Browser-Local Wishlist: state managed by authoritative WishlistCoordinator
  const [wishlistState, setWishlistState] = useState<WishlistState>(() => defaultWishlistCoordinator.getState());

  useEffect(() => {
    defaultWishlistCoordinator.setOnNotify((msg) => showToast(msg));
    return defaultWishlistCoordinator.subscribe((next) => {
      setWishlistState(next);
    });
  }, []);

  // Render isolation: Do NOT expose wishlistState.items unless identity is settled, not verifying,
  // not logging out, and matches the currently confirmed customer scope.
  const isScopeConfirmed =
    !isLogoutInProgressRef.current &&
    !isVerifyingSession &&
    confirmedScope !== undefined &&
    wishlistState.customerId === confirmedScope;
  const wishlist = isScopeConfirmed ? wishlistState.items : [];
  const isWishlistDisabled = !isScopeConfirmed;

  const handleRetrySession = useCallback(() => {
    void defaultSessionCoordinator.verify('retry');
  }, []);

  useEffect(() => {
    const unsubscribeSession = defaultSessionCoordinator.subscribe((next) => {
      isLogoutInProgressRef.current = next.isLogoutInProgress;
      setSessionVerifState(next);
    });
    setSessionVerifState(defaultSessionCoordinator.getState());

    const unbindBrowserSync = bindBrowserSessionSync(defaultSessionCoordinator);

    return () => {
      unbindBrowserSync();
      unsubscribeSession();
    };
  }, []);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const catalogRef = useRef<HTMLDivElement>(null);
  const lastFetchTimeRef = useRef<number>(0);
  const backoffDelayRef = useRef<number>(60000); // 60s base
  const catalogueVersionRef = useRef<number | null>(null);
  const latestRequestIdRef = useRef<number>(0);
  const productsRef = useRef<Product[]>([]);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // URL Navigation helper & browser Back/Forward synchronization
  const navigateTo = useCallback((path: string) => {
    const currentFullPath = `${window.location.pathname}${window.location.search}`;
    if (currentFullPath !== path) {
      window.history.pushState({}, '', path);
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    setRoute(parseUrlRoute());
  }, []);

  useEffect(() => {
    return bindBrowserPopState(setRoute);
  }, []);

  // 1. Fetch live catalogue from Shopify
  const loadLiveProducts = useCallback(async (isBackground = false) => {
    const requestId = ++latestRequestIdRef.current;
    const hadExistingCatalogue = productsRef.current.length > 0;

    if (!isBackground) {
      setIsRefreshingCatalog(true);
    }

    try {
      const result = await fetchLiveCatalogue((initialProducts) => {
        // Safeguard 3: Stale request ID guard
        if (requestId !== latestRequestIdRef.current) return;

        // Safeguard 1: On initial load (no existing catalogue), progressively show fetched products
        // If an existing catalogue is already displayed, do NOT replace it with a partial first batch
        if (!hadExistingCatalogue && initialProducts.length > 0) {
          setProducts(initialProducts);
          setIsConfigured(true);
          setCatalogError(null);
        }
      });

      // Safeguard 3: Prevent older requests from overwriting newer catalogue state
      if (requestId !== latestRequestIdRef.current) {
        return;
      }

      lastFetchTimeRef.current = Date.now();

      if (!result.configured) {
        setIsConfigured(false);
        setCatalogError('Products are temporarily unavailable. Please try again.');
        if (!hadExistingCatalogue) {
          setProducts([]);
        }
      } else if (result.errorMessage) {
        // Failed later pages behaviour:
        if (hadExistingCatalogue) {
          // If an existing catalogue is displayed and a background refresh fails on a later page,
          // RETAIN that existing catalogue. Do NOT replace it with the partial refresh result!
          setCatalogError('Products are temporarily unavailable. Please try again.');
          showToast('Products are temporarily unavailable.');
        } else {
          // On initial load without existing catalogue: show partial results if any were fetched
          if (result.products.length > 0) {
            setProducts(result.products);
            setIsCatalogueTruncated(true);
            setCatalogError('Products are temporarily unavailable. Please try again.');
          } else {
            setCatalogError('Products are temporarily unavailable. Please try again.');
          }
        }
        backoffDelayRef.current = Math.min(300000, backoffDelayRef.current * 1.5);
      } else {
        // Replace existing catalogue ONLY after a successful complete refresh
        setIsConfigured(true);
        setCatalogError(null);
        setProducts(result.products);
        setIsCatalogueTruncated(Boolean(result.isTruncated));
        setLastSyncedAt(new Date());
        backoffDelayRef.current = 60000;
      }
    } catch {
      if (requestId === latestRequestIdRef.current) {
        setCatalogError('Products are temporarily unavailable. Please try again.');
      }
    } finally {
      if (requestId === latestRequestIdRef.current) {
        setIsRefreshingCatalog(false);
        setIsInitialLoading(false);
      }
    }
  }, []);

  // Check server-side catalogue version (triggered by Shopify webhooks)
  const checkCatalogueVersion = useCallback(async () => {
    try {
      const res = await fetch('/api/webhooks/shopify', {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(3500),
      });
      if (res.status !== 200) {
        return;
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.toLowerCase().includes('application/json')) {
        return;
      }
      const json = await res.json().catch(() => null);
      if (json && typeof json === 'object' && typeof json.version === 'number') {
        if (catalogueVersionRef.current !== null && json.version > catalogueVersionRef.current) {
          catalogueVersionRef.current = json.version;
          loadLiveProducts(true);
          return;
        }
        catalogueVersionRef.current = json.version;
      }
    } catch {
      // Non-blocking background check: never blocks initial load or periodic refresh
    }
  }, [loadLiveProducts]);

  // 2. Fetch or initialize Shopify Cart (normal shopping initialization/recovery)
  const loadCart = useCallback(async () => {
    await cartCoordinatorRef.current?.loadCart();
  }, []);

  // Handle route change and load specific page data
  useEffect(() => {
    let isCancelled = false;
    // Dismiss any active quick preview modal when navigating
    setSelectedProduct(null);

    const applyRouteRobots = (view: RouteState['view'], isNotFoundFlag: boolean) => {
      const robotsCtx = clientRobotsContextRef.current || {
        isPreview: false,
        baselineContent: null,
      };
      const directive = resolveClientRobotsDirective(
        { view, pageNotFound: isNotFoundFlag },
        robotsCtx
      );
      if (directive) {
        const createIfMissing =
          view === 'not-found' ||
          view === 'account' ||
          isNotFoundFlag ||
          robotsCtx.isPreview;
        setDocumentRobotsMeta(directive, createIfMissing);
      }
    };

    if (route.view === 'product' && route.handle) {
      const matchingLocal = products.find((p) => p.handle === route.handle);
      if (matchingLocal) {
        setActiveProductPage(matchingLocal);
        setActiveCollectionPage(null);
        setPageLoading(false);
        setPageNotFound(false);
        document.title = `${matchingLocal.title} | Sanelow Merchant Store`;
        applyRouteRobots('product', false);
      } else {
        setPageLoading(true);
        fetchProductByHandle(route.handle).then((res) => {
          if (isCancelled) return;
          setPageLoading(false);
          if (res.product) {
            setActiveProductPage(res.product);
            setActiveCollectionPage(null);
            setPageNotFound(false);
            document.title = `${res.product.title} | Sanelow Merchant Store`;
            applyRouteRobots('product', false);
          } else {
            setActiveProductPage(null);
            setActiveCollectionPage(null);
            setPageNotFound(true);
            document.title = 'Piece Not Found | Sanelow Merchant Store';
            applyRouteRobots('product', true);
          }
        });
      }
    } else if (route.view === 'collection' && route.handle) {
      setPageLoading(true);
      fetchCollectionByHandle(route.handle).then((res) => {
        if (isCancelled) return;
        setPageLoading(false);
        if (res.collection) {
          setActiveCollectionPage(res.collection);
          setActiveProductPage(null);
          setPageNotFound(false);
          document.title = `${res.collection.title} | Sanelow Merchant Store`;
          applyRouteRobots('collection', false);
        } else {
          setActiveCollectionPage(null);
          setActiveProductPage(null);
          setPageNotFound(true);
          document.title = 'Collection Not Found | Sanelow Merchant Store';
          applyRouteRobots('collection', true);
        }
      });
    } else if (route.view === 'gallery' || (route.view as string) === 'lookbook') {
      setActiveProductPage(null);
      setActiveCollectionPage(null);
      setPageLoading(false);
      setPageNotFound(false);
      document.title = GALLERY_COPY.pageTitle;
      applyRouteRobots('gallery', false);
    } else if (route.view === 'account') {
      setActiveProductPage(null);
      setActiveCollectionPage(null);
      setPageLoading(false);
      setPageNotFound(false);
      document.title = 'Customer Account & Orders | Sanelow Merchant Store';
      applyRouteRobots('account', false);
    } else if (route.view === 'not-found') {
      setActiveProductPage(null);
      setActiveCollectionPage(null);
      setPageLoading(false);
      setPageNotFound(true);
      document.title = 'Page Not Found | Sanelow Merchant Store';
      applyRouteRobots('not-found', true);
    } else if (route.view === 'home') {
      setActiveProductPage(null);
      setActiveCollectionPage(null);
      setPageLoading(false);
      setPageNotFound(false);
      document.title = 'Sanelow Merchant Store | Official Streetwear & Merch';
      applyRouteRobots('home', false);
    }

    return () => {
      isCancelled = true;
    };
  }, [route, products]);

  // Initial load
  useEffect(() => {
    loadLiveProducts();
    loadCart();
  }, [loadLiveProducts, loadCart]);

  // Periodic Refresh: Refresh every ~60s while page is visible
  useEffect(() => {
    let timerId: NodeJS.Timeout;

    const scheduleRefresh = () => {
      timerId = setTimeout(async () => {
        if (document.visibilityState === 'visible') {
          await loadLiveProducts(true);
        }
        scheduleRefresh();
      }, backoffDelayRef.current);
    };

    scheduleRefresh();
    return () => clearTimeout(timerId);
  }, [loadLiveProducts]);

  // Tab visibility & focus change: re-fetch if tab becomes active and stale (>15s) or version changed
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkCatalogueVersion();
        const timeSinceLastFetch = Date.now() - lastFetchTimeRef.current;
        if (timeSinceLastFetch > 15000) {
          loadLiveProducts(true);
        }
      }
    };

    const handleFocus = () => {
      checkCatalogueVersion();
      const timeSinceLastFetch = Date.now() - lastFetchTimeRef.current;
      if (timeSinceLastFetch > 25000) {
        loadLiveProducts(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [loadLiveProducts, checkCatalogueVersion]);



  // Shopify Cart Operations
  const handleAddToCart = async (
    product: Product,
    variant: ShopifyVariant,
    quantity: number = 1
  ): Promise<AddToCartResult> => {
    if (!cartCoordinatorRef.current) {
      return { success: false };
    }
    try {
      const cart = await cartCoordinatorRef.current.addToCart({
        productTitle: product.title,
        variantId: variant.id,
        variantTitle: variant.title,
        quantity,
      });
      if (
        cart &&
        typeof cart.id === 'string' &&
        cart.id.trim().length > 0 &&
        Array.isArray(cart.lines)
      ) {
        return { success: true, cart };
      }
      return { success: false };
    } catch {
      return { success: false };
    }
  };

  const handleUpdateCartQuantity = async (lineId: string, quantity: number) => {
    await cartCoordinatorRef.current?.updateQuantity(lineId, quantity);
  };

  const handleRemoveFromCart = async (lineId: string) => {
    await cartCoordinatorRef.current?.removeItem(lineId);
  };

  const handleApplyDiscount = async (code: string): Promise<{ success: boolean; message?: string }> => {
    if (!cartCoordinatorRef.current) {
      return { success: false, message: 'Cart not initialized' };
    }
    return await cartCoordinatorRef.current.applyDiscount(code);
  };

  const handleRevalidateCart = useCallback(
    async (refreshToken?: number): Promise<ShopifyCart | null> => {
      if (!cartCoordinatorRef.current) return null;
      return await cartCoordinatorRef.current.revalidateForCheckout(refreshToken);
    },
    []
  );

  // Wishlist Actions
  const handleToggleWishlist = (
    product: Product,
    options?: { delayMs?: number }
  ) => {
    const currentSessionState = defaultSessionCoordinator.getState();
    if (
      isLogoutInProgressRef.current ||
      currentSessionState.isLogoutInProgress ||
      currentSessionState.isVerifying ||
      currentSessionState.sessionStatus === 'unresolved'
    ) {
      showToast(
        isLogoutInProgressRef.current || currentSessionState.isLogoutInProgress
          ? 'Sign out in progress — wishlist mutations are disabled.'
          : 'Verifying account — saved items are locked until session confirmation.'
      );
      return;
    }
    defaultWishlistCoordinator.toggle(product, {
      intendedScope: confirmedScope,
      intendedGeneration: wishlistState.scopeGeneration,
      delayMs: options?.delayMs,
    });
  };

  const isProductInWishlist = (id: string) => {
    if (!isScopeConfirmed || confirmedScope === undefined) return false;
    return wishlistState.items.some((p) => p.id === id);
  };

  // Filtered & Sorted Products
  const filteredProducts = useMemo(() => {
    return products
      .filter((p) => {
        // Category filter
        if (currentCategory !== 'all' && p.category !== currentCategory) {
          return false;
        }
        // Search query
        if (searchQuery.trim()) {
          const query = searchQuery.toLowerCase();
          const matchesTitle = p.title.toLowerCase().includes(query);
          const matchesTagline = p.tagline.toLowerCase().includes(query);
          const matchesDesc = p.description.toLowerCase().includes(query);
          const matchesSku = p.sku.toLowerCase().includes(query);
          const matchesTags = p.tags.some((t) => t.toLowerCase().includes(query));
          if (!matchesTitle && !matchesTagline && !matchesDesc && !matchesSku && !matchesTags) {
            return false;
          }
        }
        // Summer '26 Drop filter
        if (onlyDrop26) {
          const hasDropTag =
            p.tags.some((t) => t.toLowerCase().includes('26') || t.toLowerCase().includes('drop')) ||
            p.dropCollection.toLowerCase().includes('26') ||
            p.title.toLowerCase().includes('26');
          if (!hasDropTag) return false;
        }
        // Under US$60 threshold filter (applied only to USD-priced products)
        if (onlyUnderThreshold) {
          if (p.currencyCode !== 'USD' || p.priceAmount >= 60) {
            return false;
          }
        }
        // In stock
        if (onlyInStock && !p.availableForSale) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortOption === 'price-asc') return a.priceAmount - b.priceAmount;
        if (sortOption === 'price-desc') return b.priceAmount - a.priceAmount;
        if (sortOption === 'title') return a.title.localeCompare(b.title);
        // Featured
        const aScore = (a.badge ? 2 : 1) * 10 + (a.availableForSale ? 5 : 0);
        const bScore = (b.badge ? 2 : 1) * 10 + (b.availableForSale ? 5 : 0);
        return bScore - aScore;
      });
  }, [products, currentCategory, searchQuery, onlyDrop26, onlyUnderThreshold, onlyInStock, sortOption, currency]);

  const featuredProduct = products.length > 0 ? products[0] : null;

  const scrollToCatalog = () => {
    if (route.view !== 'home') {
      navigateTo('/');
      setTimeout(() => {
        catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } else {
      catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const cartTotal = shopifyCart?.cost?.totalAmount ?? null;

  const cartTotalQuantity = shopifyCart?.totalQuantity || 0;

  return (
    <div className="min-h-screen bg-white text-[#0f172a] flex flex-col font-sans selection:bg-red-600 selection:text-white">
      {/* Shopify Setup / Connection Status Banner */}
      <ShopifySetupBanner
        storeDomain={SHOPIFY_STORE_DOMAIN}
        isConfigured={isConfigured}
        errorMessage={catalogError || undefined}
        onRetry={() => loadLiveProducts(false)}
        isRefreshing={isRefreshingCatalog}
      />

      {/* Session Unresolved Notification with Retry Action (only after a failed/unresolved completed check) */}
      {!isVerifyingSession && !sessionVerifState.isLogoutInProgress && sessionStatus === 'unresolved' && sessionError && (
        <aside
          aria-label="Account session status"
          className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-xs text-amber-900 flex items-center justify-between"
        >
          <div className="flex items-center gap-2">
            <span>Account access is temporarily unavailable. Please try again later.</span>
          </div>
          <button
            type="button"
            onClick={handleRetrySession}
            className="px-2.5 py-1 text-xs font-semibold bg-amber-200 hover:bg-amber-300 text-amber-950 rounded-md transition-colors cursor-pointer"
          >
            Retry Verification
          </button>
        </aside>
      )}

      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed bottom-6 right-4 z-50 px-4 py-3 rounded-2xl bg-[#0f172a] text-white text-xs font-mono shadow-2xl flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-3 border border-red-600">
          <span className="w-2 h-2 rounded-full bg-red-600 animate-ping" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Navigation */}
      <Navbar
        currentCategory={currentCategory}
        onSelectCategory={(cat) => {
          setCurrentCategory(cat);
          if (route.view !== 'home') {
            navigateTo('/');
          } else {
            scrollToCatalog();
          }
        }}
        currency={currency}
        onSelectCurrency={setCurrency}
        cartCount={cartTotalQuantity}
        cartTotal={cartTotal}
        wishlistCount={wishlist.length}
        onOpenCart={() => {
          setIsCartOpen(true);
          loadCart();
        }}
        onOpenWishlist={() => setIsWishlistOpen(true)}
        onOpenTrackOrder={() => setIsTrackOrderOpen(true)}
        onOpenCustomerPortal={() => setIsCustomerPortalOpen(true)}
        customerAccountUrl={SHOPIFY_CUSTOMER_ACCOUNT_URL}
        onNavigateAccount={(section) => {
          if (section === 'orders') navigateTo('/account/orders');
          else if (section === 'profile') navigateTo('/account/profile');
          else navigateTo('/account');
        }}
        isCustomAccountsEnabled={ENABLE_CUSTOM_CUSTOMER_ACCOUNTS}
        sessionStatus={isLogoutInProgressRef.current ? 'unresolved' : sessionStatus}
        customerSession={isLogoutInProgressRef.current ? null : customerSession}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          if (route.view !== 'home') navigateTo('/');
        }}
        isLoading={pageLoading || isRefreshingCatalog}
        currentView={route.view}
        onNavigateGallery={() => navigateTo('/gallery')}
        onNavigateLookbook={() => navigateTo('/gallery')}
      />

      {/* ROUTE 1: Dedicated Product Detail Page (/products/{handle}) */}
      {route.view === 'product' && (
        <main className="flex-1 w-full min-w-0">
          {pageLoading ? (
            <div className="py-24 text-center">
              <MerchLoader fullscreen={false} />
            </div>
          ) : pageNotFound || !activeProductPage ? (
            <div className="py-24 text-center max-w-md mx-auto space-y-4 px-4">
              <span className="px-3 py-1 bg-red-50 text-red-600 font-mono text-xs font-bold rounded-lg border border-red-200">HTTP 404</span>
              <h1 className="text-2xl font-heading font-extrabold text-[#0f172a] tracking-tight">Piece Not Found</h1>
              <p className="text-xs text-[#64748b] leading-relaxed">
                The product requested is not currently active in the Sanelow catalogue.
              </p>
              <button
                type="button"
                onClick={() => navigateTo('/')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0f172a] text-white text-xs font-semibold tracking-wider uppercase hover:bg-slate-800 transition-colors cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 motion-reduce:transition-none"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Return to Catalogue</span>
              </button>
            </div>
          ) : (
            <ProductPage
              product={activeProductPage}
              currency={currency}
              isWishlisted={isProductInWishlist(activeProductPage.id)}
              onToggleWishlist={handleToggleWishlist}
              onAddToCart={handleAddToCart}
              isAddToCartPending={cartState.isAddPending}
              onBackToCatalogue={() => navigateTo('/')}
              onRetryVariants={() => {
                if (route.handle) {
                  setPageLoading(true);
                  fetchProductByHandle(route.handle).then((res) => {
                    setPageLoading(false);
                    if (res.product) {
                      setActiveProductPage(res.product);
                    }
                  });
                }
              }}
            />
          )}
        </main>
      )}

      {/* ROUTE 2: Dedicated Collection Page (/collections/{handle}) */}
      {route.view === 'collection' && (
        <main className="flex-1 w-full min-w-0">
          {pageLoading ? (
            <div className="py-24 text-center">
              <MerchLoader fullscreen={false} />
            </div>
          ) : pageNotFound || !activeCollectionPage ? (
            <div className="py-24 text-center max-w-md mx-auto space-y-4 px-4">
              <span className="px-3 py-1 bg-red-50 text-red-600 font-mono text-xs font-bold rounded-lg border border-red-200">HTTP 404</span>
              <h1 className="text-2xl font-heading font-extrabold text-[#0f172a] tracking-tight">Collection Not Found</h1>
              <p className="text-xs text-[#64748b] leading-relaxed">
                The collection requested does not exist or has been archived.
              </p>
              <button
                type="button"
                onClick={() => navigateTo('/')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0f172a] text-white text-xs font-semibold tracking-wider uppercase hover:bg-slate-800 transition-colors cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 motion-reduce:transition-none"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Return to Catalogue</span>
              </button>
            </div>
          ) : (
            <CollectionPage
              collection={activeCollectionPage}
              currency={currency}
              isWishlisted={isProductInWishlist}
              onToggleWishlist={handleToggleWishlist}
              onQuickView={(p) => navigateTo(`/products/${p.handle}`)}
              onAddToCart={(prod, variant) => handleAddToCart(prod, variant, 1)}
              isAddToCartPending={cartState.isAddPending}
              onBackToHome={() => navigateTo('/')}
            />
          )}
        </main>
      )}

      {/* ROUTE 3: Dedicated Customer Account Dashboard (/account, /account/orders, /account/saved, /account/profile) */}
      {route.view === 'account' && (
        <main className="flex-1 w-full min-w-0">
          <CustomerDashboard
            initialTab={route.accountSection || 'overview'}
            initialOrderId={route.orderId}
            onNavigateHome={() => navigateTo('/')}
            onNavigateAccountPath={navigateTo}
            currency={currency}
            savedItems={wishlist}
            isSavedItemsDisabled={isWishlistDisabled}
            isSessionVerifying={isVerifyingSession}
            onToggleSavedItem={handleToggleWishlist}
            onAddToCartFromSaved={(prod) => setSelectedProduct(prod)}
            onViewSavedProduct={(prod) => navigateTo(`/products/${prod.handle}`)}
            onRetrySession={sessionVerifState.isLogoutInProgress ? undefined : handleRetrySession}
          />
        </main>
      )}

      {/* ROUTE 4: Dedicated Gallery Page (/gallery, with /lookbook alias) */}
      {(route.view === 'gallery' || (route.view as string) === 'lookbook') && (
        <main className="flex-1 w-full min-w-0">
          <GalleryPage
            onNavigateHome={() => navigateTo('/')}
            onNavigateProduct={(handle) => navigateTo(`/products/${handle}`)}
          />
        </main>
      )}

      {/* ROUTE 5: Explicit Unknown Route 404 Not Found View */}
      {route.view === 'not-found' && (
        <NotFoundPage onReturnToStorefront={() => navigateTo('/')} />
      )}

      {/* ROUTE 6: Homepage Catalogue */}
      {route.view === 'home' && (
        <>
          {/* Hero Banner */}
          <HeroBanner
            featuredProduct={featuredProduct}
            currency={currency}
            onQuickView={(p) => navigateTo(`/products/${p.handle}`)}
            onScrollToCatalog={scrollToCatalog}
            onOpenTrackOrder={() => setIsTrackOrderOpen(true)}
          />

          {/* Product Catalog Section */}
          <main ref={catalogRef} id="catalogue" className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 w-full scroll-mt-20 sm:scroll-mt-24">
            {/* Catalog Header & Controls Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[#e2e8f0]">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono text-red-600 font-bold uppercase tracking-wider">
                  <Scissors className="w-3.5 h-3.5" />
                  <span>LIVE SHOPIFY STOREFRONT CATALOGUE</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-heading font-extrabold text-[#0f172a] tracking-tight mt-1">
                  {currentCategory === 'all'
                    ? 'Curated Merch Collection'
                    : currentCategory === 'hoodies-fleece'
                    ? 'Heavyweight Hoodies & Fleece'
                    : currentCategory === 'graphic-tees'
                    ? 'Graphic Tees & Tops'
                    : currentCategory === 'outerwear'
                    ? 'Jackets & Outerwear'
                    : currentCategory === 'headwear'
                    ? 'Caps & Headwear'
                    : currentCategory === 'bottoms'
                    ? 'Bottoms & Shorts'
                    : 'Accessories & Bags'}
                </h2>
                <div className="flex items-center gap-3 text-xs text-[#64748b] mt-1 font-mono">
                  <span>
                    Showing {filteredProducts.length} {filteredProducts.length === 1 ? 'piece' : 'pieces'}
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${isConfigured && !catalogError ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    <span>
                      {!isConfigured || catalogError
                        ? 'Temporarily unavailable'
                        : lastSyncedAt
                          ? `Refreshed ${lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                          : 'Live sync active'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => loadLiveProducts(false)}
                    disabled={isRefreshingCatalog}
                    className="text-[#64748b] hover:text-[#0f172a] flex items-center gap-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 rounded px-1"
                    title="Refresh catalogue"
                  >
                    <RefreshCw className={`w-3 h-3 ${isRefreshingCatalog ? 'animate-spin text-red-600' : ''}`} />
                    <span className="underline">Sync</span>
                  </button>
                </div>
                {catalogError && products.length > 0 && (
                  <div className="mt-2.5 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 font-mono flex items-center justify-between gap-2 animate-in fade-in">
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-600 shrink-0" />
                      <span>Products are temporarily unavailable. Please try again.</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => loadLiveProducts(false)}
                      disabled={isRefreshingCatalog}
                      className="text-amber-900 font-semibold hover:text-amber-950 text-[11px] underline shrink-0 disabled:opacity-50 cursor-pointer"
                    >
                      {isRefreshingCatalog ? 'Retrying...' : 'Retry'}
                    </button>
                  </div>
                )}
                {isCatalogueTruncated && !catalogError && (
                  <div className="mt-2.5 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 font-mono flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-600 shrink-0" />
                    <span>Incomplete results notice: Safety ceiling of 1,000 products reached. Catalogue display is limited to the first 1,000 items.</span>
                  </div>
                )}
              </div>

              {/* Filters & Sorting */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setOnlyDrop26(!onlyDrop26)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-mono transition-all cursor-pointer flex items-center gap-1.5 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 motion-reduce:transition-none ${
                    onlyDrop26
                      ? 'bg-red-50 border-red-600 text-red-600 font-bold'
                      : 'bg-white border-[#e2e8f0] text-[#0f172a] hover:border-red-600'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>Drop Collection</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOnlyUnderThreshold(!onlyUnderThreshold)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-mono transition-all cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 motion-reduce:transition-none ${
                    onlyUnderThreshold
                      ? 'bg-red-50 border-red-600 text-red-600 font-bold'
                      : 'bg-white border-[#e2e8f0] text-[#0f172a] hover:border-red-600'
                  }`}
                >
                  Under US$60
                </button>

                <button
                  type="button"
                  onClick={() => setOnlyInStock(!onlyInStock)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-mono transition-all cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 motion-reduce:transition-none ${
                    onlyInStock
                      ? 'bg-red-50 border-red-600 text-red-600 font-bold'
                      : 'bg-white border-[#e2e8f0] text-[#0f172a] hover:border-red-600'
                  }`}
                >
                  In Stock Only
                </button>

                {/* Sort Dropdown */}
                <div className="relative">
                  <select
                    id="sort-select-dropdown"
                    value={sortOption}
                    onChange={(e) => setSortOption(e.target.value as unknown as typeof sortOption)}
                    className="appearance-none pl-3 pr-8 py-1.5 rounded-xl bg-white border border-[#e2e8f0] text-xs font-mono text-[#0f172a] hover:border-red-600 focus:outline-none focus:border-red-600 focus-visible:ring-2 focus-visible:ring-red-600 cursor-pointer shadow-xs"
                  >
                    <option value="featured">Sort: Featured</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="title">Alphabetical (A-Z)</option>
                  </select>
                  <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#64748b] pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Product Grid, Loading Skeleton, or Empty State */}
            {isRefreshingCatalog && products.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 pt-8">
                {Array.from({ length: 8 }).map((_, i) => (
                  <MerchProductSkeleton key={i} />
                ))}
              </div>
            ) : products.length === 0 ? (
              !isConfigured || catalogError ? (
                <div className="py-20 text-center space-y-5 max-w-lg mx-auto">
                  <div className="w-16 h-16 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0] flex items-center justify-center mx-auto text-red-600 shadow-xs">
                    <ShoppingBag className="w-8 h-8" />
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xl font-heading font-extrabold text-[#0f172a] tracking-tight">
                      Products are temporarily unavailable. Please try again.
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => loadLiveProducts(false)}
                      disabled={isRefreshingCatalog}
                      className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-[#b91c1c] text-white text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-2 shadow-xs disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 motion-reduce:transition-none"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingCatalog ? 'animate-spin' : ''}`} />
                      <span>{isRefreshingCatalog ? 'Retrying...' : 'Retry'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-20 text-center space-y-5 max-w-lg mx-auto">
                  <div className="w-16 h-16 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0] flex items-center justify-center mx-auto text-[#64748b] shadow-xs">
                    <ShoppingBag className="w-8 h-8" />
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xl font-heading font-extrabold text-[#0f172a] tracking-tight">
                      No products are available right now.
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => loadLiveProducts(false)}
                      disabled={isRefreshingCatalog}
                      className="px-5 py-2.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-2 shadow-xs disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 motion-reduce:transition-none"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingCatalog ? 'animate-spin' : ''}`} />
                      <span>{isRefreshingCatalog ? 'Refreshing...' : 'Refresh'}</span>
                    </button>
                  </div>
                </div>
              )
            ) : filteredProducts.length === 0 ? (
              <div className="py-20 text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-[#f8fafc] border border-[#e2e8f0] flex items-center justify-center mx-auto text-[#64748b]">
                  <Filter className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-heading font-extrabold text-[#0f172a] tracking-tight">
                  No pieces match your active filters
                </h3>
                <p className="text-xs text-[#64748b] max-w-sm mx-auto leading-relaxed">
                  Try adjusting your category, price range, or search keyword.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCurrentCategory('all');
                    setOnlyDrop26(false);
                    setOnlyUnderThreshold(false);
                    setOnlyInStock(false);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-[#b91c1c] text-white text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 motion-reduce:transition-none"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 pt-8">
                {filteredProducts.map((product, idx) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    priority={idx < 4}
                    currency={currency}
                    isWishlisted={isProductInWishlist(product.id)}
                    onToggleWishlist={handleToggleWishlist}
                    onQuickView={(p) => navigateTo(`/products/${p.handle}`)}
                    onAddToCart={(prod, variant) => handleAddToCart(prod, variant, 1)}
                    isAddToCartPending={cartState.isAddPending}
                  />
                ))}
              </div>
            )}
          </main>

          {/* Brand Craft Section */}
          <BrandStorySection />
        </>
      )}

      {/* Footer */}
      <Footer
        onOpenFaq={() => setIsFaqOpen(true)}
        onOpenTrackOrder={() => setIsTrackOrderOpen(true)}
        onOpenCustomerPortal={() => setIsCustomerPortalOpen(true)}
        onShopAllMerch={() => {
          setCurrentCategory('all');
          if (route.view !== 'home') {
            navigateTo('/');
          } else {
            scrollToCatalog();
          }
        }}
        customerAccountUrl={SHOPIFY_CUSTOMER_ACCOUNT_URL}
      />

      {/* Wishlist Drawer */}
      <WishlistDrawer
        isOpen={isWishlistOpen}
        onClose={() => setIsWishlistOpen(false)}
        wishlist={wishlist}
        currency={currency}
        onRemoveFromWishlist={handleToggleWishlist}
        onAddToCart={(prod) => {
          setProductModalSource('wishlist-drawer');
          setSelectedProduct(prod);
        }}
        onQuickView={(p) => navigateTo(`/products/${p.handle}`)}
        isWishlistDisabled={isWishlistDisabled}
        isSessionVerifying={isVerifyingSession}
        onRetrySession={sessionVerifState.isLogoutInProgress ? undefined : handleRetrySession}
        fallbackFocusTarget={getWishlistFallbackFocusTarget}
      />

      {/* Shopify Customer Account & Wishlist Modal */}
      <CustomerPortalModal
        isOpen={isCustomerPortalOpen}
        onClose={() => setIsCustomerPortalOpen(false)}
        savedProducts={wishlist}
        currency={currency}
        onAddToCart={(prod) => {
          setProductModalSource(null);
          setSelectedProduct(prod);
        }}
        onRemoveFromWishlist={handleToggleWishlist}
        customerAccountUrl={SHOPIFY_CUSTOMER_ACCOUNT_URL}
      />

      {/* Quick View / Full Product Details Modal (available as secondary quick preview on non-product routes) */}
      <ProductModal
        product={route.view !== 'product' ? selectedProduct : null}
        currency={currency}
        isWishlisted={selectedProduct ? isProductInWishlist(selectedProduct.id) : false}
        onToggleWishlist={handleToggleWishlist}
        onAddToCart={(prod, variant, qty) => handleAddToCart(prod, variant, qty)}
        isAddToCartPending={cartState.isAddPending}
        onViewBag={handleViewBagFromModal}
        onClose={() => {
          setSelectedProduct(null);
          setProductModalSource(null);
        }}
        fallbackFocusTarget={
          productModalSource === 'wishlist-drawer' ? getWishlistFallbackFocusTarget : undefined
        }
      />

      {/* Shopify Cart Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={shopifyCart}
        isLoading={isCartLoading}
        cartMutationEpoch={cartState.mutationEpoch}
        lastRefreshCommitToken={cartState.lastRefreshCommitToken}
        getIsMutationPending={() => cartCoordinatorRef.current?.isMutationPending() ?? false}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveFromCart}
        onApplyDiscount={handleApplyDiscount}
        onBrowseProducts={scrollToCatalog}
        onRevalidateCart={handleRevalidateCart}
        fallbackFocusTarget={getCartFallbackFocusTarget}
      />

      {/* Direct Shopify Checkout Redirect Modal */}
      <CheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        cart={shopifyCart}
        currency={currency}
      />

      {/* Sizing & FAQ Modal */}
      <FaqModal
        isOpen={isFaqOpen}
        onClose={() => setIsFaqOpen(false)}
        onOpenTrackOrder={() => setIsTrackOrderOpen(true)}
      />

      {/* Official Shopify Order Tracking Modal */}
      <TrackOrderModal
        isOpen={isTrackOrderOpen}
        onClose={() => setIsTrackOrderOpen(false)}
        customerAccountUrl={SHOPIFY_CUSTOMER_ACCOUNT_URL}
        onOpenCustomerPortal={() => {
          setIsTrackOrderOpen(false);
          setIsCustomerPortalOpen(true);
        }}
      />
    </div>
  );
}
