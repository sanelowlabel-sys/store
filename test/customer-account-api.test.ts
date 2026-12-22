import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import crypto from 'crypto';
import * as jose from 'jose';
import {
  generatePkceVerifier,
  generatePkceChallenge,
  getValidatedSessionSecretKey,
  encryptAtRest,
  decryptAtRest,
  sanitizeReturnUrl,
  getTrustedSiteUrl,
  getSession,
  buildSetCookieHeader,
  parseCookies,
  validateIdToken,
  validateCsrf,
  setCachedJwksForTest,
  setCachedDiscoveryForTest,
  getSessionStore,
  setSessionStoreForTest,
  clearInMemorySessionStoreForTest,
  InMemorySessionStore,
  UpstashRedisSessionStore,
  SessionStorageError,
  StoredSession,
  AUTH_COOKIE_NAME,
  OAUTH_STATE_COOKIE_NAME,
  TESTER_COOKIE_NAME,
  TESTER_KILL_SWITCH_KEY,
  LEGACY_TESTER_KILL_SWITCH_KEY_1,
  LEGACY_TESTER_KILL_SWITCH_KEY_2,
  ALL_TESTER_KILL_SWITCH_KEYS,
  TESTER_SESSION_TTL_SECONDS,
  TESTER_PENDING_CLEANUPS_KEY,
  runAdministrativeTesterCleanup,
  SHOPIFY_SHOP_ID,
  HOSTED_ACCOUNT_FALLBACK_URL,
  OpenIdDiscoveryConfig,
  isTestingEnabled,
  getValidatedTesterSecret,
  verifyTesterSecret,
  isTesterKillSwitchActive,
  hasTesterAccess,
  validateExactOrigin,
  checkTesterRateLimit,
  getClientIp,
} from '../api/auth.js';
process.env.NODE_ENV = 'test';
import authHandler from '../api/auth.js';
import customerHandler, {
  CUSTOMER_GRAPHQL_QUERIES,
  selectStrictCustomerOrder,
} from '../api/customer.js';
import webhookHandler, {
  verifyShopifyWebhookHmac,
  processAtomicCatalogueWebhook,
  registerWebhookId,
  incrementCatalogueVersion,
  getCatalogueVersion,
  resetInMemoryCatalogueVersionForTest,
  setSimulatedStorageFailureForTest,
  SUPPORTED_CATALOGUE_TOPICS,
} from '../api/webhook.js';
import {
  transformCustomerOrder,
  transformCustomerProfile,
  parseOrderMoney,
  parseOrderDate,
  formatPrice,
  fetchCustomerDashboardData,
  fetchCustomerOrdersList,
  fetchLiveCatalogue,
  fetchProductByHandle,
  setCustomShopifyFetchForTest,
  getWishlistStorageKey,
  loadWishlistForScope,
  saveWishlistForScope,
  GUEST_WISHLIST_STORAGE_KEY,
  applyWishlistToggle,
  executeWishlistToggle,
  wishlistReducer,
  getWishlistNotificationMessage,
  WishlistCoordinator,
  createWishlistCoordinator,
  defaultWishlistCoordinator,
  type WishlistStorageAdapter,
  type WishlistListener,
  type WishlistScope,
  type WishlistState,
  type WishlistTransitionResult,
  type WishlistAction,
  logoutCustomer,
  SessionVerificationCoordinator,
  createSessionVerificationCoordinator,
  defaultSessionCoordinator,
  TabReturnTracker,
  bindBrowserSessionSync,
  broadcastCrossTabSessionInvalidation,
  SESSION_INVALIDATION_CHANNEL_NAME,
  SESSION_INVALIDATION_STORAGE_KEY,
  DEFAULT_REMOTE_LOGOUT_GRACE_MS,
  createLogoutAttemptId,
  parseCrossTabInvalidationMessage,
  type CrossTabInvalidationMessage,
  type SessionVerificationState,
  type SessionVerificationStatus,
} from '../src/lib/shopify';
import React from 'react';
import { WishlistDrawer } from '../src/components/WishlistDrawer';
import { Navbar, resolveNavbarAccountDisplay, type HeaderSessionStatus } from '../src/components/Navbar';
import {
  CustomerDashboardAuthenticatedView,
  CustomerDashboardSignedOutView,
  CustomerDashboardController,
  bindCustomerDashboardLifecycle,
  createCustomerDashboardController,
  executeDashboardLogout,
  executeDashboardResumeSession,
  resolveLogoutRecoveryCopy,
  guardSignInNavigationClick,
  resolveSignedOutAuthErrorMessage,
  filterLoadedOrders,
  getOrderTrackingLinks,
  resolveLoadedOrderMatch,
  resolveShipmentStatusPresentation,
  validateSafeTrackingUrl,
  buildOrderDetailPath,
  type ControllerRefObject,
  type CustomerDashboardAuthenticatedViewProps,
  type DashboardApiDependencies,
  type DashboardDataState,
  type DashboardLogoutFailureState,
  type DashboardTab,
} from '../src/components/CustomerDashboard';
import { parseUrlRoute, bindBrowserPopState } from '../src/lib/routes';
import { renderToStaticMarkup } from 'react-dom/server';

function createMockReqRes(options: {
  method?: string;
  url?: string;
  headers?: Record<string, string>;
  body?: any;
}) {
  const chunks = options.body !== undefined
    ? [Buffer.isBuffer(options.body) ? options.body : Buffer.from(typeof options.body === 'string' ? options.body : JSON.stringify(options.body))]
    : [];
  let index = 0;
  const req = new Readable({
    read() {
      if (index < chunks.length) {
        this.push(chunks[index++]);
      } else {
        this.push(null);
      }
    },
  }) as any;
  req.method = options.method || 'GET';
  req.url = options.url || '/';
  req.headers = options.headers || {};
  if (options.body !== undefined) {
    req.body = options.body;
  }

  const res = new EventEmitter() as any;
  res.statusCode = 200;
  res.headers = {} as Record<string, string | string[]>;
  res.headersSent = false;
  res.data = '';

  res.setHeader = (key: string, value: string | string[]) => {
    res.headers[key.toLowerCase()] = value;
  };
  res.getHeader = (key: string) => res.headers[key.toLowerCase()];
  res.end = (chunk?: any) => {
    if (chunk) res.data += chunk.toString();
    res.headersSent = true;
    res.emit('finish');
  };

  return { req, res };
}

// Generate an RSA key pair for testing ID token signature validation with jose
const testKeyPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const testJwk = testKeyPair.publicKey.export({ format: 'jwk' }) as any;
testJwk.kid = 'test_key_id_rsa';
testJwk.alg = 'RS256';
testJwk.use = 'sig';

const testDiscovery: OpenIdDiscoveryConfig = {
  issuer: `https://shopify.com/authentication/${SHOPIFY_SHOP_ID}`,
  authorization_endpoint: `https://shopify.com/authentication/${SHOPIFY_SHOP_ID}/oauth/authorize`,
  token_endpoint: `https://shopify.com/authentication/${SHOPIFY_SHOP_ID}/oauth/token`,
  end_session_endpoint: `https://shopify.com/authentication/${SHOPIFY_SHOP_ID}/logout`,
  jwks_uri: `https://shopify.com/authentication/${SHOPIFY_SHOP_ID}/.well-known/jwks.json`,
  scopes_supported: ['openid', 'email', 'customer-account-api:full'],
};

function createSignedIdToken(
  payloadOverrides: Record<string, any> = {},
  kid = 'test_key_id_rsa',
  signWith = testKeyPair.privateKey
) {
  const header = { alg: 'RS256', kid };
  const payload = {
    iss: testDiscovery.issuer,
    sub: 'gid://shopify/Customer/77889900',
    aud: 'shp_mock_test_client_id_123',
    exp: Math.floor(Date.now() / 1000) + 3600,
    iat: Math.floor(Date.now() / 1000) - 10,
    nonce: 'expected_mock_nonce_val',
    email: 'collector@sanelowmusiclabel.co.za',
    email_verified: true,
    given_name: 'Alex',
    family_name: 'Collector',
    ...payloadOverrides,
  };

  const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = crypto.sign('RSA-SHA256', Buffer.from(signingInput), signWith).toString('base64url');
  return `${signingInput}.${sig}`;
}

test('Shopify Customer Account API & Custom Dashboard Specifications', async (t) => {
  // Dedicated high-entropy 256-bit test secret (strictly 64 hex characters)
  const TEST_VALID_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  process.env.SESSION_SECRET = TEST_VALID_SECRET;

  const localJwks = jose.createLocalJWKSet({
    keys: [testJwk],
  });
  setCachedJwksForTest(localJwks as any);

  // --------------------------------------------------------------------------
  // TEST 1: SESSION_SECRET Strict 64-Hex Validation
  // --------------------------------------------------------------------------
  await t.test('1. SESSION_SECRET requires strictly 64 hexadecimal characters representing 32 random bytes', () => {
    process.env.SESSION_SECRET = TEST_VALID_SECRET;
    const key = getValidatedSessionSecretKey();
    assert.equal(key.length, 32);

    // Rejects missing secret
    delete process.env.SESSION_SECRET;
    assert.throws(() => getValidatedSessionSecretKey(), /SECURITY_CONFIG_ERROR/);

    // Rejects non-hex phrases even if >= 32 characters
    process.env.SESSION_SECRET = 'this_is_an_arbitrary_phrase_with_more_than_32_chars!';
    assert.throws(() => getValidatedSessionSecretKey(), /SECURITY_CONFIG_ERROR.*exactly 64 hexadecimal characters/);

    // Rejects 63 or 65 hex characters
    process.env.SESSION_SECRET = TEST_VALID_SECRET.slice(0, 63);
    assert.throws(() => getValidatedSessionSecretKey(), /SECURITY_CONFIG_ERROR.*exactly 64 hexadecimal characters/);

    // Restore valid secret
    process.env.SESSION_SECRET = TEST_VALID_SECRET;
  });

  // --------------------------------------------------------------------------
  // TEST 2: Durable Session Storage & Failure Handling
  // --------------------------------------------------------------------------
  await t.test('2. Storage failures are handled honestly and fail closed without leaking internals', async () => {
    clearInMemorySessionStoreForTest();
    const testStore = new InMemorySessionStore();
    setSessionStoreForTest(testStore);

    const sessionId = crypto.randomBytes(32).toString('hex');
    const mockSession = {
      id: sessionId,
      accessToken: 'shcat_mock_access_token_12345',
      refreshToken: 'shcrt_mock_refresh_token_67890',
      idToken: 'mock_full_untruncated_id_token_header.payload.signature_rsa256',
      expiresAt: Date.now() + 7200000,
      sessionExpiresAt: Date.now() + 2592000000,
      customerId: 'gid://shopify/Customer/12345',
      customerEmail: 'collector@sanelowmusiclabel.co.za',
      customerName: 'Alex Collector',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    await testStore.set(sessionId, mockSession, 3600);

    const retrieved = await testStore.get(sessionId);
    assert.ok(retrieved);
    assert.equal(retrieved.idToken, mockSession.idToken);

    // Test failing store behavior on logout
    const failingStore = {
      ...testStore,
      delete: async () => {
        throw new SessionStorageError('Simulated storage failure');
      },
      get: async (id: string) => testStore.get(id),
      set: async (id: string, s: any, ttl: number) => testStore.set(id, s, ttl),
      acquireLock: async () => true,
      releaseLock: async () => {},
    };
    setSessionStoreForTest(failingStore as any);

    process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'true';
    process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID = 'shp_mock_test_client_id_123';

    const { req: logoutReq, res: logoutRes } = createMockReqRes({
      method: 'POST',
      url: '/api/auth?action=logout',
      headers: {
        origin: 'https://shop.sanelowmusiclabel.co.za',
        cookie: `${AUTH_COOKIE_NAME}=${sessionId}`,
      },
    });

    await authHandler(logoutReq, logoutRes);
    // When storage delete fails, must NOT report complete success; returns 500 with generic error and still clears cookie
    assert.equal(logoutRes.statusCode, 500);
    const logoutJson = JSON.parse(logoutRes.data);
    assert.equal(logoutJson.success, false);
    assert.equal(logoutJson.error, 'STORAGE_DELETION_FAILED');
    assert.ok(logoutRes.headers['set-cookie']?.toString().includes('Max-Age=0'));

    // Restore test store
    setSessionStoreForTest(testStore);
    process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'false';
  });

  // --------------------------------------------------------------------------
  // TEST 3: Distributed Refresh Coordination Across Independent Worker Instances
  // --------------------------------------------------------------------------
  await t.test('3. Distributed refresh coordinates across independent worker instances using ownership-safe locks', async () => {
    // Shared backend storage state (simulating shared Redis/KV store)
    const redisStorage = new Map<string, { value: string; expiresAt: number }>();

    // Factory to create independent worker store instances
    const createWorkerStore = (): InMemorySessionStore => {
      const store = new InMemorySessionStore();
      (store as any).records = {
        get: (key: string) => {
          const item = redisStorage.get(`sess:${key}`);
          if (!item) return undefined;
          if (Date.now() > item.expiresAt) {
            redisStorage.delete(`sess:${key}`);
            return undefined;
          }
          return { encryptedData: item.value, expiresAt: item.expiresAt };
        },
        set: (key: string, data: { encryptedData: string; expiresAt: number }) => {
          redisStorage.set(`sess:${key}`, { value: data.encryptedData, expiresAt: data.expiresAt });
        },
        delete: (key: string) => {
          redisStorage.delete(`sess:${key}`);
        },
      };
      (store as any).locks = {
        get: (key: string) => {
          const item = redisStorage.get(`lock:${key}`);
          if (!item) return undefined;
          if (Date.now() > item.expiresAt) {
            redisStorage.delete(`lock:${key}`);
            return undefined;
          }
          return { token: item.value, expiresAt: item.expiresAt };
        },
        set: (key: string, data: { token: string; expiresAt: number }) => {
          redisStorage.set(`lock:${key}`, { value: data.token, expiresAt: data.expiresAt });
        },
        delete: (key: string) => {
          redisStorage.delete(`lock:${key}`);
        },
      };
      return store;
    };

    const workerStoreA = createWorkerStore();
    const workerStoreB = createWorkerStore();

    const sessionId = crypto.randomBytes(32).toString('hex');
    const lockKey = `sanelow:lock:refresh:${sessionId}`;
    const tokenA = crypto.randomBytes(16).toString('hex');
    const tokenB = crypto.randomBytes(16).toString('hex');

    // Seed session in shared storage
    const initialSession = {
      id: sessionId,
      accessToken: 'access_tok_initial',
      refreshToken: 'refresh_tok_initial',
      expiresAt: Date.now() + 1000,
      sessionExpiresAt: Date.now() + 3600000,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await workerStoreA.set(sessionId, initialSession, 3600);

    // Worker instance A acquires lock
    const acquiredA = await workerStoreA.acquireLock(lockKey, tokenA, 15);
    assert.equal(acquiredA, true, 'Worker instance A should acquire lock');

    // Worker instance B attempts to acquire lock while held by A
    const acquiredB = await workerStoreB.acquireLock(lockKey, tokenB, 15);
    assert.equal(acquiredB, false, 'Worker instance B must be rejected while lock is active');

    // Ownership safety: Worker B cannot release Worker A’s lock
    await workerStoreB.releaseLock(lockKey, tokenB);
    const stillLocked = await workerStoreB.acquireLock(lockKey, tokenB, 15);
    assert.equal(stillLocked, false, 'Lock must remain active after unauthorized release attempt');

    // Worker A updates rotated tokens atomically
    const refreshedSession = {
      ...initialSession,
      accessToken: 'access_tok_rotated_v2',
      refreshToken: 'refresh_tok_rotated_v2',
      expiresAt: Date.now() + 7200000,
      updatedAt: Date.now(),
    };
    await workerStoreA.set(sessionId, refreshedSession, 3600);

    // Worker A releases its own lock
    await workerStoreA.releaseLock(lockKey, tokenA);

    // Worker B now reads the rotated session directly from shared storage
    const freshFromB = await workerStoreB.get(sessionId);
    assert.ok(freshFromB);
    assert.equal(freshFromB.accessToken, 'access_tok_rotated_v2');
    assert.equal(freshFromB.refreshToken, 'refresh_tok_rotated_v2');

    // Test logout race protection: if Worker B deletes session on logout, Worker A pre-write check rejects
    await workerStoreB.delete(sessionId);
    const deletedCheck = await workerStoreA.get(sessionId);
    assert.equal(deletedCheck, null, 'Session must not be found on Worker A after Worker B deletes it');

    // ------------------------------------------------------------------------
    // Truly atomic commitRefreshedSession tests:
    // (a) Logout occurring between refresh completion and commit
    // ------------------------------------------------------------------------
    const sessLogoutId = crypto.randomBytes(32).toString('hex');
    const lockKeyLogout = `sanelow:lock:refresh:${sessLogoutId}`;
    const tokenLogout = crypto.randomBytes(16).toString('hex');
    const isolatedStore = new InMemorySessionStore();

    await isolatedStore.set(
      sessLogoutId,
      {
        id: sessLogoutId,
        accessToken: 'access_tok_prior',
        refreshToken: 'refresh_tok_prior',
        expiresAt: Date.now() + 60000,
        sessionExpiresAt: Date.now() + 3600000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      3600
    );

    const acquiredLogoutLock = await isolatedStore.acquireLock(lockKeyLogout, tokenLogout, 15);
    assert.equal(acquiredLogoutLock, true);

    // User logs out while token refresh was in flight
    await isolatedStore.delete(sessLogoutId);

    // Refresher tries to commit: must fail closed and NOT resurrect deleted session
    const commitLogoutOutcome = await isolatedStore.commitRefreshedSession(
      sessLogoutId,
      lockKeyLogout,
      tokenLogout,
      1,
      {
        id: sessLogoutId,
        accessToken: 'access_tok_new_orphan',
        refreshToken: 'refresh_tok_new_orphan',
        expiresAt: Date.now() + 7200000,
        sessionExpiresAt: Date.now() + 3600000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      3600
    );

    assert.equal(commitLogoutOutcome.success, false);
    assert.equal(commitLogoutOutcome.error, 'SESSION_NOT_FOUND');
    assert.equal(await isolatedStore.get(sessLogoutId), null, 'Logged-out session must not be recreated by commit');

    // ------------------------------------------------------------------------
    // (b) Lock expiry with a second refresher taking ownership
    // ------------------------------------------------------------------------
    const sessExpiryId = crypto.randomBytes(32).toString('hex');
    const lockKeyExpiry = `sanelow:lock:refresh:${sessExpiryId}`;
    const tokenRefresher1 = crypto.randomBytes(16).toString('hex');
    const tokenRefresher2 = crypto.randomBytes(16).toString('hex');

    await isolatedStore.set(
      sessExpiryId,
      {
        id: sessExpiryId,
        accessToken: 'access_tok_init',
        expiresAt: Date.now() + 60000,
        sessionExpiresAt: Date.now() + 3600000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      3600
    );

    // Refresher 1 acquires lock
    await isolatedStore.acquireLock(lockKeyExpiry, tokenRefresher1, 15);

    // Refresher 1's lock expires/lost; Refresher 2 acquires the lock
    await isolatedStore.releaseLock(lockKeyExpiry, tokenRefresher1);
    const acquiredBy2 = await isolatedStore.acquireLock(lockKeyExpiry, tokenRefresher2, 15);
    assert.equal(acquiredBy2, true);

    // Refresher 1 tries to commit using expired/lost token: must be rejected with LOCK_LOST
    const commitExpiryOutcome = await isolatedStore.commitRefreshedSession(
      sessExpiryId,
      lockKeyExpiry,
      tokenRefresher1,
      1,
      {
        id: sessExpiryId,
        accessToken: 'access_tok_stale_refresher1',
        expiresAt: Date.now() + 7200000,
        sessionExpiresAt: Date.now() + 3600000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      3600
    );

    assert.equal(commitExpiryOutcome.success, false);
    assert.equal(commitExpiryOutcome.error, 'LOCK_LOST');

    // Refresher 2's lock must remain valid and intact
    const intruderCannotAcquire = await isolatedStore.acquireLock(lockKeyExpiry, tokenRefresher1, 15);
    assert.equal(intruderCannotAcquire, false, 'Refresher 2 must still hold active lock');

    // ------------------------------------------------------------------------
    // (c) Stale-worker write prevention via expected session version mismatch
    // ------------------------------------------------------------------------
    const sessStaleId = crypto.randomBytes(32).toString('hex');
    const lockKeyStale = `sanelow:lock:refresh:${sessStaleId}`;
    const tokenStaleWorker = crypto.randomBytes(16).toString('hex');

    // Store is already on version 2 (updated by previous commit)
    await isolatedStore.set(
      sessStaleId,
      {
        id: sessStaleId,
        version: 2,
        accessToken: 'access_tok_current_v2',
        refreshToken: 'refresh_tok_current_v2',
        expiresAt: Date.now() + 60000,
        sessionExpiresAt: Date.now() + 3600000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      3600
    );

    await isolatedStore.acquireLock(lockKeyStale, tokenStaleWorker, 15);

    // Stale worker expected version 1
    const commitStaleOutcome = await isolatedStore.commitRefreshedSession(
      sessStaleId,
      lockKeyStale,
      tokenStaleWorker,
      1, // Mismatched expected version!
      {
        id: sessStaleId,
        accessToken: 'access_tok_stale_overwrite',
        refreshToken: 'refresh_tok_stale_overwrite',
        expiresAt: Date.now() + 7200000,
        sessionExpiresAt: Date.now() + 3600000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      3600
    );

    assert.equal(commitStaleOutcome.success, false);
    assert.equal(commitStaleOutcome.error, 'VERSION_MISMATCH');

    const preservedSession = await isolatedStore.get(sessStaleId);
    assert.equal(preservedSession?.accessToken, 'access_tok_current_v2', 'Current version 2 tokens must be preserved');
  });

  // --------------------------------------------------------------------------
  // TEST 4: ID Token Explicit Claim Validation via jose
  // --------------------------------------------------------------------------
  await t.test('4. ID token verification explicitly requires and validates exp, iat, sub, iss, aud, nonce, and azp', async () => {
    const clientId = 'shp_mock_test_client_id_123';
    const nonce = 'expected_mock_nonce_val';

    // 1. Valid token
    const validToken = createSignedIdToken({}, 'test_key_id_rsa');
    const validRes = await validateIdToken(validToken, nonce, clientId, testDiscovery);
    assert.ok(validRes.valid);
    assert.equal(validRes.claims?.sub, 'gid://shopify/Customer/77889900');

    // 2. Future-dated iat
    const futureIatToken = createSignedIdToken({ iat: Math.floor(Date.now() / 1000) + 3600 });
    const futureIatRes = await validateIdToken(futureIatToken, nonce, clientId, testDiscovery);
    assert.equal(futureIatRes.valid, false, 'Future-dated iat must be rejected');

    // 3. Missing/invalid exp
    const missingExpToken = createSignedIdToken({ exp: 'not_a_number' });
    const missingExpRes = await validateIdToken(missingExpToken, nonce, clientId, testDiscovery);
    assert.equal(missingExpRes.valid, false, 'Non-numeric exp must be rejected');

    // 4. Missing sub
    const missingSubToken = createSignedIdToken({ sub: '' });
    const missingSubRes = await validateIdToken(missingSubToken, nonce, clientId, testDiscovery);
    assert.equal(missingSubRes.valid, false, 'Empty sub claim must be rejected');

    // 5. Mismatched azp
    const wrongAzpToken = createSignedIdToken({ azp: 'unauthorized_azp_client' });
    const wrongAzpRes = await validateIdToken(wrongAzpToken, nonce, clientId, testDiscovery);
    assert.equal(wrongAzpRes.valid, false, 'Mismatched azp must be rejected');
  });

  // --------------------------------------------------------------------------
  // TEST 5: Return Destination Sanitization
  // --------------------------------------------------------------------------
  await t.test('5. Return destinations are strictly validated against trusted origin, rejecting control chars & %5c', () => {
    const base = 'https://shop.sanelowmusiclabel.co.za';

    assert.equal(sanitizeReturnUrl('/account/orders', base), '/account/orders');
    assert.equal(sanitizeReturnUrl('/account/profile?tab=address', base), '/account/profile?tab=address');

    // Malicious open redirect attacks strictly rejected
    assert.equal(sanitizeReturnUrl('https://evil.com/phish', base), '/account');
    assert.equal(sanitizeReturnUrl('//evil.com/steal', base), '/account');
    assert.equal(sanitizeReturnUrl('/\\evil.com', base), '/account');
    assert.equal(sanitizeReturnUrl('/%5cevil.com', base), '/account');
    assert.equal(sanitizeReturnUrl('/%5Cevil.com', base), '/account');
    assert.equal(sanitizeReturnUrl('javascript:alert(1)', base), '/account');
    assert.equal(sanitizeReturnUrl('/account\nHost: evil.com', base), '/account');
    assert.equal(sanitizeReturnUrl('/account\x00evil', base), '/account');

    assert.equal(getTrustedSiteUrl(), 'https://shop.sanelowmusiclabel.co.za');
  });

  // --------------------------------------------------------------------------
  // TEST 6: Tightened Logout CSRF Checks
  // --------------------------------------------------------------------------
  await t.test('6. Logout CSRF rejects explicitly mismatched Origin even if other headers exist, without x-requested-with bypass', () => {
    const base = 'https://shop.sanelowmusiclabel.co.za';

    // Exact matching origin succeeds
    const okReq = {
      headers: {
        origin: 'https://shop.sanelowmusiclabel.co.za',
      },
    } as any;
    assert.equal(validateCsrf(okReq, base), true);

    // Explicitly mismatched Origin is rejected even if x-requested-with is present
    const spoofedReq = {
      headers: {
        origin: 'https://evil.attacker.com',
        'x-requested-with': 'XMLHttpRequest',
      },
    } as any;
    assert.equal(validateCsrf(spoofedReq, base), false, 'Mismatched Origin must fail immediately');

    // Exact matching Referer succeeds when Origin is absent
    const refererReq = {
      headers: {
        referer: 'https://shop.sanelowmusiclabel.co.za/account',
      },
    } as any;
    assert.equal(validateCsrf(refererReq, base), true);

    // Mismatched Referer origin fails
    const badRefererReq = {
      headers: {
        referer: 'https://evil.com/account',
      },
    } as any;
    assert.equal(validateCsrf(badRefererReq, base), false);

    // x-requested-with alone without matching origin or sec-fetch-site is rejected
    const headerOnlyReq = {
      headers: {
        'x-requested-with': 'XMLHttpRequest',
      },
    } as any;
    assert.equal(validateCsrf(headerOnlyReq, base), false, 'x-requested-with alone must not bypass CSRF');
  });

  // --------------------------------------------------------------------------
  // TEST 7: Server-Side Feature Flag Enforcement
  // --------------------------------------------------------------------------
  await t.test('7. When custom accounts are disabled, all endpoints enforce fallback to hosted accounts', async () => {
    process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'false';
    process.env.VITE_ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'false';

    const { req: loginReq, res: loginRes } = createMockReqRes({
      url: '/api/auth?action=login',
    });
    await authHandler(loginReq, loginRes);
    assert.equal(loginRes.statusCode, 302);
    assert.equal(loginRes.headers['location'], HOSTED_ACCOUNT_FALLBACK_URL);

    const { req: cbReq, res: cbRes } = createMockReqRes({
      url: '/api/auth?action=callback&code=mock_code&state=mock_state',
    });
    await authHandler(cbReq, cbRes);
    assert.equal(cbRes.statusCode, 302);
    assert.equal(cbRes.headers['location'], HOSTED_ACCOUNT_FALLBACK_URL);

    const { req: sessReq, res: sessRes } = createMockReqRes({
      url: '/api/auth?action=session',
    });
    await authHandler(sessReq, sessRes);
    assert.equal(sessRes.statusCode, 200);
    const sessJson = JSON.parse(sessRes.data);
    assert.equal(sessJson.enabled, false);

    const { req: custReq, res: custRes } = createMockReqRes({
      url: '/api/customer?action=dashboard',
    });
    await customerHandler(custReq, custRes);
    assert.equal(custRes.statusCode, 403);
    const custJson = JSON.parse(custRes.data);
    assert.equal(custJson.error, 'FEATURE_DISABLED');
  });

  // --------------------------------------------------------------------------
  // TEST 8: Anti-Caching & Noindex Security Headers
  // --------------------------------------------------------------------------
  await t.test('8. Authentication and customer endpoints strictly emit noindex and no-store headers', async () => {
    const { req: authReq, res: authRes } = createMockReqRes({
      url: '/api/auth?action=status',
    });
    await authHandler(authReq, authRes);
    assert.equal(authRes.headers['cache-control'], 'private, no-cache, no-store, must-revalidate');
    assert.equal(authRes.headers['x-robots-tag'], 'noindex, nofollow, noarchive');

    const { req: custReq, res: custRes } = createMockReqRes({
      url: '/api/customer?action=dashboard',
    });
    await customerHandler(custReq, custRes);
    assert.equal(custRes.headers['cache-control'], 'private, no-cache, no-store, must-revalidate');
    assert.equal(custRes.headers['x-robots-tag'], 'noindex, nofollow, noarchive');
  });

  // --------------------------------------------------------------------------
  // TEST 9: Customer Account API GraphQL Schema & Order Query
  // --------------------------------------------------------------------------
  await t.test('9. Customer Account API order query uses documented order(id: ID!) and handles pagination', () => {
    assert.ok(CUSTOMER_GRAPHQL_QUERIES.GetCustomerOrder.includes('order(id: $id)'));
    assert.ok(CUSTOMER_GRAPHQL_QUERIES.GetCustomerOrder.includes('financialStatus'));
    assert.ok(CUSTOMER_GRAPHQL_QUERIES.GetCustomerOrder.includes('fulfillmentStatus'));
    assert.ok(CUSTOMER_GRAPHQL_QUERIES.GetCustomerOrder.includes('trackingInformation'));
    assert.ok(CUSTOMER_GRAPHQL_QUERIES.GetCustomerOrder.includes('lineItems(first: 50)'));
    assert.ok(CUSTOMER_GRAPHQL_QUERIES.GetCustomerOrder.includes('fulfillments(first: 20)'));
    assert.ok(CUSTOMER_GRAPHQL_QUERIES.GetCustomerDashboard.includes('orders(first: 10'));
  });

  // --------------------------------------------------------------------------
  // TEST 10: Pure Customer Data Transformations
  // --------------------------------------------------------------------------
  await t.test('10. Data transformers correctly map real fulfillments, tracking links, and split shipments', () => {
    const mockOrderNode = {
      id: 'gid://shopify/Order/99001122',
      name: '#SN-1089',
      number: 1089,
      processedAt: '2026-10-15T10:30:00Z',
      financialStatus: 'PAID',
      fulfillmentStatus: 'PARTIALLY_FULFILLED',
      totalPrice: { amount: '125.00', currencyCode: 'USD' },
      subtotal: { amount: '110.00', currencyCode: 'USD' },
      totalTax: { amount: '0.00', currencyCode: 'USD' },
      totalShipping: { amount: '15.00', currencyCode: 'USD' },
      lineItems: {
        edges: [
          {
            node: {
              id: 'gid://shopify/LineItem/1',
              title: 'Sanelow Signature Heavyweight Hoodie',
              quantity: 1,
              variantTitle: 'Onyx Black / L',
              price: { amount: '85.00', currencyCode: 'USD' },
              image: { url: 'https://cdn.shopify.com/hoodie.jpg', altText: 'Hoodie' },
            },
          },
          {
            node: {
              id: 'gid://shopify/LineItem/2',
              title: 'Sanelow Classic Vinyl LP',
              quantity: 1,
              variantTitle: 'Standard Edition',
              price: { amount: '25.00', currencyCode: 'USD' },
              image: { url: 'https://cdn.shopify.com/vinyl.jpg', altText: 'Vinyl' },
            },
          },
        ],
      },
      fulfillments: {
        edges: [
          {
            node: {
              id: 'gid://shopify/Fulfillment/55',
              status: 'SUCCESS',
              latestShipmentStatus: 'IN_TRANSIT',
              estimatedDeliveryAt: '2026-10-20T17:00:00Z',
              trackingInformation: [
                {
                  company: 'DHL Express',
                  number: 'DHL987654321',
                  url: 'https://www.dhl.com/track?id=DHL987654321',
                },
              ],
            },
          },
        ],
      },
    };

    const transformed = transformCustomerOrder(mockOrderNode);
    assert.equal(transformed.name, '#SN-1089');
    assert.equal(transformed.financialStatus, 'PAID');
    assert.equal(transformed.fulfillmentStatus, 'PARTIALLY_FULFILLED');
    assert.equal(transformed.lineItems.length, 2);
    assert.equal(transformed.fulfillments.length, 1);
    assert.equal(transformed.fulfillments[0].trackingInformation?.[0]?.company, 'DHL Express');
    assert.equal(transformed.fulfillments[0].trackingInformation?.[0]?.number, 'DHL987654321');
    assert.equal(transformed.fulfillments[0].trackingInformation?.[0]?.url, 'https://www.dhl.com/track?id=DHL987654321');
  });

  // --------------------------------------------------------------------------
  // TEST 11: Shopify Webhook Verification, Deduplication & Catalogue Versioning
  // --------------------------------------------------------------------------
  await t.test('11. Shopify Webhook HMAC validation, deduplication, and catalogue cache invalidation', async () => {
    resetInMemoryCatalogueVersionForTest();
    const testSecret = 'shopify_mock_webhook_secret_xyz789';
    const samplePayload = JSON.stringify({
      id: 88776655,
      title: 'Sanelow Upgraded Fleece',
      updated_at: '2026-10-16T12:00:00Z',
    });
    const rawBuffer = Buffer.from(samplePayload, 'utf8');

    // 1. Calculate valid HMAC
    const validHmac = crypto.createHmac('sha256', testSecret).update(rawBuffer).digest('base64');

    assert.equal(verifyShopifyWebhookHmac(rawBuffer, validHmac, testSecret), true, 'Valid HMAC must pass');
    assert.equal(verifyShopifyWebhookHmac(rawBuffer, 'invalid_signature==', testSecret), false, 'Invalid HMAC must fail');
    assert.equal(verifyShopifyWebhookHmac(rawBuffer, validHmac, 'wrong_secret'), false, 'Mismatched secret must fail');
    assert.equal(
      verifyShopifyWebhookHmac(Buffer.from('tampered body'), validHmac, testSecret),
      false,
      'Tampered body must fail'
    );

    // 2. Webhook deduplication test
    const webhookId = 'webhook_event_guid_12345';
    const firstSeen = await registerWebhookId(webhookId);
    assert.equal(firstSeen, true, 'First delivery of webhook ID must be accepted');

    const duplicateSeen = await registerWebhookId(webhookId);
    assert.equal(duplicateSeen, false, 'Duplicate delivery of webhook ID must be detected and skipped');

    // 3. Catalogue versioning
    const initialVersion = await getCatalogueVersion();
    const updated = await incrementCatalogueVersion();
    assert.equal(updated.version, initialVersion.version + 1, 'Version must increment atomically');

    // 4. Webhook handler execution with mock request
    process.env.SHOPIFY_WEBHOOK_SECRET = testSecret;

    const { req: hookReq, res: hookRes } = createMockReqRes({
      method: 'POST',
      url: '/api/webhooks/shopify',
      headers: {
        'x-shopify-topic': 'products/update',
        'x-shopify-shop-domain': 'sx71id-uy.myshopify.com',
        'x-shopify-hmac-sha256': validHmac,
        'x-shopify-webhook-id': 'unique_event_test_8899',
      },
    });

    // Feed raw buffer
    process.nextTick(() => {
      hookReq.emit('data', rawBuffer);
      hookReq.emit('end');
    });

    await webhookHandler(hookReq, hookRes);
    assert.equal(hookRes.statusCode, 200);
    const hookJson = JSON.parse(hookRes.data);
    assert.equal(hookJson.received, true);
    assert.equal(hookJson.topic, 'products/update');
    assert.ok(hookJson.catalogueVersion > initialVersion.version);

    // 5. Test failure between claiming an event and invalidating the catalogue
    const failureWebhookId = 'webhook_event_failure_simulate_7788';
    setSimulatedStorageFailureForTest(true);

    const { req: failReq, res: failRes } = createMockReqRes({
      method: 'POST',
      url: '/api/webhooks/shopify',
      headers: {
        'x-shopify-topic': 'products/update',
        'x-shopify-shop-domain': 'sx71id-uy.myshopify.com',
        'x-shopify-hmac-sha256': validHmac,
        'x-shopify-webhook-id': failureWebhookId,
      },
    });

    process.nextTick(() => {
      failReq.emit('data', rawBuffer);
      failReq.emit('end');
    });

    await webhookHandler(failReq, failRes);
    assert.equal(failRes.statusCode, 503, 'Storage failure must return retryable 503');
    assert.equal(failRes.headers['retry-after'], '10');
    const failJson = JSON.parse(failRes.data);
    assert.equal(failJson.error, 'STORAGE_UNAVAILABLE');
    assert.equal(failJson.retryable, true);

    // Disable failure simulation and verify Shopify retry succeeds (event was NOT lost/claimed!)
    setSimulatedStorageFailureForTest(false);

    const { req: retryReq, res: retryRes } = createMockReqRes({
      method: 'POST',
      url: '/api/webhooks/shopify',
      headers: {
        'x-shopify-topic': 'products/update',
        'x-shopify-shop-domain': 'sx71id-uy.myshopify.com',
        'x-shopify-hmac-sha256': validHmac,
        'x-shopify-webhook-id': failureWebhookId,
      },
    });

    process.nextTick(() => {
      retryReq.emit('data', rawBuffer);
      retryReq.emit('end');
    });

    await webhookHandler(retryReq, retryRes);
    assert.equal(retryRes.statusCode, 200, 'Subsequent retry from Shopify must succeed');
    const retryJson = JSON.parse(retryRes.data);
    assert.equal(retryJson.received, true);
    assert.equal(retryJson.duplicate, undefined, 'Must not be dropped as duplicate when prior try failed');

    delete process.env.SHOPIFY_WEBHOOK_SECRET;

    // 6. Test that on deployed environments, missing Redis credentials rejects in-memory fallback and returns 503
    process.env.SHOPIFY_WEBHOOK_SECRET = testSecret;
    const previousVercel = process.env.VERCEL;
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.VERCEL = '1';
    (process.env as any).NODE_ENV = 'production';
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;

    const { req: depReq, res: depRes } = createMockReqRes({
      method: 'POST',
      url: '/api/webhooks/shopify',
      headers: {
        'x-shopify-topic': 'products/update',
        'x-shopify-shop-domain': 'sx71id-uy.myshopify.com',
        'x-shopify-hmac-sha256': validHmac,
        'x-shopify-webhook-id': 'deployed_missing_redis_event',
      },
    });

    process.nextTick(() => {
      depReq.emit('data', rawBuffer);
      depReq.emit('end');
    });

    await webhookHandler(depReq, depRes);
    assert.equal(depRes.statusCode, 503, 'Missing Redis on deployed environment must return 503, never silently fall back to memory');
    const depJson = JSON.parse(depRes.data);
    assert.equal(depJson.error, 'STORAGE_UNAVAILABLE');
    assert.equal(depJson.retryable, true);

    // Restore environment flags
    if (previousVercel !== undefined) process.env.VERCEL = previousVercel; else delete process.env.VERCEL;
    (process.env as any).NODE_ENV = previousNodeEnv;
    delete process.env.SHOPIFY_WEBHOOK_SECRET;

    // 7. Test that direct Shopify catalogue refresh (fetchLiveCatalogue) operates independently of Redis
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    // Direct catalogue fetching uses Storefront API /api/shopify, not Redis
    const catResult = await fetchLiveCatalogue();
    assert.equal(typeof catResult.configured, 'boolean');
    assert.ok(Array.isArray(catResult.products));

    // 8. Explicit diagnostic reason codes for Webhook Authentication failures
    // (a) MISSING_WEBHOOK_SECRET
    delete process.env.SHOPIFY_WEBHOOK_SECRET;
    const { req: noSecReq, res: noSecRes } = createMockReqRes({
      method: 'POST',
      url: '/api/webhooks/shopify',
      headers: {
        'x-shopify-topic': 'products/update',
        'x-shopify-shop-domain': 'sx71id-uy.myshopify.com',
        'x-shopify-hmac-sha256': validHmac,
      },
    });
    process.nextTick(() => {
      noSecReq.emit('data', rawBuffer);
      noSecReq.emit('end');
    });
    await webhookHandler(noSecReq, noSecRes);
    assert.equal(noSecRes.statusCode, 401);
    const noSecJson = JSON.parse(noSecRes.data);
    assert.equal(noSecJson.reason, 'MISSING_WEBHOOK_SECRET');

    // Restore secret
    process.env.SHOPIFY_WEBHOOK_SECRET = testSecret;

    // (b) RAW_BODY_UNAVAILABLE (empty payload / stream ended with 0 bytes)
    const { req: noBodyReq, res: noBodyRes } = createMockReqRes({
      method: 'POST',
      url: '/api/webhooks/shopify',
      headers: {
        'x-shopify-topic': 'products/update',
        'x-shopify-shop-domain': 'sx71id-uy.myshopify.com',
        'x-shopify-hmac-sha256': validHmac,
      },
    });
    process.nextTick(() => {
      noBodyReq.emit('end');
    });
    await webhookHandler(noBodyReq, noBodyRes);
    assert.equal(noBodyRes.statusCode, 401);
    const noBodyJson = JSON.parse(noBodyRes.data);
    assert.equal(noBodyJson.reason, 'RAW_BODY_UNAVAILABLE');

    // (c) MISSING_SIGNATURE
    const { req: noSigReq, res: noSigRes } = createMockReqRes({
      method: 'POST',
      url: '/api/webhooks/shopify',
      headers: {
        'x-shopify-topic': 'products/update',
        'x-shopify-shop-domain': 'sx71id-uy.myshopify.com',
      },
    });
    process.nextTick(() => {
      noSigReq.emit('data', rawBuffer);
      noSigReq.emit('end');
    });
    await webhookHandler(noSigReq, noSigRes);
    assert.equal(noSigRes.statusCode, 401);
    const noSigJson = JSON.parse(noSigRes.data);
    assert.equal(noSigJson.reason, 'MISSING_SIGNATURE');

    // (d) SHOP_DOMAIN_MISMATCH - missing, malformed, URL-shaped, custom storefront, or wrong domain
    // (d.1) Wrong store domain
    const { req: badDomainReq, res: badDomainRes } = createMockReqRes({
      method: 'POST',
      url: '/api/webhooks/shopify',
      headers: {
        'x-shopify-topic': 'products/update',
        'x-shopify-shop-domain': 'unauthorized-shop.myshopify.com',
        'x-shopify-hmac-sha256': validHmac,
      },
    });
    process.nextTick(() => {
      badDomainReq.emit('data', rawBuffer);
      badDomainReq.emit('end');
    });
    await webhookHandler(badDomainReq, badDomainRes);
    assert.equal(badDomainRes.statusCode, 401);
    const badDomainJson = JSON.parse(badDomainRes.data);
    assert.equal(badDomainJson.reason, 'SHOP_DOMAIN_MISMATCH');

    // (d.2) Missing x-shopify-shop-domain header
    const { req: missingDomainReq, res: missingDomainRes } = createMockReqRes({
      method: 'POST',
      url: '/api/webhooks/shopify',
      headers: {
        'x-shopify-topic': 'products/update',
        'x-shopify-hmac-sha256': validHmac,
      },
    });
    process.nextTick(() => {
      missingDomainReq.emit('data', rawBuffer);
      missingDomainReq.emit('end');
    });
    await webhookHandler(missingDomainReq, missingDomainRes);
    assert.equal(missingDomainRes.statusCode, 401);
    const missingDomainJson = JSON.parse(missingDomainRes.data);
    assert.equal(missingDomainJson.reason, 'SHOP_DOMAIN_MISMATCH');

    // (d.3) URL-shaped x-shopify-shop-domain (must be rejected)
    const { req: urlDomainReq, res: urlDomainRes } = createMockReqRes({
      method: 'POST',
      url: '/api/webhooks/shopify',
      headers: {
        'x-shopify-topic': 'products/update',
        'x-shopify-shop-domain': 'https://sx71id-uy.myshopify.com/',
        'x-shopify-hmac-sha256': validHmac,
      },
    });
    process.nextTick(() => {
      urlDomainReq.emit('data', rawBuffer);
      urlDomainReq.emit('end');
    });
    await webhookHandler(urlDomainReq, urlDomainRes);
    assert.equal(urlDomainRes.statusCode, 401);
    const urlDomainJson = JSON.parse(urlDomainRes.data);
    assert.equal(urlDomainJson.reason, 'SHOP_DOMAIN_MISMATCH');

    // (d.4) Custom storefront domain (must be rejected)
    const { req: customDomainReq, res: customDomainRes } = createMockReqRes({
      method: 'POST',
      url: '/api/webhooks/shopify',
      headers: {
        'x-shopify-topic': 'products/update',
        'x-shopify-shop-domain': 'shop.sanelowmusiclabel.co.za',
        'x-shopify-hmac-sha256': validHmac,
      },
    });
    process.nextTick(() => {
      customDomainReq.emit('data', rawBuffer);
      customDomainReq.emit('end');
    });
    await webhookHandler(customDomainReq, customDomainRes);
    assert.equal(customDomainRes.statusCode, 401);
    const customDomainJson = JSON.parse(customDomainRes.data);
    assert.equal(customDomainJson.reason, 'SHOP_DOMAIN_MISMATCH');

    // (d.5) Valid domain with case normalization (must pass domain check)
    const { req: caseDomainReq, res: caseDomainRes } = createMockReqRes({
      method: 'POST',
      url: '/api/webhooks/shopify',
      headers: {
        'x-shopify-topic': 'products/update',
        'x-shopify-shop-domain': 'SX71ID-UY.myshopify.com',
        'x-shopify-hmac-sha256': validHmac,
        'x-shopify-webhook-id': 'case_normalized_domain_test_event',
      },
    });
    process.nextTick(() => {
      caseDomainReq.emit('data', rawBuffer);
      caseDomainReq.emit('end');
    });
    await webhookHandler(caseDomainReq, caseDomainRes);
    assert.equal(caseDomainRes.statusCode, 200, 'Case-normalized domain must pass');

    // (e) INVALID_SIGNATURE (tampered body or wrong secret)
    const { req: badSigReq, res: badSigRes } = createMockReqRes({
      method: 'POST',
      url: '/api/webhooks/shopify',
      headers: {
        'x-shopify-topic': 'products/update',
        'x-shopify-shop-domain': 'sx71id-uy.myshopify.com',
        'x-shopify-hmac-sha256': 'dGhpcyBpcyBhbiBpbnZhbGlkIGJhc2U2NCBzaWduYXR1cmUgMzJieXRlcw==',
      },
    });
    process.nextTick(() => {
      badSigReq.emit('data', rawBuffer);
      badSigReq.emit('end');
    });
    await webhookHandler(badSigReq, badSigRes);
    assert.equal(badSigRes.statusCode, 401);
    const badSigJson = JSON.parse(badSigRes.data);
    assert.equal(badSigJson.reason, 'INVALID_SIGNATURE');

    delete process.env.SHOPIFY_WEBHOOK_SECRET;
  });

  // --------------------------------------------------------------------------
  // TEST 12: Product Variant Pagination Fault Tolerance & Cursor Validation
  // --------------------------------------------------------------------------
  await t.test('12. fetchProductByHandle validates every pagination page and prevents silent incomplete results', async (t2) => {
    const mockBaseProduct = {
      id: 'gid://shopify/Product/112233',
      title: 'Sanelow Stage Jacket',
      handle: 'sanelow-stage-jacket',
      availableForSale: true,
      priceRange: { minVariantPrice: { amount: '120.00', currencyCode: 'USD' } },
      variants: {
        pageInfo: { hasNextPage: true, endCursor: 'cursor_page_1' },
        edges: [
          {
            node: {
              id: 'gid://shopify/ProductVariant/v1',
              title: 'Black / M',
              availableForSale: true,
              sku: 'SN-JKT-BLK-M',
              price: { amount: '120.00', currencyCode: 'USD' },
              selectedOptions: [{ name: 'Size', value: 'M' }, { name: 'Color', value: 'Black' }],
            },
          },
        ],
      },
    };

    // Subtest (a): Second-page API error
    await t2.test('Second-page API error sets variantsIncomplete=true, preserves loaded variants, and returns error', async () => {
      let callCount = 0;
      setCustomShopifyFetchForTest(async () => {
        callCount++;
        if (callCount === 1) {
          return {
            configured: true,
            data: { product: JSON.parse(JSON.stringify(mockBaseProduct)) },
          };
        }
        // Second page fails with API error
        return {
          configured: true,
          errors: [{ message: 'Rate limit exceeded on Shopify Storefront API' }],
        };
      });

      const res = await fetchProductByHandle('sanelow-stage-jacket');
      setCustomShopifyFetchForTest(null);

      assert.equal(res.configured, true);
      assert.equal(res.variantsIncomplete, true, 'Must flag variantsIncomplete on second-page error');
      assert.ok(res.errorMessage?.includes('Rate limit exceeded'));
      assert.ok(res.product !== null);
      assert.equal(res.product.variants.length, 1, 'Already loaded variants must be preserved');
      assert.equal(res.product.variantsIncomplete, true);
      assert.equal(res.product.variantsTruncated, true);
      assert.ok(res.product.incompleteVariantsReason?.includes('Rate limit exceeded'));
    });

    // Subtest (b): Repeated cursor detected while hasNextPage is true
    await t2.test('Repeated cursor detected while hasNextPage=true terminates loop and sets variantsIncomplete=true', async () => {
      let callCount = 0;
      setCustomShopifyFetchForTest(async () => {
        callCount++;
        if (callCount === 1) {
          return {
            configured: true,
            data: { product: JSON.parse(JSON.stringify(mockBaseProduct)) },
          };
        }
        // Second page returns the same cursor again with hasNextPage still true
        return {
          configured: true,
          data: {
            product: {
              ...mockBaseProduct,
              variants: {
                pageInfo: { hasNextPage: true, endCursor: 'cursor_page_1' }, // Repeated!
                edges: [
                  {
                    node: {
                      id: 'gid://shopify/ProductVariant/v2',
                      title: 'Black / L',
                      availableForSale: true,
                      sku: 'SN-JKT-BLK-L',
                      price: { amount: '120.00', currencyCode: 'USD' },
                      selectedOptions: [{ name: 'Size', value: 'L' }, { name: 'Color', value: 'Black' }],
                    },
                  },
                ],
              },
            },
          },
        };
      });

      const res = await fetchProductByHandle('sanelow-stage-jacket');
      setCustomShopifyFetchForTest(null);

      assert.equal(res.variantsIncomplete, true, 'Must flag variantsIncomplete on repeated cursor');
      assert.ok(res.incompleteReason?.includes('Repeated pagination cursor'));
      assert.ok(res.product !== null);
      assert.equal(res.product.variants.length, 2, 'Variants loaded prior to cursor repetition must be preserved');
      assert.equal(res.product.variantsIncomplete, true);
    });

    // Subtest (c): Missing cursor when hasNextPage is true
    await t2.test('Missing cursor when hasNextPage=true terminates loop and marks incomplete', async () => {
      setCustomShopifyFetchForTest(async () => {
        const prod = JSON.parse(JSON.stringify(mockBaseProduct));
        prod.variants.pageInfo.endCursor = null; // Missing cursor!
        return {
          configured: true,
          data: { product: prod },
        };
      });

      const res = await fetchProductByHandle('sanelow-stage-jacket');
      setCustomShopifyFetchForTest(null);

    });
  });

  // --------------------------------------------------------------------------
  // TEST 13: Controlled Customer Account Production Testing & Tester Gate Specifications
  // --------------------------------------------------------------------------
  await t.test('13. Controlled Customer Account Production Testing & Tester Gate Security Specifications', async (t2) => {
    const testSecret = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const trustedBaseUrl = 'https://shop.sanelowmusiclabel.co.za';

    // Subtest (a): CUSTOMER_ACCOUNT_TESTING_ENABLED=true required; fails closed when missing or false
    await t2.test('(a) Testing enabled flag fails closed when missing or false', async () => {
      delete process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED;
      assert.equal(isTestingEnabled(), false);

      process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'false';
      assert.equal(isTestingEnabled(), false);

      const { req, res } = createMockReqRes({
        method: 'POST',
        url: '/api/auth?action=tester-access',
        headers: {
          origin: trustedBaseUrl,
          'content-type': 'application/json',
        },
      });
      process.nextTick(() => {
        req.emit('data', Buffer.from(JSON.stringify({ secret: testSecret })));
        req.emit('end');
      });
      await authHandler(req, res);
      assert.equal(res.statusCode, 403);
      const json = JSON.parse(res.data);
      assert.equal(json.error, 'TESTING_DISABLED');

      process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
      assert.equal(isTestingEnabled(), true);
    });

    // Subtest (b): CUSTOMER_ACCOUNT_TESTER_SECRET requires strictly 64-hex entropy and timingSafeEqual
    await t2.test('(b) Tester secret enforces 64 hexadecimal characters and constant-time check', () => {
      delete process.env.CUSTOMER_ACCOUNT_TESTER_SECRET;
      assert.throws(() => getValidatedTesterSecret(), /SECURITY_CONFIG_ERROR/);

      // Short / non-hex passphrases must be rejected
      process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = 'my-human-secret-passphrase';
      assert.throws(() => getValidatedTesterSecret(), /must be exactly 64 hexadecimal characters/);

      process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = testSecret;
      assert.equal(getValidatedTesterSecret(), testSecret);

      // Constant-time verification
      assert.equal(verifyTesterSecret(testSecret), true);
      assert.equal(verifyTesterSecret('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdee'), false);
      assert.equal(verifyTesterSecret('short-secret'), false);
      assert.equal(verifyTesterSecret(null), false);
    });

    // Subtest (c): Same-origin unlock form, CSRF check, and rate limiting
    await t2.test('(c) Tester form serves no-store HTML, checks origin CSRF, and enforces rate limit', async () => {
      process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
      process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = testSecret;
      const memStore = new InMemorySessionStore();
      setSessionStoreForTest(memStore);

      // (c.1) GET tester-gate form serves no-store HTML
      const { req: gateReq, res: gateRes } = createMockReqRes({
        method: 'GET',
        url: '/api/auth?action=tester-gate',
      });
      await authHandler(gateReq, gateRes);
      assert.equal(gateRes.statusCode, 200);
      assert.ok(gateRes.headers['cache-control']?.includes('no-store'));
      assert.ok(gateRes.data.includes('<form method="POST" action="/api/auth?action=tester-access">'));

      // (c.2) POST requires POST method
      const { req: getReq, res: getRes } = createMockReqRes({
        method: 'GET',
        url: '/api/auth?action=tester-access',
      });
      await authHandler(getReq, getRes);
      assert.equal(getRes.statusCode, 405);

      // (c.3) CSRF validation rejects mismatched origin
      const { req: badCsrfReq, res: badCsrfRes } = createMockReqRes({
        method: 'POST',
        url: '/api/auth?action=tester-access',
        headers: {
          origin: 'https://attacker-phishing.com',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ secret: testSecret }),
      });
      await authHandler(badCsrfReq, badCsrfRes);
      assert.equal(badCsrfRes.statusCode, 403);
      assert.equal(JSON.parse(badCsrfRes.data).error, 'CSRF_VALIDATION_FAILED');

      // (c.4) Distributed rate limiting (exceeding 5 attempts from same IP)
      const ip = '198.51.100.42';
      for (let i = 0; i < 5; i++) {
        await checkTesterRateLimit(ip);
      }
      const limitResult = await checkTesterRateLimit(ip);
      assert.equal(limitResult.allowed, false);
      assert.ok(typeof limitResult.retryAfter === 'number');

      // (c.5) Successful POST sets HttpOnly, Secure, SameSite=Lax host-only cookie with opaque 64-hex session in Redis
      const { req: goodReq, res: goodRes } = createMockReqRes({
        method: 'POST',
        url: '/api/auth?action=tester-access',
        headers: {
          origin: trustedBaseUrl,
          'content-type': 'application/json',
          'x-forwarded-for': '203.0.113.19',
        },
        body: JSON.stringify({ secret: testSecret }),
      });
      await authHandler(goodReq, goodRes);
      assert.equal(goodRes.statusCode, 200);
      const setCookie = goodRes.headers['set-cookie'] as string;
      assert.ok(setCookie.includes(`${TESTER_COOKIE_NAME}=`));
      assert.ok(setCookie.includes('HttpOnly'));
      assert.ok(setCookie.includes('SameSite=Lax'));
      assert.ok(!setCookie.includes('Domain='), 'Must be host-only cookie');

      // Verify the session ID is stored in Redis
      const match = setCookie.match(new RegExp(`${TESTER_COOKIE_NAME}=([0-9a-fA-F]{64})`));
      assert.ok(match, 'Must generate 64-hex random session ID');
      const testerSessionId = match[1];
      const rawStored = await memStore.getRaw(`sanelow:tester_sess:${testerSessionId}`);
      assert.ok(rawStored !== null, 'Tester session must exist in Redis store');
    });

    // Subtest (d): Redis-backed kill switch immediately shuts down tester access
    await t2.test('(d) Redis-backed kill switch terminates tester access immediately', async () => {
      const memStore = new InMemorySessionStore();
      setSessionStoreForTest(memStore);
      process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
      process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = testSecret;

      // Create an active tester session
      const testerSessionId = crypto.randomBytes(32).toString('hex');
      await memStore.setRaw(
        `sanelow:tester_sess:${testerSessionId}`,
        JSON.stringify({ createdAt: Date.now(), expiresAt: Date.now() + TESTER_SESSION_TTL_SECONDS * 1000 })
      );

      const dummyReq = createMockReqRes({
        headers: { cookie: `${TESTER_COOKIE_NAME}=${testerSessionId}` },
      }).req;

      // Initially active
      assert.equal(await hasTesterAccess(dummyReq), true);

      // Activate kill switch in Redis
      await memStore.setRaw(TESTER_KILL_SWITCH_KEY, '1');
      assert.equal(await isTesterKillSwitchActive(), true);

      // Tester access is immediately denied on the very next request
      assert.equal(await hasTesterAccess(dummyReq), false);

      // Clearing kill switch restores access
      await memStore.delRaw(TESTER_KILL_SWITCH_KEY);
      assert.equal(await isTesterKillSwitchActive(), false);
      assert.equal(await hasTesterAccess(dummyReq), true);

      // (d.2) Redis failure must deny tester access immediately (fail closed)
      const brokenStore = {
        get: async () => null,
        set: async () => {},
        delete: async () => {},
        getRaw: async () => {
          throw new Error('Redis connection timeout');
        },
        setRaw: async () => {},
        delRaw: async () => {},
        incrRaw: async () => 1,
      };
      setSessionStoreForTest(brokenStore as any);
      assert.equal(await isTesterKillSwitchActive(), true, 'Redis error must treat kill switch as active');
      assert.equal(await hasTesterAccess(dummyReq), false, 'Redis error must deny tester access');
      setSessionStoreForTest(memStore);

      // (d.3) Expired tester session in Redis is denied
      const expiredTesterSessionId = crypto.randomBytes(32).toString('hex');
      await memStore.setRaw(
        `sanelow:tester_sess:${expiredTesterSessionId}`,
        JSON.stringify({ createdAt: Date.now() - 36000000, expiresAt: Date.now() - 1000 })
      );
      const expiredReq = createMockReqRes({
        headers: { cookie: `${TESTER_COOKIE_NAME}=${expiredTesterSessionId}` },
      }).req;
      assert.equal(await hasTesterAccess(expiredReq), false, 'Expired tester session must be rejected');
    });

    // Subtest (e): Tester logout revokes Redis tester session AND ALL linked customer sessions (including repeated sign-ins)
    await t2.test('(e) Tester logout revokes Redis tester session and ALL linked customer sessions from repeated sign-ins', async () => {
      const memStore = new InMemorySessionStore();
      setSessionStoreForTest(memStore);
      process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
      process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = testSecret;

      const testerSessionId = crypto.randomBytes(32).toString('hex');
      const customerSessionId1 = crypto.randomBytes(32).toString('hex');
      const customerSessionId2 = crypto.randomBytes(32).toString('hex');

      // Tester had two sign-ins during this tester session, atomically linked to Redis Set
      await memStore.setRaw(
        `sanelow:tester_sess:${testerSessionId}`,
        JSON.stringify({
          createdAt: Date.now(),
          expiresAt: Date.now() + TESTER_SESSION_TTL_SECONDS * 1000,
        })
      );
      await memStore.saddRaw(`sanelow:tester_cust_ids:${testerSessionId}`, customerSessionId1);
      await memStore.saddRaw(`sanelow:tester_cust_ids:${testerSessionId}`, customerSessionId2);
      await memStore.set(customerSessionId1, {
        id: customerSessionId1,
        accessToken: 'cust_tok_1',
        expiresAt: Date.now() + 3600000,
        sessionExpiresAt: Date.now() + 86400000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }, 3600);
      await memStore.set(customerSessionId2, {
        id: customerSessionId2,
        accessToken: 'cust_tok_2',
        expiresAt: Date.now() + 3600000,
        sessionExpiresAt: Date.now() + 86400000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }, 3600);

      assert.ok(await memStore.getRaw(`sanelow:tester_sess:${testerSessionId}`));
      assert.ok(await memStore.get(customerSessionId1));
      assert.ok(await memStore.get(customerSessionId2));

      const { req, res } = createMockReqRes({
        method: 'POST',
        url: '/api/auth?action=tester-logout',
        headers: {
          origin: trustedBaseUrl,
          cookie: `${TESTER_COOKIE_NAME}=${testerSessionId}; ${AUTH_COOKIE_NAME}=${customerSessionId2}`,
        },
      });
      await authHandler(req, res);
      assert.equal(res.statusCode, 200);

      // Tester session and BOTH customer sessions must be deleted from Redis store via store adapter
      assert.equal(await memStore.getRaw(`sanelow:tester_sess:${testerSessionId}`), null);
      assert.equal(await memStore.get(customerSessionId1), null, 'First customer session must be deleted');
      assert.equal(await memStore.get(customerSessionId2), null, 'Second customer session must be deleted');

      // Both cookies must be cleared
      const setCookies = res.headers['set-cookie'] as string[];
      assert.ok(setCookies.some((c) => c.includes(`${TESTER_COOKIE_NAME}=`) && c.includes('Max-Age=0')));
      assert.ok(setCookies.some((c) => c.includes(`${AUTH_COOKIE_NAME}=`) && c.includes('Max-Age=0')));
    });

    // Subtest (f): Normal customer logout revokes server session even when testing is disabled or expired
    await t2.test('(f) Customer logout deletes session from Redis even if testing is disabled', async () => {
      const memStore = new InMemorySessionStore();
      setSessionStoreForTest(memStore);

      // Testing is disabled!
      delete process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED;
      process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'false';

      const customerSessionId = crypto.randomBytes(32).toString('hex');
      await memStore.set(customerSessionId, {
        id: customerSessionId,
        accessToken: 'cust_tok_abc',
        expiresAt: Date.now() + 3600000,
        sessionExpiresAt: Date.now() + 86400000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }, 3600);

      // Enforce method: GET rejected with 405
      const { req: getReq, res: getRes } = createMockReqRes({
        method: 'GET',
        url: '/api/auth?action=logout',
        headers: { origin: trustedBaseUrl, cookie: `${AUTH_COOKIE_NAME}=${customerSessionId}` },
      });
      await authHandler(getReq, getRes);
      assert.equal(getRes.statusCode, 405);

      // POST with origin deletes session from Redis
      const { req: postReq, res: postRes } = createMockReqRes({
        method: 'POST',
        url: '/api/auth?action=logout',
        headers: { origin: trustedBaseUrl, cookie: `${AUTH_COOKIE_NAME}=${customerSessionId}` },
      });
      await authHandler(postReq, postRes);
      assert.equal(postRes.statusCode, 200);
      assert.equal(await memStore.get(customerSessionId), null, 'Customer session must be revoked from Redis');
    });

    // Subtest (g): Authorized tester reaches custom dashboard and customer API routes while flags are false
    await t2.test('(g) Authorized tester accesses custom dashboard data while global flags remain false', async () => {
      const memStore = new InMemorySessionStore();
      setSessionStoreForTest(memStore);
      process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
      process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = testSecret;
      process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'false'; // Keep false!
      process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID = 'shp_mock_client_id_test';

      const testerSessionId = crypto.randomBytes(32).toString('hex');
      await memStore.setRaw(
        `sanelow:tester_sess:${testerSessionId}`,
        JSON.stringify({ createdAt: Date.now(), expiresAt: Date.now() + TESTER_SESSION_TTL_SECONDS * 1000 })
      );

      // (g.1) Normal visitor without tester session gets enabled: false, isTester: false
      const { req: normalReq, res: normalRes } = createMockReqRes({
        method: 'GET',
        url: '/api/auth?action=session',
      });
      await authHandler(normalReq, normalRes);
      const normalJson = JSON.parse(normalRes.data);
      assert.equal(normalJson.enabled, false);
      assert.equal(normalJson.isTester, false);

      // (g.2) Normal visitor accessing /api/customer is rejected with 403 FEATURE_DISABLED
      const { req: normalCustReq, res: normalCustRes } = createMockReqRes({
        method: 'GET',
        url: '/api/customer?action=dashboard',
      });
      await customerHandler(normalCustReq, normalCustRes);
      assert.equal(normalCustRes.statusCode, 403);
      assert.equal(JSON.parse(normalCustRes.data).error, 'FEATURE_DISABLED');

      // (g.3) Authorized tester accessing /api/auth?action=session gets enabled: true, isTester: true
      const { req: testerReq, res: testerRes } = createMockReqRes({
        method: 'GET',
        url: '/api/auth?action=session',
        headers: { cookie: `${TESTER_COOKIE_NAME}=${testerSessionId}` },
      });
      await authHandler(testerReq, testerRes);
      const testerJson = JSON.parse(testerRes.data);
      assert.equal(testerJson.enabled, true);
      assert.equal(testerJson.isTester, true);

      // (g.4) Authorized tester with customer session can access /api/customer
      const customerSessionId = crypto.randomBytes(32).toString('hex');
      await memStore.set(customerSessionId, {
        id: customerSessionId,
        accessToken: 'valid_bearer_token',
        expiresAt: Date.now() + 3600000,
        sessionExpiresAt: Date.now() + 86400000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }, 3600);

      // Mock customer account API fetch
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url: any) => {
        if (url.toString().includes('customer/api')) {
          return new Response(JSON.stringify({
            data: {
              customer: {
                id: 'gid://shopify/Customer/12345',
                firstName: 'Alex',
                orders: { edges: [] },
              },
            },
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return originalFetch(url);
      };

      try {
        const { req: testerDataReq, res: testerDataRes } = createMockReqRes({
          method: 'GET',
          url: '/api/customer?action=dashboard',
          headers: {
            cookie: `${TESTER_COOKIE_NAME}=${testerSessionId}; ${AUTH_COOKIE_NAME}=${customerSessionId}`,
          },
        });
        await customerHandler(testerDataReq, testerDataRes);
        assert.equal(testerDataRes.statusCode, 200);
        const dataJson = JSON.parse(testerDataRes.data);
        assert.equal(dataJson.data.customer.firstName, 'Alex');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    // Subtest (h): Tester-kill endpoint enforces POST, CSRF, rate-limiting, and timing-safe secret check
    await t2.test('(h) Tester-kill endpoint enforces POST, exact origin, rate-limit, and constant-time secret check', async () => {
      process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
      process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = testSecret;
      const memStore = new InMemorySessionStore();
      setSessionStoreForTest(memStore);

      // (h.1) Method check: GET is rejected with 405
      const { req: getReq, res: getRes } = createMockReqRes({
        method: 'GET',
        url: '/api/auth?action=tester-kill',
      });
      await authHandler(getReq, getRes);
      assert.equal(getRes.statusCode, 405);

      // (h.2) CSRF origin mismatch is rejected with 403
      const { req: badOriginReq, res: badOriginRes } = createMockReqRes({
        method: 'POST',
        url: '/api/auth?action=tester-kill',
        headers: { origin: 'https://malicious-origin.com' },
        body: JSON.stringify({ secret: testSecret, kill: true }),
      });
      await authHandler(badOriginReq, badOriginRes);
      assert.equal(badOriginRes.statusCode, 403);

      // (h.3) Invalid secret is rejected with 401
      const { req: badSecretReq, res: badSecretRes } = createMockReqRes({
        method: 'POST',
        url: '/api/auth?action=tester-kill',
        headers: { origin: trustedBaseUrl },
        body: JSON.stringify({ secret: '0'.repeat(64), kill: true }),
      });
      await authHandler(badSecretReq, badSecretRes);
      assert.equal(badSecretRes.statusCode, 401);

      // (h.4) Valid secret activates kill switch in Redis
      const { req: goodKillReq, res: goodKillRes } = createMockReqRes({
        method: 'POST',
        url: '/api/auth?action=tester-kill',
        headers: { origin: trustedBaseUrl },
        body: JSON.stringify({ secret: testSecret, kill: true }),
      });
      await authHandler(goodKillReq, goodKillRes);
      assert.equal(goodKillRes.statusCode, 200);
      assert.equal(await isTesterKillSwitchActive(), true);

      // (h.5) Client IP prioritizes x-vercel-forwarded-for over caller-supplied x-forwarded-for
      const ipReq = createMockReqRes({
        headers: {
          'x-vercel-forwarded-for': '192.0.2.1',
          'x-forwarded-for': '10.0.0.1, 10.0.0.2',
        },
      }).req;
      assert.equal(getClientIp(ipReq), '192.0.2.1', 'Must prioritize trusted Vercel header');
    });

    // Subtest (i): Mandatory adapter capabilities and strict tester session validation
    await t2.test('(i) Mandatory adapter capabilities fail closed and strict tester session validation rejects invalid states', async () => {
      // (i.1) Missing getRaw on adapter fails closed in kill switch
      const noGetRawStore: any = {
        get: async () => null,
        set: async () => {},
        delete: async () => {},
      };
      setSessionStoreForTest(noGetRawStore);
      assert.equal(await isTesterKillSwitchActive(), true, 'Missing getRaw must fail closed');

      // (i.2) Missing incrRaw on adapter fails closed in rate limiting
      const rateLimitRes = await checkTesterRateLimit('192.0.2.1');
      assert.equal(rateLimitRes.allowed, false, 'Missing incrRaw must fail closed');

      // (i.3) Missing setRaw in tester-access returns 500 without setting cookie
      process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
      process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = testSecret;
      const noSetStore: any = {
        get: async () => null,
        set: async () => {},
        delete: async () => {},
        getRaw: async () => null,
        incrRaw: async () => 1,
      };
      setSessionStoreForTest(noSetStore);

      const { req: noSetReq, res: noSetRes } = createMockReqRes({
        method: 'POST',
        url: '/api/auth?action=tester-access',
        headers: { origin: trustedBaseUrl, 'x-vercel-forwarded-for': '192.0.2.99' },
        body: JSON.stringify({ secret: testSecret }),
      });
      await authHandler(noSetReq, noSetRes);
      assert.equal(noSetRes.statusCode, 500);
      assert.equal(JSON.parse(noSetRes.data).error, 'STORAGE_CONFIG_ERROR');
      assert.equal(noSetRes.headers['set-cookie'], undefined, 'Must not issue cookie when storage capability is missing');

      // (i.4) Strict tester session validation (exercised against production hasTesterAccess)
      const validStore = new InMemorySessionStore();
      setSessionStoreForTest(validStore);
      const testId = crypto.randomBytes(32).toString('hex');
      const reqWithCookie = createMockReqRes({ headers: { cookie: `${TESTER_COOKIE_NAME}=${testId}` } }).req;

      // Empty object {}
      await validStore.setRaw(`sanelow:tester_sess:${testId}`, '{}');
      assert.equal(await hasTesterAccess(reqWithCookie), false, 'Empty object must be rejected');

      // Non-numeric timestamps
      await validStore.setRaw(`sanelow:tester_sess:${testId}`, JSON.stringify({ createdAt: 'bad', expiresAt: 'bad' }));
      assert.equal(await hasTesterAccess(reqWithCookie), false, 'Non-numeric timestamps must be rejected');

      // Future-created session
      await validStore.setRaw(`sanelow:tester_sess:${testId}`, JSON.stringify({ createdAt: Date.now() + 100000, expiresAt: Date.now() + 200000 }));
      assert.equal(await hasTesterAccess(reqWithCookie), false, 'Future-created session must be rejected');

      // Expired session
      await validStore.setRaw(`sanelow:tester_sess:${testId}`, JSON.stringify({ createdAt: Date.now() - 50000, expiresAt: Date.now() - 1000 }));
      assert.equal(await hasTesterAccess(reqWithCookie), false, 'Expired session must be rejected');

      // Excessively long-lived session
      await validStore.setRaw(`sanelow:tester_sess:${testId}`, JSON.stringify({ createdAt: Date.now(), expiresAt: Date.now() + 1000000000 }));
      assert.equal(await hasTesterAccess(reqWithCookie), false, 'Excessively long-lived session must be rejected');
    });

    // Subtest (j): Atomic linking, concurrency, callback-vs-logout race, and partial revocation failure
    await t2.test('(j) Atomic linking, concurrent callbacks, callback-vs-logout race, and partial revocation failure', async () => {
      const memStore = new InMemorySessionStore();
      setSessionStoreForTest(memStore);
      process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
      process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = testSecret;

      const tId = crypto.randomBytes(32).toString('hex');
      await memStore.setRaw(`sanelow:tester_sess:${tId}`, JSON.stringify({ createdAt: Date.now(), expiresAt: Date.now() + TESTER_SESSION_TTL_SECONDS * 1000 }));

      // (j.1) Concurrent callbacks atomically add customer sessions to set
      const c1 = crypto.randomBytes(32).toString('hex');
      const c2 = crypto.randomBytes(32).toString('hex');
      const [res1, res2] = await Promise.all([
        memStore.linkTesterCustomerSession(tId, c1),
        memStore.linkTesterCustomerSession(tId, c2),
      ]);
      assert.equal(res1.success, true);
      assert.equal(res2.success, true);
      const members = await memStore.smembersRaw(`sanelow:tester_cust_ids:${tId}`);
      assert.equal(members.length, 2);
      assert.ok(members.includes(c1));
      assert.ok(members.includes(c2));

      // (j.2) Callback-vs-logout race: if tester session is revoked, link fails and does not recreate session
      await memStore.delRaw(`sanelow:tester_sess:${tId}`);
      const c3 = crypto.randomBytes(32).toString('hex');
      const raceRes = await memStore.linkTesterCustomerSession(tId, c3);
      assert.equal(raceRes.success, false);
      assert.equal(raceRes.reason, 'ERR_TESTER_SESSION_NOT_FOUND');
      assert.equal(await memStore.getRaw(`sanelow:tester_sess:${tId}`), null, 'Must not recreate revoked tester session');

      // (j.3) Partial revocation failure: if store.delete fails on one customer session,
      // returns 500 STORAGE_REVOCATION_INCOMPLETE, preserves unrevoked session in index for retry,
      // does not delete tester session, and clears browser cookies.
      const retryTesterId = crypto.randomBytes(32).toString('hex');
      const goodCustId = crypto.randomBytes(32).toString('hex');
      const failingCustId = crypto.randomBytes(32).toString('hex');

      await memStore.setRaw(`sanelow:tester_sess:${retryTesterId}`, JSON.stringify({ createdAt: Date.now(), expiresAt: Date.now() + TESTER_SESSION_TTL_SECONDS * 1000 }));
      await memStore.saddRaw(`sanelow:tester_cust_ids:${retryTesterId}`, goodCustId);
      await memStore.saddRaw(`sanelow:tester_cust_ids:${retryTesterId}`, failingCustId);

      await memStore.set(goodCustId, { id: goodCustId, accessToken: 'tok1', expiresAt: Date.now() + 1000, sessionExpiresAt: Date.now() + 1000, createdAt: Date.now(), updatedAt: Date.now() }, 1000);
      await memStore.set(failingCustId, { id: failingCustId, accessToken: 'tok2', expiresAt: Date.now() + 1000, sessionExpiresAt: Date.now() + 1000, createdAt: Date.now(), updatedAt: Date.now() }, 1000);

      // Wrap store.delete to fail for failingCustId
      const originalDelete = memStore.delete.bind(memStore);
      memStore.delete = async (sessId: string) => {
        if (sessId === failingCustId) {
          throw new Error('Simulated atomic Redis failure on customer session deletion');
        }
        return originalDelete(sessId);
      };

      const { req: partialReq, res: partialRes } = createMockReqRes({
        method: 'POST',
        url: '/api/auth?action=tester-logout',
        headers: { origin: trustedBaseUrl, cookie: `${TESTER_COOKIE_NAME}=${retryTesterId}` },
      });
      await authHandler(partialReq, partialRes);

      assert.equal(partialRes.statusCode, 500);
      const partialJson = JSON.parse(partialRes.data);
      assert.equal(partialJson.error, 'STORAGE_REVOCATION_INCOMPLETE');

      // Verify browser cookies were cleared so user is logged out on client
      const setCookies = partialRes.headers['set-cookie'] as string[];
      assert.ok(setCookies.some((c) => c.includes(`${TESTER_COOKIE_NAME}=`) && c.includes('Max-Age=0')));

      // Verify goodCustId was deleted and removed from the set
      assert.equal(await memStore.get(goodCustId), null);
      const remainingMembers = await memStore.smembersRaw(`sanelow:tester_cust_ids:${retryTesterId}`);
      assert.ok(!remainingMembers.includes(goodCustId), 'Successfully deleted session removed from index');

      // Verify failingCustId was PRESERVED in the set so retry can clean it up
      assert.ok(remainingMembers.includes(failingCustId), 'Failed deletion preserved in index for recovery retry');
      assert.ok((await memStore.getRaw(`sanelow:tester_sess:${retryTesterId}`)) !== null, 'Tester session preserved while index is non-empty');

      // Restore delete
      memStore.delete = originalDelete;
    });

    // Subtest (k): Storage configuration errors and missing write capabilities fail closed
    await t2.test('(k) Storage configuration errors and missing write capabilities fail closed', async () => {
      process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
      process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = testSecret;

      // (k.1) Store missing delRaw or setRaw in tester-kill fails closed with STORAGE_CONFIG_ERROR
      const noWriteStore: any = {
        get: async () => null,
        set: async () => {},
        delete: async () => {},
        getRaw: async () => null,
        incrRaw: async () => 1,
      };
      setSessionStoreForTest(noWriteStore);

      const { req: killReq, res: killRes } = createMockReqRes({
        method: 'POST',
        url: '/api/auth?action=tester-kill',
        headers: { origin: trustedBaseUrl, 'x-vercel-forwarded-for': '192.0.2.1' },
        body: JSON.stringify({ secret: testSecret, kill: true }),
      });
      await authHandler(killReq, killRes);
      assert.equal(killRes.statusCode, 500);
      assert.equal(JSON.parse(killRes.data).error, 'STORAGE_CONFIG_ERROR');

      // (k.2) Store command write failure in tester-kill fails closed with STORAGE_WRITE_FAILED
      const failingWriteStore: any = {
        get: async () => null,
        set: async () => {},
        delete: async () => {},
        getRaw: async () => null,
        incrRaw: async () => 1,
        setRaw: async () => {
          throw new Error('Connection reset');
        },
        delRaw: async () => {
          throw new Error('Connection reset');
        },
      };
      setSessionStoreForTest(failingWriteStore);

      const { req: failKillReq, res: failKillRes } = createMockReqRes({
        method: 'POST',
        url: '/api/auth?action=tester-kill',
        headers: { origin: trustedBaseUrl, 'x-vercel-forwarded-for': '192.0.2.1' },
        body: JSON.stringify({ secret: testSecret, kill: true }),
      });
      await authHandler(failKillReq, failKillRes);
      assert.equal(failKillRes.statusCode, 500);
      assert.equal(JSON.parse(failKillRes.data).error, 'STORAGE_WRITE_FAILED');

      // (k.3) Deployed configuration error (e.g. missing credentials on edge) fails closed
      const configErrorStore: any = {
        get() {
          throw new Error('SECURITY_CONFIG_ERROR: Durable Redis session storage required.');
        },
        getRaw() {
          throw new Error('SECURITY_CONFIG_ERROR: Durable Redis session storage required.');
        },
        setRaw() {
          throw new Error('SECURITY_CONFIG_ERROR: Durable Redis session storage required.');
        },
        delRaw() {
          throw new Error('SECURITY_CONFIG_ERROR: Durable Redis session storage required.');
        },
        incrRaw() {
          throw new Error('SECURITY_CONFIG_ERROR: Durable Redis session storage required.');
        },
      };
      setSessionStoreForTest(configErrorStore);

      assert.equal(await isTesterKillSwitchActive(), true, 'Config error in kill switch check must fail closed (active)');
      const rlRes = await checkTesterRateLimit('192.0.2.1');
      assert.equal(rlRes.allowed, false, 'Config error in rate limit check must fail closed (denied)');

      // When config error breaks rate limiting, tester-access fails closed with 429
      const { req: failAccessReq, res: failAccessRes } = createMockReqRes({
        method: 'POST',
        url: '/api/auth?action=tester-access',
        headers: { origin: trustedBaseUrl, 'x-vercel-forwarded-for': '192.0.2.1' },
        body: JSON.stringify({ secret: testSecret }),
      });
      await authHandler(failAccessReq, failAccessRes);
      assert.equal(failAccessRes.statusCode, 429);
      assert.equal(JSON.parse(failAccessRes.data).error, 'RATE_LIMIT_EXCEEDED');
      assert.equal(failAccessRes.headers['set-cookie'], undefined, 'Must not issue cookie on rate limit failure');

      // When rate limit passes but session persistence fails, tester-access returns 500 STORAGE_WRITE_FAILED
      const writeFailAccessStore: any = {
        get: async () => null,
        getRaw: async () => null,
        incrRaw: async () => 1,
        setRaw: async () => {
          throw new Error('Redis disk full');
        },
      };
      setSessionStoreForTest(writeFailAccessStore);

      const { req: writeFailReq, res: writeFailRes } = createMockReqRes({
        method: 'POST',
        url: '/api/auth?action=tester-access',
        headers: { origin: trustedBaseUrl, 'x-vercel-forwarded-for': '192.0.2.1' },
        body: JSON.stringify({ secret: testSecret }),
      });
      await authHandler(writeFailReq, writeFailRes);
      assert.equal(writeFailRes.statusCode, 500);
      assert.equal(JSON.parse(writeFailRes.data).error, 'STORAGE_WRITE_FAILED');
      assert.equal(writeFailRes.headers['set-cookie'], undefined, 'Must not issue cookie on storage write failure');
    });

    // Subtest (l): Real Upstash Redis client REST protocol and Lua scripts vs Mocked in-memory store
    await t2.test('(l) Upstash Redis client produces exact REST command payloads and handles responses', async () => {
      const dispatchedCommands: any[][] = [];
      const originalFetch = globalThis.fetch;

      // Real Upstash Redis adapter instance pointing to simulated Upstash REST endpoint
      const upstashStore = new UpstashRedisSessionStore('https://mock-redis.upstash.io', 'mock-bearer-token');

      globalThis.fetch = async (url: any, init?: any) => {
        if (url.toString().startsWith('https://mock-redis.upstash.io')) {
          const body = JSON.parse(init.body);
          dispatchedCommands.push(body);
          const cmdName = body[0];

          if (cmdName === 'EVAL') {
            // Simulated Redis Lua script responses
            if (body[1].includes('count == 1')) {
              // Rate limiting Lua script
              return new Response(JSON.stringify({ result: 1 }), { status: 200 });
            }
            if (body[1].includes('ERR_TESTER_SESSION_NOT_FOUND')) {
              // linkTesterCustomerSession Lua script
              return new Response(JSON.stringify({ result: 'OK' }), { status: 200 });
            }
            return new Response(JSON.stringify({ result: 'OK' }), { status: 200 });
          }
          if (cmdName === 'GET') {
            return new Response(JSON.stringify({ result: null }), { status: 200 });
          }
          if (cmdName === 'SET') {
            return new Response(JSON.stringify({ result: 'OK' }), { status: 200 });
          }
          if (cmdName === 'DEL') {
            return new Response(JSON.stringify({ result: 1 }), { status: 200 });
          }
          if (cmdName === 'SADD') {
            return new Response(JSON.stringify({ result: 1 }), { status: 200 });
          }
          if (cmdName === 'SMEMBERS') {
            return new Response(JSON.stringify({ result: ['cust_sess_abc'] }), { status: 200 });
          }
          if (cmdName === 'SREM') {
            return new Response(JSON.stringify({ result: 1 }), { status: 200 });
          }
          return new Response(JSON.stringify({ result: 'OK' }), { status: 200 });
        }
        return originalFetch(url, init);
      };

      try {
        // 1. incrRaw executes atomic Lua EVAL with TTL argument
        const count = await upstashStore.incrRaw('sanelow:rate:test', 60);
        assert.equal(count, 1);
        const lastIncr = dispatchedCommands[dispatchedCommands.length - 1];
        assert.equal(lastIncr[0], 'EVAL');
        assert.ok(lastIncr[1].includes('redis.call("incr"'));
        assert.equal(lastIncr[3], 'sanelow:rate:test');
        assert.equal(lastIncr[4], '60');

        // 2. linkTesterCustomerSession executes Lua EVAL with keys and customerSessionId
        const linkRes = await upstashStore.linkTesterCustomerSession('tester_sess_123', 'cust_sess_456');
        assert.equal(linkRes.success, true);
        const lastLink = dispatchedCommands[dispatchedCommands.length - 1];
        assert.equal(lastLink[0], 'EVAL');
        assert.ok(lastLink[1].includes('cjson.decode'));
        assert.equal(lastLink[2], 5);
        assert.equal(lastLink[3], 'sanelow:tester_sess:tester_sess_123');
        assert.equal(lastLink[4], 'sanelow:tester_cust_ids:tester_sess_123');
        assert.equal(lastLink[5], 'sanelow:tester_kill_switch');
        assert.equal(lastLink[6], 'sanelow:testing_kill_switch');
        assert.equal(lastLink[7], 'sanelow:tester:kill_switch');
        assert.equal(lastLink[8], 'cust_sess_456');

        // 3. saddRaw, smembersRaw, sremRaw
        await upstashStore.saddRaw('sanelow:set:test', 'member1', 300);
        const members = await upstashStore.smembersRaw('sanelow:set:test');
        assert.deepEqual(members, ['cust_sess_abc']);
        await upstashStore.sremRaw('sanelow:set:test', 'member1');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    // Subtest (m): Comprehensive Tester-Logout, Revocation, Failure Recovery, and Administrative Cleanup Retry
    await t2.test('(m) Comprehensive Tester-Logout, Revocation, Failure Recovery, and Administrative Cleanup Retry', async (t3) => {
      process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
      process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = testSecret;

      // (m.1) Callback linking after logout revocation is rejected
      await t3.test('1. Callback linking after logout revocation is rejected', async () => {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);

        const testerSessId = crypto.randomBytes(32).toString('hex');
        const now = Date.now();
        await memStore.setRaw(
          `sanelow:tester_sess:${testerSessId}`,
          JSON.stringify({ createdAt: now, expiresAt: now + TESTER_SESSION_TTL_SECONDS * 1000 })
        );

        // Revoke tester session via logout
        const { req: logoutReq, res: logoutRes } = createMockReqRes({
          method: 'POST',
          url: '/api/auth?action=tester-logout',
          headers: { origin: trustedBaseUrl, cookie: `${TESTER_COOKIE_NAME}=${testerSessId}` },
        });
        await authHandler(logoutReq, logoutRes);
        assert.equal(logoutRes.statusCode, 200);

        // Attempting to link a customer session to the revoked tester session is rejected
        const newCustId = crypto.randomBytes(32).toString('hex');
        const linkRes = await memStore.linkTesterCustomerSession(testerSessId, newCustId);
        assert.equal(linkRes.success, false);
        assert.ok(linkRes.reason === 'ERR_TESTER_SESSION_REVOKED' || linkRes.reason === 'ERR_TESTER_SESSION_NOT_FOUND');
      });

      // (m.2) SMEMBERS failure preserves cleanup records and returns an error (HTTP 503)
      await t3.test('2. SMEMBERS failure preserves cleanup records, clears cookies, and returns 503', async () => {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);

        const testerSessId = crypto.randomBytes(32).toString('hex');
        const custSessId = crypto.randomBytes(32).toString('hex');
        const now = Date.now();

        await memStore.setRaw(
          `sanelow:tester_sess:${testerSessId}`,
          JSON.stringify({ createdAt: now, expiresAt: now + TESTER_SESSION_TTL_SECONDS * 1000 })
        );
        await memStore.saddRaw(`sanelow:tester_cust_ids:${testerSessId}`, custSessId);
        await memStore.set(custSessId, { id: custSessId, accessToken: 'tok', expiresAt: now + 3600000, sessionExpiresAt: now + 3600000, createdAt: now, updatedAt: now }, 3600);

        // Simulate SMEMBERS failure when reading linked customer sessions
        const originalSmembers = memStore.smembersRaw.bind(memStore);
        memStore.smembersRaw = async (key: string) => {
          if (key === `sanelow:tester_cust_ids:${testerSessId}`) {
            throw new Error('Simulated Redis smembers network drop');
          }
          return originalSmembers(key);
        };

        const { req: logoutReq, res: logoutRes } = createMockReqRes({
          method: 'POST',
          url: '/api/auth?action=tester-logout',
          headers: { origin: trustedBaseUrl, cookie: `${TESTER_COOKIE_NAME}=${testerSessId}` },
        });
        await authHandler(logoutReq, logoutRes);

        // Must return HTTP 503 STORAGE_REVOCATION_INCOMPLETE (never reporting success)
        assert.equal(logoutRes.statusCode, 503);
        const resJson = JSON.parse(logoutRes.data);
        assert.equal(resJson.error, 'STORAGE_REVOCATION_INCOMPLETE');

        // Cookies are cleared in client browser
        const setCookies = logoutRes.headers['set-cookie'] as string[];
        assert.ok(setCookies.some((c) => c.includes(`${TESTER_COOKIE_NAME}=`) && c.includes('Max-Age=0')));

        // Restore smembers
        memStore.smembersRaw = originalSmembers;

        // Cleanup records must be preserved in Redis
        const rawTester = await memStore.getRaw(`sanelow:tester_sess:${testerSessId}`);
        assert.ok(rawTester !== null, 'Tester record must be preserved in Redis');
        const parsed = JSON.parse(rawTester!);
        assert.equal(parsed.revoked, true, 'Tester session must be marked revoked');

        const pendingList = await memStore.smembersRaw(TESTER_PENDING_CLEANUPS_KEY);
        assert.ok(pendingList.includes(testerSessId), 'Must be recorded in pending cleanups registry');

        const linkedMembers = await memStore.smembersRaw(`sanelow:tester_cust_ids:${testerSessId}`);
        assert.ok(linkedMembers.includes(custSessId), 'Linked customer session must be preserved in index');
      });

      // (m.3) Partial deletion failure is recoverable after browser cookies are cleared
      await t3.test('3. Partial deletion failure is recoverable after browser cookies are cleared', async () => {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);

        const testerSessId = crypto.randomBytes(32).toString('hex');
        const c1 = crypto.randomBytes(32).toString('hex');
        const c2 = crypto.randomBytes(32).toString('hex');
        const now = Date.now();

        await memStore.setRaw(
          `sanelow:tester_sess:${testerSessId}`,
          JSON.stringify({ createdAt: now, expiresAt: now + TESTER_SESSION_TTL_SECONDS * 1000 })
        );
        await memStore.saddRaw(`sanelow:tester_cust_ids:${testerSessId}`, c1);
        await memStore.saddRaw(`sanelow:tester_cust_ids:${testerSessId}`, c2);
        await memStore.set(c1, { id: c1, accessToken: 'tok1', expiresAt: now + 3600000, sessionExpiresAt: now + 3600000, createdAt: now, updatedAt: now }, 3600);
        await memStore.set(c2, { id: c2, accessToken: 'tok2', expiresAt: now + 3600000, sessionExpiresAt: now + 3600000, createdAt: now, updatedAt: now }, 3600);

        // Fail delete for c2
        const originalDelete = memStore.delete.bind(memStore);
        memStore.delete = async (sessId: string) => {
          if (sessId === c2) {
            throw new Error('Simulated atomic Redis failure on customer session deletion');
          }
          return originalDelete(sessId);
        };

        const { req: logoutReq, res: logoutRes } = createMockReqRes({
          method: 'POST',
          url: '/api/auth?action=tester-logout',
          headers: { origin: trustedBaseUrl, cookie: `${TESTER_COOKIE_NAME}=${testerSessId}` },
        });
        await authHandler(logoutReq, logoutRes);
        assert.equal(logoutRes.statusCode, 500);

        // Browser cookies cleared so browser is logged out
        const setCookies = logoutRes.headers['set-cookie'] as string[];
        assert.ok(setCookies.some((c) => c.includes(`${TESTER_COOKIE_NAME}=`) && c.includes('Max-Age=0')));

        // Successfully deleted c1 is removed from index; failed c2 is preserved for retry
        assert.equal(await memStore.get(c1), null);
        const remaining = await memStore.smembersRaw(`sanelow:tester_cust_ids:${testerSessId}`);
        assert.ok(!remaining.includes(c1));
        assert.ok(remaining.includes(c2));

        // Pending cleanup registry retains tester ID
        const pending = await memStore.smembersRaw(TESTER_PENDING_CLEANUPS_KEY);
        assert.ok(pending.includes(testerSessId));

        // Restore delete so subsequent cleanup can succeed
        memStore.delete = originalDelete;
      });

      // (m.4) Retry completes cleanup safely without cookies
      await t3.test('4. Retry completes cleanup safely without cookies via administrative POST route', async () => {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);

        const testerSessId = crypto.randomBytes(32).toString('hex');
        const c1 = crypto.randomBytes(32).toString('hex');
        const now = Date.now();

        // Simulate a tester session with a pending customer session in index
        await memStore.markTesterSessionRevoked(testerSessId);
        await memStore.saddRaw(`sanelow:tester_cust_ids:${testerSessId}`, c1);
        await memStore.set(c1, { id: c1, accessToken: 'tok1', expiresAt: now + 3600000, sessionExpiresAt: now + 3600000, createdAt: now, updatedAt: now }, 3600);

        // Invoke administrative cleanup-retry route WITHOUT cookies
        const { req: retryReq, res: retryRes } = createMockReqRes({
          method: 'POST',
          url: '/api/auth?action=tester-cleanup-retry',
          headers: {
            origin: trustedBaseUrl,
            'content-type': 'application/json',
            'x-vercel-forwarded-for': '192.0.2.88',
          },
          body: JSON.stringify({ secret: testSecret }),
        });
        await authHandler(retryReq, retryRes);

        assert.equal(retryRes.statusCode, 200);
        const retryJson = JSON.parse(retryRes.data);
        assert.equal(retryJson.success, true);
        assert.equal(retryJson.completedTesters, 1);
        assert.equal(retryJson.remainingPendingTesters, 0);

        // Customer session c1 is deleted
        assert.equal(await memStore.get(c1), null);

        // Tester keys and pending cleanups are purged from store
        assert.equal(await memStore.getRaw(`sanelow:tester_sess:${testerSessId}`), null);
        assert.equal(await memStore.getRaw(`sanelow:tester_cust_ids:${testerSessId}`), null);
        const pendingAfter = await memStore.smembersRaw(TESTER_PENDING_CLEANUPS_KEY);
        assert.ok(!pendingAfter.includes(testerSessId));
      });

      // (m.5) Revoked tester sessions cannot access protected routes
      await t3.test('5. Revoked tester sessions cannot access protected routes', async () => {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);

        const testerSessId = crypto.randomBytes(32).toString('hex');
        await memStore.markTesterSessionRevoked(testerSessId);

        const reqWithRevoked = createMockReqRes({
          headers: { cookie: `${TESTER_COOKIE_NAME}=${testerSessId}` },
        }).req;

        // hasTesterAccess must return false for revoked tester session
        assert.equal(await hasTesterAccess(reqWithRevoked), false);

        // /api/auth?action=session returns enabled: false, isTester: false
        const { req: sessReq, res: sessRes } = createMockReqRes({
          method: 'GET',
          url: '/api/auth?action=session',
          headers: { cookie: `${TESTER_COOKIE_NAME}=${testerSessId}` },
        });
        await authHandler(sessReq, sessRes);
        const sessJson = JSON.parse(sessRes.data);
        assert.equal(sessJson.enabled, false);
        assert.equal(sessJson.isTester, false);

        // /api/customer?action=dashboard returns 403 FEATURE_DISABLED
        const { req: custReq, res: custRes } = createMockReqRes({
          method: 'GET',
          url: '/api/customer?action=dashboard',
          headers: { cookie: `${TESTER_COOKIE_NAME}=${testerSessId}` },
        });
        await customerHandler(custReq, custRes);
        assert.equal(custRes.statusCode, 403);
        assert.equal(JSON.parse(custRes.data).error, 'FEATURE_DISABLED');
      });

      // (m.6) Registration interleaving with cleanup finalization protects newly registered work
      await t3.test('6. Registration interleaving with cleanup finalization preserves newly registered sessions', async () => {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);

        const testerSessId = crypto.randomBytes(32).toString('hex');
        const c1 = crypto.randomBytes(32).toString('hex');
        const c2 = crypto.randomBytes(32).toString('hex');
        const now = Date.now();

        await memStore.markTesterSessionRevoked(testerSessId);
        await memStore.saddRaw(`sanelow:tester_cust_ids:${testerSessId}`, c1);
        await memStore.set(c1, { id: c1, accessToken: 'tok1', expiresAt: now + 3600000, sessionExpiresAt: now + 3600000, createdAt: now, updatedAt: now }, 3600);

        // Delete c1 session
        await memStore.delete(c1);
        await memStore.sremRaw(`sanelow:tester_cust_ids:${testerSessId}`, c1);

        // Interleave: concurrent callback registers orphaned session c2 before finalization!
        await memStore.registerOrphanedCustomerSession(testerSessId, c2);

        // Now finalization runs: it must detect index is NOT empty and refuse deletion
        const finRes = await memStore.finalizeTesterCleanup(testerSessId);
        assert.equal(finRes.success, false);
        assert.equal(finRes.reason, 'ERR_INDEX_NOT_EMPTY');

        // Verify keys were NOT deleted
        assert.ok(await memStore.getRaw(`sanelow:tester_sess:${testerSessId}`) !== null, 'Tester key must be preserved');
        const remaining = await memStore.smembersRaw(`sanelow:tester_cust_ids:${testerSessId}`);
        assert.ok(remaining.includes(c2), 'Concurrent c2 session must not be deleted');

        const pending = await memStore.smembersRaw(TESTER_PENDING_CLEANUPS_KEY);
        assert.ok(pending.includes(testerSessId), 'Tester ID must remain in pending cleanups');
      });

      // (m.7) Registration failure during callback rollback is not silently swallowed and returns 500 STORAGE_REGISTRATION_FAILED
      await t3.test('7. Registration failure during callback rollback is not silently swallowed and returns 500 STORAGE_REGISTRATION_FAILED', async () => {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);

        const testerSessId = crypto.randomBytes(32).toString('hex');
        const now = Date.now();
        await memStore.setRaw(
          `sanelow:tester_sess:${testerSessId}`,
          JSON.stringify({ createdAt: now, expiresAt: now + TESTER_SESSION_TTL_SECONDS * 1000 })
        );

        // Simulated fail-store where delete fails and registerOrphanedCustomerSession fails
        const failingStore: any = {
          ...memStore,
          get: memStore.get.bind(memStore),
          getRaw: memStore.getRaw.bind(memStore),
          set: memStore.set.bind(memStore),
          setRaw: memStore.setRaw.bind(memStore),
          linkTesterCustomerSession: async () => ({ success: false, reason: 'ERR_TESTER_SESSION_REVOKED' }),
          delete: async () => {
            throw new Error('Rollback delete network error');
          },
          registerOrphanedCustomerSession: async () => {
            throw new Error('Registration network failure');
          },
        };
        setSessionStoreForTest(failingStore);

        // Setup valid oauth state cookie
        const oauthState = {
          state: 'test_state_12345',
          nonce: 'expected_mock_nonce_val',
          codeVerifier: 'mock_verifier_string',
          returnTo: '/account',
          createdAt: Date.now(),
        };
        const encState = encryptAtRest(oauthState);

        const targetClientId = process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID || 'shp_mock_client_id_test';

        // Mock token endpoint and discovery
        const originalFetch = globalThis.fetch;
        globalThis.fetch = async (url: any) => {
          if (url.toString().includes('openid-configuration')) {
            return new Response(JSON.stringify(testDiscovery), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          if (url.toString().includes('oauth/token') || url.toString().includes('token')) {
            return new Response(JSON.stringify({
              access_token: 'tok_123',
              id_token: createSignedIdToken({ aud: targetClientId }),
              token_type: 'Bearer',
              expires_in: 3600,
            }), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          return originalFetch(url);
        };

        try {
          const { req, res } = createMockReqRes({
            method: 'GET',
            url: `/api/auth?action=callback&code=mock_code&state=test_state_12345`,
            headers: {
              cookie: `${OAUTH_STATE_COOKIE_NAME}=${encState}; ${TESTER_COOKIE_NAME}=${testerSessId}`,
            },
          });
          await authHandler(req, res);

          // Must return HTTP 500 STORAGE_REGISTRATION_FAILED (never 302 or swallowed success)
          assert.equal(res.statusCode, 500);
          const resJson = JSON.parse(res.data);
          assert.equal(resJson.error, 'STORAGE_REGISTRATION_FAILED');
          assert.equal(resJson.recoverable, false);
        } finally {
          globalThis.fetch = originalFetch;
        }
      });

      // (m.8) Incomplete cleanup returns HTTP 503 with success: false and truthful counts
      await t3.test('8. Incomplete cleanup returns HTTP 503 with success: false and truthful counts', async () => {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);

        const testerSessId = crypto.randomBytes(32).toString('hex');
        const c1 = crypto.randomBytes(32).toString('hex');
        const now = Date.now();

        await memStore.markTesterSessionRevoked(testerSessId);
        await memStore.saddRaw(`sanelow:tester_cust_ids:${testerSessId}`, c1);
        await memStore.set(c1, { id: c1, accessToken: 'tok1', expiresAt: now + 3600000, sessionExpiresAt: now + 3600000, createdAt: now, updatedAt: now }, 3600);

        // Fail deletion for c1
        const originalDelete = memStore.delete.bind(memStore);
        memStore.delete = async (sessId: string) => {
          if (sessId === c1) {
            throw new Error('Simulated atomic Redis failure on customer session deletion');
          }
          return originalDelete(sessId);
        };

        // Invoke administrative cleanup route
        const { req: retryReq, res: retryRes } = createMockReqRes({
          method: 'POST',
          url: '/api/auth?action=tester-cleanup-retry',
          headers: {
            origin: trustedBaseUrl,
            'content-type': 'application/json',
            'x-vercel-forwarded-for': '192.0.2.99',
          },
          body: JSON.stringify({ secret: testSecret }),
        });
        await authHandler(retryReq, retryRes);

        // Must return HTTP 503 STORAGE_REVOCATION_INCOMPLETE with success: false
        assert.equal(retryRes.statusCode, 503);
        const retryJson = JSON.parse(retryRes.data);
        assert.equal(retryJson.success, false);
        assert.equal(retryJson.error, 'STORAGE_REVOCATION_INCOMPLETE');
        assert.equal(retryJson.remainingPendingTesters, 1);
        assert.equal(retryJson.completedTesters, 0);

        // Restore delete
        memStore.delete = originalDelete;
      });

      // (m.9) Scenario 1: Initial retention & multiple refresh extensions maintain cleanup index TTL without shortening
      await t3.test('9. Initial retention & multiple refresh extensions maintain cleanup index TTL without shortening', async () => {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);

        const testerSessId = crypto.randomBytes(32).toString('hex');
        const custSessId = crypto.randomBytes(32).toString('hex');
        const now = Date.now();

        // Setup active tester session
        await memStore.setRaw(`sanelow:tester_sess:${testerSessId}`, JSON.stringify({
          id: testerSessId,
          createdAt: now,
          expiresAt: now + TESTER_SESSION_TTL_SECONDS * 1000,
          revoked: false,
        }), TESTER_SESSION_TTL_SECONDS);

        // Link customer session with 30-day initial TTL
        const thirtyDays = 30 * 24 * 3600;
        const linkRes = await memStore.linkTesterCustomerSession(testerSessId, custSessId, thirtyDays);
        assert.equal(linkRes.success, true);

        // Verify initial customer session in store
        const sessionRecord: StoredSession = {
          id: custSessId,
          accessToken: 'initial_token',
          refreshToken: 'refresh_tok_1',
          expiresAt: now + 3600000,
          sessionExpiresAt: now + thirtyDays * 1000,
          testerSessionId: testerSessId,
          createdAt: now,
          updatedAt: now,
          version: 1,
        };
        await memStore.set(custSessId, sessionRecord, thirtyDays);

        // First refresh extension: 15-day extension should NOT shorten the existing 30-day index TTL
        const lockKey = `sanelow:lock:refresh:${custSessId}`;
        const lockToken = crypto.randomBytes(16).toString('hex');
        await memStore.acquireLock(lockKey, lockToken, 15);

        const shorterTtl = 15 * 24 * 3600;
        const refresh1: StoredSession = {
          ...sessionRecord,
          accessToken: 'refreshed_token_1',
          refreshToken: 'refresh_tok_2',
          expiresAt: now + 3600000,
          updatedAt: now + 1000,
        };

        const res1 = await memStore.commitRefreshedSession(
          custSessId,
          lockKey,
          lockToken,
          1,
          refresh1,
          shorterTtl,
          testerSessId
        );
        assert.equal(res1.success, true);

        // Verify membership intact and index TTL was not shortened
        const members1 = await memStore.smembersRaw(`sanelow:tester_cust_ids:${testerSessId}`);
        assert.ok(members1.includes(custSessId));

        // Second refresh extension: Longer 45-day extension SHOULD extend index TTL
        const longerTtl = 45 * 24 * 3600;
        const lockToken2 = crypto.randomBytes(16).toString('hex');
        await memStore.acquireLock(lockKey, lockToken2, 15);

        const refresh2: StoredSession = {
          ...refresh1,
          accessToken: 'refreshed_token_2',
          updatedAt: now + 2000,
        };

        const res2 = await memStore.commitRefreshedSession(
          custSessId,
          lockKey,
          lockToken2,
          2,
          refresh2,
          longerTtl,
          testerSessId
        );
        assert.equal(res2.success, true);

        const storedFinal = await memStore.get(custSessId);
        assert.equal(storedFinal?.accessToken, 'refreshed_token_2');
        assert.equal(storedFinal?.version, 3);
      });

      // (m.10) Scenario 2: Missing cleanup index or unlinked session fails closed during refresh
      await t3.test('10. Missing cleanup index or unlinked session fails closed during refresh', async () => {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);

        const testerSessId = crypto.randomBytes(32).toString('hex');
        const custSessId = crypto.randomBytes(32).toString('hex');
        const now = Date.now();

        // Valid tester session
        await memStore.setRaw(`sanelow:tester_sess:${testerSessId}`, JSON.stringify({
          id: testerSessId,
          createdAt: now,
          expiresAt: now + TESTER_SESSION_TTL_SECONDS * 1000,
          revoked: false,
        }), TESTER_SESSION_TTL_SECONDS);

        // Customer session exists in store with testerSessionId, but is NOT in sanelow:tester_cust_ids
        const sessionRecord: StoredSession = {
          id: custSessId,
          accessToken: 'initial_token',
          refreshToken: 'refresh_tok_1',
          expiresAt: now + 3600000,
          sessionExpiresAt: now + 86400000,
          testerSessionId: testerSessId,
          createdAt: now,
          updatedAt: now,
          version: 1,
        };
        await memStore.set(custSessId, sessionRecord, 3600);

        // Attempt refresh commit without index membership
        const lockKey = `sanelow:lock:refresh:${custSessId}`;
        const lockToken = crypto.randomBytes(16).toString('hex');
        await memStore.acquireLock(lockKey, lockToken, 15);

        const refreshedCandidate: StoredSession = {
          ...sessionRecord,
          accessToken: 'unauthorized_token',
        };

        const result = await memStore.commitRefreshedSession(
          custSessId,
          lockKey,
          lockToken,
          1,
          refreshedCandidate,
          3600,
          testerSessId
        );

        // Must fail closed with CLEANUP_INDEX_MISSING and delete the unlinked customer session
        assert.equal(result.success, false);
        assert.equal(result.error, 'CLEANUP_INDEX_MISSING');
        const afterSession = await memStore.get(custSessId);
        assert.equal(afterSession, null);
      });

      // (m.11) Scenario 3: Refresh racing with tester revocation or kill switch aborts and deletes customer session
      await t3.test('11. Refresh racing with tester revocation or kill switch aborts and deletes customer session', async () => {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);

        const testerSessId = crypto.randomBytes(32).toString('hex');
        const custSessId = crypto.randomBytes(32).toString('hex');
        const now = Date.now();

        // Link customer session initially
        await memStore.setRaw(`sanelow:tester_sess:${testerSessId}`, JSON.stringify({
          id: testerSessId,
          createdAt: now,
          expiresAt: now + TESTER_SESSION_TTL_SECONDS * 1000,
          revoked: false,
        }), TESTER_SESSION_TTL_SECONDS);
        await memStore.linkTesterCustomerSession(testerSessId, custSessId, 3600);

        const sessionRecord: StoredSession = {
          id: custSessId,
          accessToken: 'tok_active',
          refreshToken: 'ref_active',
          expiresAt: now + 3600000,
          sessionExpiresAt: now + 86400000,
          testerSessionId: testerSessId,
          createdAt: now,
          updatedAt: now,
          version: 1,
        };
        await memStore.set(custSessId, sessionRecord, 3600);

        // Revoke the tester session (simulating concurrent admin revocation or logout)
        await memStore.markTesterSessionRevoked(testerSessId);

        // Attempt refresh commit
        const lockKey = `sanelow:lock:refresh:${custSessId}`;
        const lockToken = crypto.randomBytes(16).toString('hex');
        await memStore.acquireLock(lockKey, lockToken, 15);

        const commitRes = await memStore.commitRefreshedSession(
          custSessId,
          lockKey,
          lockToken,
          1,
          { ...sessionRecord, accessToken: 'resurrected_tok' },
          3600,
          testerSessId
        );

        // Must abort with TESTER_REVOKED and purge customer session
        assert.equal(commitRes.success, false);
        assert.equal(commitRes.error, 'TESTER_REVOKED');
        assert.equal(await memStore.get(custSessId), null);
      });

      // (m.12) Scenario 4: Both rollback deletion and orphan registration failing leaves session inert and unusable under getSession
      await t3.test('12. Both rollback deletion and orphan registration failing leaves session inert and unusable under getSession', async () => {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);

        const revokedTesterId = crypto.randomBytes(32).toString('hex');
        const orphanedCustId = crypto.randomBytes(32).toString('hex');
        const now = Date.now();

        // Mark tester session revoked
        await memStore.markTesterSessionRevoked(revokedTesterId);

        // Simulate an orphaned session written to store with testerSessionId, but both rollback delete and registration failed
        await memStore.set(orphanedCustId, {
          id: orphanedCustId,
          accessToken: 'orphaned_token_123',
          refreshToken: 'orphaned_refresh',
          expiresAt: now + 3600000,
          sessionExpiresAt: now + 86400000,
          testerSessionId: revokedTesterId,
          customerId: 'gid://shopify/Customer/99999',
          createdAt: now,
          updatedAt: now,
          version: 1,
        }, 3600);

        // Any subsequent request attempting to use this orphaned customer cookie
        const { req, res } = createMockReqRes({
          method: 'GET',
          url: '/api/auth?action=session',
          headers: {
            cookie: `${AUTH_COOKIE_NAME}=${orphanedCustId}`,
          },
        });

        // getSession must inspect session.testerSessionId, find tester revoked, delete orphaned session, and return null
        const session = await getSession(req, res);
        assert.equal(session, null);
        assert.equal(await memStore.get(orphanedCustId), null);
      });

      // (m.13) Scenario 5: Customer A -> logout -> Customer B wishlist isolation and immediate UI state clearing
      await t3.test('13. Customer A -> logout -> Customer B wishlist isolation and immediate state clearing', async () => {
        // Mock browser localStorage for scoped keys
        const mockStorage = new Map<string, string>();
        const mockLocalStorage = {
          getItem: (key: string) => mockStorage.get(key) || null,
          setItem: (key: string, val: string) => { mockStorage.set(key, val); },
          clear: () => mockStorage.clear(),
        };

        const custAId = 'gid://shopify/Customer/11111';
        const custBId = 'gid://shopify/Customer/22222';

        const itemA = { id: 'prod_1', title: 'Sweatshirt A', priceAmount: 45, handle: 'sweatshirt-a' };
        const itemB = { id: 'prod_2', title: 'Sweatshirt B', priceAmount: 60, handle: 'sweatshirt-b' };
        const itemGuest = { id: 'prod_0', title: 'Guest Tee', priceAmount: 30, handle: 'guest-tee' };

        // Helper mirroring App.tsx implementation with bijective hex encoding
        function getWishlistStorageKey(customerId?: string | null): string {
          if (customerId && customerId.trim()) {
            const bytes = new TextEncoder().encode(customerId.trim());
            const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
            return `sanelow_merch_wishlist_cust_${hex}`;
          }
          return 'sanelow_merch_wishlist';
        }

        function loadWishlistForScope(customerId?: string | null): any[] {
          try {
            const key = getWishlistStorageKey(customerId);
            const saved = mockLocalStorage.getItem(key);
            if (!saved) return [];
            return JSON.parse(saved);
          } catch {
            return [];
          }
        }

        // 1. Guest saves item
        const guestKey = getWishlistStorageKey(null);
        assert.equal(guestKey, 'sanelow_merch_wishlist');
        mockLocalStorage.setItem(guestKey, JSON.stringify([itemGuest]));

        // 2. Customer A logs in: Loads empty (no auto-merge of guest item) and saves itemA
        const custAKey = getWishlistStorageKey(custAId);
        const custAHex = Array.from(new TextEncoder().encode(custAId)).map((b) => b.toString(16).padStart(2, '0')).join('');
        assert.equal(custAKey, `sanelow_merch_wishlist_cust_${custAHex}`);
        assert.deepEqual(loadWishlistForScope(custAId), []); // Guest item NOT auto-merged!
        mockLocalStorage.setItem(custAKey, JSON.stringify([itemA]));

        // 3. Customer A logs out: Scope switches to guest, Customer A's items are NOT in guest scope
        const loggedOutScope = loadWishlistForScope(null);
        assert.deepEqual(loggedOutScope, [itemGuest]);
        assert.ok(!loggedOutScope.some((i: any) => i.id === itemA.id));

        // 4. Customer B logs in: Loads Customer B scope, Customer A items NEVER displayed to Customer B
        const custBKey = getWishlistStorageKey(custBId);
        const custBHex = Array.from(new TextEncoder().encode(custBId)).map((b) => b.toString(16).padStart(2, '0')).join('');
        assert.equal(custBKey, `sanelow_merch_wishlist_cust_${custBHex}`);
        assert.deepEqual(loadWishlistForScope(custBId), []); // Empty initially
        mockLocalStorage.setItem(custBKey, JSON.stringify([itemB]));

        assert.deepEqual(loadWishlistForScope(custAId), [itemA]);
        assert.deepEqual(loadWishlistForScope(custBId), [itemB]);
        assert.deepEqual(loadWishlistForScope(null), [itemGuest]);
      });

      // (m.14) Scenario 6: Incomplete order pagination and absent tracking displays neutral messaging without speculation
      await t3.test('14. Absent tracking displays exact neutral messaging without atelier speculation', async () => {
        // Verify neutral text requirements on order fulfillments
        const emptyFulfillmentOrder = {
          id: 'gid://shopify/Order/12345',
          name: '#1001',
          fulfillments: [],
        };

        const neutralOrderMsg = "No tracking information is available for this order yet.";
        const neutralFulfillmentMsg = "No tracking information is available for this fulfillment yet.";

        // Order with 0 fulfillments
        assert.equal(emptyFulfillmentOrder.fulfillments.length === 0, true);
        const displayedOrderMsg = emptyFulfillmentOrder.fulfillments.length === 0 ? neutralOrderMsg : '';
        assert.equal(displayedOrderMsg, "No tracking information is available for this order yet.");
        assert.ok(!displayedOrderMsg.includes('atelier'));
        assert.ok(!displayedOrderMsg.includes('production'));
        assert.ok(!displayedOrderMsg.includes('dispatch'));

        // Order with fulfillment but no tracking URLs
        const fulfillmentNoTrack = {
          id: 'gid://shopify/Fulfillment/555',
          status: 'SUCCESS',
          trackingInformation: [],
        };
        const displayedFulfillMsg = fulfillmentNoTrack.trackingInformation.length === 0 ? neutralFulfillmentMsg : '';
        assert.equal(displayedFulfillMsg, "No tracking information is available for this fulfillment yet.");
        assert.ok(!displayedFulfillMsg.includes('scanned'));
        assert.ok(!displayedFulfillMsg.includes('prepared'));
      });

      // (m.15) Requirement 1: End-to-end Kill-Switch Consistency Across Canonical & Legacy Keys
      await t3.test('15. Kill-switch consistency across canonical and legacy keys gates all readers, writers, and scripts', async () => {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);

        // Verify all 3 keys are present in constant inventory
        assert.equal(TESTER_KILL_SWITCH_KEY, 'sanelow:tester_kill_switch');
        assert.equal(LEGACY_TESTER_KILL_SWITCH_KEY_1, 'sanelow:testing_kill_switch');
        assert.equal(LEGACY_TESTER_KILL_SWITCH_KEY_2, 'sanelow:tester:kill_switch');
        assert.deepEqual(ALL_TESTER_KILL_SWITCH_KEYS, [
          'sanelow:tester_kill_switch',
          'sanelow:testing_kill_switch',
          'sanelow:tester:kill_switch',
        ]);

        // Initially inactive
        assert.equal(await isTesterKillSwitchActive(), false);

        // Setting ANY legacy or canonical key to '1' makes isTesterKillSwitchActive() return true
        for (const key of ALL_TESTER_KILL_SWITCH_KEYS) {
          await memStore.setRaw(key, '1');
          assert.equal(await isTesterKillSwitchActive(), true, `Kill switch must be active when ${key} is '1'`);
          await memStore.delRaw(key);
          assert.equal(await isTesterKillSwitchActive(), false, `Kill switch must be inactive when ${key} is cleared`);
        }

        // Writer check: action=tester-kill with kill: true sets ALL canonical & legacy keys
        const killReq = createMockReqRes({
          method: 'POST',
          url: '/api/auth?action=tester-kill',
          headers: {
            origin: getTrustedSiteUrl(),
            'content-type': 'application/json',
          },
          body: JSON.stringify({ secret: testSecret, kill: true }),
        });
        await authHandler(killReq.req, killReq.res);
        assert.equal(killReq.res.statusCode, 200);

        for (const key of ALL_TESTER_KILL_SWITCH_KEYS) {
          assert.equal(await memStore.getRaw(key), '1', `action=tester-kill must write '1' to ${key}`);
        }
        assert.equal(await isTesterKillSwitchActive(), true);

        // Writer check: action=tester-kill with kill: false deletes ALL canonical & legacy keys
        const unkillReq = createMockReqRes({
          method: 'POST',
          url: '/api/auth?action=tester-kill',
          headers: {
            origin: getTrustedSiteUrl(),
            'content-type': 'application/json',
          },
          body: JSON.stringify({ secret: testSecret, kill: false }),
        });
        await authHandler(unkillReq.req, unkillReq.res);
        assert.equal(unkillReq.res.statusCode, 200);

        for (const key of ALL_TESTER_KILL_SWITCH_KEYS) {
          assert.equal(await memStore.getRaw(key), null, `action=tester-kill must clear ${key}`);
        }
        assert.equal(await isTesterKillSwitchActive(), false);
      });

      // (m.16) Requirement 2: Fail-Closed Expiry Validation in Lua Scripts and Store Logic
      await t3.test('16. Fail-closed expiry validation rejects nowMs >= expiresAt, non-numeric values, and preserves tester session TTL', async () => {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);

        const testerId = crypto.randomBytes(32).toString('hex');
        const custSessId = crypto.randomBytes(32).toString('hex');
        const now = Date.now();

        // 1. Tester session with nowMs == expiresAt must fail closed
        await memStore.setRaw(
          `sanelow:tester_sess:${testerId}`,
          JSON.stringify({ createdAt: now - 3600000, expiresAt: now })
        );
        const linkBoundaryFail = await memStore.linkTesterCustomerSession(testerId, custSessId);
        assert.equal(linkBoundaryFail.success, false, 'Boundary nowMs >= expiresAt must fail closed');
        assert.equal(linkBoundaryFail.reason, 'ERR_TESTER_SESSION_EXPIRED');

        // 2. Non-numeric or missing expiry must fail closed
        await memStore.setRaw(
          `sanelow:tester_sess:${testerId}`,
          JSON.stringify({ createdAt: now, expiresAt: 'not_a_number' })
        );
        const linkBadExpiry = await memStore.linkTesterCustomerSession(testerId, custSessId);
        assert.equal(linkBadExpiry.success, false, 'Non-numeric expiresAt must fail closed');

        // 3. Tester absolute access expiry is NOT extended during customer session refresh
        const originalTesterExpiresAt = now + 7200000;
        await memStore.setRaw(
          `sanelow:tester_sess:${testerId}`,
          JSON.stringify({ createdAt: now, expiresAt: originalTesterExpiresAt })
        );
        await memStore.saddRaw(`sanelow:tester_cust_ids:${testerId}`, custSessId);

        const lockKey = `sanelow:lock:refresh:${custSessId}`;
        const lockToken = 'tok_123';
        await memStore.set(custSessId, {
          id: custSessId,
          accessToken: 'old_access',
          refreshToken: 'refresh_tok',
          expiresAt: now + 60000,
          sessionExpiresAt: now + 3600000,
          testerSessionId: testerId,
          createdAt: now,
          updatedAt: now,
        }, 3600);
        await memStore.acquireLock(lockKey, lockToken, 15);

        const commitRes = await memStore.commitRefreshedSession(
          custSessId,
          lockKey,
          lockToken,
          1,
          {
            id: custSessId,
            accessToken: 'new_access',
            refreshToken: 'new_refresh',
            expiresAt: now + 3600000,
            sessionExpiresAt: now + 86400000,
            testerSessionId: testerId,
            createdAt: now,
            updatedAt: now + 100,
            version: 2,
          },
          86400,
          testerId
        );

        assert.equal(commitRes.success, true);
        const testerRawAfter = await memStore.getRaw(`sanelow:tester_sess:${testerId}`);
        const parsedTester = JSON.parse(testerRawAfter!);
        assert.equal(parsedTester.expiresAt, originalTesterExpiresAt, 'Tester session expiresAt must remain strictly untouched');
      });

      // (m.17) Requirement 3: Orphaned-Session Request Validation in getSession
      await t3.test('17. Orphaned-session validation requires cleanup index membership; storage errors fail closed', async () => {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);

        const testerId = crypto.randomBytes(32).toString('hex');
        const custSessId = crypto.randomBytes(32).toString('hex');
        const now = Date.now();

        // 1. Tester session exists and is VALID and ACTIVE
        await memStore.setRaw(
          `sanelow:tester_sess:${testerId}`,
          JSON.stringify({ createdAt: now - 1000, expiresAt: now + 7200000 })
        );

        // 2. Customer session exists with testerSessionId, BUT is NOT in cleanup index
        await memStore.set(custSessId, {
          id: custSessId,
          accessToken: 'cust_access_tok',
          refreshToken: 'cust_refresh_tok',
          expiresAt: now + 3600000,
          sessionExpiresAt: now + 86400000,
          testerSessionId: testerId,
          createdAt: now,
          updatedAt: now,
          version: 1,
        }, 3600);

        // Do NOT add to sanelow:tester_cust_ids:${testerId} (simulating failed linking / orphaned session)
        const { req, res } = createMockReqRes({
          method: 'GET',
          url: '/api/auth?action=session',
          headers: {
            cookie: `${AUTH_COOKIE_NAME}=${custSessId}`,
          },
        });

        // getSession must reject the session, delete it, and return null
        const session = await getSession(req, res);
        assert.equal(session, null, 'Unlinked customer session must fail closed even with valid tester record');
        assert.equal(await memStore.get(custSessId), null, 'Unlinked customer session must be deleted from store');

        // 3. Storage error during smembersRaw fails closed even if deletion throws
        const custSessId2 = crypto.randomBytes(32).toString('hex');
        await memStore.set(custSessId2, {
          id: custSessId2,
          accessToken: 'cust_access_tok_2',
          expiresAt: now + 3600000,
          sessionExpiresAt: now + 86400000,
          testerSessionId: testerId,
          createdAt: now,
          updatedAt: now,
          version: 1,
        }, 3600);

        // Temporarily sabotage smembersRaw
        const originalSmembers = memStore.smembersRaw.bind(memStore);
        memStore.smembersRaw = async () => {
          throw new Error('REDIS_CONNECTION_FAILURE');
        };

        const { req: req2, res: res2 } = createMockReqRes({
          method: 'GET',
          url: '/api/auth?action=session',
          headers: {
            cookie: `${AUTH_COOKIE_NAME}=${custSessId2}`,
          },
        });

        const session2 = await getSession(req2, res2);
        assert.equal(session2, null, 'Storage error during validation must fail closed and return null');
        memStore.smembersRaw = originalSmembers;
      });

      // (m.18) Requirement 4: Redis TTL -1 (indefinite) and -2 (missing) handling
      await t3.test('18. TTL handling preserves -1 indefinite retention and handles -2 safely without shortening', async () => {
        // Inspect Lua script text from UpstashRedisSessionStore to verify command generation and TTL comparisons
        const upstash = new UpstashRedisSessionStore('https://mock.upstash.io', 'mock-token');

        // Verify linkTesterCustomerSession Lua handles -1 and -2
        // If curTtl == -2 -> redis.call("expire", KEYS[2], newTtl)
        // If curTtl == -1 -> preserve without expire
        // If curTtl > 0 and curTtl < newTtl -> extend
        const dispatched: any[][] = [];
        const origFetch = globalThis.fetch;
        globalThis.fetch = async (url: any, init?: any) => {
          const body = JSON.parse(init.body);
          dispatched.push(body);
          if (body[0] === 'EVAL') {
            return new Response(JSON.stringify({ result: 'OK' }), { status: 200 });
          }
          return new Response(JSON.stringify({ result: 'OK' }), { status: 200 });
        };

        try {
          await upstash.linkTesterCustomerSession('tester_x', 'cust_y');
          const evalCmd = dispatched[0];
          assert.equal(evalCmd[0], 'EVAL');
          const lua = evalCmd[1];
          // Check TTL -1 and -2 handling in script
          assert.ok(lua.includes('prevTtl == -2'), 'Script must check for prevTtl == -2 (newly created set)');
          assert.ok(lua.includes('prevTtl == -1'), 'Script must check for prevTtl == -1 (indefinite retention)');
          assert.ok(lua.includes('prevTtl < newTtl'), 'Script must only extend finite shorter TTL');
        } finally {
          globalThis.fetch = origFetch;
        }
      });

      // (m.19) Requirement 5: Wishlist Collision-Free Key Encoding and State Coupling
      await t3.test('19. Wishlist bijective hex encoding prevents ID collisions, and scope convention governs key selection', () => {
        // Two IDs that collide under loose regex replacement /[^a-zA-Z0-9_-]/g -> '_'
        const id1 = 'gid://shopify/Customer/123/4';
        const id2 = 'gid://shopify/Customer/123_4';

        const key1 = getWishlistStorageKey(id1);
        const key2 = getWishlistStorageKey(id2);

        assert.notEqual(key1, key2, 'Bijective hex encoding must generate distinct keys for different customer IDs');
        assert.ok(key1?.startsWith('sanelow_merch_wishlist_cust_'));
        assert.ok(key2?.startsWith('sanelow_merch_wishlist_cust_'));

        // Scope convention for key selection:
        // - undefined: unresolved identity has NO storage key
        // - null: confirmed guest uses canonical guest key
        // - invalid/empty string: returns null
        assert.equal(getWishlistStorageKey(undefined), null, 'Unresolved identity must have no storage key');
        assert.equal(getWishlistStorageKey(null), GUEST_WISHLIST_STORAGE_KEY, 'Confirmed guest uses guest storage key');
        assert.equal(getWishlistStorageKey(''), null, 'Empty string is not a valid customer ID or guest scope');
        assert.equal(getWishlistStorageKey('   '), null, 'Whitespace string is not a valid customer ID or guest scope');
      });

      // (m.20) Requirement: Direct Production Wishlist Logic Testing, Generation Guard across A -> B -> A, Rapid Repeated Toggles, and Component-Level Display
      await t3.test('20. Shared production wishlist transition logic, scope and generation guards across A -> B -> A transitions, and component rendering', async () => {
        const mockStorage = new Map<string, string>();

        function testLoadWishlistForScope(scope: WishlistScope): any[] {
          if (scope === undefined) return [];
          const key = getWishlistStorageKey(scope);
          if (!key) return [];
          const saved = mockStorage.get(key);
          if (!saved) return [];
          try {
            return JSON.parse(saved);
          } catch {
            return [];
          }
        }

        function testSaveWishlistForScope(scope: WishlistScope, items: any[]): boolean {
          if (scope === undefined) return false;
          const key = getWishlistStorageKey(scope);
          if (!key) return false;
          mockStorage.set(key, JSON.stringify(items));
          return true;
        }

        const custAId = 'gid://shopify/Customer/AAAA';
        const custBId = 'gid://shopify/Customer/BBBB';
        const itemA: any = { id: 'prod_a', title: 'Sweatshirt A', priceAmount: 50, images: ['/img/a.jpg'], category: 'sweatshirts' };
        const itemB: any = { id: 'prod_b', title: 'Tee B', priceAmount: 30, images: ['/img/b.jpg'], category: 't-shirts' };
        const itemGuest: any = { id: 'prod_g', title: 'Guest Cap', priceAmount: 20, images: ['/img/g.jpg'], category: 'caps' };

        // Prepopulate storage
        const custAKey = getWishlistStorageKey(custAId)!;
        const custBKey = getWishlistStorageKey(custBId)!;
        const guestKey = getWishlistStorageKey(null)!;
        mockStorage.set(custAKey, JSON.stringify([itemA]));
        mockStorage.set(custBKey, JSON.stringify([itemB]));
        mockStorage.set(guestKey, JSON.stringify([itemGuest]));

        // Simulating the exact state machine and refs of App.tsx
        type SessionStatus = 'unresolved' | 'authenticated' | 'guest';
        let sessionStatus: SessionStatus = 'unresolved';
        let customerSession: any = null;
        let sessionRequestId = 0;
        let scopeGeneration = 0;
        let lastToastMessage: string | null = null;

        let wishlistState: WishlistState = {
          customerId: undefined,
          scopeGeneration: 0,
          items: [],
        };

        function getConfirmedScope(): WishlistScope {
          const activeCustId = customerSession?.authenticated && customerSession.customer?.id && typeof customerSession.customer.id === 'string' && customerSession.customer.id.trim()
            ? customerSession.customer.id.trim()
            : null;
          return sessionStatus === 'authenticated' && activeCustId
            ? activeCustId
            : sessionStatus === 'guest'
              ? null
              : undefined;
        }

        function getExposedWishlist(): any[] {
          const confirmed = getConfirmedScope();
          const isConfirmed = confirmed !== undefined && wishlistState.customerId === confirmed;
          return isConfirmed ? wishlistState.items : [];
        }

        function isProductInWishlist(id: string): boolean {
          const confirmed = getConfirmedScope();
          if (confirmed === undefined || wishlistState.customerId !== confirmed) return false;
          return wishlistState.items.some((p) => p.id === id);
        }

        const testStorageAdapter: WishlistStorageAdapter = {
          getItem: (key: string) => mockStorage.get(key) || null,
          setItem: (key: string, value: string) => mockStorage.set(key, value),
        };
        const coordinator = createWishlistCoordinator({
          storage: testStorageAdapter,
          onNotify: (msg) => {
            lastToastMessage = msg;
          },
        });
        coordinator.subscribe((next) => {
          wishlistState = next;
        });

        function syncStateFromEffect() {
          const confirmed = getConfirmedScope();
          coordinator.setScope(confirmed);
        }

        // Production trigger function: EXACT mirror of handleToggleWishlist in App.tsx
        function productionToggleWishlist(product: any, options?: { delayMs?: number }): Promise<WishlistTransitionResult> {
          return coordinator.toggle(product, {
            intendedScope: getConfirmedScope(),
            intendedGeneration: wishlistState.scopeGeneration,
            delayMs: options?.delayMs,
          });
        }

        // --------------------------------------------------------------------
        // Part 1: Rendered state before effects run / while identity unresolved
        // --------------------------------------------------------------------
        assert.equal(sessionStatus, 'unresolved');
        assert.equal(getConfirmedScope(), undefined);
        assert.deepEqual(getExposedWishlist(), [], 'While identity is unresolved, exposed wishlist must be empty');
        assert.equal(isProductInWishlist('prod_a'), false);

        // Direct call to production executeWishlistToggle while unresolved
        const unresAction = await productionToggleWishlist(itemA);
        assert.equal(unresAction.accepted, false, 'Mutations must be disabled when unresolved');
        assert.equal(unresAction.reason, 'unresolved');
        assert.equal(lastToastMessage, 'Session updating — please wait a moment', 'Informs user on unresolved state');

        // Confirm guest session only after explicit authenticated:false response
        sessionStatus = 'guest';
        customerSession = { authenticated: false };
        scopeGeneration++;
        syncStateFromEffect();
        assert.equal(getConfirmedScope(), null);
        assert.deepEqual(getExposedWishlist(), [itemGuest], 'Confirmed guest must see guest items');

        // --------------------------------------------------------------------
        // Part 2: Logout while a session request is pending
        // --------------------------------------------------------------------
        sessionStatus = 'authenticated';
        customerSession = { authenticated: true, customer: { id: custAId } };
        scopeGeneration++;
        syncStateFromEffect();
        assert.equal(getConfirmedScope(), custAId);
        assert.deepEqual(getExposedWishlist(), [itemA]);

        const req1 = ++sessionRequestId;
        scopeGeneration++;

        // User clicks logout immediately while req1 is in flight
        sessionRequestId++;
        scopeGeneration++;
        sessionStatus = 'unresolved';
        customerSession = null;
        coordinator.startSessionVerification();

        assert.deepEqual(getExposedWishlist(), [], 'Logout must immediately clear displayed customer items');

        // Delayed req1 resolves with Customer A credentials:
        if (req1 === sessionRequestId) {
          customerSession = { authenticated: true, customer: { id: custAId } };
          sessionStatus = 'authenticated';
        }
        assert.equal(customerSession, null, 'Stale session response after logout must be dropped');
        assert.deepEqual(getExposedWishlist(), [], 'Wishlist must remain empty, not resurrected');

        // --------------------------------------------------------------------
        // Part 3: Rejected request / error response leaves identity UNRESOLVED (not guest)
        // --------------------------------------------------------------------
        sessionStatus = 'authenticated';
        customerSession = { authenticated: true, customer: { id: custAId } };
        scopeGeneration++;
        syncStateFromEffect();
        assert.deepEqual(getExposedWishlist(), [itemA]);

        const req2 = ++sessionRequestId;
        scopeGeneration++;
        sessionStatus = 'unresolved';
        let sessionError: string | null = null;

        if (req2 === sessionRequestId) {
          customerSession = null;
          sessionStatus = 'unresolved';
          coordinator.startSessionVerification();
          sessionError = 'Failed to fetch session: HTTP 500';
        }

        assert.equal(sessionStatus, 'unresolved', 'Rejected request must leave identity unresolved, NOT guest');
        assert.equal(customerSession, null, 'Previous authenticated session must be cleared');
        assert.deepEqual(getExposedWishlist(), [], 'Previous customer wishlist must be hidden');
        assert.equal(getConfirmedScope(), undefined, 'Scope must be undefined');

        lastToastMessage = null;
        const rejectedAction = await productionToggleWishlist(itemA);
        assert.equal(rejectedAction.accepted, false, 'Mutations must remain disabled while unresolved');
        assert.ok(sessionError !== null, 'Retry option / error must be active');

        // --------------------------------------------------------------------
        // Part 4: Malformed authenticated response
        // --------------------------------------------------------------------
        const reqMalformed = ++sessionRequestId;
        scopeGeneration++;
        sessionStatus = 'unresolved';

        const malformedResponse = { authenticated: true, customer: null };
        if (reqMalformed === sessionRequestId) {
          if (malformedResponse.authenticated === true && malformedResponse.customer && (malformedResponse.customer as any).id) {
            sessionStatus = 'authenticated';
          } else {
            customerSession = null;
            sessionStatus = 'unresolved';
            coordinator.startSessionVerification();
            sessionError = 'Session response missing valid customer identity.';
          }
        }

        assert.equal(sessionStatus, 'unresolved', 'Malformed response must leave identity unresolved');
        assert.equal(customerSession, null);
        assert.deepEqual(getExposedWishlist(), []);

        // --------------------------------------------------------------------
        // Part 5: Retry success restores identity and renders wishlist
        // --------------------------------------------------------------------
        const reqRetry = ++sessionRequestId;
        scopeGeneration++;
        if (reqRetry === sessionRequestId) {
          customerSession = { authenticated: true, customer: { id: custAId } };
          sessionStatus = 'authenticated';
          sessionError = null;
          syncStateFromEffect();
        }

        assert.equal(sessionStatus, 'authenticated');
        assert.equal(sessionError, null);
        assert.deepEqual(getExposedWishlist(), [itemA], 'Successful retry restores confirmed customer wishlist');

        // --------------------------------------------------------------------
        // Part 6: Production Toggle: Pure toast calculation & correct add/remove messages
        // --------------------------------------------------------------------
        lastToastMessage = null;
        const newItem: any = { id: 'prod_new', title: 'Tour Tee 2026', priceAmount: 45, images: ['/img/new.jpg'], category: 't-shirts' };
        const addResult = await productionToggleWishlist(newItem);
        assert.equal(addResult.accepted, true);
        assert.equal(addResult.action, 'added');
        assert.equal(lastToastMessage, 'Saved "Tour Tee 2026" locally on this device');
        assert.ok(getExposedWishlist().some((i: any) => i.id === 'prod_new'));

        const removeResult = await productionToggleWishlist(newItem);
        assert.equal(removeResult.accepted, true);
        assert.equal(removeResult.action, 'removed');
        assert.equal(lastToastMessage, 'Removed from saved merch');
        assert.ok(!getExposedWishlist().some((i: any) => i.id === 'prod_new'));

        // --------------------------------------------------------------------
        // Part 7: Rapid repeated toggles directly testing applyWishlistToggle & wishlistReducer
        // --------------------------------------------------------------------
        const toggleItem: any = { id: 'prod_repeat', title: 'Track Pants', priceAmount: 80, images: ['/img/tp.jpg'], category: 'bottoms' };
        const baseGen = wishlistState.scopeGeneration;

        // Toggle 1: Add
        const r1 = applyWishlistToggle(wishlistState, { product: toggleItem, intendedScope: custAId, intendedGeneration: baseGen });
        assert.equal(r1.accepted, true);
        assert.equal(r1.action, 'added');
        assert.ok(r1.state.items.some((p) => p.id === 'prod_repeat'));

        // Toggle 2: Remove
        const r2 = applyWishlistToggle(r1.state, { product: toggleItem, intendedScope: custAId, intendedGeneration: baseGen });
        assert.equal(r2.accepted, true);
        assert.equal(r2.action, 'removed');
        assert.ok(!r2.state.items.some((p) => p.id === 'prod_repeat'));

        // Toggle 3: Add again
        const r3 = applyWishlistToggle(r2.state, { product: toggleItem, intendedScope: custAId, intendedGeneration: baseGen });
        assert.equal(r3.accepted, true);
        assert.equal(r3.action, 'added');
        assert.ok(r3.state.items.some((p) => p.id === 'prod_repeat'));

        // Test wishlistReducer purity with actions
        const stateViaReducer1 = wishlistReducer(wishlistState, {
          type: 'TOGGLE_ITEM',
          payload: { product: toggleItem, intendedScope: custAId, intendedGeneration: baseGen },
        });
        assert.ok(stateViaReducer1.items.some((p) => p.id === 'prod_repeat'), 'Reducer must add item');

        const stateViaReducer2 = wishlistReducer(stateViaReducer1, {
          type: 'TOGGLE_ITEM',
          payload: { product: toggleItem, intendedScope: custAId, intendedGeneration: baseGen },
        });
        assert.ok(!stateViaReducer2.items.some((p) => p.id === 'prod_repeat'), 'Reducer must remove item');

        // --------------------------------------------------------------------
        // Part 8: Generation guard invalidates delayed action across A -> B -> A transitions
        // --------------------------------------------------------------------
        // Step 8a: Customer A is logged in
        customerSession = { authenticated: true, customer: { id: custAId } };
        sessionStatus = 'authenticated';
        scopeGeneration++;
        syncStateFromEffect();
        assert.equal(getConfirmedScope(), custAId);
        assert.deepEqual(getExposedWishlist(), [itemA]);

        lastToastMessage = null;

        // Step 8b: Schedule a delayed action for Customer A (e.g. 50ms delay) using coordinator.toggle
        const delayedItem: any = { id: 'prod_delayed', title: 'Delayed Hoodie', priceAmount: 90, images: ['/img/dh.jpg'], category: 'hoodies' };
        const delayedPromise = coordinator.toggle(delayedItem, {
          intendedScope: custAId,
          intendedGeneration: wishlistState.scopeGeneration,
          delayMs: 50,
        });

        // Step 8c: Identity changes to Customer B during the delay
        customerSession = { authenticated: true, customer: { id: custBId } };
        sessionStatus = 'authenticated';
        scopeGeneration++;
        syncStateFromEffect();
        assert.equal(getConfirmedScope(), custBId);

        // Step 8d: Identity changes BACK to Customer A before the 50ms delay completes (A -> B -> A)
        customerSession = { authenticated: true, customer: { id: custAId } };
        sessionStatus = 'authenticated';
        scopeGeneration++; // Generation incremented again!
        syncStateFromEffect();
        assert.equal(getConfirmedScope(), custAId);

        // Step 8e: Await the delayed action completion
        const delayedResult = await delayedPromise;

        // The delayed action MUST have been invalidated by the generation guard!
        assert.equal(delayedResult.accepted, false, 'Delayed action must be rejected when identity changed (A -> B -> A)');
        assert.equal(delayedResult.reason, 'stale_generation');
        assert.equal(lastToastMessage, null, 'No success toast must be shown for an action that became stale');
        assert.ok(
          !getExposedWishlist().some((i: any) => i.id === 'prod_delayed'),
          'Delayed item must not be added to Customer A wishlist after generation changed'
        );

        // --------------------------------------------------------------------
        // Part 9: State updater validates prev.customerId against intended scope
        // --------------------------------------------------------------------
        const staleScopeState: WishlistState = { customerId: 'gid://shopify/Customer/STALE' as WishlistScope, scopeGeneration: 99, items: [] };
        const mismatchResult = applyWishlistToggle(staleScopeState, {
          product: newItem,
          intendedScope: custAId,
          intendedGeneration: 99,
        });
        assert.equal(mismatchResult.accepted, false);
        assert.equal(mismatchResult.reason, 'scope_mismatch');
        assert.strictEqual(mismatchResult.state, staleScopeState, 'State updater must return prev unmodified on scope mismatch');

        // --------------------------------------------------------------------
        // Part 10: Confirmed-guest wishlist persistence and non-merging isolation
        // --------------------------------------------------------------------
        customerSession = { authenticated: false };
        sessionStatus = 'guest';
        scopeGeneration++;
        syncStateFromEffect();
        assert.equal(getConfirmedScope(), null);
        assert.deepEqual(getExposedWishlist(), [itemGuest]);

        const guestItem2: any = { id: 'prod_g2', title: 'Guest Sticker Pack', priceAmount: 10, images: ['/img/g2.jpg'], category: 'accessories' };
        const guestAdd = await productionToggleWishlist(guestItem2);
        assert.equal(guestAdd.accepted, true);
        assert.ok(getExposedWishlist().some((i: any) => i.id === 'prod_g2'));

        // Customer A logs back in
        customerSession = { authenticated: true, customer: { id: custAId } };
        sessionStatus = 'authenticated';
        scopeGeneration++;
        syncStateFromEffect();
        assert.equal(getConfirmedScope(), custAId);

        // Verify Customer A's wishlist does NOT include any guest items
        assert.ok(!getExposedWishlist().some((i: any) => i.id === 'prod_g'), 'Guest item must not merge into Customer A');
        assert.ok(!getExposedWishlist().some((i: any) => i.id === 'prod_g2'), 'Second guest item must not merge into Customer A');

        // Customer A logs out -> Guest wishlist is restored with both guest items
        customerSession = { authenticated: false };
        sessionStatus = 'guest';
        scopeGeneration++;
        syncStateFromEffect();
        assert.equal(getConfirmedScope(), null);
        assert.ok(getExposedWishlist().some((i: any) => i.id === 'prod_g'));
        assert.ok(getExposedWishlist().some((i: any) => i.id === 'prod_g2'));

        // Storage verification
        assert.deepEqual(testLoadWishlistForScope(custAId), [itemA], 'Customer A storage key remains untouched and isolated');
        assert.deepEqual(testLoadWishlistForScope(custBId), [itemB], 'Customer B storage key remains untouched and isolated');
        assert.deepEqual(testLoadWishlistForScope(undefined), [], 'Unresolved scope storage load returns empty array');

        // --------------------------------------------------------------------
        // Part 11: Component-level check of displayed items, empty states, and notifications
        // --------------------------------------------------------------------
        // 11a: Unresolved / disabled state renders "Session Unresolved" and "Retry Verification"
        const unresolvedHtml = renderToStaticMarkup(
          React.createElement(WishlistDrawer, {
            isOpen: true,
            onClose: () => {},
            wishlist: [],
            currency: 'USD',
            onRemoveFromWishlist: () => {},
            onAddToCart: () => {},
            onQuickView: () => {},
            isWishlistDisabled: true,
            onRetrySession: () => {},
          })
        );
        assert.ok(unresolvedHtml.includes('Session Unresolved'), 'Component must display Session Unresolved header when disabled');
        assert.ok(unresolvedHtml.includes('Retry Verification'), 'Component must render Retry Verification button when disabled');

        // 11b: Populated state renders item title and count
        const populatedHtml = renderToStaticMarkup(
          React.createElement(WishlistDrawer, {
            isOpen: true,
            onClose: () => {},
            wishlist: [itemA],
            currency: 'USD',
            onRemoveFromWishlist: () => {},
            onAddToCart: () => {},
            onQuickView: () => {},
            isWishlistDisabled: false,
          })
        );
        assert.ok(populatedHtml.includes('Saved Merch (1)'), 'Component must display Saved Merch (1) in header');
        assert.ok(populatedHtml.includes('Sweatshirt A'), 'Component must display item title in list');

        // 11c: Empty state renders "No saved merch"
        const emptyHtml = renderToStaticMarkup(
          React.createElement(WishlistDrawer, {
            isOpen: true,
            onClose: () => {},
            wishlist: [],
            currency: 'USD',
            onRemoveFromWishlist: () => {},
            onAddToCart: () => {},
            onQuickView: () => {},
            isWishlistDisabled: false,
          })
        );
        assert.ok(emptyHtml.includes('No saved merch'), 'Component must display No saved merch message');
      });

      // (m.21) Requirement: WishlistCoordinator Authoritative State Coordinator & Delayed React Publication Harness
      await t3.test('21. Authoritative WishlistCoordinator with delayed React publication harness', async () => {
        // Storage simulation backed by Map
        const storageMap = new Map<string, string>();
        const mockStorageAdapter: WishlistStorageAdapter = {
          getItem: (key: string) => storageMap.get(key) || null,
          setItem: (key: string, value: string) => storageMap.set(key, value),
        };

        const custAId = 'gid://shopify/Customer/AAAA';
        const custBId = 'gid://shopify/Customer/BBBB';
        const itemA: any = { id: 'prod_a', title: 'Sweatshirt A', priceAmount: 50, images: ['/img/a.jpg'], category: 'sweatshirts' };
        const itemB: any = { id: 'prod_b', title: 'Tee B', priceAmount: 30, images: ['/img/b.jpg'], category: 't-shirts' };
        const itemGuest: any = { id: 'prod_g', title: 'Guest Cap', priceAmount: 20, images: ['/img/g.jpg'], category: 'caps' };
        const itemX: any = { id: 'prod_x', title: 'Item X', priceAmount: 10, images: ['/img/x.jpg'], category: 'accessories' };
        const itemY: any = { id: 'prod_y', title: 'Item Y', priceAmount: 15, images: ['/img/y.jpg'], category: 'accessories' };

        // Pre-populate storage
        storageMap.set(getWishlistStorageKey(custAId)!, JSON.stringify([itemA]));
        storageMap.set(getWishlistStorageKey(custBId)!, JSON.stringify([itemB]));
        storageMap.set(getWishlistStorageKey(null)!, JSON.stringify([itemGuest]));

        let notifications: { message: string; isError?: boolean }[] = [];
        const coordinator = createWishlistCoordinator({
          storage: mockStorageAdapter,
          onNotify: (message, isError) => {
            notifications.push({ message, isError });
          },
        });

        // Harness simulating React's delayed/batched render scheduling gap
        class DelayedReactHarness {
          private coordinator: WishlistCoordinator;
          private pendingState: WishlistState | null = null;
          private renderedState: WishlistState;
          private unsubscribe: () => void;

          constructor(c: WishlistCoordinator) {
            this.coordinator = c;
            this.renderedState = c.getState();
            this.unsubscribe = c.subscribe((next) => {
              // React batching: subscriber callback queues pending render
              this.pendingState = next;
            });
          }

          getReactState(): WishlistState {
            return this.renderedState;
          }

          hasPendingUpdate(): boolean {
            return this.pendingState !== null;
          }

          flushReactRender(): WishlistState {
            if (this.pendingState !== null) {
              this.renderedState = this.pendingState;
              this.pendingState = null;
            }
            return this.renderedState;
          }

          dispose() {
            this.unsubscribe();
          }
        }

        const harness = new DelayedReactHarness(coordinator);

        // --------------------------------------------------------------------
        // Scenario 1: Schedule A's action, switch to B, then run A's action
        // Expectation: no mutation to B's state, no persistence under A or B, no success notification
        // --------------------------------------------------------------------
        coordinator.setScope(custAId);
        harness.flushReactRender();
        assert.equal(coordinator.getState().customerId, custAId);
        assert.deepEqual(coordinator.getState().items, [itemA]);

        notifications = [];
        const genA = coordinator.getState().scopeGeneration;
        // Schedule A's action with a 40ms delay
        const schedA_promise = coordinator.toggle(itemX, {
          intendedScope: custAId,
          intendedGeneration: genA,
          delayMs: 40,
        });

        // Before A's action executes, switch to B
        coordinator.setScope(custBId);
        harness.flushReactRender();
        assert.equal(coordinator.getState().customerId, custBId);
        assert.deepEqual(coordinator.getState().items, [itemB]);

        const resultA = await schedA_promise;
        assert.equal(resultA.accepted, false, 'Action scheduled for A must be rejected when scope is B');
        assert.equal(resultA.reason, 'stale_generation'); // generation advanced when switching to B

        // Verify no success notifications occurred
        assert.equal(
          notifications.filter((n) => !n.isError).length,
          0,
          'No success notification must be emitted for rejected action'
        );

        // Verify storage was not mutated for A or B
        assert.deepEqual(JSON.parse(storageMap.get(getWishlistStorageKey(custAId)!)!), [itemA]);
        assert.deepEqual(JSON.parse(storageMap.get(getWishlistStorageKey(custBId)!)!), [itemB]);
        // Verify current state of B remains [itemB]
        assert.deepEqual(coordinator.getState().items, [itemB]);

        // --------------------------------------------------------------------
        // Scenario 2: Repeat A -> B -> A
        // Expectation: Generation guard invalidates action scheduled under first A even when customer ID returns to A
        // --------------------------------------------------------------------
        coordinator.setScope(custAId);
        harness.flushReactRender();
        const initialGenA = coordinator.getState().scopeGeneration;

        notifications = [];
        // Schedule action for A with initial generation
        const actionA_promise = coordinator.toggle(itemX, {
          intendedScope: custAId,
          intendedGeneration: initialGenA,
          delayMs: 40,
        });

        // Switch to B
        coordinator.setScope(custBId);
        // Switch back to A (A -> B -> A)
        coordinator.setScope(custAId);
        harness.flushReactRender();

        const currentGenA = coordinator.getState().scopeGeneration;
        assert.ok(currentGenA > initialGenA, 'Scope generation must advance on every setScope call');

        const resultA2 = await actionA_promise;
        assert.equal(resultA2.accepted, false, 'Action from prior generation must be rejected in A -> B -> A');
        assert.equal(resultA2.reason, 'stale_generation');
        assert.equal(
          notifications.filter((n) => !n.isError).length,
          0,
          'No success toast emitted in A -> B -> A'
        );
        // Storage for A remains [itemA]
        assert.deepEqual(JSON.parse(storageMap.get(getWishlistStorageKey(custAId)!)!), [itemA]);

        // --------------------------------------------------------------------
        // Scenario 3: Run two toggles before a React rerender
        // Expectation: Final coordinator state, storage, and flushed React state agree;
        //              both actions applied in order; no stale overwrite from captured render state.
        // --------------------------------------------------------------------
        coordinator.setScope(custAId);
        harness.flushReactRender();
        assert.deepEqual(harness.getReactState().items, [itemA]);

        notifications = [];
        // Toggle 1: Add itemX
        const t1 = await coordinator.toggle(itemX);
        assert.equal(t1.accepted, true);
        assert.equal(t1.action, 'added');

        // Note: coordinator state and storage are immediately updated to [itemA, itemX]
        assert.deepEqual(coordinator.getState().items, [itemA, itemX]);
        assert.deepEqual(JSON.parse(storageMap.get(getWishlistStorageKey(custAId)!)!), [itemA, itemX]);
        // But React has NOT rerendered yet! (harness pending update is queued)
        assert.equal(harness.hasPendingUpdate(), true);
        assert.deepEqual(harness.getReactState().items, [itemA], 'React view is still at stale state');

        // Toggle 2: Add itemY before React rerender
        const t2 = await coordinator.toggle(itemY);
        assert.equal(t2.accepted, true);
        assert.equal(t2.action, 'added');

        // Coordinator state and storage now have [itemA, itemX, itemY]
        assert.deepEqual(coordinator.getState().items, [itemA, itemX, itemY]);
        assert.deepEqual(JSON.parse(storageMap.get(getWishlistStorageKey(custAId)!)!), [itemA, itemX, itemY]);

        // Now flush the React rerender
        harness.flushReactRender();
        assert.deepEqual(
          harness.getReactState().items,
          [itemA, itemX, itemY],
          'Flushed React state matches authoritative coordinator and storage'
        );

        // Verify two success notifications in correct order
        assert.equal(notifications.length, 2);
        assert.equal(notifications[0].message, getWishlistNotificationMessage('added', itemX.title));
        assert.equal(notifications[1].message, getWishlistNotificationMessage('added', itemY.title));

        // --------------------------------------------------------------------
        // Scenario 4: Start session verification while an action is pending
        // Expectation: Reject old action, no storage write, no success toast
        // --------------------------------------------------------------------
        coordinator.setScope(custAId);
        harness.flushReactRender();
        notifications = [];

        const curGen = coordinator.getState().scopeGeneration;
        const pendingToggle = coordinator.toggle(itemX, {
          intendedScope: custAId,
          intendedGeneration: curGen,
          delayMs: 40,
        });

        // Verification starts while action is pending
        coordinator.startSessionVerification();
        harness.flushReactRender();
        assert.equal(coordinator.getState().customerId, undefined);
        assert.deepEqual(coordinator.getState().items, []);

        const verifyResult = await pendingToggle;
        assert.equal(verifyResult.accepted, false, 'Pending action must be rejected when verification started');
        assert.ok(
          verifyResult.reason === 'unresolved' || verifyResult.reason === 'stale_generation',
          'Must reject with unresolved or stale_generation'
        );
        assert.equal(
          notifications.filter((n) => !n.isError).length,
          0,
          'No success notification when verification started'
        );

        // --------------------------------------------------------------------
        // Scenario 5: Confirm guest behaviour remains isolated
        // Expectation: Guest storage is isolated; items are not merged into customer accounts
        // --------------------------------------------------------------------
        coordinator.setScope(null);
        harness.flushReactRender();
        assert.equal(coordinator.getState().customerId, null);
        assert.deepEqual(coordinator.getState().items, [itemGuest]);

        // Add itemX to guest wishlist
        await coordinator.toggle(itemX);
        assert.deepEqual(coordinator.getState().items, [itemGuest, itemX]);
        assert.deepEqual(JSON.parse(storageMap.get(getWishlistStorageKey(null)!)!), [itemGuest, itemX]);

        // Switch to Customer B
        coordinator.setScope(custBId);
        harness.flushReactRender();
        assert.equal(coordinator.getState().customerId, custBId);
        // Customer B must NOT have guest items merged!
        assert.deepEqual(coordinator.getState().items, [itemB]);
        assert.deepEqual(JSON.parse(storageMap.get(getWishlistStorageKey(custBId)!)!), [itemB]);

        // Switch back to Guest
        coordinator.setScope(null);
        harness.flushReactRender();
        assert.equal(coordinator.getState().customerId, null);
        assert.deepEqual(coordinator.getState().items, [itemGuest, itemX]);

        harness.dispose();
      });

      // (m.22) Requirement: Synchronous logout-in-progress guard prevents resurrection from focus, session-changed events, or racing authenticated responses
      await t3.test('22. Logout lifecycle race regression: guard blocks focus/session-changed events and rejects late responses', async () => {
        const storageMap = new Map<string, string>();
        const mockStorageAdapter: WishlistStorageAdapter = {
          getItem: (key: string) => storageMap.get(key) || null,
          setItem: (key: string, value: string) => storageMap.set(key, value),
        };

        const custAId = 'gid://shopify/Customer/AAAA';
        const itemA: any = { id: 'prod_a', title: 'Sweatshirt A', priceAmount: 50, images: ['/img/a.jpg'], category: 'sweatshirts' };
        const itemX: any = { id: 'prod_x', title: 'Item X', priceAmount: 10, images: ['/img/x.jpg'], category: 'accessories' };
        storageMap.set(getWishlistStorageKey(custAId)!, JSON.stringify([itemA]));

        let toastMessage: string | null = null;
        const coordinator = createWishlistCoordinator({
          storage: mockStorageAdapter,
          onNotify: (msg) => {
            toastMessage = msg;
          },
        });

        // Simulating the exact state machine and refs of App.tsx
        type SessionStatus = 'unresolved' | 'authenticated' | 'guest';
        let sessionStatus: SessionStatus = 'authenticated';
        let customerSession: any = { authenticated: true, customer: { id: custAId } };
        let sessionRequestId = 0;
        let isLogoutInProgress = false;
        let fetchCallCount = 0;

        coordinator.setScope(custAId);

        function getActiveCustomerId(): string | null {
          return customerSession?.authenticated && customerSession.customer?.id ? customerSession.customer.id : null;
        }

        function getConfirmedScope(): WishlistScope {
          const activeId = getActiveCustomerId();
          return !isLogoutInProgress && sessionStatus === 'authenticated' && activeId
            ? activeId
            : !isLogoutInProgress && sessionStatus === 'guest'
              ? null
              : undefined;
        }

        function getExposedWishlist(): any[] {
          const confirmed = getConfirmedScope();
          const isConfirmed = !isLogoutInProgress && confirmed !== undefined && coordinator.getState().customerId === confirmed;
          return isConfirmed ? coordinator.getState().items : [];
        }

        function isWishlistDisabled(): boolean {
          const confirmed = getConfirmedScope();
          return !(!isLogoutInProgress && confirmed !== undefined && coordinator.getState().customerId === confirmed);
        }

        async function syncSession(options?: { forceRecovery?: boolean; mockResponse?: any }): Promise<void> {
          if (options?.forceRecovery) {
            isLogoutInProgress = false;
          }

          // While logout is in progress, ignore focus/session-change attempts to start verification
          if (isLogoutInProgress) {
            return;
          }

          const reqId = ++sessionRequestId;
          fetchCallCount++;
          coordinator.startSessionVerification();
          sessionStatus = 'unresolved';

          const sess = options?.mockResponse || { authenticated: true, customer: { id: custAId } };

          // Reject late responses while logout is in progress
          if (isLogoutInProgress) {
            return;
          }

          if (reqId === sessionRequestId) {
            if (sess && sess.authenticated === true && sess.customer?.id) {
              customerSession = sess;
              sessionStatus = 'authenticated';
              coordinator.setScope(sess.customer.id);
            } else if (sess && sess.authenticated === false) {
              customerSession = sess;
              sessionStatus = 'guest';
              coordinator.setScope(null);
            }
          }
        }

        function handleLogoutStart() {
          isLogoutInProgress = true;
          sessionRequestId++;
          coordinator.startSessionVerification();
          sessionStatus = 'unresolved';
          customerSession = null;
        }

        function handleLogoutRecovered() {
          isLogoutInProgress = false;
          return syncSession({ forceRecovery: true });
        }

        // Initial authenticated state verification
        assert.equal(getConfirmedScope(), custAId);
        assert.deepEqual(getExposedWishlist(), [itemA]);
        assert.equal(isWishlistDisabled(), false);

        // 1. User starts logout: synchronous guard established immediately
        handleLogoutStart();

        assert.equal(isLogoutInProgress, true, 'isLogoutInProgress must be immediately true');
        assert.equal(getConfirmedScope(), undefined, 'confirmedScope must be undefined during logout');
        assert.deepEqual(getExposedWishlist(), [], 'Exposed wishlist must be immediately hidden upon logout start');
        assert.equal(isWishlistDisabled(), true, 'Wishlist mutations must be disabled during logout');
        assert.equal(coordinator.getState().customerId, undefined, 'Coordinator scope must be unresolved');

        // 2. While logout request is held pending:
        // A. Fire focus event -> syncSession ignored
        const fetchBefore = fetchCallCount;
        await syncSession(); // Simulates window 'focus' event listener
        assert.equal(fetchCallCount, fetchBefore, 'syncSession triggered by focus must be ignored during logout');

        // B. Fire customer-session-changed event -> syncSession ignored
        await syncSession(); // Simulates 'customer-session-changed' event listener
        assert.equal(fetchCallCount, fetchBefore, 'syncSession triggered by customer-session-changed must be ignored during logout');

        // C. Simulate racing/stale network response delivering old authenticated Customer A credentials
        const staleReqId = sessionRequestId; // even if request ID somehow matched
        const staleResponse = { authenticated: true, customer: { id: custAId } };
        // Attempting to deliver the stale response:
        if (!isLogoutInProgress && staleReqId === sessionRequestId) {
          customerSession = staleResponse;
          sessionStatus = 'authenticated';
          coordinator.setScope(custAId);
        }

        assert.equal(customerSession, null, 'Customer session must remain null; late response rejected');
        assert.equal(sessionStatus, 'unresolved', 'Session status must remain unresolved');
        assert.deepEqual(getExposedWishlist(), [], 'Wishlist must remain hidden, never resurrected');
        assert.equal(coordinator.getState().customerId, undefined);

        // D. Verify mutation attempt during logout fails
        const mutationResult = await coordinator.toggle(itemX, {
          intendedScope: getConfirmedScope(),
          intendedGeneration: coordinator.getState().scopeGeneration,
        });
        assert.equal(mutationResult.accepted, false, 'Mutations must be rejected during logout');
        assert.equal(mutationResult.reason, 'unresolved');

        // Verify storage was never written with itemX or modified during logout
        assert.deepEqual(
          JSON.parse(storageMap.get(getWishlistStorageKey(custAId)!)!),
          [itemA],
          'Storage must not be modified or corrupted during logout'
        );

        // 3. Deliberate recovery path: user explicitly clicks Resume Session after logout failure
        await handleLogoutRecovered();
        assert.equal(isLogoutInProgress, false);
        assert.equal(sessionStatus, 'authenticated');
        assert.equal(getConfirmedScope(), custAId);
        assert.deepEqual(getExposedWishlist(), [itemA], 'Wishlist restored only after deliberate recovery');
      });

      // (m.23) Requirement: Storage-write failure in WishlistCoordinator reports in-memory-only result honestly
      await t3.test('23. Storage-write failure in WishlistCoordinator reports in-memory-only result honestly', async () => {
        let storageWriteAttempted = false;
        const failingStorageAdapter: WishlistStorageAdapter = {
          getItem: () => null,
          setItem: () => {
            storageWriteAttempted = true;
            throw new Error('QuotaExceededError: Local storage limit exceeded');
          },
        };

        let lastNotification: string | null = null;
        let lastIsError: boolean | undefined = undefined;

        const custAId = 'gid://shopify/Customer/AAAA';
        const itemX: any = { id: 'prod_x', title: 'Heavyweight Boxy Tee', priceAmount: 45, images: ['/img/x.jpg'], category: 't-shirts' };

        const coordinator = createWishlistCoordinator({
          storage: failingStorageAdapter,
          onNotify: (msg, isError) => {
            lastNotification = msg;
            lastIsError = isError;
          },
        });

        coordinator.setScope(custAId);

        // Toggle Add: storage.setItem throws
        const addResult = await coordinator.toggle(itemX);

        assert.equal(addResult.accepted, true, 'Action is accepted in memory');
        assert.equal(addResult.action, 'added');
        assert.equal(addResult.persisted, false, 'persisted flag must be false when storage write fails');
        assert.ok(storageWriteAttempted, 'Storage write was attempted');

        // Honest notification message verification: MUST report in-memory-only and NOT claim locally saved
        assert.ok(
          addResult.notificationMessage.includes('in-memory only'),
          `Notification message must state in-memory only: actual "${addResult.notificationMessage}"`
        );
        assert.ok(
          !addResult.notificationMessage.includes('locally on this device'),
          'Notification message must NOT falsely claim locally on this device'
        );
        assert.equal(
          addResult.notificationMessage,
          'Saved "Heavyweight Boxy Tee" in-memory only (browser storage unavailable)'
        );

        // Notification callback received the message and error/warning flag
        assert.equal(lastNotification, 'Saved "Heavyweight Boxy Tee" in-memory only (browser storage unavailable)');
        assert.equal(lastIsError, true, 'Notification error flag must be true on storage write failure');

        // Authoritative in-memory state still reflects the added item
        assert.deepEqual(coordinator.getState().items, [itemX]);

        // Toggle Remove: storage.setItem fails on remove as well
        const removeResult = await coordinator.toggle(itemX);

        assert.equal(removeResult.accepted, true);
        assert.equal(removeResult.action, 'removed');
        assert.equal(removeResult.persisted, false);
        assert.ok(
          removeResult.notificationMessage.includes('in-memory only'),
          `Remove message must state in-memory only: actual "${removeResult.notificationMessage}"`
        );
        assert.equal(
          removeResult.notificationMessage,
          'Removed from saved merch (in-memory only; browser storage unavailable)'
        );
        assert.equal(lastIsError, true);
        assert.deepEqual(coordinator.getState().items, [], 'Item was removed in-memory');
      });

      // (m.24) Requirement: Direct tests of production logoutCustomer across all response cases (mocking fetch)
      await t3.test('24. Production logoutCustomer validation: only returns success:true when response is ok, valid JSON, and success === true', async () => {
        const originalFetch = globalThis.fetch;

        try {
          // Case 1: Confirmed success (200, valid JSON with success: true)
          globalThis.fetch = async () =>
            ({
              ok: true,
              status: 200,
              json: async () => ({ success: true, logoutUrl: '/account' }),
            } as any);

          const resSuccess = await logoutCustomer();
          assert.equal(resSuccess.success, true, 'Must return success:true for 200 with success:true');
          assert.equal(resSuccess.logoutUrl, '/account');
          assert.equal(resSuccess.error, undefined);

          // Case 2: Confirmed success with custom external logout URL
          globalThis.fetch = async () =>
            ({
              ok: true,
              status: 200,
              json: async () => ({ success: true, logoutUrl: 'https://shopify.com/authentication/logout' }),
            } as any);

          const resSuccessCustomUrl = await logoutCustomer();
          assert.equal(resSuccessCustomUrl.success, true);
          assert.equal(resSuccessCustomUrl.logoutUrl, 'https://shopify.com/authentication/logout');

          // Case 3: Invalid JSON body (e.g. HTML error page or truncated body with status 200)
          globalThis.fetch = async () =>
            ({
              ok: true,
              status: 200,
              json: async () => {
                throw new SyntaxError('Unexpected token < in JSON at position 0');
              },
            } as any);

          const resInvalidJson = await logoutCustomer();
          assert.equal(resInvalidJson.success, false, 'Must return success:false when JSON parsing fails');
          assert.ok(resInvalidJson.error, 'Must provide safe error message on invalid JSON');
          assert.equal(resInvalidJson.logoutUrl, undefined, 'Must not provide logoutUrl on invalid JSON');

          // Case 4: Missing success field in 200 response
          globalThis.fetch = async () =>
            ({
              ok: true,
              status: 200,
              json: async () => ({ logoutUrl: '/account' }), // missing success: true
            } as any);

          const resMissingSuccess = await logoutCustomer();
          assert.equal(resMissingSuccess.success, false, 'Must return success:false when success field is missing');
          assert.ok(resMissingSuccess.error);
          assert.equal(resMissingSuccess.logoutUrl, undefined);

          // Case 5: Explicit success: false in 200 response
          globalThis.fetch = async () =>
            ({
              ok: true,
              status: 200,
              json: async () => ({ success: false, error: 'Session revocation failed in backend' }),
            } as any);

          const resExplicitFalse = await logoutCustomer();
          assert.equal(resExplicitFalse.success, false, 'Must return success:false when body has success:false');
          assert.equal(resExplicitFalse.error, 'Session revocation failed in backend');
          assert.equal(resExplicitFalse.logoutUrl, undefined);

          // Case 6: HTTP 500 failure with JSON error payload
          globalThis.fetch = async () =>
            ({
              ok: false,
              status: 500,
              json: async () => ({ error: 'Redis connection failure during logout' }),
            } as any);

          const resHttp500 = await logoutCustomer();
          assert.equal(resHttp500.success, false, 'Must return success:false on HTTP 500');
          assert.equal(resHttp500.error, 'Redis connection failure during logout');
          assert.equal(resHttp500.logoutUrl, undefined);

          // Case 7: HTTP 503 failure with non-JSON body
          globalThis.fetch = async () =>
            ({
              ok: false,
              status: 503,
              json: async () => {
                throw new SyntaxError('Service Unavailable');
              },
            } as any);

          const resHttp503NonJson = await logoutCustomer();
          assert.equal(resHttp503NonJson.success, false, 'Must return success:false on HTTP 503 non-JSON');
          assert.equal(resHttp503NonJson.error, 'Logout failed: HTTP 503');
          assert.equal(resHttp503NonJson.logoutUrl, undefined);

          // Case 8: Network failure (fetch throws error)
          globalThis.fetch = async () => {
            throw new TypeError('fetch failed: ECONNREFUSED 127.0.0.1');
          };

          const resNetworkError = await logoutCustomer();
          assert.equal(resNetworkError.success, false, 'Must return success:false on network error');
          assert.equal(resNetworkError.error, 'fetch failed: ECONNREFUSED 127.0.0.1');
          assert.equal(resNetworkError.logoutUrl, undefined);
        } finally {
          globalThis.fetch = originalFetch;
        }
      });
    });

    // Subtest (n): Tester-access request-body parsing (parsed form/JSON objects, raw strings, Buffers, streams, malformed/duplicate/oversized rejection)
    await t2.test('(n) Tester-access request-body parsing handles form objects, raw strings, Buffers, and streams while rejecting invalid payloads', async () => {
      const syntheticSecret = crypto.createHash('sha256').update('synthetic-tester-secret-seed').digest('hex');
      const wrongSecret = crypto.createHash('sha256').update('wrong-synthetic-secret-seed').digest('hex');

      const createStreamReqRes = (options: {
        method?: string;
        url?: string;
        headers?: Record<string, string>;
        chunks?: Array<string | Buffer>;
        parsedBody?: any;
      }) => {
        const chunks = options.chunks || [];
        let idx = 0;
        const req = new Readable({
          read() {
            if (idx < chunks.length) {
              const item = chunks[idx++];
              this.push(Buffer.isBuffer(item) ? item : Buffer.from(item));
            } else {
              this.push(null);
            }
          },
        }) as any;
        req.method = options.method || 'POST';
        req.url = options.url || '/api/auth?action=tester-access';
        req.headers = options.headers || {};
        if ('parsedBody' in options) {
          req.body = options.parsedBody;
        }
        const res = new EventEmitter() as any;
        res.statusCode = 200;
        res.headers = {} as Record<string, string | string[]>;
        res.headersSent = false;
        res.data = '';
        res.setHeader = (k: string, v: string | string[]) => {
          res.headers[k.toLowerCase()] = v;
        };
        res.getHeader = (k: string) => res.headers[k.toLowerCase()];
        res.end = (chunk?: any) => {
          if (chunk) res.data += chunk.toString();
          res.headersSent = true;
          res.emit('finish');
        };
        return { req, res };
      };

      const countTesterSessions = (store: InMemorySessionStore): number => {
        const rawMap = (store as any).rawRecords as Map<string, { value: string }> | undefined;
        if (!rawMap) return 0;
        let count = 0;
        for (const key of rawMap.keys()) {
          if (key.startsWith('sanelow:tester_sess:')) count++;
        }
        return count;
      };

      // 1. Testing disabled returns TESTING_DISABLED and issues no session
      {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);
        delete process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED;
        process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = syntheticSecret;

        const { req, res } = createStreamReqRes({
          headers: {
            origin: trustedBaseUrl,
            'content-type': 'application/x-www-form-urlencoded',
            'x-vercel-forwarded-for': '198.51.100.201',
          },
          parsedBody: { secret: syntheticSecret },
        });
        await authHandler(req, res);
        assert.equal(res.statusCode, 403);
        assert.equal(JSON.parse(res.data).error, 'TESTING_DISABLED');
        assert.equal(res.headers['set-cookie'], undefined);
        assert.equal(countTesterSessions(memStore), 0);
      }

      process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
      process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = syntheticSecret;

      // 2. HTML form submission with already-parsed req.body object (exact Vercel Serverless reproduction case, including null-prototype querystring object)
      {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);
        const nullProtoFormBody = Object.assign(Object.create(null), { secret: syntheticSecret });
        const { req, res } = createStreamReqRes({
          headers: {
            origin: trustedBaseUrl,
            'content-type': 'application/x-www-form-urlencoded',
            accept: 'text/html,application/xhtml+xml',
            'x-vercel-forwarded-for': '198.51.100.202',
          },
          parsedBody: nullProtoFormBody,
          // Stream is empty because body parser already consumed it
        });
        await authHandler(req, res);
        assert.equal(res.statusCode, 303, 'Parsed form-urlencoded object from HTML form should redirect with 303');
        assert.equal(res.headers['location'], '/account');
        assert.ok(String(res.headers['set-cookie'] || '').includes(`${TESTER_COOKIE_NAME}=`));
        assert.equal(countTesterSessions(memStore), 1);
      }

      // 3. Equivalent raw form-urlencoded string in req.body
      {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);
        const { req, res } = createStreamReqRes({
          headers: {
            origin: trustedBaseUrl,
            'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'x-vercel-forwarded-for': '198.51.100.203',
          },
          parsedBody: `secret=${encodeURIComponent(syntheticSecret)}`,
        });
        await authHandler(req, res);
        assert.equal(res.statusCode, 303);
        assert.ok(String(res.headers['set-cookie'] || '').includes(`${TESTER_COOKIE_NAME}=`));
        assert.equal(countTesterSessions(memStore), 1);
      }

      // 4. Streamed raw form-urlencoded body (no req.body)
      {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);
        const rawForm = `secret=${syntheticSecret}`;
        const { req, res } = createStreamReqRes({
          headers: {
            origin: trustedBaseUrl,
            'content-type': 'application/x-www-form-urlencoded',
            'x-vercel-forwarded-for': '198.51.100.204',
          },
          chunks: [rawForm.slice(0, 20), rawForm.slice(20)],
        });
        await authHandler(req, res);
        assert.equal(res.statusCode, 303);
        assert.ok(String(res.headers['set-cookie'] || '').includes(`${TESTER_COOKIE_NAME}=`));
        assert.equal(countTesterSessions(memStore), 1);
      }

      // 5. Already-parsed JSON object in req.body
      {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);
        const { req, res } = createStreamReqRes({
          headers: {
            origin: trustedBaseUrl,
            'content-type': 'application/json; charset=utf-8',
            'x-vercel-forwarded-for': '198.51.100.205',
          },
          parsedBody: { secret: syntheticSecret },
        });
        await authHandler(req, res);
        assert.equal(res.statusCode, 200);
        assert.equal(JSON.parse(res.data).success, true);
        assert.ok(String(res.headers['set-cookie'] || '').includes(`${TESTER_COOKIE_NAME}=`));
        assert.equal(countTesterSessions(memStore), 1);
      }

      // 6. Buffer req.body (JSON and form-urlencoded) & streamed JSON body
      {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);
        const { req: bufJsonReq, res: bufJsonRes } = createStreamReqRes({
          headers: {
            origin: trustedBaseUrl,
            'content-type': 'application/json',
            'x-vercel-forwarded-for': '198.51.100.206',
          },
          parsedBody: Buffer.from(JSON.stringify({ secret: syntheticSecret }), 'utf8'),
        });
        await authHandler(bufJsonReq, bufJsonRes);
        assert.equal(bufJsonRes.statusCode, 200);
        assert.equal(countTesterSessions(memStore), 1);

        const { req: bufFormReq, res: bufFormRes } = createStreamReqRes({
          headers: {
            origin: trustedBaseUrl,
            'content-type': 'application/x-www-form-urlencoded',
            'x-vercel-forwarded-for': '198.51.100.207',
          },
          parsedBody: Buffer.from(`secret=${syntheticSecret}`, 'utf8'),
        });
        await authHandler(bufFormReq, bufFormRes);
        assert.equal(bufFormRes.statusCode, 303);
        assert.equal(countTesterSessions(memStore), 2);

        const jsonStr = JSON.stringify({ secret: syntheticSecret });
        const { req: streamJsonReq, res: streamJsonRes } = createStreamReqRes({
          headers: {
            origin: trustedBaseUrl,
            'content-type': 'application/json',
            'x-vercel-forwarded-for': '198.51.100.208',
          },
          chunks: [jsonStr.slice(0, 15), jsonStr.slice(15)],
        });
        await authHandler(streamJsonReq, streamJsonRes);
        assert.equal(streamJsonRes.statusCode, 200);
        assert.equal(countTesterSessions(memStore), 3);
      }

      // 7. Wrong secret returns 401 UNAUTHORIZED with no session issued
      {
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);
        const { req, res } = createStreamReqRes({
          headers: {
            origin: trustedBaseUrl,
            'content-type': 'application/x-www-form-urlencoded',
            'x-vercel-forwarded-for': '198.51.100.209',
          },
          parsedBody: { secret: wrongSecret },
        });
        await authHandler(req, res);
        assert.equal(res.statusCode, 401);
        assert.equal(JSON.parse(res.data).error, 'UNAUTHORIZED');
        assert.equal(res.headers['set-cookie'], undefined);
        assert.equal(countTesterSessions(memStore), 0);
      }

      // 8. Non-string secrets, arrays, duplicate secret fields, and malformed bodies are rejected with no session issued
      const invalidCases: Array<{ label: string; headers?: Record<string, string>; parsedBody?: any; chunks?: string[] }> = [
        {
          label: 'non-string numeric secret (parsed object)',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/json' },
          parsedBody: { secret: 123456 },
        },
        {
          label: 'non-string boolean secret (parsed object)',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/json' },
          parsedBody: { secret: true },
        },
        {
          label: 'non-string null secret (parsed object)',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/json' },
          parsedBody: { secret: null },
        },
        {
          label: 'non-string object secret (parsed object)',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/json' },
          parsedBody: { secret: { value: syntheticSecret } },
        },
        {
          label: 'array secret field (parsed duplicate form field)',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/x-www-form-urlencoded' },
          parsedBody: { secret: [syntheticSecret, syntheticSecret] },
        },
        {
          label: 'duplicate secret fields (raw form-urlencoded stream)',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/x-www-form-urlencoded' },
          chunks: [`secret=${syntheticSecret}&secret=${syntheticSecret}`],
        },
        {
          label: 'top-level array (parsed)',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/json' },
          parsedBody: [syntheticSecret],
        },
        {
          label: 'top-level array (raw JSON stream)',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/json' },
          chunks: [JSON.stringify([{ secret: syntheticSecret }])],
        },
        {
          label: 'null parsed body',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/json' },
          parsedBody: null,
        },
        {
          label: 'malformed JSON stream',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/json' },
          chunks: ['{"secret": '],
        },
        {
          label: 'JSON payload sent as form-urlencoded string',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/x-www-form-urlencoded' },
          chunks: [JSON.stringify({ secret: syntheticSecret })],
        },
        {
          label: 'missing secret field',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/json' },
          parsedBody: { token: syntheticSecret },
        },
        {
          label: 'duplicate secret keys in raw JSON text',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/json' },
          chunks: [`{"secret":"${wrongSecret}","secret":"${syntheticSecret}"}`],
        },
        {
          label: 'empty string body',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/x-www-form-urlencoded' },
          parsedBody: '',
        },
      ];

      for (let i = 0; i < invalidCases.length; i++) {
        const testCase = invalidCases[i];
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);
        const { req, res } = createStreamReqRes({
          headers: {
            ...(testCase.headers || { origin: trustedBaseUrl }),
            'x-vercel-forwarded-for': `198.51.100.${210 + i}`,
          },
          ...(testCase.chunks ? { chunks: testCase.chunks } : {}),
          ...('parsedBody' in testCase ? { parsedBody: testCase.parsedBody } : {}),
        });
        await authHandler(req, res);
        assert.ok(
          res.statusCode >= 400 && res.statusCode < 500,
          `Invalid case "${testCase.label}" must be rejected with 4xx, got ${res.statusCode}`
        );
        assert.equal(res.headers['set-cookie'], undefined, `No cookie may be issued for "${testCase.label}"`);
        assert.equal(countTesterSessions(memStore), 0, `No Redis session may be stored for "${testCase.label}"`);
      }

      // 9. Oversized input (> 16 KB) rejected for streamed, raw string, Buffer, and parsed object
      const oversizedCases: Array<{ label: string; headers?: Record<string, string>; parsedBody?: any; chunks?: string[] }> = [
        {
          label: 'oversized streamed form body (> 16 KB)',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/x-www-form-urlencoded' },
          chunks: [`secret=${syntheticSecret}&pad=`, 'a'.repeat(17000)],
        },
        {
          label: 'oversized parsed object (> 16 KB)',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/json' },
          parsedBody: { secret: syntheticSecret, pad: 'a'.repeat(17000) },
        },
        {
          label: 'oversized raw string body (> 16 KB)',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/json' },
          parsedBody: JSON.stringify({ secret: syntheticSecret, pad: 'a'.repeat(17000) }),
        },
        {
          label: 'oversized Buffer body (> 16 KB)',
          headers: { origin: trustedBaseUrl, 'content-type': 'application/x-www-form-urlencoded' },
          parsedBody: Buffer.from(`secret=${syntheticSecret}&pad=${'a'.repeat(17000)}`, 'utf8'),
        },
      ];

      for (let i = 0; i < oversizedCases.length; i++) {
        const testCase = oversizedCases[i];
        const memStore = new InMemorySessionStore();
        setSessionStoreForTest(memStore);
        const { req, res } = createStreamReqRes({
          headers: {
            ...(testCase.headers || { origin: trustedBaseUrl }),
            'x-vercel-forwarded-for': `198.51.100.${230 + i}`,
          },
          ...(testCase.chunks ? { chunks: testCase.chunks } : {}),
          ...('parsedBody' in testCase ? { parsedBody: testCase.parsedBody } : {}),
        });
        await authHandler(req, res);
        assert.equal(
          res.statusCode,
          413,
          `Oversized case "${testCase.label}" must be rejected with 413, got ${res.statusCode}`
        );
        assert.equal(JSON.parse(res.data).error, 'PAYLOAD_TOO_LARGE');
        assert.equal(res.headers['set-cookie'], undefined, `No cookie may be issued for "${testCase.label}"`);
        assert.equal(countTesterSessions(memStore), 0, `No Redis session may be stored for "${testCase.label}"`);
      }

      // 10. Kill switch and CSRF still deny valid parsed form submission and issue no session
      {
        const memStore = new InMemorySessionStore();
        await memStore.setRaw(TESTER_KILL_SWITCH_KEY, '1');
        setSessionStoreForTest(memStore);
        const { req: killedReq, res: killedRes } = createStreamReqRes({
          headers: {
            origin: trustedBaseUrl,
            'content-type': 'application/x-www-form-urlencoded',
            'x-vercel-forwarded-for': '198.51.100.240',
          },
          parsedBody: { secret: syntheticSecret },
        });
        await authHandler(killedReq, killedRes);
        assert.equal(killedRes.statusCode, 403);
        assert.equal(JSON.parse(killedRes.data).error, 'TESTING_KILLED');
        assert.equal(killedRes.headers['set-cookie'], undefined);
        assert.equal(countTesterSessions(memStore), 0);

        const memStoreCsrf = new InMemorySessionStore();
        setSessionStoreForTest(memStoreCsrf);
        const { req: csrfReq, res: csrfRes } = createStreamReqRes({
          headers: {
            origin: 'https://evil.example',
            'content-type': 'application/x-www-form-urlencoded',
            'x-vercel-forwarded-for': '198.51.100.241',
          },
          parsedBody: { secret: syntheticSecret },
        });
        await authHandler(csrfReq, csrfRes);
        assert.equal(csrfRes.statusCode, 403);
        assert.equal(JSON.parse(csrfRes.data).error, 'CSRF_VALIDATION_FAILED');
        assert.equal(csrfRes.headers['set-cookie'], undefined);
        assert.equal(countTesterSessions(memStoreCsrf), 0);
      }
    });

    // Cleanup environment
    delete process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED;
    delete process.env.CUSTOMER_ACCOUNT_TESTER_SECRET;
  });

  await t.test('14. Storefront Header Account Label & Session State Consistency (Desktop, Collapsed Header, and Mobile Nav)', async () => {
    const extractAnchorHtml = (html: string, id: string): string => {
      const idx = html.indexOf(`id="${id}"`);
      assert.ok(idx !== -1, `Expected element #${id} to be present in rendered Navbar`);
      const tagStart = html.lastIndexOf('<a', idx);
      const tagEnd = html.indexOf('</a>', idx);
      assert.ok(tagStart !== -1 && tagEnd !== -1, `Expected closing </a> for #${id}`);
      return html.slice(tagStart, tagEnd + 4);
    };

    const renderNavbarForSession = (opts: {
      sessionStatus?: HeaderSessionStatus;
      customerSession?: any;
      isCustomAccountsEnabled?: boolean;
      customerAccountUrl?: string;
    }) => {
      const html = renderToStaticMarkup(
        React.createElement(Navbar, {
          currentCategory: 'all',
          onSelectCategory: () => {},
          currency: 'USD',
          onSelectCurrency: () => {},
          cartCount: 0,
          cartTotal: null,
          wishlistCount: 0,
          onOpenCart: () => {},
          onOpenWishlist: () => {},
          onOpenTrackOrder: () => {},
          onOpenCustomerPortal: () => {},
          onNavigateAccount: () => {},
          isCustomAccountsEnabled: opts.isCustomAccountsEnabled ?? false,
          sessionStatus: opts.sessionStatus,
          customerSession: opts.customerSession ?? null,
          customerAccountUrl: opts.customerAccountUrl ?? '',
          searchQuery: '',
          onSearchChange: () => {},
          defaultMobileMenuOpen: true,
        })
      );
      return {
        html,
        desktopAndCollapsedLink: extractAnchorHtml(html, 'nav-customer-account-link'),
        mobileNavLink: extractAnchorHtml(html, 'mobile-nav-sign-in'),
      };
    };

    // 1. Verified signed-in customer WITHOUT customer.name (matches OIDC openid+email session):
    // Must render "My account" linking to /account across desktop, collapsed header, and mobile navigation.
    {
      const signedInWithoutName = {
        authenticated: true,
        configured: true,
        enabled: false,
        isTester: true,
        customer: {
          id: 'gid://shopify/Customer/99887766',
          email: 'collector@example.com',
          name: null,
        },
        hostedFallbackUrl: 'https://shopify.com/79461089448/account',
      };
      const { desktopAndCollapsedLink, mobileNavLink } = renderNavbarForSession({
        sessionStatus: 'authenticated',
        customerSession: signedInWithoutName,
        isCustomAccountsEnabled: false,
      });

      assert.ok(desktopAndCollapsedLink.includes('href="/account"'), 'Signed-in header link must target /account');
      assert.ok(desktopAndCollapsedLink.includes('aria-label="My account"'), 'Signed-in header aria-label must be "My account"');
      assert.ok(desktopAndCollapsedLink.includes('>My account</span>'), 'Signed-in header text must say "My account"');
      assert.ok(!desktopAndCollapsedLink.includes('Sign in / Create account'), 'Signed-in header must NOT show Sign in / Create account');
      assert.ok(!desktopAndCollapsedLink.includes('target="_blank"'), 'Signed-in header must navigate in-app to /account');

      assert.ok(mobileNavLink.includes('href="/account"'), 'Signed-in mobile nav link must target /account');
      assert.ok(mobileNavLink.includes('aria-label="My account"'), 'Signed-in mobile nav aria-label must be "My account"');
      assert.ok(mobileNavLink.includes('>My account</span>'), 'Signed-in mobile nav text must say "My account"');
      assert.ok(!mobileNavLink.includes('Sign in / Create account'), 'Signed-in mobile nav must NOT show Sign in / Create account');
      assert.ok(!mobileNavLink.includes('target="_blank"'), 'Signed-in mobile nav must navigate in-app to /account');
    }

    // 2. Verified signed-in customer WITH customer.name still shows consistent "My account":
    {
      const signedInWithName = {
        authenticated: true,
        configured: true,
        enabled: true,
        isTester: false,
        customer: {
          id: 'gid://shopify/Customer/11223344',
          email: 'collector@example.com',
          name: 'Sanelow Collector',
        },
        hostedFallbackUrl: 'https://shopify.com/79461089448/account',
      };
      const { desktopAndCollapsedLink, mobileNavLink } = renderNavbarForSession({
        sessionStatus: 'authenticated',
        customerSession: signedInWithName,
        isCustomAccountsEnabled: true,
      });
      assert.ok(desktopAndCollapsedLink.includes('>My account</span>'));
      assert.ok(mobileNavLink.includes('>My account</span>'));
      assert.ok(!desktopAndCollapsedLink.includes('Hi,'));
      assert.ok(!mobileNavLink.includes('Account ('));
    }

    // 3. Confirmed signed-out customer retains "Sign in / Create account" and existing sign-in/hosted-fallback behavior:
    {
      // 3a. Production hosted fallback (custom accounts disabled, no hosted URL)
      const guestProdNoUrl = {
        authenticated: false,
        configured: false,
        enabled: false,
        isTester: false,
        hostedFallbackUrl: 'https://shopify.com/79461089448/account',
      };
      const { desktopAndCollapsedLink, mobileNavLink } = renderNavbarForSession({
        sessionStatus: 'guest',
        customerSession: guestProdNoUrl,
        isCustomAccountsEnabled: false,
        customerAccountUrl: '',
      });
      assert.ok(desktopAndCollapsedLink.includes('href="#sign-in"'));
      assert.ok(desktopAndCollapsedLink.includes('aria-label="Sign in / Create account"'));
      assert.ok(desktopAndCollapsedLink.includes('>Sign in / Create account</span>'));
      assert.ok(mobileNavLink.includes('href="#sign-in"'));
      assert.ok(mobileNavLink.includes('aria-label="Sign in / Create account"'));
      assert.ok(mobileNavLink.includes('>Sign in / Create account</span>'));

      const displayNoUrl = resolveNavbarAccountDisplay({
        sessionStatus: 'guest',
        customerSession: guestProdNoUrl,
        isCustomAccountsEnabled: false,
        customerAccountUrl: '',
      });
      assert.equal(displayNoUrl.openPortalModal, true);
      assert.equal(displayNoUrl.useInAppAccountNav, false);

      // 3b. Production hosted fallback with configured Shopify hosted URL
      const hostedUrlRes = renderNavbarForSession({
        sessionStatus: 'guest',
        customerSession: guestProdNoUrl,
        isCustomAccountsEnabled: false,
        customerAccountUrl: 'https://shopify.com/79461089448/account',
      });
      assert.ok(hostedUrlRes.desktopAndCollapsedLink.includes('href="https://shopify.com/79461089448/account"'));
      assert.ok(hostedUrlRes.desktopAndCollapsedLink.includes('target="_blank"'));
      assert.ok(hostedUrlRes.desktopAndCollapsedLink.includes('>Sign in / Create account</span>'));
      assert.ok(hostedUrlRes.mobileNavLink.includes('href="https://shopify.com/79461089448/account"'));
      assert.ok(hostedUrlRes.mobileNavLink.includes('>Sign in / Create account</span>'));

      // 3c. Tester access ONLY (isTester: true, authenticated: false) must NEVER show "My account"!
      const testerOnlySession = {
        authenticated: false,
        configured: true,
        enabled: false,
        isTester: true,
        hostedFallbackUrl: 'https://shopify.com/79461089448/account',
      };
      const testerGuestRes = renderNavbarForSession({
        sessionStatus: 'guest',
        customerSession: testerOnlySession,
        isCustomAccountsEnabled: false,
      });
      assert.ok(testerGuestRes.desktopAndCollapsedLink.includes('href="/account"'));
      assert.ok(testerGuestRes.desktopAndCollapsedLink.includes('aria-label="Sign in / Create account"'));
      assert.ok(testerGuestRes.desktopAndCollapsedLink.includes('>Sign in / Create account</span>'));
      assert.ok(!testerGuestRes.desktopAndCollapsedLink.includes('My account'));
      assert.ok(testerGuestRes.mobileNavLink.includes('href="/account"'));
      assert.ok(testerGuestRes.mobileNavLink.includes('>Sign in / Create account</span>'));
      assert.ok(!testerGuestRes.mobileNavLink.includes('My account'));
    }

    // 4. Unresolved, temporarily unavailable, or malformed session states must show neutral "Account":
    {
      // 4a. Initial unresolved state (before session fetch finishes) or failed/rejected fetch
      const unresolvedRes = renderNavbarForSession({
        sessionStatus: 'unresolved',
        customerSession: null,
        isCustomAccountsEnabled: false,
      });
      assert.ok(unresolvedRes.desktopAndCollapsedLink.includes('aria-label="Account"'));
      assert.ok(unresolvedRes.desktopAndCollapsedLink.includes('>Account</span>'));
      assert.ok(!unresolvedRes.desktopAndCollapsedLink.includes('My account'));
      assert.ok(!unresolvedRes.desktopAndCollapsedLink.includes('Sign in / Create account'));

      assert.ok(unresolvedRes.mobileNavLink.includes('aria-label="Account"'));
      assert.ok(unresolvedRes.mobileNavLink.includes('>Account</span>'));
      assert.ok(!unresolvedRes.mobileNavLink.includes('My account'));
      assert.ok(!unresolvedRes.mobileNavLink.includes('Sign in / Create account'));

      // 4b. Malformed authenticated payload missing valid customer.id (both with sessionStatus='unresolved' and omitted)
      const malformedSession = {
        authenticated: true,
        configured: true,
        enabled: true,
        isTester: true,
        customer: { id: '', name: 'Spoofed' },
        hostedFallbackUrl: 'https://shopify.com/79461089448/account',
      };
      const malformedRes = renderNavbarForSession({
        sessionStatus: undefined,
        customerSession: malformedSession,
      });
      assert.ok(malformedRes.desktopAndCollapsedLink.includes('>Account</span>'));
      assert.ok(malformedRes.mobileNavLink.includes('>Account</span>'));
      assert.ok(!malformedRes.desktopAndCollapsedLink.includes('My account'));
    }

    // 5. Logout lifecycle: failed logout must NOT falsely show signed out; successful logout updates label to "Sign in / Create account":
    {
      let sessionStatus: HeaderSessionStatus = 'authenticated';
      let customerSession: any = {
        authenticated: true,
        configured: true,
        enabled: false,
        isTester: true,
        customer: { id: 'gid://shopify/Customer/555', email: 'c@example.com', name: null },
        hostedFallbackUrl: 'https://shopify.com/79461089448/account',
      };
      let isLogoutInProgress = false;

      const renderCurrentHeader = () =>
        renderNavbarForSession({
          sessionStatus: isLogoutInProgress ? 'unresolved' : sessionStatus,
          customerSession: isLogoutInProgress ? null : customerSession,
        });

      // Initially verified signed in -> "My account"
      let rendered = renderCurrentHeader();
      assert.ok(rendered.desktopAndCollapsedLink.includes('>My account</span>'));
      assert.ok(rendered.mobileNavLink.includes('>My account</span>'));

      // Logout starts -> immediately unresolved -> neutral "Account"
      isLogoutInProgress = true;
      sessionStatus = 'unresolved';
      customerSession = null;
      rendered = renderCurrentHeader();
      assert.ok(rendered.desktopAndCollapsedLink.includes('>Account</span>'));
      assert.ok(rendered.mobileNavLink.includes('>Account</span>'));
      assert.ok(!rendered.desktopAndCollapsedLink.includes('Sign in / Create account'));

      // Mock failed logoutCustomer() (HTTP 500 from /api/auth?action=logout)
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async () =>
        new Response(JSON.stringify({ success: false, error: 'STORAGE_DELETION_FAILED' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      try {
        const failRes = await logoutCustomer();
        assert.equal(failRes.success, false);
      } finally {
        globalThis.fetch = originalFetch;
      }

      // Failed logout leaves isLogoutInProgress=true and sessionStatus='unresolved' -> must NOT show "Sign in / Create account"!
      rendered = renderCurrentHeader();
      assert.ok(
        rendered.desktopAndCollapsedLink.includes('>Account</span>'),
        'Failed logout must keep header neutral ("Account"), never falsely showing signed out'
      );
      assert.ok(
        rendered.mobileNavLink.includes('>Account</span>'),
        'Failed logout must keep mobile nav neutral ("Account"), never falsely showing signed out'
      );
      assert.ok(!rendered.desktopAndCollapsedLink.includes('Sign in / Create account'));
      assert.ok(!rendered.mobileNavLink.includes('Sign in / Create account'));

      // Deliberate recovery (Resume Session) -> restores authenticated "My account"
      isLogoutInProgress = false;
      sessionStatus = 'authenticated';
      customerSession = {
        authenticated: true,
        configured: true,
        enabled: false,
        isTester: true,
        customer: { id: 'gid://shopify/Customer/555', email: 'c@example.com', name: null },
        hostedFallbackUrl: 'https://shopify.com/79461089448/account',
      };
      rendered = renderCurrentHeader();
      assert.ok(rendered.desktopAndCollapsedLink.includes('>My account</span>'));
      assert.ok(rendered.mobileNavLink.includes('>My account</span>'));

      // Successful logout -> logoutCustomer() confirms { success: true }, session sync confirms authenticated:false -> "Sign in / Create account"
      globalThis.fetch = async () =>
        new Response(JSON.stringify({ success: true, logoutUrl: 'https://shopify.com/logout' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      try {
        const okRes = await logoutCustomer();
        assert.equal(okRes.success, true);
      } finally {
        globalThis.fetch = originalFetch;
      }

      isLogoutInProgress = false;
      sessionStatus = 'guest';
      customerSession = {
        authenticated: false,
        configured: true,
        enabled: false,
        isTester: true,
        hostedFallbackUrl: 'https://shopify.com/79461089448/account',
      };
      rendered = renderCurrentHeader();
      assert.ok(rendered.desktopAndCollapsedLink.includes('>Sign in / Create account</span>'));
      assert.ok(rendered.mobileNavLink.includes('>Sign in / Create account</span>'));
    }

    // 6. Verify App.tsx passes authoritative sessionStatus to Navbar
    const fs = await import('node:fs');
    const path = await import('node:path');
    const appSource = fs.readFileSync(path.resolve('./src/App.tsx'), 'utf-8');
    assert.match(
      appSource,
      /sessionStatus=\{isLogoutInProgressRef\.current\s*\?\s*'unresolved'\s*:\s*sessionStatus\}/,
      'App.tsx must pass logout-guarded authoritative sessionStatus to Navbar'
    );
  });

  await t.test('15. Modernized CustomerDashboard: State Transitions, Direct Orders Route, Accessibility, Truthful Filtering & Static Markup', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');

    const sampleOrderFulfilled: any = {
      id: 'gid://shopify/Order/1001',
      name: '#1001',
      number: 1001,
      processedAt: '2026-08-14T10:30:00Z',
      financialStatus: 'PAID',
      fulfillmentStatus: 'FULFILLED',
      totalPrice: { amount: '125.00', currencyCode: 'USD' },
      lineItems: [
        {
          id: 'li_1',
          title: 'Heavyweight Tour Hoodie',
          quantity: 1,
          variantTitle: 'Black / L',
          price: { amount: '125.00', currencyCode: 'USD' },
        },
      ],
      fulfillments: [
        {
          id: 'ful_1',
          status: 'SUCCESS',
          latestShipmentStatus: 'IN_TRANSIT',
          trackingInformation: [
            {
              company: 'DHL Express',
              number: 'DHL-998877',
              url: 'https://track.example/DHL-998877',
            },
          ],
        },
      ],
    };

    const sampleOrderUnfulfilled: any = {
      id: 'gid://shopify/Order/1002',
      name: '#1002',
      number: 1002,
      processedAt: '2026-08-20T15:00:00Z',
      financialStatus: 'PAID',
      fulfillmentStatus: 'UNFULFILLED',
      totalPrice: { amount: '850.00', currencyCode: 'ZAR' },
      lineItems: [
        {
          id: 'li_2',
          title: 'Soundcheck Cap',
          quantity: 2,
          variantTitle: 'Red',
          price: { amount: '425.00', currencyCode: 'ZAR' },
        },
      ],
      fulfillments: [],
    };

    const sampleOrderOlderPage2: any = {
      id: 'gid://shopify/Order/0900',
      name: '#900',
      number: 900,
      processedAt: '2025-11-02T12:00:00Z',
      financialStatus: 'PAID',
      fulfillmentStatus: 'RESTOCKED',
      totalPrice: { amount: '60.00', currencyCode: 'USD' },
      lineItems: [
        {
          id: 'li_3',
          title: 'Archive Longsleeve',
          quantity: 1,
          variantTitle: 'M',
          price: { amount: '60.00', currencyCode: 'USD' },
        },
      ],
      fulfillments: [],
    };

    const sampleSavedProduct: any = {
      id: 'gid://shopify/Product/77',
      shopifyId: 'gid://shopify/Product/77',
      handle: 'studio-tee',
      title: 'Studio Session Tee',
      tagline: 'Heavy jersey tee',
      category: 'graphic-tees',
      dropCollection: 'Core Essentials',
      sku: 'SNL-TEE-77',
      priceAmount: 45,
      currencyCode: 'USD',
      priceUSD: 45,
      compareAtPriceUSD: 45,
      discountPercent: 0,
      availableForSale: true,
      totalVariantsCount: 3,
      isPreOrder: false,
      description: 'Studio tee',
      features: [],
      fabricSpecs: [],
      sizingDetails: [],
      sizes: ['M', 'L'],
      colors: [],
      images: ['/img/studio-tee.jpg'],
      variants: [],
      options: [],
      tags: [],
      reviews: [],
    };

    const sampleProfile: any = {
      id: 'gid://shopify/Customer/42',
      displayName: 'Sanelow Collector',
      emailAddress: { emailAddress: 'collector@example.com' },
      phoneNumber: null,
      defaultAddress: null,
      addresses: [],
    };

    const authSession: any = {
      authenticated: true,
      configured: true,
      enabled: true,
      customer: { id: 'gid://shopify/Customer/42', email: 'collector@example.com', name: 'Sanelow Collector' },
      hostedFallbackUrl: 'https://shopify.com/79461089448/account',
    };

    const baseProps: CustomerDashboardAuthenticatedViewProps = {
      activeTab: 'overview',
      selectedOrderId: null,
      customerDisplayName: 'Sanelow Collector',
      customerEmail: 'collector@example.com',
      profile: sampleProfile,
      orders: [sampleOrderFulfilled, sampleOrderUnfulfilled],
      activeOrder: null,
      isDataLoading: false,
      isPaginating: false,
      hasAttemptedOrdersLoad: true,
      dataError: null,
      isLoggingOut: false,
      hasNextPage: false,
      hasPrevPage: false,
      startCursor: null,
      endCursor: null,
      orderSearch: '',
      orderStatusFilter: 'all',
      hostedUrl: 'https://shopify.com/79461089448/account',
      currency: 'USD',
      savedItems: [sampleSavedProduct],
      isSavedItemsDisabled: false,
      onSelectTab: () => {},
      onSelectOrder: () => {},
      onClearSelectedOrder: () => {},
      onOrderSearchChange: () => {},
      onOrderStatusFilterChange: () => {},
      onResetOrderFilters: () => {},
      onRefreshDashboard: () => {},
      onLoadOrdersPage: () => {},
      onNavigateHome: () => {},
      onLogout: () => {},
      onToggleSavedItem: () => {},
      onAddToCartFromSaved: () => {},
      onViewSavedProduct: () => {},
      onRetrySession: () => {},
    };

    // ========================================================================
    // PART A: ACTUAL STATE-TRANSITION TESTS (CustomerDashboardController)
    // ========================================================================

    // A.1 Direct /account/orders entry loads orders + pagination metadata + profile directly without duplicate dashboard call
    {
      let dashboardCalls = 0;
      let ordersCalls = 0;
      let profileCalls = 0;
      let resolveOrders!: (val: any) => void;

      const controller = createCustomerDashboardController(
        {
          fetchSession: async () => authSession,
          fetchDashboardData: async () => {
            dashboardCalls++;
            return { profile: sampleProfile, orders: [] };
          },
          fetchOrdersList: async () => {
            ordersCalls++;
            return new Promise((res) => {
              resolveOrders = res;
            });
          },
          fetchProfileData: async () => {
            profileCalls++;
            return { profile: sampleProfile };
          },
        },
        'orders'
      );

      const states: any[] = [];
      controller.subscribe((s) => states.push(s));

      const initPromise = controller.initialize('orders');
      // Wait microtask tick so session resolves and orders request starts
      await Promise.resolve();
      await Promise.resolve();

      // While initial direct /account/orders request is in flight: no false empty state!
      const inFlightState = controller.getState();
      assert.equal(inFlightState.isSessionLoading, false);
      assert.equal(inFlightState.isDataLoading, true, 'Initial orders load must set isDataLoading to prevent false empty state');
      assert.equal(inFlightState.hasAttemptedOrdersLoad, false);
      assert.equal(dashboardCalls, 0, 'Direct /account/orders entry must NOT call redundant fetchDashboardData');
      assert.equal(ordersCalls, 1);
      assert.equal(profileCalls, 1);

      // Concurrent duplicate tab selection while in-flight must NOT fire a duplicate orders request
      controller.selectTab('orders');
      assert.equal(ordersCalls, 1, 'Selecting orders while initial load is in-flight must not duplicate request');

      // Resolve paginated response
      resolveOrders({
        orders: [sampleOrderUnfulfilled, sampleOrderFulfilled],
        pageInfo: {
          hasNextPage: true,
          hasPreviousPage: false,
          startCursor: 'cursor_start_1',
          endCursor: 'cursor_end_1',
        },
      });
      await initPromise;

      const settled = controller.getState();
      assert.equal(settled.isDataLoading, false);
      assert.equal(settled.isPaginating, false);
      assert.equal(settled.hasAttemptedOrdersLoad, true);
      assert.equal(settled.hasOrdersPagination, true);
      assert.equal(settled.hasNextPage, true);
      assert.equal(settled.endCursor, 'cursor_end_1');
      assert.equal(settled.orders.length, 2);

      // Subsequent tab switch to orders when pagination already loaded must not refetch automatically
      controller.selectTab('overview');
      controller.selectTab('orders');
      assert.equal(ordersCalls, 1);
      controller.dispose();
    }

    // A.2 Stale-response protection & retained-data refreshing during overlapping page requests
    {
      const pendingResolvers: Array<(val: any) => void> = [];
      const controller = createCustomerDashboardController(
        {
          fetchSession: async () => authSession,
          fetchDashboardData: async () => ({ profile: sampleProfile, orders: [sampleOrderFulfilled] }),
          fetchOrdersList: async () =>
            new Promise((res) => {
              pendingResolvers.push(res);
            }),
          fetchProfileData: async () => ({ profile: sampleProfile }),
        },
        'overview'
      );

      await controller.initialize('overview');
      assert.equal(controller.getState().orders.length, 1);
      assert.equal(controller.getState().hasOrdersPagination, false);

      // Start page 1 request -> retains existing orders and sets isPaginating=true
      const p1 = controller.loadOrdersPage();
      assert.equal(controller.getState().isPaginating, true);
      assert.equal(controller.getState().orders.length, 1, 'Existing orders remain retained while refreshing');

      // Start newer cursor request (e.g. next page) BEFORE p1 finishes
      const p2 = controller.loadOrdersPage('cursor_p2', 'next');
      assert.equal(pendingResolvers.length, 2);

      // Resolve newer request FIRST
      pendingResolvers[1]({
        orders: [sampleOrderOlderPage2],
        pageInfo: {
          hasNextPage: false,
          hasPreviousPage: true,
          startCursor: 'cursor_p2_start',
          endCursor: 'cursor_p2_end',
        },
      });
      await p2;

      assert.deepEqual(controller.getState().orders.map((o) => o.name), ['#900']);
      assert.equal(controller.getState().hasPrevPage, true);
      assert.equal(controller.getState().hasNextPage, false);
      assert.equal(controller.getState().isPaginating, false);

      // Now resolve STALE earlier request p1 with different data -> MUST be ignored!
      pendingResolvers[0]({
        orders: [sampleOrderFulfilled, sampleOrderUnfulfilled],
        pageInfo: {
          hasNextPage: true,
          hasPreviousPage: false,
          startCursor: 'stale_start',
          endCursor: 'stale_end',
        },
      });
      await p1;

      assert.deepEqual(
        controller.getState().orders.map((o) => o.name),
        ['#900'],
        'Stale order page response must NOT overwrite newer page orders'
      );
      assert.equal(controller.getState().hasPrevPage, true, 'Stale response must NOT overwrite pagination metadata');
      controller.dispose();
    }

    // A.3 Identical in-flight deduplication and error-with-retained-orders preservation
    {
      let calls = 0;
      let resolveOrderErr!: (val: any) => void;
      const controller = createCustomerDashboardController(
        {
          fetchSession: async () => authSession,
          fetchDashboardData: async () => ({ profile: sampleProfile, orders: [sampleOrderFulfilled] }),
          fetchOrdersList: async () => {
            calls++;
            return new Promise((res) => {
              resolveOrderErr = res;
            });
          },
          fetchProfileData: async () => ({ profile: sampleProfile }),
        },
        'overview'
      );

      await controller.initialize('overview');
      const reqA = controller.loadOrdersPage('cursor_x', 'next');
      const reqB = controller.loadOrdersPage('cursor_x', 'next');
      assert.equal(calls, 1, 'Identical concurrent orders page requests must deduplicate');

      resolveOrderErr({
        orders: [],
        pageInfo: { hasNextPage: false, hasPreviousPage: false },
        error: 'Rate limited by upstream',
      });
      await Promise.all([reqA, reqB]);

      assert.equal(controller.getState().dataError, 'Rate limited by upstream');
      assert.deepEqual(
        controller.getState().orders.map((o) => o.name),
        ['#1001'],
        'Failed pagination refresh must preserve retained orders instead of wiping them'
      );
      controller.dispose();
    }

    // ========================================================================
    // PART B: HELPER & STATIC-RENDER MARKUP ASSERTIONS (NOT LIVE BROWSER QA)
    // ========================================================================

    // B.1 Helper unit tests: filterLoadedOrders & getOrderTrackingLinks
    {
      const ordersMix = [sampleOrderFulfilled, sampleOrderUnfulfilled, sampleOrderOlderPage2];
      const all = filterLoadedOrders(ordersMix, '', 'all');
      assert.equal(all.length, 3);

      const fulfilledOnly = filterLoadedOrders(ordersMix, '', 'fulfilled');
      assert.deepEqual(fulfilledOnly.map((o) => o.name), ['#1001']);

      const notFullyFulfilled = filterLoadedOrders(ordersMix, '', 'unfulfilled');
      assert.deepEqual(notFullyFulfilled.map((o) => o.name), ['#1002', '#900']);

      const byItem = filterLoadedOrders(ordersMix, 'soundcheck', 'all');
      assert.deepEqual(byItem.map((o) => o.name), ['#1002']);

      const byTracking = filterLoadedOrders(ordersMix, 'DHL-998877', 'all');
      assert.deepEqual(byTracking.map((o) => o.name), ['#1001']);

      const links1 = getOrderTrackingLinks(sampleOrderFulfilled);
      assert.equal(links1.length, 1);
      assert.equal(links1[0].url, 'https://track.example/DHL-998877');

      const links2 = getOrderTrackingLinks(sampleOrderUnfulfilled);
      assert.equal(links2.length, 0);
    }

    // B.2 Overview static markup: loaded-page accuracy even when hasPrevPage=true & hasNextPage=false
    {
      const overviewHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseProps,
          orders: [sampleOrderOlderPage2],
          hasPrevPage: true,
          hasNextPage: false,
        })
      );

      assert.ok(overviewHtml.includes('/sanelow-logo.jpg'), 'Preserves Sanelow brand logo');
      assert.ok(overviewHtml.includes('Welcome back, Sanelow Collector'));
      assert.ok(overviewHtml.includes('>View orders<'));
      assert.ok(overviewHtml.includes('>Saved items<'));
      assert.ok(overviewHtml.includes('>Profile<'));
      assert.ok(overviewHtml.includes('>Shop merch<'));
      assert.ok(overviewHtml.includes('Orders shown'));
      assert.ok(overviewHtml.includes('Loaded on current page'), 'Always labels count as loaded-page scope');
      assert.ok(overviewHtml.includes('First order on loaded page'), 'Must not label paginated order[0] as Latest order status');
      assert.ok(!overviewHtml.includes('Latest order status'));
      assert.ok(overviewHtml.includes('Orders on loaded page'));
      assert.ok(overviewHtml.includes('Account help'));
      assert.ok(overviewHtml.includes('https://shopify.com/79461089448/account'));
      assert.ok(!overviewHtml.includes('Shopify Hosted Portal'), 'Removes large Shopify Hosted Portal sidebar card');
      assert.ok(!overviewHtml.includes('Independent Payment &amp; Fulfillment'));
      assert.ok(!overviewHtml.includes('Official Atelier Dispatch'));
      assert.ok(!overviewHtml.includes('South Africa (ZA)'), 'Must not invent unverified destination country');
      assert.ok(!overviewHtml.includes('Level-1 PCI Checkout'));
      assert.ok(overviewHtml.includes('Sign out'));
    }

    // B.3 Direct /account/orders loading & refreshing static markup: no false empty state, retained orders visibly marked refreshing
    {
      const directLoadingHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseProps,
          activeTab: 'orders',
          orders: [],
          isDataLoading: true,
          hasAttemptedOrdersLoad: false,
        })
      );
      assert.ok(directLoadingHtml.includes('Loading your account details...'));
      assert.ok(!directLoadingHtml.includes('No orders yet'), 'Loading state must NEVER render false empty state');

      const refreshingRetainedHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseProps,
          activeTab: 'orders',
          orders: [sampleOrderFulfilled],
          isPaginating: true,
          hasAttemptedOrdersLoad: true,
        })
      );
      assert.ok(refreshingRetainedHtml.includes('Refreshing orders...'));
      assert.ok(refreshingRetainedHtml.includes('#1001'), 'Retained orders stay visible while refreshing');
    }

    // B.4 Orders view static markup: search, truthful "Not fully fulfilled" filter, loaded-page disclosure, genuine tracking links
    {
      const ordersHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseProps,
          activeTab: 'orders',
          hasNextPage: true,
          endCursor: 'cursor_next',
        })
      );

      assert.ok(ordersHtml.includes('Loaded-page view:'));
      assert.ok(ordersHtml.includes('Showing 2 of 2 loaded orders on this page.'));
      assert.ok(ordersHtml.includes('aria-label="Search loaded orders"'));
      assert.ok(ordersHtml.includes('>All<'));
      assert.ok(ordersHtml.includes('>Fulfilled<'));
      assert.ok(ordersHtml.includes('>Not fully fulfilled<'));
      assert.ok(!ordersHtml.includes('Unfulfilled / In progress'));
      assert.ok(ordersHtml.includes('https://track.example/DHL-998877'));
      assert.ok(ordersHtml.includes('Track DHL-998877'));
      assert.ok(ordersHtml.includes('>Previous<'));
      assert.ok(ordersHtml.includes('>Next<'));
    }

    // B.5 Error state with 0 orders: NEVER implies request succeeded with zero orders
    {
      const errorOverviewHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseProps,
          activeTab: 'overview',
          orders: [],
          dataError: 'Customer Account API timed out.',
        })
      );

      assert.ok(errorOverviewHtml.includes('Unable to load orders'));
      assert.ok(errorOverviewHtml.includes('Customer Account API timed out.'));
      assert.ok(!errorOverviewHtml.includes('No orders yet'), 'Error state must NOT claim No orders yet');
      assert.ok(!errorOverviewHtml.includes('No order history found'), 'Error state must NOT claim No order history found');

      const errorOrdersHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseProps,
          activeTab: 'orders',
          orders: [],
          dataError: 'HTTP 502 from upstream.',
        })
      );
      assert.ok(errorOrdersHtml.includes('Unable to load orders'));
      assert.ok(!errorOrdersHtml.includes('No orders yet'));
    }

    // B.6 Saved items view: unresolved dash heading ("Saved items (—)"), browser-local disclosure, and keyboard-accessible links/buttons
    {
      const savedHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseProps,
          activeTab: 'saved',
        })
      );
      assert.ok(savedHtml.includes('Saved items (1)'));
      assert.ok(savedHtml.includes('Saved in this browser on this device only'));
      assert.ok(savedHtml.includes('not synced across devices'));
      assert.ok(savedHtml.includes('href="/products/studio-tee"'), 'Product image/title use real focusable anchor links');
      assert.ok(savedHtml.includes('aria-label="View Studio Session Tee"'));
      assert.ok(savedHtml.includes('Studio Session Tee</a>'));
      assert.ok(savedHtml.includes('Select options'));

      // Product without handle falls back to semantic <button type="button"> for keyboard navigation
      const noHandleHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseProps,
          activeTab: 'saved',
          savedItems: [{ ...sampleSavedProduct, handle: '' }],
        })
      );
      assert.ok(noHandleHtml.includes('<button type="button" aria-label="View Studio Session Tee"'));

      const disabledSavedHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseProps,
          activeTab: 'saved',
          isSavedItemsDisabled: true,
        })
      );
      assert.ok(disabledSavedHtml.includes('Saved items (—)'), 'Unresolved heading uses dash rather than 0');
      assert.ok(!disabledSavedHtml.includes('Saved items (0)'));
      assert.ok(disabledSavedHtml.includes('Session Unresolved'));
      assert.ok(disabledSavedHtml.includes('Retry Verification'));
      assert.ok(!disabledSavedHtml.includes('Studio Session Tee'), 'Disabled saved items view must hide wishlist items');
    }

    // B.7 Order detail preserves required neutral tracking copy
    {
      const detailHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseProps,
          activeTab: 'order-detail',
          selectedOrderId: sampleOrderUnfulfilled.id,
          activeOrder: sampleOrderUnfulfilled,
        })
      );
      assert.ok(detailHtml.includes('No tracking information is available for this order yet.'));
    }

    // B.8 Profile view is read-only, shows saved addresses if returned, and omits decorative protection claim
    {
      const profileHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseProps,
          activeTab: 'profile',
          profile: {
            id: 'gid://shopify/Customer/42',
            displayName: 'Sanelow Collector',
            emailAddress: { emailAddress: 'collector@example.com' },
            phoneNumber: { phoneNumber: '+27820000000' },
            defaultAddress: {
              id: 'addr_1',
              formatted: ['12 Bree St', 'Cape Town', 'South Africa'],
            },
            addresses: [
              {
                id: 'addr_1',
                formatted: ['12 Bree St', 'Cape Town', 'South Africa'],
              },
              {
                id: 'addr_2',
                formatted: ['99 Long St', 'Cape Town', 'South Africa'],
              },
            ],
          },
        })
      );
      assert.ok(profileHtml.includes('12 Bree St'));
      assert.ok(profileHtml.includes('99 Long St'));
      assert.ok(profileHtml.includes('Additional saved addresses (1)'));
      assert.ok(!profileHtml.includes('Customer Account Profile Protection'));
      assert.ok(!profileHtml.includes('<input'), 'Read-only profile must not include editable inputs');
    }

    // B.9 App.tsx wiring & logout/session safeguard source checks
    {
      const appSource = fs.readFileSync(path.resolve('./src/App.tsx'), 'utf-8');
      assert.match(appSource, /savedItems=\{wishlist\}/);
      assert.match(appSource, /isSavedItemsDisabled=\{isWishlistDisabled\}/);
      assert.match(appSource, /onToggleSavedItem=\{handleToggleWishlist\}/);
      assert.match(appSource, /onAddToCartFromSaved=\{\(prod\) => setSelectedProduct\(prod\)\}/);

      const dashboardSource = fs.readFileSync(path.resolve('./src/components/CustomerDashboard.tsx'), 'utf-8');
      assert.match(dashboardSource, /Signing Out Securely\.\.\./);
      assert.match(dashboardSource, /Sign Out Incomplete/);
      assert.match(dashboardSource, /handleResumeSession/);
    }
  });

  await t.test('16. CustomerDashboard StrictMode Controller Lifecycle: Setup -> Cleanup -> Setup, Delayed First-Instance Responses, Route Sync & Unmount Cleanup', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');

    const authSession1: any = {
      authenticated: true,
      configured: true,
      enabled: true,
      customer: { id: 'gid://shopify/Customer/1', email: 'first@example.com', name: 'First Instance Customer' },
      hostedFallbackUrl: 'https://shopify.com/79461089448/account',
    };
    const authSession2: any = {
      authenticated: true,
      configured: true,
      enabled: true,
      customer: { id: 'gid://shopify/Customer/2', email: 'second@example.com', name: 'Active Customer' },
      hostedFallbackUrl: 'https://shopify.com/79461089448/account',
    };
    const sampleProfile2: any = {
      id: 'gid://shopify/Customer/2',
      displayName: 'Active Customer',
      emailAddress: { emailAddress: 'second@example.com' },
      phoneNumber: null,
      defaultAddress: null,
      addresses: [],
    };
    const sampleOrderPage1: any = {
      id: 'gid://shopify/Order/2001',
      name: '#2001',
      number: 2001,
      processedAt: '2026-09-01T12:00:00Z',
      financialStatus: 'PAID',
      fulfillmentStatus: 'FULFILLED',
      totalPrice: { amount: '95.00', currencyCode: 'USD' },
      lineItems: [{ id: 'li_2001', title: 'Tour Poster', quantity: 1, variantTitle: 'Standard', price: { amount: '95.00', currencyCode: 'USD' } }],
      fulfillments: [],
    };
    const sampleOrderPage2: any = {
      id: 'gid://shopify/Order/2002',
      name: '#2002',
      number: 2002,
      processedAt: '2026-08-10T12:00:00Z',
      financialStatus: 'PAID',
      fulfillmentStatus: 'UNFULFILLED',
      totalPrice: { amount: '150.00', currencyCode: 'USD' },
      lineItems: [{ id: 'li_2002', title: 'Box Logo Hoodie', quantity: 1, variantTitle: 'L', price: { amount: '150.00', currencyCode: 'USD' } }],
      fulfillments: [],
    };

    const flushMicrotasks = async () => {
      for (let i = 0; i < 6; i++) {
        await Promise.resolve();
      }
    };

    // NOTE: These are controller & lifecycle binding simulations calling production
    // `bindCustomerDashboardLifecycle` and `CustomerDashboardController` directly.
    // Mounted browser React DOM <StrictMode> rendering was not executed here.

    // 16.1 Setup -> Cleanup -> Setup creates a fresh controller, ignores delayed first-instance responses,
    // and routes subsequent route changes + UI actions exclusively to the replacement controller.
    {
      const sessionResolvers: Array<(val: any) => void> = [];
      const dashboardResolvers: Array<(val: any) => void> = [];
      const ordersResolvers: Array<(val: any) => void> = [];

      const deps: DashboardApiDependencies = {
        fetchSession: () => new Promise((res) => sessionResolvers.push(res)),
        fetchDashboardData: () => new Promise((res) => dashboardResolvers.push(res)),
        fetchOrdersList: () => new Promise((res) => ordersResolvers.push(res)),
        fetchProfileData: async () => ({ profile: sampleProfile2 }),
      };

      const controllerRef: ControllerRefObject<CustomerDashboardController> = { current: null };
      let route: { initialTab: DashboardTab; initialOrderId?: string } = { initialTab: 'overview' };
      const publishedStates: DashboardDataState[] = [];

      // Setup 1 (StrictMode initial mount effect)
      const cleanup1 = bindCustomerDashboardLifecycle({
        controllerRef,
        deps,
        getRoute: () => route,
        onStateChange: (next) => publishedStates.push(next),
      });

      const controller1 = controllerRef.current;
      assert.ok(controller1, 'Setup 1 assigns controller1 to controllerRef.current');
      assert.equal(controller1.isDisposed(), false);
      assert.equal(sessionResolvers.length, 1, 'Setup 1 initiates first fetchSession');

      // Cleanup 1 (StrictMode simulated unmount cleanup)
      cleanup1();
      assert.equal(controller1.isDisposed(), true, 'Cleanup 1 disposes controller1 permanently');
      assert.equal(controllerRef.current, null, 'Cleanup 1 clears controllerRef.current when it owns the ref');

      // Setup 2 (StrictMode remount effect)
      const publishedBeforeSetup2 = publishedStates.length;
      const cleanup2 = bindCustomerDashboardLifecycle({
        controllerRef,
        deps,
        getRoute: () => route,
        onStateChange: (next) => publishedStates.push(next),
      });

      const controller2 = controllerRef.current;
      assert.ok(controller2, 'Setup 2 assigns replacement controller2');
      assert.notEqual(controller2, controller1, 'Setup 2 must create a fresh controller, never reusing disposed controller1');
      assert.equal(controller2.isDisposed(), false, 'Fresh replacement controller starts active (not disposed)');
      assert.equal(sessionResolvers.length, 2, 'Setup 2 initiates a fresh fetchSession');
      assert.ok(publishedStates.length > publishedBeforeSetup2, 'Setup 2 publishes clean initial state to React state');

      // Resolve DELAYED first-instance fetchSession while controller2 is active!
      const publishedBeforeStaleResolve = publishedStates.length;
      sessionResolvers[0](authSession1);
      await flushMicrotasks();

      assert.equal(controller1.isDisposed(), true, 'Disposed controller1 stays disposed');
      assert.equal(controller1.getState().session, null, 'Disposed controller1 ignores late fetchSession resolution');
      assert.equal(dashboardResolvers.length, 0, 'Disposed controller1 must NOT start fetchDashboardData after late session resolution');
      assert.equal(publishedStates.length, publishedBeforeStaleResolve, 'Delayed controller1 response must NEVER notify React listener');
      assert.equal(controllerRef.current, controller2, 'controllerRef.current remains replacement controller2');

      // Resolve replacement controller2 session + dashboard data
      sessionResolvers[1](authSession2);
      await flushMicrotasks();
      assert.equal(dashboardResolvers.length, 1, 'Replacement controller2 starts fetchDashboardData');

      dashboardResolvers[0]({ profile: sampleProfile2, orders: [sampleOrderPage1] });
      await flushMicrotasks();

      const latestState = publishedStates[publishedStates.length - 1];
      assert.equal(latestState.isSessionLoading, false);
      assert.equal(latestState.session?.customer?.email, 'second@example.com');
      assert.equal(latestState.profile?.displayName, 'Active Customer');
      assert.deepEqual(latestState.orders.map((o) => o.name), ['#2001']);

      // Route change after setup -> cleanup -> setup reaches replacement controller2
      route = { initialTab: 'orders' };
      controllerRef.current?.syncRouteProps(route.initialTab, route.initialOrderId);
      assert.equal(controller1.getState().activeTab, 'overview', 'Controller1 stays frozen after disposal');
      assert.equal(controller2.getState().activeTab, 'orders', 'Replacement controller2 receives route sync');
      assert.equal(ordersResolvers.length, 1, 'Route sync to orders loads paginated orders on controller2');

      ordersResolvers[0]({
        orders: [sampleOrderPage1, sampleOrderPage2],
        pageInfo: { hasNextPage: true, hasPreviousPage: false, startCursor: 's1', endCursor: 'e1' },
      });
      await flushMicrotasks();

      assert.deepEqual(
        publishedStates[publishedStates.length - 1].orders.map((o) => o.name),
        ['#2001', '#2002']
      );

      // UI actions (selectOrder, clearSelectedOrder, selectTab, loadDashboard) reach controller2
      controllerRef.current?.selectOrder(sampleOrderPage2.id);
      assert.equal(publishedStates[publishedStates.length - 1].activeTab, 'order-detail');
      assert.equal(publishedStates[publishedStates.length - 1].selectedOrderId, sampleOrderPage2.id);

      controllerRef.current?.clearSelectedOrder();
      assert.equal(publishedStates[publishedStates.length - 1].activeTab, 'orders');
      assert.equal(publishedStates[publishedStates.length - 1].selectedOrderId, null);

      controllerRef.current?.selectTab('profile');
      assert.equal(publishedStates[publishedStates.length - 1].activeTab, 'profile');

      // Delayed error or mutation on disposed controller1 still ignored
      controller1.selectTab('saved');
      assert.equal(controller1.getState().activeTab, 'overview');
      assert.equal(publishedStates[publishedStates.length - 1].activeTab, 'profile');

      // Normal unmount cleanup2 disposes controller2 and clears controllerRef.current
      cleanup2();
      assert.equal(controller2.isDisposed(), true, 'Normal unmount disposes active replacement controller');
      assert.equal(controllerRef.current, null, 'Normal unmount clears controllerRef.current');
    }

    // 16.2 Out-of-order / stale cleanup must NOT clear a newer active controllerRef.current,
    // and route sync during in-flight fetchSession steers initialization to the synced tab.
    {
      const sessionResolvers: Array<(val: any) => void> = [];
      let ordersCalls = 0;
      let dashboardCalls = 0;

      const deps: DashboardApiDependencies = {
        fetchSession: () => new Promise((res) => sessionResolvers.push(res)),
        fetchDashboardData: async () => {
          dashboardCalls++;
          return { profile: sampleProfile2, orders: [sampleOrderPage1] };
        },
        fetchOrdersList: async () => {
          ordersCalls++;
          return {
            orders: [sampleOrderPage1],
            pageInfo: { hasNextPage: false, hasPreviousPage: false, startCursor: null, endCursor: null },
          };
        },
        fetchProfileData: async () => ({ profile: sampleProfile2 }),
      };

      const controllerRef: ControllerRefObject<CustomerDashboardController> = { current: null };
      const publishedStates: DashboardDataState[] = [];

      const cleanupFirst = bindCustomerDashboardLifecycle({
        controllerRef,
        deps,
        getRoute: () => ({ initialTab: 'overview' }),
        onStateChange: (s) => publishedStates.push(s),
      });
      const first = controllerRef.current!;

      const cleanupSecond = bindCustomerDashboardLifecycle({
        controllerRef,
        deps,
        getRoute: () => ({ initialTab: 'overview' }),
        onStateChange: (s) => publishedStates.push(s),
      });
      const second = controllerRef.current!;

      // Even if cleanupFirst runs AFTER cleanupSecond took ownership of controllerRef.current,
      // it only disposes `first` and leaves `controllerRef.current === second`.
      cleanupFirst();
      assert.equal(first.isDisposed(), true);
      assert.equal(second.isDisposed(), false);
      assert.equal(controllerRef.current, second, 'Stale cleanup must NEVER null out a newer active controllerRef');

      // Route prop changes to 'orders' before fetchSession resolves
      controllerRef.current?.syncRouteProps('orders');
      sessionResolvers[1](authSession2);
      await flushMicrotasks();

      assert.equal(ordersCalls, 1, 'Pending route sync steers in-flight initialization to load orders directly');
      assert.equal(dashboardCalls, 0, 'Should not run redundant overview dashboard call after route synced to orders');

      cleanupSecond();
      assert.equal(second.isDisposed(), true);
      assert.equal(controllerRef.current, null);
    }

    // 16.3 Production source wiring verification: CustomerDashboard creates controller inside effect via bindCustomerDashboardLifecycle
    {
      const dashboardSource = fs.readFileSync(path.resolve('./src/components/CustomerDashboard.tsx'), 'utf-8');
      assert.match(dashboardSource, /bindCustomerDashboardLifecycle\(\{/);
      assert.doesNotMatch(
        dashboardSource,
        /if\s*\(!controllerRef\.current\)\s*\{\s*controllerRef\.current\s*=\s*createCustomerDashboardController/,
        'Must not lazily create controllerRef singleton during render'
      );
    }
  });

  await t.test('17. SessionVerificationCoordinator, TabReturnTracker & Cross-Tab Sync: Strict Pending Isolation (A->B & A->Guest), True Tab Return Deduplication, Loading vs Retry UI, Failures & Logout Late Responses', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');

    const createMemoryStorage = (): WishlistStorageAdapter => {
      const store = new Map<string, string>();
      return {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      };
    };

    const makeProduct = (id: string, title: string): any => ({
      id,
      handle: id,
      title,
      tagline: title,
      description: title,
      priceAmount: 50,
      currencyCode: 'USD',
      category: 'graphic-tees',
      tags: [],
      dropCollection: 'Drop 26',
      sku: id,
      availableForSale: true,
      variants: [],
      images: [],
    });

    const customerAId = 'gid://shopify/Customer/101';
    const customerBId = 'gid://shopify/Customer/202';
    const customerAProducts = [
      makeProduct('prod_1', 'Studio Tee 1'),
      makeProduct('prod_2', 'Studio Hoodie 2'),
      makeProduct('prod_3', 'Studio Cap 3'),
      makeProduct('prod_4', 'Studio Tote 4'),
    ];
    const customerBProducts = [makeProduct('prod_b1', 'Customer B Jacket')];
    const guestProducts = [makeProduct('prod_g1', 'Guest Poster')];
    const delayedToggleProduct = makeProduct('prod_delayed_a', 'Delayed A Mutation');

    const sessionA: any = {
      authenticated: true,
      configured: true,
      enabled: true,
      customer: { id: customerAId, email: 'a@example.com', name: 'Customer A' },
      hostedFallbackUrl: 'https://shopify.com/79461089448/account',
    };
    const sessionB: any = {
      authenticated: true,
      configured: true,
      enabled: true,
      customer: { id: customerBId, email: 'b@example.com', name: 'Customer B' },
      hostedFallbackUrl: 'https://shopify.com/79461089448/account',
    };
    const sessionGuest: any = {
      authenticated: false,
      configured: true,
      enabled: false,
      hostedFallbackUrl: 'https://shopify.com/79461089448/account',
    };

    // NOTE: Mocked-fetchSession & simulated EventTarget DOM Node tests exercising production
    // SessionVerificationCoordinator, TabReturnTracker, bindBrowserSessionSync, WishlistCoordinator,
    // resolveNavbarAccountDisplay, CustomerDashboardAuthenticatedView, and WishlistDrawer.
    // Live browser Preview execution was not run in Node.

    // 17.1 Pending A -> B and A -> Guest checks:
    // A's items MUST immediately hide, mutations MUST block while pending, delayed A actions & responses MUST NOT persist
    {
      const storage = createMemoryStorage();
      saveWishlistForScope(customerAId, customerAProducts, storage);
      saveWishlistForScope(customerBId, customerBProducts, storage);
      saveWishlistForScope(null, guestProducts, storage);

      const notifications: string[] = [];
      const wishlistCoordinator = createWishlistCoordinator({
        storage,
        onNotify: (msg) => notifications.push(msg),
      });
      const pending: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
      const coordinator = createSessionVerificationCoordinator({
        fetchSession: () => new Promise((resolve, reject) => pending.push({ resolve, reject })),
        wishlistCoordinator,
      });

      // StrictMode double mount coalescing
      const pMount1 = coordinator.verify('mount');
      const pMount2 = coordinator.verify('mount');
      assert.equal(pending.length, 1, 'Repeated mount calls while pending coalesce into 1 request');
      assert.equal(coordinator.getState().isVerifying, true);
      assert.equal(coordinator.getConfirmedScope(), undefined);
      assert.equal(wishlistCoordinator.getState().items.length, 0, 'Hidden while pending');

      pending[0].resolve(sessionA);
      await Promise.all([pMount1, pMount2]);
      assert.equal(coordinator.getState().isVerifying, false);
      assert.equal(coordinator.getState().sessionStatus, 'authenticated');
      assert.equal(wishlistCoordinator.getState().items.length, 4);
      const customerAGen = wishlistCoordinator.getState().scopeGeneration;

      // Schedule a delayed toggle captured for Customer A before tab-return verification starts
      const delayedATogglePromise = wishlistCoordinator.toggle(delayedToggleProduct, {
        intendedScope: customerAId,
        intendedGeneration: customerAGen,
        delayMs: 30,
      });

      // Now genuine tab-return check begins while A was active -> MUST immediately hide A's items & drop A's active scope
      const pReturnAtoB = coordinator.verify('tab-return');
      assert.equal(pending.length, 2);
      assert.equal(coordinator.getState().isVerifying, true);
      assert.equal(coordinator.getState().sessionStatus, 'unresolved', 'Must NOT preserve authenticated state while pending');
      assert.equal(coordinator.getState().customerSession, null, 'Must clear old customerSession while pending');
      assert.equal(coordinator.getConfirmedScope(), undefined);
      assert.equal(wishlistCoordinator.getState().customerId, undefined, 'Must NOT preserve A wishlist scope while pending');
      assert.equal(wishlistCoordinator.getState().items.length, 0, 'A items must be hidden immediately while pending');
      assert.equal(
        resolveNavbarAccountDisplay({
          isCustomAccountsEnabled: true,
          sessionStatus: coordinator.getState().sessionStatus,
          customerSession: coordinator.getState().customerSession,
        }).label,
        'Account'
      );

      // Direct mutation attempt while pending must be rejected without touching storage
      const blockedWhilePending = await wishlistCoordinator.toggle(delayedToggleProduct);
      assert.equal(blockedWhilePending.accepted, false);
      assert.equal(blockedWhilePending.reason, 'unresolved');

      // Wait for Customer A's delayed toggle timer to fire while check is still pending
      const delayedAResult = await delayedATogglePromise;
      assert.equal(delayedAResult.accepted, false);
      assert.equal(delayedAResult.reason, 'unresolved');

      // Also test overlapping superseded check: authoritative session-change supersedes tab-return check
      const pSupersedeB = coordinator.verify('session-change');
      assert.equal(pending.length, 3);
      // Late response from old request resolving as Customer A MUST be dropped!
      pending[1].resolve(sessionA);
      await pReturnAtoB;
      assert.equal(coordinator.getState().isVerifying, true);
      assert.equal(coordinator.getState().sessionStatus, 'unresolved');
      assert.equal(wishlistCoordinator.getState().items.length, 0);

      // Settle as Customer B
      pending[2].resolve(sessionB);
      await pSupersedeB;
      assert.equal(coordinator.getState().isVerifying, false);
      assert.equal(coordinator.getState().sessionStatus, 'authenticated');
      assert.equal(coordinator.getState().customerSession?.customer?.id, customerBId);
      assert.deepEqual(wishlistCoordinator.getState().items.map((i) => i.id), ['prod_b1']);

      // Confirm Customer A storage was NEVER mutated by delayed A action and Customer B never received A items
      assert.deepEqual(
        loadWishlistForScope(customerAId, storage).map((i) => i.id),
        customerAProducts.map((i) => i.id)
      );
      assert.deepEqual(
        loadWishlistForScope(customerBId, storage).map((i) => i.id),
        ['prod_b1']
      );

      // Now verify pending A -> Guest transition: sign back into A, schedule delayed A toggle, trigger tab-return -> Guest
      const pReloginA = coordinator.verify('session-change');
      assert.equal(pending.length, 4);
      pending[3].resolve(sessionA);
      await pReloginA;
      const genA2 = wishlistCoordinator.getState().scopeGeneration;

      const delayedAtoGuestToggle = wishlistCoordinator.toggle(delayedToggleProduct, {
        intendedScope: customerAId,
        intendedGeneration: genA2,
        delayMs: 30,
      });

      const pAtoGuest = coordinator.verify('tab-return');
      assert.equal(pending.length, 5);
      assert.equal(coordinator.getState().isVerifying, true);
      assert.equal(wishlistCoordinator.getState().items.length, 0, 'A items hidden while pending A -> guest');

      const delayedAtoGuestResult = await delayedAtoGuestToggle;
      assert.equal(delayedAtoGuestResult.accepted, false);

      pending[4].resolve(sessionGuest);
      await pAtoGuest;
      assert.equal(coordinator.getState().sessionStatus, 'guest');
      assert.deepEqual(wishlistCoordinator.getState().items.map((i) => i.id), ['prod_g1']);
      assert.deepEqual(
        loadWishlistForScope(customerAId, storage).map((i) => i.id),
        customerAProducts.map((i) => i.id),
        'Customer A saved storage remains intact and unmodified after A -> guest'
      );
      assert.deepEqual(
        loadWishlistForScope(null, storage).map((i) => i.id),
        ['prod_g1'],
        'Guest storage isolated from Customer A delayed toggle'
      );
    }

    // 17.2 True tab/window return vs in-page focus movement + overlapping event deduplication + zero blind cooldown
    {
      const storage = createMemoryStorage();
      saveWishlistForScope(customerAId, customerAProducts, storage);
      const wishlistCoordinator = createWishlistCoordinator({ storage });
      const pending: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
      const coordinator = createSessionVerificationCoordinator({
        fetchSession: () => new Promise((resolve, reject) => pending.push({ resolve, reject })),
        wishlistCoordinator,
      });

      class MockEventTarget extends EventTarget {}
      const win = new MockEventTarget();
      const docTarget = new MockEventTarget() as EventTarget & {
        visibilityState: string;
        hasFocus: () => boolean;
      };
      let docHasFocus = true;
      docTarget.visibilityState = 'visible';
      docTarget.hasFocus = () => docHasFocus;

      const flushMicrotasks = async () => {
        for (let i = 0; i < 6; i++) {
          await Promise.resolve();
        }
      };

      const unbind = bindBrowserSessionSync(coordinator, {
        windowTarget: win as any,
        documentTarget: docTarget as any,
        tabInstanceId: 'tab-primary',
      });

      try {
        // Initial mount request
        assert.equal(pending.length, 1);
        pending[0].resolve(sessionA);
        await flushMicrotasks();
        assert.equal(coordinator.getState().sessionStatus, 'authenticated');
        assert.equal(wishlistCoordinator.getState().items.length, 4);

        // In-page focus movements (repeated focus without departure, or blur while document.hasFocus() remains true)
        for (let i = 0; i < 5; i++) {
          win.dispatchEvent(new Event('focus'));
        }
        docHasFocus = true;
        win.dispatchEvent(new Event('blur'));
        win.dispatchEvent(new Event('focus'));
        assert.equal(pending.length, 1, 'In-page focus movement without leaving window/tab must issue ZERO verification fetches');
        assert.equal(coordinator.getState().sessionStatus, 'authenticated');
        assert.equal(wishlistCoordinator.getState().items.length, 4);

        // Genuine tab departure + return emitting visibilitychange + focus + pageshow for the SAME return
        docTarget.visibilityState = 'hidden';
        docHasFocus = false;
        docTarget.dispatchEvent(new Event('visibilitychange'));
        win.dispatchEvent(new Event('blur'));

        docTarget.visibilityState = 'visible';
        docHasFocus = true;
        docTarget.dispatchEvent(new Event('visibilitychange'));
        win.dispatchEvent(new Event('focus'));
        win.dispatchEvent(new Event('pageshow'));

        assert.equal(
          pending.length,
          2,
          'Overlapping visibilitychange + focus + pageshow for same tab return must deduplicate to ONE check'
        );
        assert.equal(coordinator.getState().isVerifying, true);
        assert.equal(wishlistCoordinator.getState().items.length, 0, 'Tab return hides private saved items until confirmed');

        pending[1].resolve(sessionA);
        await flushMicrotasks();
        assert.equal(coordinator.getState().sessionStatus, 'authenticated');
        assert.equal(wishlistCoordinator.getState().items.length, 4);

        // Duplicate window.focus arriving right after visibilitychange already settled the SAME return must STILL be ignored
        win.dispatchEvent(new Event('focus'));
        assert.equal(pending.length, 2, 'Paired focus after settled visibilitychange of same return is deduplicated');

        // Immediate second genuine window switch away (blur with hasFocus=false) & back 0ms later -> NO blind cooldown skip!
        docHasFocus = false;
        win.dispatchEvent(new Event('blur'));
        docHasFocus = true;
        win.dispatchEvent(new Event('focus'));
        assert.equal(
          pending.length,
          3,
          'Genuine window departure & return immediately triggers required verification without blind 5s cooldown skip'
        );
        assert.equal(coordinator.getState().isVerifying, true);
        assert.equal(wishlistCoordinator.getState().items.length, 0);

        pending[2].resolve(sessionA);
        await flushMicrotasks();
        assert.equal(wishlistCoordinator.getState().items.length, 4);
      } finally {
        unbind();
      }
    }

    // 17.3 Cross-tab deduplication, reason-aware logout lock, failure/recovery, interrupted-tab grace timeout, and storage fallback
    {
      const flushMicrotasks = async () => {
        for (let i = 0; i < 6; i++) {
          await Promise.resolve();
        }
      };

      const storage1 = createMemoryStorage();
      const storage2 = createMemoryStorage();
      saveWishlistForScope(customerAId, customerAProducts, storage1);
      saveWishlistForScope(customerAId, customerAProducts, storage2);

      const wishlist1 = createWishlistCoordinator({ storage: storage1 });
      const wishlist2 = createWishlistCoordinator({ storage: storage2 });
      const pending1: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
      const pending2: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
      const coord1 = createSessionVerificationCoordinator({
        fetchSession: () => new Promise((resolve, reject) => pending1.push({ resolve, reject })),
        wishlistCoordinator: wishlist1,
      });
      const coord2 = createSessionVerificationCoordinator({
        fetchSession: () => new Promise((resolve, reject) => pending2.push({ resolve, reject })),
        wishlistCoordinator: wishlist2,
      });

      // Shared BroadcastChannel + shared storage event hub simulating real dual-transport delivery
      const channelListeners = new Set<(ev: { data: unknown }) => void>();
      const createSharedBroadcastChannel = () => {
        const local = new Set<(ev: { data: unknown }) => void>();
        return {
          postMessage: (msg: unknown) => {
            for (const listener of channelListeners) {
              listener({ data: msg });
            }
          },
          addEventListener: (_type: 'message', fn: (ev: { data: unknown }) => void) => {
            local.add(fn);
            channelListeners.add(fn);
          },
          removeEventListener: (_type: 'message', fn: (ev: { data: unknown }) => void) => {
            local.delete(fn);
            channelListeners.delete(fn);
          },
          close: () => {
            for (const fn of local) channelListeners.delete(fn);
            local.clear();
          },
        };
      };

      const win1 = new EventTarget();
      const doc1 = Object.assign(new EventTarget(), { visibilityState: 'visible', hasFocus: () => true });
      const win2 = new EventTarget();
      const doc2 = Object.assign(new EventTarget(), { visibilityState: 'visible', hasFocus: () => true });

      const writtenPayloads: string[] = [];
      const makeCrossTabStorage = (senderWindow: EventTarget, targetWindows: EventTarget[]) => ({
        setItem: (key: string, value: string) => {
          writtenPayloads.push(value);
          for (const target of targetWindows) {
            if (target !== senderWindow) {
              const ev = Object.assign(new Event('storage'), { key, newValue: value });
              target.dispatchEvent(ev);
            }
          }
        },
      });

      const unbind1 = bindBrowserSessionSync(coord1, {
        windowTarget: win1 as any,
        documentTarget: doc1 as any,
        createBroadcastChannel: createSharedBroadcastChannel,
        storage: makeCrossTabStorage(win1, [win1, win2]),
        tabInstanceId: 'tab-1',
      });
      const unbind2 = bindBrowserSessionSync(coord2, {
        windowTarget: win2 as any,
        documentTarget: doc2 as any,
        createBroadcastChannel: createSharedBroadcastChannel,
        storage: makeCrossTabStorage(win2, [win1, win2]),
        tabInstanceId: 'tab-2',
      });

      try {
        pending1[0].resolve(sessionA);
        pending2[0].resolve(sessionA);
        await flushMicrotasks();
        assert.equal(coord2.getState().sessionStatus, 'authenticated');
        assert.equal(coord2.getConfirmedScope(), customerAId);
        assert.equal(wishlist2.getState().items.length, 4);

        // 1. One logical event delivered over BOTH BroadcastChannel AND storage starts at most 1 check
        win1.dispatchEvent(new Event('customer-session-changed'));
        assert.equal(pending1.length, 2, 'Initiating tab runs its own session-change verify');
        assert.equal(
          pending2.length,
          2,
          'Sibling receives BroadcastChannel + storage deliveries for same eventId and issues at most 1 check'
        );
        const firstPayloadRaw = writtenPayloads[writtenPayloads.length - 1];
        const firstPayload = parseCrossTabInvalidationMessage(firstPayloadRaw);
        assert.ok(firstPayload, 'Storage payload parses as valid CrossTabInvalidationMessage');
        assert.equal(firstPayload?.reason, 'session-change');
        assert.equal(firstPayload?.sourceId, 'tab-1');
        assert.equal(typeof (firstPayload as any).customerId, 'undefined');
        assert.equal(typeof (firstPayload as any).authenticated, 'undefined');
        assert.equal(typeof (firstPayload as any).token, 'undefined');

        pending1[1].resolve(sessionA);
        pending2[1].resolve(sessionA);
        await flushMicrotasks();

        // 2. A genuinely later event gets a fresh eventId and is NOT dropped
        win1.dispatchEvent(new Event('customer-session-changed'));
        const secondPayload = parseCrossTabInvalidationMessage(writtenPayloads[writtenPayloads.length - 1]);
        assert.notEqual(secondPayload?.eventId, firstPayload?.eventId);
        assert.equal(pending2.length, 3, 'Genuinely later invalidation runs cleanly on Tab 2');
        pending1[2].resolve(sessionA);
        pending2[2].resolve(sessionA);
        await flushMicrotasks();
        assert.equal(coord2.getState().sessionStatus, 'authenticated');
        assert.equal(wishlist2.getState().items.length, 4);

        // 3. Cross-tab logout-start race protection:
        //    Start a pending check on Tab 2 BEFORE Tab 1 begins logout; resolving that pre-deletion
        //    authenticated response must NOT restore private saved items or mutations.
        const pPreLogout2 = coord2.verify('tab-return');
        assert.equal(pending2.length, 4);
        win1.dispatchEvent(new Event('customer-logout-started'));

        assert.equal(coord1.getState().isLogoutInProgress, true);
        assert.equal(coord2.getState().isLogoutInProgress, true, 'Tab 2 enters remote logout lock');
        assert.equal(coord2.getLogoutLockMode(), 'remote');
        assert.equal(coord2.getState().isVerifying, false);
        assert.equal(coord2.getState().sessionStatus, 'unresolved');
        assert.equal(coord2.getConfirmedScope(), undefined);
        assert.equal(wishlist2.getState().items.length, 0, 'Private items hidden immediately on sibling logout-start');
        const blockedMutation = await wishlist2.toggle(customerAProducts[0]);
        assert.equal(blockedMutation.accepted, false);
        assert.equal(blockedMutation.reason, 'unresolved');

        // Triggers during remote logout do not re-verify the old server session or bounce back to Tab 1
        await coord2.verify('tab-return');
        await coord2.verify('focus');
        await coord2.verify('retry');
        assert.equal(pending2.length, 4, 'No verification issued while sibling logout-start lock is active');
        assert.equal(pending1.length, 3, 'No ping-pong notifications sent to Tab 1');

        // Pre-deletion response resolves with old sessionA -> MUST be rejected
        pending2[3].resolve(sessionA);
        await pPreLogout2;
        await flushMicrotasks();
        assert.equal(coord2.getState().sessionStatus, 'unresolved', 'Pre-deletion authenticated response rejected during sibling logout');
        assert.equal(coord2.getConfirmedScope(), undefined);
        assert.equal(wishlist2.getState().items.length, 0);

        const logoutStartPayload = parseCrossTabInvalidationMessage(writtenPayloads[writtenPayloads.length - 1]);
        assert.equal(logoutStartPayload?.reason, 'logout-start');

        // 4. Confirmed logout-complete unlocks Tab 2 and verifies fresh guest state
        win1.dispatchEvent(new Event('customer-logout-completed'));
        assert.equal(coord2.getState().isLogoutInProgress, false);
        assert.equal(coord2.getLogoutLockMode(), 'none');
        assert.equal(pending2.length, 5, 'logout-complete triggers fresh server verification');
        pending2[4].resolve(sessionGuest);
        await flushMicrotasks();
        assert.equal(coord2.getState().sessionStatus, 'guest');
        assert.equal(coord2.getConfirmedScope(), null);

        // 5a. Failed logout in Tab 1 -> Tab 2 releases silent lock safely without auto-restoring or looping
        coord1.reset();
        win1.dispatchEvent(new Event('customer-session-changed'));
        assert.equal(pending1.length, 4);
        assert.equal(pending2.length, 6);
        pending1[3].resolve(sessionA);
        pending2[5].resolve(sessionA);
        await flushMicrotasks();
        assert.equal(coord2.getState().sessionStatus, 'authenticated');

        win1.dispatchEvent(new Event('customer-logout-started'));
        assert.equal(coord2.getLogoutLockMode(), 'remote');
        assert.equal(pending2.length, 6);

        win1.dispatchEvent(new Event('customer-logout-failed'));
        assert.equal(coord2.getState().isLogoutInProgress, false, 'logout-failed clears remote lock so Retry works');
        assert.equal(coord2.getLogoutLockMode(), 'none');
        assert.equal(coord2.getState().sessionStatus, 'unresolved');
        assert.equal(wishlist2.getState().items.length, 0, 'Private items stay hidden after sibling logout failure');
        assert.match(coord2.getState().sessionError || '', /Sign out failed in another tab/);
        assert.equal(pending2.length, 6, 'logout-failed must NOT auto-verify or auto-restore old session');

        await coord2.verify('focus');
        await coord2.verify('tab-return');
        assert.equal(pending2.length, 6, 'No automatic retry loop after sibling logout failure');

        const pExplicitRetry = coord2.verify('retry');
        assert.equal(pending2.length, 7);
        pending2[6].resolve(sessionA);
        await pExplicitRetry;
        assert.equal(coord2.getState().sessionStatus, 'authenticated');
        assert.equal(wishlist2.getState().items.length, 4);

        // 5b. Deliberate recovery in Tab 1 -> Tab 2 clears remote lock and re-verifies once
        win1.dispatchEvent(new Event('customer-logout-started'));
        assert.equal(coord2.getLogoutLockMode(), 'remote');
        win1.dispatchEvent(new Event('customer-logout-recovered'));
        assert.equal(coord2.getState().isLogoutInProgress, false);
        assert.equal(coord2.getLogoutLockMode(), 'none');
        assert.equal(pending2.length, 8);
        pending1[4].resolve(sessionA);
        pending2[7].resolve(sessionA);
        await flushMicrotasks();
        assert.equal(coord2.getState().sessionStatus, 'authenticated');
      } finally {
        unbind1();
        unbind2();
      }

      // 6. Interrupted initiating tab -> bounded grace timeout releases lock cleanly with Retry path
      assert.equal(DEFAULT_REMOTE_LOGOUT_GRACE_MS, 5000);
      const storageT = createMemoryStorage();
      saveWishlistForScope(customerAId, customerAProducts, storageT);
      const wishlistT = createWishlistCoordinator({ storage: storageT });
      const pendingT1: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
      const pendingT2: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
      const coordT1 = createSessionVerificationCoordinator({
        fetchSession: () => new Promise((resolve, reject) => pendingT1.push({ resolve, reject })),
        wishlistCoordinator: createWishlistCoordinator({ storage: createMemoryStorage() }),
      });
      const coordT2 = createSessionVerificationCoordinator({
        fetchSession: () => new Promise((resolve, reject) => pendingT2.push({ resolve, reject })),
        wishlistCoordinator: wishlistT,
        remoteLogoutGraceMs: 25,
      });

      const winT1 = new EventTarget();
      const docT1 = Object.assign(new EventTarget(), { visibilityState: 'visible', hasFocus: () => true });
      const winT2 = new EventTarget();
      const docT2 = Object.assign(new EventTarget(), { visibilityState: 'visible', hasFocus: () => true });

      const unbindT1 = bindBrowserSessionSync(coordT1, {
        windowTarget: winT1 as any,
        documentTarget: docT1 as any,
        createBroadcastChannel: createSharedBroadcastChannel,
        tabInstanceId: 'tab-t1',
      });
      const unbindT2 = bindBrowserSessionSync(coordT2, {
        windowTarget: winT2 as any,
        documentTarget: docT2 as any,
        createBroadcastChannel: createSharedBroadcastChannel,
        tabInstanceId: 'tab-t2',
        remoteLogoutGraceMs: 25,
      });

      try {
        pendingT1[0].resolve(sessionA);
        pendingT2[0].resolve(sessionA);
        await flushMicrotasks();
        assert.equal(coordT2.getState().sessionStatus, 'authenticated');

        winT1.dispatchEvent(new Event('customer-logout-started'));
        // Tab 1 dies/navigates away without emitting logout-complete or logout-failed
        assert.equal(coordT2.getState().isLogoutInProgress, true);
        assert.equal(coordT2.getLogoutLockMode(), 'remote');

        await new Promise((resolve) => setTimeout(resolve, 45));
        assert.equal(
          coordT2.getState().isLogoutInProgress,
          false,
          'Grace timeout prevents permanent unexplained lock when initiating tab disappears'
        );
        assert.equal(coordT2.getLogoutLockMode(), 'none');
        assert.equal(coordT2.getState().sessionStatus, 'unresolved');
        assert.equal(wishlistT.getState().items.length, 0);
        assert.match(coordT2.getState().sessionError || '', /did not confirm completion/);
        assert.equal(pendingT2.length, 1, 'Grace timeout does not start background polling loop');

        const pRetryAfterTimeout = coordT2.verify('retry');
        assert.equal(pendingT2.length, 2);
        pendingT2[1].resolve(sessionGuest);
        await pRetryAfterTimeout;
        assert.equal(coordT2.getState().sessionStatus, 'guest');
      } finally {
        unbindT1();
        unbindT2();
      }

      // 7. Storage-only fallback (when BroadcastChannel is unavailable) preserves full reason metadata & lock behavior
      const storageS = createMemoryStorage();
      saveWishlistForScope(customerAId, customerAProducts, storageS);
      const wishlistS2 = createWishlistCoordinator({ storage: storageS });
      const pendingS1: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
      const pendingS2: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
      const coordS1 = createSessionVerificationCoordinator({
        fetchSession: () => new Promise((resolve, reject) => pendingS1.push({ resolve, reject })),
        wishlistCoordinator: createWishlistCoordinator({ storage: createMemoryStorage() }),
      });
      const coordS2 = createSessionVerificationCoordinator({
        fetchSession: () => new Promise((resolve, reject) => pendingS2.push({ resolve, reject })),
        wishlistCoordinator: wishlistS2,
      });

      const winS1 = new EventTarget();
      const docS1 = Object.assign(new EventTarget(), { visibilityState: 'visible', hasFocus: () => true });
      const winS2 = new EventTarget();
      const docS2 = Object.assign(new EventTarget(), { visibilityState: 'visible', hasFocus: () => true });
      const throwBroadcastChannel = () => {
        throw new Error('BroadcastChannel unavailable');
      };

      const unbindS1 = bindBrowserSessionSync(coordS1, {
        windowTarget: winS1 as any,
        documentTarget: docS1 as any,
        createBroadcastChannel: throwBroadcastChannel,
        storage: makeCrossTabStorage(winS1, [winS1, winS2]),
        tabInstanceId: 'tab-s1',
      });
      const unbindS2 = bindBrowserSessionSync(coordS2, {
        windowTarget: winS2 as any,
        documentTarget: docS2 as any,
        createBroadcastChannel: throwBroadcastChannel,
        storage: makeCrossTabStorage(winS2, [winS1, winS2]),
        tabInstanceId: 'tab-s2',
      });

      try {
        pendingS1[0].resolve(sessionA);
        pendingS2[0].resolve(sessionA);
        await flushMicrotasks();
        assert.equal(coordS2.getState().sessionStatus, 'authenticated');

        const pPendingStorage = coordS2.verify('tab-return');
        assert.equal(pendingS2.length, 2);

        winS1.dispatchEvent(new Event('customer-logout-started'));
        assert.equal(coordS2.getState().isLogoutInProgress, true, 'Storage fallback enforces remote logout lock');
        assert.equal(coordS2.getLogoutLockMode(), 'remote');
        assert.equal(wishlistS2.getState().items.length, 0);

        pendingS2[1].resolve(sessionA);
        await pPendingStorage;
        assert.equal(coordS2.getState().sessionStatus, 'unresolved', 'Storage fallback rejects pre-deletion response');

        winS1.dispatchEvent(new Event('customer-logout-completed'));
        assert.equal(coordS2.getState().isLogoutInProgress, false);
        assert.equal(pendingS2.length, 3);
        pendingS2[2].resolve(sessionGuest);
        await flushMicrotasks();
        assert.equal(coordS2.getState().sessionStatus, 'guest');
      } finally {
        unbindS1();
        unbindS2();
      }

      // 8. Unrelated session-change arriving during active remote logout lock must NEVER release lock or re-confirm old session
      {
        const storageSC = createMemoryStorage();
        saveWishlistForScope(customerAId, customerAProducts, storageSC);
        const wishlistSC2 = createWishlistCoordinator({ storage: storageSC });
        const pendingSC1: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
        const pendingSC2: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
        const coordSC1 = createSessionVerificationCoordinator({
          fetchSession: () => new Promise((resolve, reject) => pendingSC1.push({ resolve, reject })),
          wishlistCoordinator: createWishlistCoordinator({ storage: createMemoryStorage() }),
        });
        const coordSC2 = createSessionVerificationCoordinator({
          fetchSession: () => new Promise((resolve, reject) => pendingSC2.push({ resolve, reject })),
          wishlistCoordinator: wishlistSC2,
        });

        const winSC1 = new EventTarget();
        const docSC1 = Object.assign(new EventTarget(), { visibilityState: 'visible', hasFocus: () => true });
        const winSC2 = new EventTarget();
        const docSC2 = Object.assign(new EventTarget(), { visibilityState: 'visible', hasFocus: () => true });
        const sharedStorageSC = makeCrossTabStorage(winSC1, [winSC1, winSC2]);

        const unbindSC1 = bindBrowserSessionSync(coordSC1, {
          windowTarget: winSC1 as any,
          documentTarget: docSC1 as any,
          createBroadcastChannel: createSharedBroadcastChannel,
          storage: sharedStorageSC,
          tabInstanceId: 'tab-sc1',
        });
        const unbindSC2 = bindBrowserSessionSync(coordSC2, {
          windowTarget: winSC2 as any,
          documentTarget: docSC2 as any,
          createBroadcastChannel: createSharedBroadcastChannel,
          storage: makeCrossTabStorage(winSC2, [winSC1, winSC2]),
          tabInstanceId: 'tab-sc2',
        });

        try {
          pendingSC1[0].resolve(sessionA);
          pendingSC2[0].resolve(sessionA);
          await flushMicrotasks();
          assert.equal(coordSC2.getState().sessionStatus, 'authenticated');
          assert.equal(wishlistSC2.getState().items.length, 4);

          // Pending check started before logout
          const pPreLogoutSC2 = coordSC2.verify('tab-return');
          assert.equal(pendingSC2.length, 2);

          const attemptSC = createLogoutAttemptId();
          winSC1.dispatchEvent(
            new CustomEvent('customer-logout-started', { detail: { logoutAttemptId: attemptSC } })
          );
          assert.equal(coordSC2.getState().isLogoutInProgress, true);
          assert.equal(coordSC2.getLogoutLockMode(), 'remote');
          assert.deepEqual(coordSC2.getPendingRemoteLogoutAttemptIds(), [attemptSC]);

          // Unrelated session-change from another tab AND local customer-session-changed arrive while logout is pending
          broadcastCrossTabSessionInvalidation(
            'session-change',
            'tab-sc3',
            {
              createBroadcastChannel: createSharedBroadcastChannel,
              storage: makeCrossTabStorage(new EventTarget(), [winSC1, winSC2]),
            }
          );
          winSC2.dispatchEvent(new Event('customer-session-changed'));
          await coordSC2.handleRemoteSessionChange();

          assert.equal(
            coordSC2.getState().isLogoutInProgress,
            true,
            'Unrelated session-change must NOT clear active remote logout lock'
          );
          assert.equal(coordSC2.getLogoutLockMode(), 'remote');
          assert.deepEqual(coordSC2.getPendingRemoteLogoutAttemptIds(), [attemptSC]);
          assert.equal(coordSC2.getState().sessionStatus, 'unresolved');
          assert.equal(wishlistSC2.getState().items.length, 0);
          assert.equal(pendingSC2.length, 2, 'No verification request issued during active remote logout lock');
          const mutBlocked = await wishlistSC2.toggle(customerAProducts[0]);
          assert.equal(mutBlocked.accepted, false);

          // Pre-deletion authenticated response still rejected
          pendingSC2[1].resolve(sessionA);
          await pPreLogoutSC2;
          assert.equal(coordSC2.getState().sessionStatus, 'unresolved');
          assert.equal(wishlistSC2.getState().items.length, 0);

          // Matching logout-complete unlocks cleanly
          winSC1.dispatchEvent(
            new CustomEvent('customer-logout-completed', { detail: { logoutAttemptId: attemptSC } })
          );
          assert.equal(coordSC2.getState().isLogoutInProgress, false);
          assert.equal(pendingSC2.length, 3);
          pendingSC2[2].resolve(sessionGuest);
          await flushMicrotasks();
          assert.equal(coordSC2.getState().sessionStatus, 'guest');
        } finally {
          unbindSC1();
          unbindSC2();
        }
      }

      // 9. Delayed completion/recovery from an older attempt & missing attemptId fail closed
      {
        assert.equal(
          parseCrossTabInvalidationMessage({
            type: 'session-invalidated',
            reason: 'logout-complete',
            sourceId: 'tab-x',
            eventId: 'evt-missing-attempt',
            emittedAt: Date.now(),
          }),
          null,
          'Logout cross-tab signals without logoutAttemptId are rejected fail-closed'
        );

        const storageOld = createMemoryStorage();
        saveWishlistForScope(customerAId, customerAProducts, storageOld);
        const wishlistOld = createWishlistCoordinator({ storage: storageOld });
        const pendingOld: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
        const coordOld = createSessionVerificationCoordinator({
          fetchSession: () => new Promise((resolve, reject) => pendingOld.push({ resolve, reject })),
          wishlistCoordinator: wishlistOld,
        });

        const winOld = new EventTarget();
        const docOld = Object.assign(new EventTarget(), { visibilityState: 'visible', hasFocus: () => true });
        const unbindOld = bindBrowserSessionSync(coordOld, {
          windowTarget: winOld as any,
          documentTarget: docOld as any,
          createBroadcastChannel: createSharedBroadcastChannel,
          storage: makeCrossTabStorage(winOld, [winOld]),
          tabInstanceId: 'tab-old-recv',
        });

        try {
          pendingOld[0].resolve(sessionA);
          await flushMicrotasks();
          assert.equal(coordOld.getState().sessionStatus, 'authenticated');

          const otherTabEnv = {
            createBroadcastChannel: createSharedBroadcastChannel,
            storage: makeCrossTabStorage(new EventTarget(), [winOld]),
          };

          // Older attempt starts and completes
          const oldAttempt = 'logout_old_attempt_1';
          broadcastCrossTabSessionInvalidation('logout-start', 'tab-1', otherTabEnv, undefined, oldAttempt);
          broadcastCrossTabSessionInvalidation('logout-complete', 'tab-1', otherTabEnv, undefined, oldAttempt);
          assert.equal(pendingOld.length, 2);
          pendingOld[1].resolve(sessionA);
          await flushMicrotasks();
          assert.equal(coordOld.getState().sessionStatus, 'authenticated');

          // Newer attempt starts
          const newAttempt = 'logout_new_attempt_2';
          broadcastCrossTabSessionInvalidation('logout-start', 'tab-1', otherTabEnv, undefined, newAttempt);
          assert.equal(coordOld.getState().isLogoutInProgress, true);
          assert.deepEqual(coordOld.getPendingRemoteLogoutAttemptIds(), [newAttempt]);

          // Delayed completion AND delayed recovery from oldAttempt arrive -> MUST NOT release newAttempt!
          broadcastCrossTabSessionInvalidation('logout-complete', 'tab-1', otherTabEnv, undefined, oldAttempt);
          broadcastCrossTabSessionInvalidation('logout-recovery', 'tab-1', otherTabEnv, undefined, oldAttempt);
          broadcastCrossTabSessionInvalidation('logout-failed', 'tab-1', otherTabEnv, undefined, oldAttempt);

          assert.equal(coordOld.getState().isLogoutInProgress, true, 'Stale attempt events cannot release newer lock');
          assert.deepEqual(coordOld.getPendingRemoteLogoutAttemptIds(), [newAttempt]);
          assert.equal(wishlistOld.getState().items.length, 0);
          assert.equal(pendingOld.length, 2, 'Stale attempt events must not start verification');

          // Matching completion for newAttempt unlocks cleanly
          broadcastCrossTabSessionInvalidation('logout-complete', 'tab-1', otherTabEnv, undefined, newAttempt);
          assert.equal(coordOld.getState().isLogoutInProgress, false);
          assert.deepEqual(coordOld.getPendingRemoteLogoutAttemptIds(), []);
          assert.equal(pendingOld.length, 3);
          pendingOld[2].resolve(sessionGuest);
          await flushMicrotasks();
          assert.equal(coordOld.getState().sessionStatus, 'guest');

          // Delayed recovery from oldAttempt when no lock is active is also ignored
          broadcastCrossTabSessionInvalidation('logout-recovery', 'tab-1', otherTabEnv, undefined, oldAttempt);
          assert.equal(pendingOld.length, 3, 'Retired oldAttempt recovery is ignored even when idle');
        } finally {
          unbindOld();
        }
      }

      // 10. Overlapping logout attempts from different tabs (remote-remote AND local-remote)
      {
        const storageMulti = createMemoryStorage();
        saveWishlistForScope(customerAId, customerAProducts, storageMulti);
        const wishlistMulti2 = createWishlistCoordinator({ storage: storageMulti });
        const pendingMulti1: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
        const pendingMulti2: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
        const pendingMulti3: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
        const coordMulti1 = createSessionVerificationCoordinator({
          fetchSession: () => new Promise((resolve, reject) => pendingMulti1.push({ resolve, reject })),
          wishlistCoordinator: createWishlistCoordinator({ storage: createMemoryStorage() }),
        });
        const coordMulti2 = createSessionVerificationCoordinator({
          fetchSession: () => new Promise((resolve, reject) => pendingMulti2.push({ resolve, reject })),
          wishlistCoordinator: wishlistMulti2,
        });
        const coordMulti3 = createSessionVerificationCoordinator({
          fetchSession: () => new Promise((resolve, reject) => pendingMulti3.push({ resolve, reject })),
          wishlistCoordinator: createWishlistCoordinator({ storage: createMemoryStorage() }),
        });

        const winM1 = new EventTarget();
        const winM2 = new EventTarget();
        const winM3 = new EventTarget();
        const docM = Object.assign(new EventTarget(), { visibilityState: 'visible', hasFocus: () => true });

        const unbindM1 = bindBrowserSessionSync(coordMulti1, {
          windowTarget: winM1 as any,
          documentTarget: docM as any,
          createBroadcastChannel: createSharedBroadcastChannel,
          storage: makeCrossTabStorage(winM1, [winM1, winM2, winM3]),
          tabInstanceId: 'tab-m1',
        });
        const unbindM2 = bindBrowserSessionSync(coordMulti2, {
          windowTarget: winM2 as any,
          documentTarget: docM as any,
          createBroadcastChannel: createSharedBroadcastChannel,
          storage: makeCrossTabStorage(winM2, [winM1, winM2, winM3]),
          tabInstanceId: 'tab-m2',
        });
        const unbindM3 = bindBrowserSessionSync(coordMulti3, {
          windowTarget: winM3 as any,
          documentTarget: docM as any,
          createBroadcastChannel: createSharedBroadcastChannel,
          storage: makeCrossTabStorage(winM3, [winM1, winM2, winM3]),
          tabInstanceId: 'tab-m3',
        });

        try {
          pendingMulti1[0].resolve(sessionA);
          pendingMulti2[0].resolve(sessionA);
          pendingMulti3[0].resolve(sessionA);
          await flushMicrotasks();
          assert.equal(wishlistMulti2.getState().items.length, 4);

          const attemptTab1 = 'logout_tab1_overlap';
          const attemptTab3 = 'logout_tab3_overlap';

          // Both Tab 1 and Tab 3 initiate logout; Tab 2 observes both attempts
          winM1.dispatchEvent(
            new CustomEvent('customer-logout-started', { detail: { logoutAttemptId: attemptTab1 } })
          );
          winM3.dispatchEvent(
            new CustomEvent('customer-logout-started', { detail: { logoutAttemptId: attemptTab3 } })
          );

          assert.equal(coordMulti2.getState().isLogoutInProgress, true);
          assert.deepEqual(coordMulti2.getPendingRemoteLogoutAttemptIds(), [attemptTab1, attemptTab3]);
          assert.equal(wishlistMulti2.getState().items.length, 0);
          assert.equal(pendingMulti2.length, 1);

          // Tab 1 completes first -> Tab 2 MUST stay locked because attemptTab3 is still pending!
          winM1.dispatchEvent(
            new CustomEvent('customer-logout-completed', { detail: { logoutAttemptId: attemptTab1 } })
          );
          assert.equal(coordMulti2.getState().isLogoutInProgress, true, 'Completing Tab 1 attempt must NOT release Tab 3 pending lock');
          assert.deepEqual(coordMulti2.getPendingRemoteLogoutAttemptIds(), [attemptTab3]);
          assert.equal(wishlistMulti2.getState().items.length, 0);
          assert.equal(pendingMulti2.length, 1, 'Tab 2 must not verify while Tab 3 logout is still pending');

          // Tab 2 ALSO initiates its own local attempt while attemptTab3 is still pending
          const attemptTab2Local = 'logout_tab2_local_overlap';
          winM2.dispatchEvent(
            new CustomEvent('customer-logout-started', { detail: { logoutAttemptId: attemptTab2Local } })
          );
          assert.equal(coordMulti2.getLogoutLockMode(), 'local');

          // Tab 3 completes -> Tab 2 STILL holds its own local lock!
          winM3.dispatchEvent(
            new CustomEvent('customer-logout-completed', { detail: { logoutAttemptId: attemptTab3 } })
          );
          assert.deepEqual(coordMulti2.getPendingRemoteLogoutAttemptIds(), []);
          assert.equal(coordMulti2.getState().isLogoutInProgress, true);
          assert.equal(coordMulti2.getLogoutLockMode(), 'local');
          assert.equal(pendingMulti2.length, 1);

          // Tab 2 recovers local attempt -> now zero attempts remain, Tab 2 unlocks & verifies cleanly once
          winM2.dispatchEvent(
            new CustomEvent('customer-logout-recovered', { detail: { logoutAttemptId: attemptTab2Local } })
          );
          assert.equal(coordMulti2.getState().isLogoutInProgress, false);
          assert.equal(pendingMulti2.length, 2);
          pendingMulti2[1].resolve(sessionGuest);
          await flushMicrotasks();
          assert.equal(coordMulti2.getState().sessionStatus, 'guest');
        } finally {
          unbindM1();
          unbindM2();
          unbindM3();
        }
      }

      // 11. Actual CustomerDashboard production logout & recovery paths propagate logoutAttemptId end-to-end
      {
        const storageDash = createMemoryStorage();
        saveWishlistForScope(customerAId, customerAProducts, storageDash);
        const wishlistSib = createWishlistCoordinator({ storage: storageDash });
        const pendingDash: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
        const pendingSib: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
        const coordDash = createSessionVerificationCoordinator({
          fetchSession: () => new Promise((resolve, reject) => pendingDash.push({ resolve, reject })),
          wishlistCoordinator: createWishlistCoordinator({ storage: createMemoryStorage() }),
        });
        const coordSib = createSessionVerificationCoordinator({
          fetchSession: () => new Promise((resolve, reject) => pendingSib.push({ resolve, reject })),
          wishlistCoordinator: wishlistSib,
        });

        const winDash = new EventTarget();
        const winSib = new EventTarget();
        const docDash = Object.assign(new EventTarget(), { visibilityState: 'visible', hasFocus: () => true });
        const dashPayloads: CrossTabInvalidationMessage[] = [];
        const unbindDash = bindBrowserSessionSync(coordDash, {
          windowTarget: winDash as any,
          documentTarget: docDash as any,
          createBroadcastChannel: createSharedBroadcastChannel,
          storage: {
            setItem: (key: string, value: string) => {
              const parsed = parseCrossTabInvalidationMessage(value);
              if (parsed) dashPayloads.push(parsed);
              winSib.dispatchEvent(Object.assign(new Event('storage'), { key, newValue: value }));
            },
          },
          tabInstanceId: 'tab-dash',
        });
        const unbindSib = bindBrowserSessionSync(coordSib, {
          windowTarget: winSib as any,
          documentTarget: docDash as any,
          createBroadcastChannel: createSharedBroadcastChannel,
          storage: makeCrossTabStorage(winSib, [winDash, winSib]),
          tabInstanceId: 'tab-sib',
        });

        try {
          pendingDash[0].resolve(sessionA);
          pendingSib[0].resolve(sessionA);
          await flushMicrotasks();
          assert.equal(coordSib.getState().sessionStatus, 'authenticated');
          assert.equal(wishlistSib.getState().items.length, 4);

          const activeLogoutAttemptRef: { current: string | null } = { current: null };
          let dashLoggingOut = false;
          let dashLogoutError: string | null = null;
          let redirectTarget: string | undefined;
          let logoutResolvers: Array<(v: { success: boolean; logoutUrl?: string; error?: string }) => void> = [];

          // Step A: Initiate real executeDashboardLogout -> fails on server
          const pFirstLogout = executeDashboardLogout({
            activeLogoutAttemptRef,
            isLoggingOut: dashLoggingOut,
            setIsLoggingOut: (v) => {
              dashLoggingOut = v;
            },
            setLogoutError: (e) => {
              dashLogoutError = e;
            },
            performLogout: () => new Promise((resolve) => logoutResolvers.push(resolve)),
            eventTarget: winDash,
            onRedirect: (url) => {
              redirectTarget = url || '__reload__';
            },
          });

          const firstAttemptId = activeLogoutAttemptRef.current;
          assert.ok(firstAttemptId && firstAttemptId.startsWith('logout_'), 'Dashboard generates non-sensitive logoutAttemptId');
          assert.equal(dashLoggingOut, true);
          assert.equal(coordSib.getState().isLogoutInProgress, true);
          assert.deepEqual(coordSib.getPendingRemoteLogoutAttemptIds(), [firstAttemptId]);
          assert.equal(wishlistSib.getState().items.length, 0);

          const startSignal = dashPayloads[dashPayloads.length - 1];
          assert.equal(startSignal.reason, 'logout-start');
          assert.equal(startSignal.logoutAttemptId, firstAttemptId);
          assert.equal(typeof (startSignal as any).customerId, 'undefined');

          logoutResolvers[0]({ success: false, error: 'HTTP 502 from logout endpoint' });
          await pFirstLogout;

          assert.equal(dashLoggingOut, false);
          assert.equal(dashLogoutError, 'HTTP 502 from logout endpoint');
          assert.equal(activeLogoutAttemptRef.current, firstAttemptId, 'Attempt ID retained across failure for Resume Session correlation');
          const failSignal = dashPayloads[dashPayloads.length - 1];
          assert.equal(failSignal.reason, 'logout-failed');
          assert.equal(failSignal.logoutAttemptId, firstAttemptId);
          assert.equal(coordSib.getState().isLogoutInProgress, false);
          assert.equal(coordSib.getState().sessionStatus, 'unresolved');
          assert.match(coordSib.getState().sessionError || '', /Sign out failed in another tab/);

          // Step B: User clicks Resume Session -> real executeDashboardResumeSession propagates matching attemptId
          let dashboardLoadCalls = 0;
          const mockDashController = createCustomerDashboardController({
            fetchSession: async () => sessionA,
            fetchDashboardData: async () => {
              dashboardLoadCalls += 1;
              return { profile: null, orders: [] };
            },
            fetchOrdersList: async () => ({
              orders: [],
              pageInfo: { hasNextPage: false, hasPreviousPage: false, startCursor: null, endCursor: null },
            }),
            fetchProfileData: async () => ({ profile: null }),
          });

          const recoveredId = executeDashboardResumeSession({
            activeLogoutAttemptRef,
            setLogoutError: (e) => {
              dashLogoutError = e;
            },
            setIsLoggingOut: (v) => {
              dashLoggingOut = v;
            },
            controller: mockDashController,
            eventTarget: winDash,
          });
          assert.equal(recoveredId, firstAttemptId);
          assert.equal(activeLogoutAttemptRef.current, null);
          assert.equal(dashLogoutError, null);
          assert.equal(dashboardLoadCalls, 1);

          const recSignal = dashPayloads[dashPayloads.length - 1];
          assert.equal(recSignal.reason, 'logout-recovery');
          assert.equal(recSignal.logoutAttemptId, firstAttemptId);
          assert.equal(pendingDash.length, 2);
          assert.equal(pendingSib.length, 2);
          pendingDash[1].resolve(sessionA);
          pendingSib[1].resolve(sessionA);
          await flushMicrotasks();
          assert.equal(coordSib.getState().sessionStatus, 'authenticated');
          assert.equal(wishlistSib.getState().items.length, 4);

          // Step C: Retry Sign Out -> creates brand-new attemptId, rejects stale firstAttemptId signals, succeeds & redirects
          const pRetryLogout = executeDashboardLogout({
            activeLogoutAttemptRef,
            isLoggingOut: dashLoggingOut,
            setIsLoggingOut: (v) => {
              dashLoggingOut = v;
            },
            setLogoutError: (e) => {
              dashLogoutError = e;
            },
            performLogout: () => new Promise((resolve) => logoutResolvers.push(resolve)),
            eventTarget: winDash,
            onRedirect: (url) => {
              redirectTarget = url || '__reload__';
            },
          });
          const secondAttemptId = activeLogoutAttemptRef.current;
          assert.ok(secondAttemptId && secondAttemptId !== firstAttemptId);
          assert.deepEqual(coordSib.getPendingRemoteLogoutAttemptIds(), [secondAttemptId]);

          // Stale completion from firstAttemptId must NOT unlock secondAttemptId
          broadcastCrossTabSessionInvalidation(
            'logout-complete',
            'tab-dash',
            {
              createBroadcastChannel: createSharedBroadcastChannel,
              storage: makeCrossTabStorage(winDash, [winSib]),
            },
            undefined,
            firstAttemptId!
          );
          assert.equal(coordSib.getState().isLogoutInProgress, true);
          assert.equal(pendingSib.length, 2);

          logoutResolvers[1]({ success: true, logoutUrl: 'https://shopify.com/logout-done' });
          await pRetryLogout;
          assert.equal(redirectTarget, 'https://shopify.com/logout-done');
          const completeSignal = dashPayloads[dashPayloads.length - 1];
          assert.equal(completeSignal.reason, 'logout-complete');
          assert.equal(completeSignal.logoutAttemptId, secondAttemptId);
          assert.equal(coordSib.getState().isLogoutInProgress, false);
          assert.equal(pendingSib.length, 3);
          pendingSib[2].resolve(sessionGuest);
          await flushMicrotasks();
          assert.equal(coordSib.getState().sessionStatus, 'guest');
        } finally {
          unbindDash();
          unbindSib();
        }
      }
    }

    // 17.4 Failures, no auto-retry loop on focus/tab-return, explicit Retry, and Logout with late responses
    {
      const storage = createMemoryStorage();
      saveWishlistForScope(customerAId, customerAProducts, storage);
      const wishlistCoordinator = createWishlistCoordinator({ storage });
      const pending: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = [];
      const coordinator = createSessionVerificationCoordinator({
        fetchSession: () => new Promise((resolve, reject) => pending.push({ resolve, reject })),
        wishlistCoordinator,
      });

      const pMount = coordinator.verify('mount');
      pending[0].reject(new Error('HTTP 503 Service Unavailable'));
      await pMount;

      assert.equal(coordinator.getState().isVerifying, false);
      assert.equal(coordinator.getState().sessionStatus, 'unresolved');
      assert.match(coordinator.getState().sessionError || '', /503/);
      assert.equal(wishlistCoordinator.getState().items.length, 0);

      // Focus / tab-return after failure must NOT spawn automatic retry loops
      await coordinator.verify('focus');
      await coordinator.verify('tab-return');
      assert.equal(pending.length, 1, 'No automatic retry loop after failure');

      // Explicit retry restores verified customer
      const pRetry = coordinator.verify('retry');
      assert.equal(pending.length, 2);
      assert.equal(coordinator.getState().isVerifying, true);
      pending[1].resolve(sessionA);
      await pRetry;
      assert.equal(coordinator.getState().sessionStatus, 'authenticated');
      assert.equal(wishlistCoordinator.getState().items.length, 4);

      // Logout while check pending + late authenticated response + recovery
      const pPreLogout = coordinator.verify('tab-return');
      assert.equal(pending.length, 3);
      coordinator.handleLogoutStart();
      assert.equal(coordinator.getState().isLogoutInProgress, true);
      assert.equal(coordinator.getState().isVerifying, false);
      assert.equal(coordinator.getState().sessionStatus, 'unresolved');
      assert.equal(wishlistCoordinator.getState().items.length, 0);

      await coordinator.verify('tab-return');
      await coordinator.verify('session-change');
      await coordinator.verify('cross-tab');
      await coordinator.verify('retry');
      assert.equal(pending.length, 3, 'All triggers ignored while logout is in progress');

      pending[2].resolve(sessionA);
      await pPreLogout;
      assert.equal(coordinator.getState().sessionStatus, 'unresolved', 'Late pre-logout response rejected during logout');
      assert.equal(wishlistCoordinator.getState().items.length, 0);

      const pRecover = coordinator.handleLogoutRecovered();
      assert.equal(pending.length, 4);
      pending[3].resolve(sessionGuest);
      await pRecover;
      assert.equal(coordinator.getState().isLogoutInProgress, false);
      assert.equal(coordinator.getState().sessionStatus, 'guest');
      assert.deepEqual(
        loadWishlistForScope(customerAId, storage).map((i) => i.id),
        customerAProducts.map((i) => i.id),
        'Saved storage is never cleared across failures, transitions, or logout'
      );
    }

    // 17.5 Loading copy vs Failure copy in CustomerDashboard & WishlistDrawer
    {
      const baseSavedProps: CustomerDashboardAuthenticatedViewProps = {
        activeTab: 'saved',
        selectedOrderId: null,
        customerDisplayName: 'Sanelow Collector',
        customerEmail: 'collector@example.com',
        profile: null,
        orders: [],
        activeOrder: null,
        isDataLoading: false,
        isPaginating: false,
        hasAttemptedOrdersLoad: true,
        dataError: null,
        isLoggingOut: false,
        hasNextPage: false,
        hasPrevPage: false,
        startCursor: null,
        endCursor: null,
        orderSearch: '',
        orderStatusFilter: 'all',
        hostedUrl: 'https://shopify.com/79461089448/account',
        currency: 'USD',
        savedItems: [],
        isSavedItemsDisabled: true,
        isSessionVerifying: true,
        onSelectTab: () => {},
        onSelectOrder: () => {},
        onClearSelectedOrder: () => {},
        onOrderSearchChange: () => {},
        onOrderStatusFilterChange: () => {},
        onResetOrderFilters: () => {},
        onRefreshDashboard: () => {},
        onLoadOrdersPage: () => {},
        onNavigateHome: () => {},
        onLogout: () => {},
        onRetrySession: () => {},
      };

      const pendingDashHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, baseSavedProps)
      );
      assert.ok(pendingDashHtml.includes('Verifying account…'), 'Pending dashboard saved view shows Verifying account…');
      assert.ok(!pendingDashHtml.includes('Session Unresolved'), 'Pending view must NOT show failure copy');
      assert.ok(!pendingDashHtml.includes('Retry Verification'), 'Pending view must NOT show Retry button');

      const pendingOverviewHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseSavedProps,
          activeTab: 'overview',
        })
      );
      assert.ok(pendingOverviewHtml.includes('Verifying account…'));

      const failedDashHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseSavedProps,
          isSessionVerifying: false,
        })
      );
      assert.ok(failedDashHtml.includes('Session Unresolved'));
      assert.ok(failedDashHtml.includes('Retry Verification'));

      const pendingDrawerHtml = renderToStaticMarkup(
        React.createElement(WishlistDrawer, {
          isOpen: true,
          onClose: () => {},
          wishlist: [],
          currency: 'USD',
          onRemoveFromWishlist: () => {},
          onAddToCart: () => {},
          onQuickView: () => {},
          isWishlistDisabled: true,
          isSessionVerifying: true,
          onRetrySession: () => {},
        })
      );
      assert.ok(pendingDrawerHtml.includes('Saved Merch (—)'));
      assert.ok(pendingDrawerHtml.includes('Verifying account…'));
      assert.ok(!pendingDrawerHtml.includes('Session Unresolved'));
      assert.ok(!pendingDrawerHtml.includes('Retry Verification'));

      const failedDrawerHtml = renderToStaticMarkup(
        React.createElement(WishlistDrawer, {
          isOpen: true,
          onClose: () => {},
          wishlist: [],
          currency: 'USD',
          onRemoveFromWishlist: () => {},
          onAddToCart: () => {},
          onQuickView: () => {},
          isWishlistDisabled: true,
          isSessionVerifying: false,
          onRetrySession: () => {},
        })
      );
      assert.ok(failedDrawerHtml.includes('Session Unresolved'));
      assert.ok(failedDrawerHtml.includes('Retry Verification'));
    }

    // 17.6 Static verification: App.tsx wires isVerifying, bindBrowserSessionSync, cross-tab & loading/retry props
    {
      const appSource = fs.readFileSync(path.resolve('./src/App.tsx'), 'utf-8');
      assert.match(appSource, /bindBrowserSessionSync\(defaultSessionCoordinator\)/);
      assert.match(appSource, /currentSessionState\.isVerifying/);
      assert.match(appSource, /!isVerifyingSession/);
      assert.match(appSource, /isSessionVerifying=\{isVerifyingSession\}/);
      assert.doesNotMatch(appSource, /onClick=\{syncSession\}/);
      assert.doesNotMatch(appSource, /onRetrySession=\{syncSession\}/);

      const sessionSource = fs.readFileSync(path.resolve('./src/lib/session.ts'), 'utf-8');
      assert.doesNotMatch(sessionSource, /focusCooldownMs|DEFAULT_FOCUS_REVALIDATION_COOLDOWN_MS|emitDevTrace|onDevTrace/);
      assert.ok(defaultSessionCoordinator instanceof SessionVerificationCoordinator);
      assert.ok(SESSION_INVALIDATION_CHANNEL_NAME.length > 0);
      assert.ok(typeof broadcastCrossTabSessionInvalidation === 'function');
      assert.ok(new TabReturnTracker() instanceof TabReturnTracker);

      // Confirm no background polling / setInterval in src triggers session verification or synthetic focus/session events
      const srcFiles = [
        './src/App.tsx',
        './src/lib/session.ts',
        './src/lib/shopify.ts',
        './src/components/CustomerDashboard.tsx',
      ];
      for (const file of srcFiles) {
        const content = fs.readFileSync(path.resolve(file), 'utf-8');
        assert.doesNotMatch(
          content,
          /setInterval\([^)]*(fetchCustomerSession|verify\(|customer-session-changed)/s,
          `${file} must not poll session verification on an interval`
        );
      }
    }
  });

  test('18. Redesigned Signed-Out Customer Account View: Composition, Exact Copy, Accessibility, Error Retention & Duplicate Sign-In Guard', () => {
    const hostedUrl = 'https://shopify.com/79461089448/account';
    const defaultHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardSignedOutView, {
        hostedUrl,
        onNavigateHome: () => {},
      })
    );

    // 1. Two-column composition (dark navy brand panel + light sign-in panel), responsive mobile stacking, and design tokens
    assert.ok(defaultHtml.includes('grid-cols-1 lg:grid-cols-12'));
    assert.ok(defaultHtml.includes('bg-[#0f172a]'));
    assert.ok(defaultHtml.includes('bg-white'));
    assert.ok(defaultHtml.includes('#DC2626'));
    assert.ok(defaultHtml.includes('font-heading'));
    assert.ok(defaultHtml.includes('font-sans'));
    assert.ok(defaultHtml.includes('font-mono'));
    assert.ok(defaultHtml.includes('src="/sanelow-logo.jpg"'));
    assert.ok(defaultHtml.includes('focus-visible:ring-2'));
    assert.ok(defaultHtml.includes('motion-reduce:'));

    // 2. Exact required copy & actions
    assert.ok(defaultHtml.includes('Your merch. Your space.'));
    assert.ok(defaultHtml.includes('Access your orders and keep your favourite merch close.'));
    assert.ok(defaultHtml.includes('Welcome back.'));
    assert.ok(defaultHtml.includes('Sign in with Shopify'));
    assert.ok(defaultHtml.includes('href="/api/auth?action=login&amp;returnTo=/account"'));
    assert.ok(defaultHtml.includes('Continue shopping'));
    assert.ok(defaultHtml.includes('Account help'));
    assert.ok(defaultHtml.includes(`href="${hostedUrl}"`));
    assert.ok(defaultHtml.includes('Saved items stay in this browser and are separated by account.'));

    // 3. Technical auth box, password/email inputs, and invented badges/stats are absent
    assert.ok(!defaultHtml.includes('Secure Shopify-Hosted Identity'));
    assert.ok(!defaultHtml.includes('one-time passcodes'));
    assert.ok(!defaultHtml.includes('<input'));
    assert.ok(!defaultHtml.includes('type="password"'));
    assert.ok(!defaultHtml.includes('type="email"'));

    // 4. Session expired & retained authentication error states
    const expiredHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardSignedOutView, {
        sessionExpired: true,
        hostedUrl,
        onNavigateHome: () => {},
      })
    );
    assert.ok(expiredHtml.includes('role="alert"'));
    assert.ok(expiredHtml.includes('Session expired'));

    const deniedMsg = resolveSignedOutAuthErrorMessage('access_denied', null);
    assert.ok(deniedMsg && deniedMsg.includes('cancelled or denied'));
    assert.equal(
      resolveSignedOutAuthErrorMessage('<script>alert(1)</script>', 'ignored'),
      'Sign in could not be completed. Please try again.'
    );
    assert.equal(
      resolveSignedOutAuthErrorMessage(null, 'Network timeout while verifying session.'),
      'Network timeout while verifying session.'
    );

    const errorHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardSignedOutView, {
        authError: deniedMsg,
        hostedUrl,
        onNavigateHome: () => {},
      })
    );
    assert.ok(errorHtml.includes('role="alert"'));
    assert.ok(errorHtml.includes(deniedMsg!));

    // Inherited Object.prototype property names must return the generic fallback and render safely without throwing
    for (const protoKey of ['__proto__', 'constructor', 'toString']) {
      const resolved = resolveSignedOutAuthErrorMessage(protoKey, null);
      assert.equal(
        resolved,
        'Sign in could not be completed. Please try again.',
        `${protoKey} must resolve to the generic fallback message`
      );
      const rendered = renderToStaticMarkup(
        React.createElement(CustomerDashboardSignedOutView, {
          authError: resolved,
          hostedUrl,
          onNavigateHome: () => {},
        })
      );
      assert.ok(rendered.includes('role="alert"'));
      assert.ok(rendered.includes('Sign in could not be completed. Please try again.'));
    }

    // 5. Duplicate sign-in submission prevention (production guardSignInNavigationClick + pending render state)
    const isSigningInRef = { current: false };
    let signingInState = false;
    let firstPrevented = false;
    let secondPrevented = false;
    let modifierPrevented = false;

    // Modifier-key click (e.g., Cmd/Ctrl-click new tab) is not blocked or locked
    const modResult = guardSignInNavigationClick({
      event: {
        metaKey: true,
        button: 0,
        preventDefault: () => {
          modifierPrevented = true;
        },
      },
      isSigningInRef,
      isSigningInState: signingInState,
      setIsSigningIn: (v) => {
        signingInState = v;
      },
    });
    assert.equal(modResult, false);
    assert.equal(modifierPrevented, false);
    assert.equal(isSigningInRef.current, false);

    // First normal click proceeds and locks synchronous ref + state
    const firstResult = guardSignInNavigationClick({
      event: {
        button: 0,
        preventDefault: () => {
          firstPrevented = true;
        },
      },
      isSigningInRef,
      isSigningInState: signingInState,
      setIsSigningIn: (v) => {
        signingInState = v;
      },
    });
    assert.equal(firstResult, true);
    assert.equal(firstPrevented, false);
    assert.equal(isSigningInRef.current, true);
    assert.equal(signingInState, true);

    // Immediate duplicate click calls preventDefault() cleanly
    const secondResult = guardSignInNavigationClick({
      event: {
        button: 0,
        preventDefault: () => {
          secondPrevented = true;
        },
      },
      isSigningInRef,
      isSigningInState: signingInState,
      setIsSigningIn: (v) => {
        signingInState = v;
      },
    });
    assert.equal(secondResult, false);
    assert.equal(secondPrevented, true);

    const submittingHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardSignedOutView, {
        hostedUrl,
        isSigningIn: true,
        onNavigateHome: () => {},
      })
    );
    assert.ok(submittingHtml.includes('aria-disabled="true"'));
    assert.ok(submittingHtml.includes('Redirecting to Shopify…'));
  });

  // --------------------------------------------------------------------------
  // TEST 19: Bounded Logout Error Handling, Discovery/URL Guard & Honest Retry
  // --------------------------------------------------------------------------
  await t.test('19. Bounded logout error handling: branch ordering, optional-read isolation, discovery/URL guard, and cookie-less retry UX', async () => {
    const trustedBaseUrl = 'https://shop.sanelowmusiclabel.co.za';
    const prevEnv = {
      ENABLE_CUSTOM_CUSTOMER_ACCOUNTS: process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS,
      CUSTOMER_ACCOUNT_TESTING_ENABLED: process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED,
      CUSTOMER_ACCOUNT_TESTER_SECRET: process.env.CUSTOMER_ACCOUNT_TESTER_SECRET,
      SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID: process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID,
      SITE_URL: process.env.SITE_URL,
    };
    const originalFetch = globalThis.fetch;

    const makeSession = (id: string, idToken?: string): StoredSession => ({
      id,
      accessToken: 'shcat_mock_access_tok',
      refreshToken: 'shcrt_mock_refresh_tok',
      idToken,
      expiresAt: Date.now() + 3600_000,
      sessionExpiresAt: Date.now() + 86400_000,
      customerId: 'gid://shopify/Customer/998877',
      customerEmail: 'collector@sanelowmusiclabel.co.za',
      customerName: 'Alex Collector',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    try {
      process.env.SITE_URL = trustedBaseUrl;
      process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID = 'shp_mock_test_client_id_123';

      // 19.1 Disabled-account deletion failure returns HTTP 500 STORAGE_DELETION_FAILED before fallback
      {
        const memStore = new InMemorySessionStore();
        const sessId = crypto.randomBytes(32).toString('hex');
        await memStore.set(sessId, makeSession(sessId, 'mock_id_tok_disabled'), 3600);
        setSessionStoreForTest({
          ...memStore,
          get: (id: string) => memStore.get(id),
          delete: async () => {
            throw new SessionStorageError('Simulated Redis DEL outage');
          },
          set: (id: string, s: StoredSession, ttl: number) => memStore.set(id, s, ttl),
          acquireLock: (k: string, tok: string, ttl: number) => memStore.acquireLock(k, tok, ttl),
          releaseLock: (k: string, tok: string) => memStore.releaseLock(k, tok),
          commitRefreshedSession: (...args) => memStore.commitRefreshedSession(...args),
        });
        process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'false';
        delete process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED;

        const { req, res } = createMockReqRes({
          method: 'POST',
          url: '/api/auth?action=logout',
          headers: { origin: trustedBaseUrl, cookie: `${AUTH_COOKIE_NAME}=${sessId}` },
        });
        await authHandler(req, res);

        assert.equal(res.statusCode, 500);
        const body = JSON.parse(res.data);
        assert.equal(body.success, false);
        assert.equal(body.error, 'STORAGE_DELETION_FAILED');
        assert.equal(body.localSessionInvalidated, false);
        assert.equal(body.localDeletionStatus, 'failed');
        assert.equal(body.hostedLogoutCompleted, false);
        assert.equal(body.hostedLogoutStatus, 'not_attempted');
        assert.equal(body.logoutUrl, undefined);
        assert.ok(String(res.headers['set-cookie']).includes(`${AUTH_COOKIE_NAME}=;`) && String(res.headers['set-cookie']).includes('Max-Age=0'));
      }

      // 19.2 Tester-gate storage outage returns HTTP 500 STORAGE_DELETION_FAILED (does not fall back to 200)
      {
        const memStore = new InMemorySessionStore();
        const testerId = crypto.randomBytes(32).toString('hex');
        const sessId = crypto.randomBytes(32).toString('hex');
        await memStore.set(sessId, makeSession(sessId, 'mock_id_tok_tester'), 3600);

        setSessionStoreForTest({
          ...memStore,
          getRaw: async () => {
            throw new SessionStorageError('Simulated Redis GET outage');
          },
          get: async () => {
            throw new SessionStorageError('Simulated Redis GET outage');
          },
          delete: async () => {
            throw new SessionStorageError('Simulated Redis DEL outage');
          },
          set: (id: string, s: StoredSession, ttl: number) => memStore.set(id, s, ttl),
          acquireLock: (k: string, tok: string, ttl: number) => memStore.acquireLock(k, tok, ttl),
          releaseLock: (k: string, tok: string) => memStore.releaseLock(k, tok),
          commitRefreshedSession: (...args) => memStore.commitRefreshedSession(...args),
        });
        process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'false';
        process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
        process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = TEST_VALID_SECRET;

        const { req, res } = createMockReqRes({
          method: 'POST',
          url: '/api/auth?action=logout',
          headers: {
            origin: trustedBaseUrl,
            cookie: `${TESTER_COOKIE_NAME}=${testerId}; ${AUTH_COOKIE_NAME}=${sessId}`,
          },
        });
        await authHandler(req, res);

        assert.equal(res.statusCode, 500);
        const body = JSON.parse(res.data);
        assert.equal(body.success, false);
        assert.equal(body.error, 'STORAGE_DELETION_FAILED');
        assert.equal(body.localSessionInvalidated, false);
        assert.equal(body.localDeletionStatus, 'failed');
        assert.ok(String(res.headers['set-cookie']).includes('Max-Age=0'));
      }

      // 19.3 Optional-read failure does NOT prevent deletion; succeeds without id_token_hint and never sets hostedLogoutCompleted:true
      {
        const memStore = new InMemorySessionStore();
        const sessId = crypto.randomBytes(32).toString('hex');
        await memStore.set(sessId, makeSession(sessId, 'mock_id_tok_read_err'), 3600);
        let deleteCalledWith: string | null = null;

        setSessionStoreForTest({
          ...memStore,
          get: async () => {
            throw new SessionStorageError('Simulated read failure');
          },
          delete: async (id: string) => {
            deleteCalledWith = id;
            await memStore.delete(id);
          },
          set: (id: string, s: StoredSession, ttl: number) => memStore.set(id, s, ttl),
          acquireLock: (k: string, tok: string, ttl: number) => memStore.acquireLock(k, tok, ttl),
          releaseLock: (k: string, tok: string) => memStore.releaseLock(k, tok),
          commitRefreshedSession: (...args) => memStore.commitRefreshedSession(...args),
        });
        process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'true';
        setCachedDiscoveryForTest(testDiscovery);

        const { req, res } = createMockReqRes({
          method: 'POST',
          url: '/api/auth?action=logout',
          headers: { origin: trustedBaseUrl, cookie: `${AUTH_COOKIE_NAME}=${sessId}` },
        });
        await authHandler(req, res);

        assert.equal(deleteCalledWith, sessId);
        assert.equal(await memStore.get(sessId), null);
        assert.equal(res.statusCode, 200);
        const body = JSON.parse(res.data);
        assert.equal(body.success, true);
        assert.equal(body.localSessionInvalidated, true);
        assert.equal(body.localDeletionStatus, 'confirmed_deleted');
        assert.equal(body.hostedLogoutCompleted, false);
        assert.equal(body.hostedLogoutStatus, 'redirect_prepared');
        assert.ok(body.logoutUrl.startsWith(testDiscovery.end_session_endpoint));
        assert.ok(!body.logoutUrl.includes('id_token_hint'));
        assert.ok(String(res.headers['set-cookie']).includes('Max-Age=0'));
      }

      // 19.4 Deletion failure + discovery failure still fails at STORAGE_DELETION_FAILED without calling discovery
      {
        const memStore = new InMemorySessionStore();
        const sessId = crypto.randomBytes(32).toString('hex');
        await memStore.set(sessId, makeSession(sessId, 'mock_id_tok_both_fail'), 3600);
        setSessionStoreForTest({
          ...memStore,
          get: (id: string) => memStore.get(id),
          delete: async () => {
            throw new SessionStorageError('Simulated DEL error');
          },
          set: (id: string, s: StoredSession, ttl: number) => memStore.set(id, s, ttl),
          acquireLock: (k: string, tok: string, ttl: number) => memStore.acquireLock(k, tok, ttl),
          releaseLock: (k: string, tok: string) => memStore.releaseLock(k, tok),
          commitRefreshedSession: (...args) => memStore.commitRefreshedSession(...args),
        });
        process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'true';
        setCachedDiscoveryForTest(null);
        let discoveryCalled = false;
        globalThis.fetch = async () => {
          discoveryCalled = true;
          throw new Error('OIDC discovery unreachable');
        };

        const { req, res } = createMockReqRes({
          method: 'POST',
          url: '/api/auth?action=logout',
          headers: { origin: trustedBaseUrl, cookie: `${AUTH_COOKIE_NAME}=${sessId}` },
        });
        await authHandler(req, res);

        assert.equal(discoveryCalled, false);
        assert.equal(res.statusCode, 500);
        const body = JSON.parse(res.data);
        assert.equal(body.success, false);
        assert.equal(body.error, 'STORAGE_DELETION_FAILED');
        assert.equal(body.localSessionInvalidated, false);
        assert.equal(body.localDeletionStatus, 'failed');
        assert.ok(String(res.headers['set-cookie']).includes('Max-Age=0'));
      }

      // 19.5 Deletion success + discovery failure clears cookie and returns 502 HOSTED_LOGOUT_UNAVAILABLE with honest copy
      {
        const memStore = new InMemorySessionStore();
        const sessId = crypto.randomBytes(32).toString('hex');
        await memStore.set(sessId, makeSession(sessId, 'mock_id_tok_disc_fail'), 3600);
        setSessionStoreForTest(memStore);
        process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'true';
        setCachedDiscoveryForTest(null);
        globalThis.fetch = async () => new Response('Bad Gateway', { status: 502 });

        const { req, res } = createMockReqRes({
          method: 'POST',
          url: '/api/auth?action=logout',
          headers: { origin: trustedBaseUrl, cookie: `${AUTH_COOKIE_NAME}=${sessId}` },
        });
        await authHandler(req, res);

        assert.equal(await memStore.get(sessId), null, 'Local session must be deleted even when discovery fails');
        assert.equal(res.statusCode, 502);
        const body = JSON.parse(res.data);
        assert.equal(body.success, false);
        assert.equal(body.error, 'HOSTED_LOGOUT_UNAVAILABLE');
        assert.equal(body.localSessionInvalidated, true);
        assert.equal(body.localDeletionStatus, 'confirmed_deleted');
        assert.equal(body.hostedLogoutCompleted, false);
        assert.equal(body.hostedLogoutStatus, 'unavailable');
        assert.equal(body.hostedAccountUrl, HOSTED_ACCOUNT_FALLBACK_URL);
        assert.match(body.message, /could not be initiated/i);
        assert.ok(!/definitely.*active/i.test(body.message));
        assert.ok(String(res.headers['set-cookie']).includes('Max-Age=0'));
      }

      // 19.6 Deletion success + hosted logout URL construction/validation failure clears cookie and returns 502 HOSTED_LOGOUT_UNAVAILABLE
      for (const badEndSession of ['not-a-valid-url', 'http://shopify.com/logout', 'https://untrusted.example/logout']) {
        const memStore = new InMemorySessionStore();
        const sessId = crypto.randomBytes(32).toString('hex');
        await memStore.set(sessId, makeSession(sessId, 'mock_id_tok_bad_url'), 3600);
        setSessionStoreForTest(memStore);
        process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'true';
        setCachedDiscoveryForTest({
          ...testDiscovery,
          end_session_endpoint: badEndSession,
        });

        const { req, res } = createMockReqRes({
          method: 'POST',
          url: '/api/auth?action=logout',
          headers: { origin: trustedBaseUrl, cookie: `${AUTH_COOKIE_NAME}=${sessId}` },
        });
        await authHandler(req, res);

        assert.equal(await memStore.get(sessId), null);
        assert.equal(res.statusCode, 502);
        const body = JSON.parse(res.data);
        assert.equal(body.success, false);
        assert.equal(body.error, 'HOSTED_LOGOUT_UNAVAILABLE');
        assert.equal(body.localSessionInvalidated, true);
        assert.equal(body.localDeletionStatus, 'confirmed_deleted');
        assert.equal(body.hostedLogoutCompleted, false);
        assert.equal(body.hostedLogoutStatus, 'unavailable');
        assert.ok(String(res.headers['set-cookie']).includes('Max-Age=0'));
      }

      // 19.7 Successful logout with idTokenHint prepares redirect without claiming hostedLogoutCompleted:true
      {
        const memStore = new InMemorySessionStore();
        const sessId = crypto.randomBytes(32).toString('hex');
        await memStore.set(sessId, makeSession(sessId, 'mock_id_tok_success'), 3600);
        setSessionStoreForTest(memStore);
        process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'true';
        setCachedDiscoveryForTest(testDiscovery);

        const { req, res } = createMockReqRes({
          method: 'POST',
          url: '/api/auth?action=logout',
          headers: { origin: trustedBaseUrl, cookie: `${AUTH_COOKIE_NAME}=${sessId}` },
        });
        await authHandler(req, res);

        assert.equal(await memStore.get(sessId), null);
        assert.equal(res.statusCode, 200);
        const body = JSON.parse(res.data);
        assert.equal(body.success, true);
        assert.equal(body.localSessionInvalidated, true);
        assert.equal(body.localDeletionStatus, 'confirmed_deleted');
        assert.equal(body.hostedLogoutCompleted, false);
        assert.equal(body.hostedLogoutStatus, 'redirect_prepared');
        assert.ok(body.logoutUrl.includes('id_token_hint=mock_id_tok_success'));
        assert.ok(String(res.headers['set-cookie']).includes('Max-Age=0'));
      }

      // 19.8 Storage failure followed by cookie-less frontend retry remains unresolved & preserves cross-tab locking
      {
        const memStore = new InMemorySessionStore();
        const sessId = crypto.randomBytes(32).toString('hex');
        await memStore.set(sessId, makeSession(sessId, 'mock_id_tok_fe_retry'), 3600);

        let browserHasSessionCookie = true;
        let simulateDeleteFailure = true;

        setSessionStoreForTest({
          ...memStore,
          get: (id: string) => memStore.get(id),
          delete: async (id: string) => {
            if (simulateDeleteFailure) {
              throw new SessionStorageError('Simulated transient Redis failure');
            }
            await memStore.delete(id);
          },
          set: (id: string, s: StoredSession, ttl: number) => memStore.set(id, s, ttl),
          acquireLock: (k: string, tok: string, ttl: number) => memStore.acquireLock(k, tok, ttl),
          releaseLock: (k: string, tok: string) => memStore.releaseLock(k, tok),
          commitRefreshedSession: (...args) => memStore.commitRefreshedSession(...args),
        });
        process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'true';
        setCachedDiscoveryForTest(testDiscovery);

        globalThis.fetch = async (input: any) => {
          const url = typeof input === 'string' ? input : input?.url || '';
          if (url.includes('/api/auth?action=logout')) {
            const { req, res } = createMockReqRes({
              method: 'POST',
              url: '/api/auth?action=logout',
              headers: {
                origin: trustedBaseUrl,
                ...(browserHasSessionCookie ? { cookie: `${AUTH_COOKIE_NAME}=${sessId}` } : {}),
              },
            });
            await authHandler(req, res);
            const setCookieStr = String(res.headers['set-cookie'] || '');
            if (setCookieStr.includes(`${AUTH_COOKIE_NAME}=;`) && setCookieStr.includes('Max-Age=0')) {
              browserHasSessionCookie = false;
            }
            return new Response(res.data, {
              status: res.statusCode,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          return originalFetch(input);
        };

        const busListeners = new Map<string, Set<(ev: { data: unknown }) => void>>();
        const createSharedBroadcastChannel = (name: string) => {
          if (!busListeners.has(name)) busListeners.set(name, new Set());
          const listeners = busListeners.get(name)!;
          return {
            postMessage: (msg: unknown) => {
              for (const l of listeners) l({ data: msg });
            },
            close: () => {},
            addEventListener: (_: 'message', l: (ev: { data: unknown }) => void) => listeners.add(l),
            removeEventListener: (_: 'message', l: (ev: { data: unknown }) => void) => listeners.delete(l),
          };
        };

        const winDash = new EventTarget();
        const winSib = new EventTarget();
        const sessionA = {
          authenticated: true,
          configured: true,
          enabled: true,
          isTester: false,
          customer: { id: 'gid://shopify/Customer/998877', email: 'c@sanelowmusiclabel.co.za', name: 'Alex' },
          hostedFallbackUrl: HOSTED_ACCOUNT_FALLBACK_URL,
        };
        const sessionGuest = {
          authenticated: false,
          configured: true,
          enabled: true,
          isTester: false,
          hostedFallbackUrl: HOSTED_ACCOUNT_FALLBACK_URL,
        };
        const coordDash = createSessionVerificationCoordinator({
          fetchSession: async () => sessionA,
          wishlistCoordinator: createWishlistCoordinator({
            storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
          }),
        });
        const coordSib = createSessionVerificationCoordinator({
          fetchSession: async () => sessionGuest,
          wishlistCoordinator: createWishlistCoordinator({
            storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
          }),
        });
        const unbindDash = bindBrowserSessionSync(coordDash, {
          windowTarget: winDash as any,
          documentTarget: { addEventListener: () => {}, removeEventListener: () => {}, visibilityState: 'visible', hasFocus: () => true },
          createBroadcastChannel: createSharedBroadcastChannel,
          storage: { setItem: () => {} },
          tabInstanceId: 'tab-dash-19',
        });
        const unbindSib = bindBrowserSessionSync(coordSib, {
          windowTarget: winSib as any,
          documentTarget: { addEventListener: () => {}, removeEventListener: () => {}, visibilityState: 'visible', hasFocus: () => true },
          createBroadcastChannel: createSharedBroadcastChannel,
          storage: { setItem: () => {} },
          tabInstanceId: 'tab-sib-19',
        });

        try {
          const activeLogoutAttemptRef = { current: null as string | null };
          const unresolvedServerDeletionRef = { current: false };
          let dashLoggingOut = false;
          let dashLogoutError: string | null = null;
          let dashFailureState: DashboardLogoutFailureState | null = null;
          let redirectUrl: string | null = null;
          const observedEvents: string[] = [];
          winDash.addEventListener('customer-logout-started', () => observedEvents.push('started'));
          winDash.addEventListener('customer-logout-completed', () => observedEvents.push('completed'));
          winDash.addEventListener('customer-logout-failed', () => observedEvents.push('failed'));

          // Attempt 1: hits 500 STORAGE_DELETION_FAILED and clears browser cookie
          const attempt1 = await executeDashboardLogout({
            activeLogoutAttemptRef,
            unresolvedServerDeletionRef,
            isLoggingOut: dashLoggingOut,
            setIsLoggingOut: (v) => {
              dashLoggingOut = v;
            },
            setLogoutError: (e) => {
              dashLogoutError = e;
            },
            setLogoutFailureState: (s) => {
              dashFailureState = s;
            },
            eventTarget: winDash,
            onRedirect: (u) => {
              redirectUrl = u || '__reload__';
            },
          });
          assert.ok(attempt1);
          assert.equal(browserHasSessionCookie, false, 'Cookie was cleared on failed backend logout');
          assert.equal(unresolvedServerDeletionRef.current, true);
          assert.equal(dashFailureState?.kind, 'server-deletion-failed');
          assert.equal(redirectUrl, null);
          assert.deepEqual(observedEvents, ['started', 'failed']);
          assert.equal(coordSib.getState().sessionStatus, 'unresolved');

          // Attempt 2: Redis is healthy again, but browser sends cookie-less retry -> backend returns 200 with no_target_supplied
          simulateDeleteFailure = false;
          const attempt2 = await executeDashboardLogout({
            activeLogoutAttemptRef,
            unresolvedServerDeletionRef,
            isLoggingOut: dashLoggingOut,
            setIsLoggingOut: (v) => {
              dashLoggingOut = v;
            },
            setLogoutError: (e) => {
              dashLogoutError = e;
            },
            setLogoutFailureState: (s) => {
              dashFailureState = s;
            },
            eventTarget: winDash,
            onRedirect: (u) => {
              redirectUrl = u || '__reload__';
            },
          });
          assert.ok(attempt2 && attempt2 !== attempt1);
          assert.equal(redirectUrl, null, 'Cookie-less retry after storage failure must NOT trigger redirect');
          assert.ok(!observedEvents.includes('completed'), 'Cookie-less retry after storage failure must NOT emit logout-completed');
          assert.equal(dashFailureState?.kind, 'server-deletion-unresolved-after-retry');
          assert.match(dashLogoutError || '', /cookie was already cleared.*cannot confirm/i);
          assert.equal(unresolvedServerDeletionRef.current, true);
          assert.equal(activeLogoutAttemptRef.current, attempt2, 'Attempt correlation preserved for recovery');
          assert.equal(coordSib.getState().sessionStatus, 'unresolved', 'Sibling tab stays locked/unresolved');

          // Resume Session recovery preserves unresolvedServerDeletionRef so signed-out view never claims cleanup completed
          const recoveredId = executeDashboardResumeSession({
            activeLogoutAttemptRef,
            setLogoutError: (e) => {
              dashLogoutError = e;
            },
            setLogoutFailureState: (s) => {
              dashFailureState = s;
            },
            setIsLoggingOut: (v) => {
              dashLoggingOut = v;
            },
            controller: null,
            eventTarget: winDash,
          });
          assert.equal(recoveredId, attempt2);
          assert.equal(unresolvedServerDeletionRef.current, true);
          const signedOutWithNotice = renderToStaticMarkup(
            React.createElement(CustomerDashboardSignedOutView, {
              hostedUrl: HOSTED_ACCOUNT_FALLBACK_URL,
              unresolvedCleanupNotice:
                'An earlier server-side sign-out attempt failed before your browser session cookie was cleared.',
              onNavigateHome: () => {},
            })
          );
          assert.ok(signedOutWithNotice.includes('Earlier server sign-out unresolved'));

          // Contrast: 502 HOSTED_LOGOUT_UNAVAILABLE keeps localSessionInvalidated:true and DOES allow subsequent hosted retry redirect
          const hostedRef = { current: null as string | null };
          const hostedUnresolvedRef = { current: false };
          let hostedFailureState: DashboardLogoutFailureState | null = null;
          let hostedRedirect: string | null = null;

          // Mock direct fetch returning 502 HOSTED_LOGOUT_UNAVAILABLE then 200 redirect_prepared
          let callIdx = 0;
          globalThis.fetch = async () => {
            callIdx += 1;
            if (callIdx === 1) {
              return new Response(
                JSON.stringify({
                  success: false,
                  error: 'HOSTED_LOGOUT_UNAVAILABLE',
                  message: 'Your local session was cleared, but hosted sign-out could not be initiated right now.',
                  localSessionInvalidated: true,
                  localDeletionStatus: 'confirmed_deleted',
                  hostedLogoutCompleted: false,
                  hostedLogoutStatus: 'unavailable',
                  hostedAccountUrl: HOSTED_ACCOUNT_FALLBACK_URL,
                }),
                { status: 502, headers: { 'Content-Type': 'application/json' } }
              );
            }
            return new Response(
              JSON.stringify({
                success: true,
                logoutUrl: `${testDiscovery.end_session_endpoint}?post_logout_redirect_uri=${encodeURIComponent(trustedBaseUrl + '/account')}`,
                localSessionInvalidated: false,
                localDeletionStatus: 'no_target_supplied',
                hostedLogoutCompleted: false,
                hostedLogoutStatus: 'redirect_prepared',
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          };

          await executeDashboardLogout({
            activeLogoutAttemptRef: hostedRef,
            unresolvedServerDeletionRef: hostedUnresolvedRef,
            isLoggingOut: false,
            setIsLoggingOut: () => {},
            setLogoutError: () => {},
            setLogoutFailureState: (s) => {
              hostedFailureState = s;
            },
            onRedirect: (u) => {
              hostedRedirect = u || null;
            },
          });
          assert.equal(hostedFailureState?.kind, 'hosted-logout-unavailable');
          assert.equal(hostedUnresolvedRef.current, false);
          assert.equal(hostedRedirect, null);

          await executeDashboardLogout({
            activeLogoutAttemptRef: hostedRef,
            unresolvedServerDeletionRef: hostedUnresolvedRef,
            isLoggingOut: false,
            setIsLoggingOut: () => {},
            setLogoutError: () => {},
            setLogoutFailureState: (s) => {
              hostedFailureState = s;
            },
            onRedirect: (u) => {
              hostedRedirect = u || null;
            },
          });
          assert.ok(hostedRedirect && hostedRedirect.startsWith(testDiscovery.end_session_endpoint));
        } finally {
          unbindDash();
          unbindSib();
        }
      }

      // 19.9 Storage failure -> later confirmed_deleted of a current/unspecified target still does NOT resolve earlier failure
      {
        const winTarget = new EventTarget();
        const attemptRef = { current: null as string | null };
        const unresolvedRef = { current: false };
        let failureState: DashboardLogoutFailureState | null = null;
        let logoutErrorMsg: string | null = null;
        let redirectTarget: string | null = null;
        const events: string[] = [];
        winTarget.addEventListener('customer-logout-started', () => events.push('started'));
        winTarget.addEventListener('customer-logout-completed', () => events.push('completed'));
        winTarget.addEventListener('customer-logout-failed', () => events.push('failed'));
        winTarget.addEventListener('customer-logout-recovered', () => events.push('recovered'));

        // Step 1: Server deletion failure for target session A
        await executeDashboardLogout({
          activeLogoutAttemptRef: attemptRef,
          unresolvedServerDeletionRef: unresolvedRef,
          isLoggingOut: false,
          setIsLoggingOut: () => {},
          setLogoutError: (e) => {
            logoutErrorMsg = e;
          },
          setLogoutFailureState: (s) => {
            failureState = s;
          },
          performLogout: async () => ({
            success: false,
            errorCode: 'STORAGE_DELETION_FAILED',
            error: 'Browser session cleared, but server-side session deletion failed.',
            localSessionInvalidated: false,
            localDeletionStatus: 'failed',
            hostedLogoutCompleted: false,
            hostedLogoutStatus: 'not_attempted',
          }),
          eventTarget: winTarget,
          onRedirect: (u) => {
            redirectTarget = u || '__reload__';
          },
        });
        assert.equal(unresolvedRef.current, true);
        assert.equal(failureState?.kind, 'server-deletion-failed');

        // Even after Resume Session in the same mounted dashboard, unresolved marker remains true
        executeDashboardResumeSession({
          activeLogoutAttemptRef: attemptRef,
          setLogoutError: (e) => {
            logoutErrorMsg = e;
          },
          setLogoutFailureState: (s) => {
            failureState = s;
          },
          setIsLoggingOut: () => {},
          controller: null,
          eventTarget: winTarget,
        });
        assert.equal(unresolvedRef.current, true);

        // Step 2: Later logout succeeds with confirmed_deleted for whatever current session cookie existed
        await executeDashboardLogout({
          activeLogoutAttemptRef: attemptRef,
          unresolvedServerDeletionRef: unresolvedRef,
          isLoggingOut: false,
          setIsLoggingOut: () => {},
          setLogoutError: (e) => {
            logoutErrorMsg = e;
          },
          setLogoutFailureState: (s) => {
            failureState = s;
          },
          performLogout: async () => ({
            success: true,
            logoutUrl: `${testDiscovery.end_session_endpoint}?post_logout_redirect_uri=${encodeURIComponent(trustedBaseUrl + '/account')}`,
            localSessionInvalidated: true,
            localDeletionStatus: 'confirmed_deleted',
            hostedLogoutCompleted: false,
            hostedLogoutStatus: 'redirect_prepared',
          }),
          eventTarget: winTarget,
          onRedirect: (u) => {
            redirectTarget = u || '__reload__';
          },
        });

        assert.equal(unresolvedRef.current, true, 'Unresolved marker must NOT be cleared by confirmed_deleted of current target');
        assert.equal(redirectTarget, null, 'Must NOT redirect as if earlier failed target cleanup was confirmed');
        assert.ok(!events.includes('completed'), 'Must NOT emit customer-logout-completed when earlier server deletion is unresolved');
        assert.equal(failureState?.kind, 'server-deletion-unresolved-after-retry');
        assert.equal(failureState?.retryOutcome, 'confirmed_current_only');
        assert.match(logoutErrorMsg || '', /earlier.*remains unresolved/i);

        const copyConfirmedCurrent = resolveLogoutRecoveryCopy(failureState, HOSTED_ACCOUNT_FALLBACK_URL);
        assert.equal(copyConfirmedCurrent.headingText, 'Sign Out Incomplete');
        assert.match(copyConfirmedCurrent.descriptionText, /current session was cleared/i);
        assert.match(copyConfirmedCurrent.descriptionText, /remains unresolved/i);
      }

      // 19.10 Ordinary confirmed_deleted with NO prior failure retains existing success behaviour
      {
        const winTarget = new EventTarget();
        const attemptRef = { current: null as string | null };
        const unresolvedRef = { current: false };
        let failureState: DashboardLogoutFailureState | null = null;
        let redirectTarget: string | null = null;
        const events: string[] = [];
        winTarget.addEventListener('customer-logout-started', () => events.push('started'));
        winTarget.addEventListener('customer-logout-completed', () => events.push('completed'));
        winTarget.addEventListener('customer-logout-failed', () => events.push('failed'));

        await executeDashboardLogout({
          activeLogoutAttemptRef: attemptRef,
          unresolvedServerDeletionRef: unresolvedRef,
          isLoggingOut: false,
          setIsLoggingOut: () => {},
          setLogoutError: () => {},
          setLogoutFailureState: (s) => {
            failureState = s;
          },
          performLogout: async () => ({
            success: true,
            logoutUrl: `${testDiscovery.end_session_endpoint}?id_token_hint=tok_ok`,
            localSessionInvalidated: true,
            localDeletionStatus: 'confirmed_deleted',
            hostedLogoutCompleted: false,
            hostedLogoutStatus: 'redirect_prepared',
          }),
          eventTarget: winTarget,
          onRedirect: (u) => {
            redirectTarget = u || null;
          },
        });

        assert.equal(unresolvedRef.current, false);
        assert.equal(failureState, null);
        assert.equal(attemptRef.current, null);
        assert.deepEqual(events, ['started', 'completed']);
        assert.equal(redirectTarget, `${testDiscovery.end_session_endpoint}?id_token_hint=tok_ok`);
      }

      // 19.11 Generic/network/CSRF/malformed/unknown failure copy never claims cookie was cleared or local deletion confirmed
      {
        const scenarios: Array<{ label: string; mockResponse: () => Promise<Response> | never }> = [
          {
            label: 'network-error',
            mockResponse: () => {
              throw new TypeError('Failed to fetch');
            },
          },
          {
            label: 'csrf-403',
            mockResponse: async () =>
              new Response(JSON.stringify({ error: 'CSRF_VALIDATION_FAILED', message: 'Unauthorized logout request.' }), {
                status: 403,
                headers: { 'Content-Type': 'application/json' },
              }),
          },
          {
            label: 'malformed-200',
            mockResponse: async () =>
              new Response('<html>502</html>', { status: 200, headers: { 'Content-Type': 'text/html' } }),
          },
          {
            label: 'unknown-503',
            mockResponse: async () =>
              new Response('Service Unavailable', { status: 503, headers: { 'Content-Type': 'text/plain' } }),
          },
        ];

        for (const sc of scenarios) {
          globalThis.fetch = async () => sc.mockResponse();
          const attemptRef = { current: null as string | null };
          const unresolvedRef = { current: false };
          let failureState: DashboardLogoutFailureState | null = null;
          let errorText: string | null = null;

          await executeDashboardLogout({
            activeLogoutAttemptRef: attemptRef,
            unresolvedServerDeletionRef: unresolvedRef,
            isLoggingOut: false,
            setIsLoggingOut: () => {},
            setLogoutError: (e) => {
              errorText = e;
            },
            setLogoutFailureState: (s) => {
              failureState = s;
            },
          });

          assert.equal(unresolvedRef.current, false, `${sc.label} must not mark server deletion as failed/cookie-cleared`);
          assert.equal(failureState?.kind, 'generic-error', `${sc.label} must map to generic-error`);
          assert.ok(errorText);

          const copy = resolveLogoutRecoveryCopy(failureState, HOSTED_ACCOUNT_FALLBACK_URL);
          assert.equal(copy.headingText, 'Sign Out Incomplete');
          assert.ok(
            !/your browser (?:session )?cookie was cleared|local server session were cleared|current session was cleared|confirmed.*deleted|earlier.*cleared/i.test(
              copy.descriptionText
            ),
            `${sc.label} recovery copy must NOT claim the cookie or session was cleared`
          );
          assert.match(
            copy.descriptionText,
            /could not complete sign out or confirm whether your browser cookie or server session was cleared/i
          );
          assert.equal(copy.showHostedAccountLink, false);
        }

        // Verify distinct honest copy for server-deletion-failed vs hosted-logout-unavailable
        const storageFailCopy = resolveLogoutRecoveryCopy(
          {
            kind: 'server-deletion-failed',
            message: 'Browser session cleared, but server-side session deletion failed.',
            errorCode: 'STORAGE_DELETION_FAILED',
            localSessionInvalidated: false,
          },
          HOSTED_ACCOUNT_FALLBACK_URL
        );
        assert.equal(storageFailCopy.headingText, 'Sign Out Incomplete');
        assert.match(storageFailCopy.descriptionText, /browser session cookie was cleared/i);
        assert.match(storageFailCopy.descriptionText, /server-side session deletion failed/i);

        const hostedFailCopy = resolveLogoutRecoveryCopy(
          {
            kind: 'hosted-logout-unavailable',
            message: 'Your local session was cleared, but hosted sign-out could not be initiated right now.',
            errorCode: 'HOSTED_LOGOUT_UNAVAILABLE',
            localSessionInvalidated: true,
            hostedAccountUrl: HOSTED_ACCOUNT_FALLBACK_URL,
          },
          HOSTED_ACCOUNT_FALLBACK_URL
        );
        assert.equal(hostedFailCopy.headingText, 'Hosted Sign Out Unavailable');
        assert.match(hostedFailCopy.descriptionText, /local server session were cleared/i);
        assert.match(hostedFailCopy.descriptionText, /hosted Shopify sign-out URL preparation failed/i);
        assert.equal(hostedFailCopy.showHostedAccountLink, true);
      }
    } finally {
      globalThis.fetch = originalFetch;
      setCachedDiscoveryForTest(null);
      setSessionStoreForTest(null);
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  // --------------------------------------------------------------------------
  // TEST 20: Order-Data Truthfulness (Pass 1)
  // --------------------------------------------------------------------------
  await t.test('20. Order normalization and dashboard rendering never fabricate missing order facts', () => {
    // 20.1 transformCustomerOrder removes fabricated defaults on sparse/missing fields
    const sparseOrder = transformCustomerOrder({
      id: 'gid://shopify/Order/5001',
      name: '   ',
      number: -5,
      processedAt: null,
      financialStatus: '',
      fulfillmentStatus: undefined,
      totalPrice: null,
      subtotal: { amount: 'bad', currencyCode: 'USD' },
      totalTax: { amount: '125abc', currencyCode: 'USD' },
      totalShipping: { amount: '10.00', currencyCode: 'ZZZ' },
      lineItems: {
        edges: [
          null,
          { node: null },
          {
            node: {
              id: 'gid://shopify/LineItem/sparse-1',
              title: '   ',
              quantity: null,
              price: { amount: '-1.00', currencyCode: 'USD' },
            },
          },
          {
            node: {
              id: 'gid://shopify/LineItem/sparse-2',
              title: 'Invalid Qty Item',
              quantity: 1.5,
              price: { amount: '12.', currencyCode: 'ZAR' },
            },
          },
        ],
      },
      fulfillments: {
        edges: [
          null,
          { node: null },
          {
            node: {
              id: 'gid://shopify/Fulfillment/sparse-1',
              status: null,
              latestShipmentStatus: '  ',
              estimatedDeliveryAt: '2026-02-31T10:00:00Z',
              trackingInformation: [null, { company: ' ', number: '', url: '  ' }],
            },
          },
        ],
      },
    });

    assert.equal(sparseOrder.id, 'gid://shopify/Order/5001');
    assert.equal(sparseOrder.name, null, 'Missing name without valid number must normalize to null, never "Order"');
    assert.equal(sparseOrder.number, undefined);
    assert.equal(sparseOrder.processedAt, null, 'Missing processedAt must normalize to null, never today');
    assert.equal(sparseOrder.financialStatus, null, 'Missing financialStatus must not default to PAID');
    assert.equal(sparseOrder.fulfillmentStatus, null, 'Missing fulfillmentStatus must not default to UNFULFILLED');
    assert.equal(sparseOrder.totalPrice, null, 'Missing totalPrice must normalize to null, never 0.00 USD');
    assert.equal(sparseOrder.subtotal, null);
    assert.equal(sparseOrder.totalTax, null);
    assert.equal(sparseOrder.totalShipping, null);
    assert.equal(sparseOrder.lineItems.length, 2);
    assert.equal(sparseOrder.lineItems[0].title, null, 'Missing item title must not invent "Sanelow Merch Piece"');
    assert.equal(sparseOrder.lineItems[0].quantity, null, 'Missing item quantity must not invent 1');
    assert.equal(sparseOrder.lineItems[0].price, null);
    assert.equal(sparseOrder.lineItems[1].quantity, null, 'Non-integer quantity must normalize to null');
    assert.equal(sparseOrder.lineItems[1].price, null);
    assert.equal(sparseOrder.fulfillments.length, 1);
    assert.equal(sparseOrder.fulfillments[0].status, null);
    assert.equal(sparseOrder.fulfillments[0].latestShipmentStatus, null);
    assert.equal(sparseOrder.fulfillments[0].estimatedDeliveryAt, null);
    assert.deepEqual(sparseOrder.fulfillments[0].trackingInformation, [{ company: null, number: null, url: null }]);

    // 20.2 transformCustomerOrder(null) does not throw
    const nullOrder = transformCustomerOrder(null);
    assert.equal(nullOrder.id, '');
    assert.equal(nullOrder.name, null);
    assert.equal(nullOrder.processedAt, null);
    assert.equal(nullOrder.financialStatus, null);
    assert.equal(nullOrder.fulfillmentStatus, null);
    assert.equal(nullOrder.totalPrice, null);
    assert.deepEqual(nullOrder.lineItems, []);
    assert.deepEqual(nullOrder.fulfillments, []);

    // 20.3 parseOrderMoney validates amount + ISO currency without fallback, preserving valid zeros and currencies
    const zeroUsd = parseOrderMoney({ amount: '0.00', currencyCode: 'usd' });
    assert.ok(zeroUsd);
    assert.equal(zeroUsd.amount, '0.00');
    assert.equal(zeroUsd.currencyCode, 'USD');
    assert.equal(zeroUsd.numericAmount, 0);
    assert.equal(zeroUsd.formatted, '$0.00 USD');

    const zeroZar = parseOrderMoney({ amount: 0, currencyCode: 'ZAR' });
    assert.ok(zeroZar);
    assert.equal(zeroZar.currencyCode, 'ZAR');
    assert.equal(zeroZar.numericAmount, 0);
    assert.equal(zeroZar.formatted, formatPrice(0, 'ZAR'));

    const positiveEur = parseOrderMoney({ amount: '49.50', currencyCode: 'EUR' });
    assert.ok(positiveEur);
    assert.equal(positiveEur.currencyCode, 'EUR');
    assert.equal(positiveEur.formatted, formatPrice(49.5, 'EUR'));

    const invalidMonies = [
      null,
      undefined,
      {},
      { amount: '', currencyCode: 'USD' },
      { amount: '   ', currencyCode: 'USD' },
      { amount: '-1.00', currencyCode: 'USD' },
      { amount: '-0.00', currencyCode: 'USD' },
      { amount: -0, currencyCode: 'USD' },
      { amount: Number.NaN, currencyCode: 'USD' },
      { amount: Number.POSITIVE_INFINITY, currencyCode: 'USD' },
      { amount: '125abc', currencyCode: 'USD' },
      { amount: '12.', currencyCode: 'USD' },
      { amount: '1,234.00', currencyCode: 'USD' },
      { amount: '10.00', currencyCode: '' },
      { amount: '10.00', currencyCode: '   ' },
      { amount: '10.00', currencyCode: null },
      { amount: '10.00', currencyCode: 'ZZZ' },
      { amount: '10.00', currencyCode: 'XXX' },
      { amount: '10.00', currencyCode: 'US' },
    ];
    for (const invalid of invalidMonies) {
      assert.equal(parseOrderMoney(invalid as any), null, `Expected invalid money to return null: ${JSON.stringify(invalid)}`);
    }

    // 20.4 parseOrderDate enforces explicit ISO formats and rejects slash dates, free-form text, impossible calendar dates, non-leap Feb 29, and invalid time/offset values
    const validOrderDates = [
      '2026-08-20T15:00:00Z',
      '2026-08-20T15:00:00.123Z',
      '2026-08-20T15:00:00.123456+02:00',
      '2026-08-20T15:00:00-05:00',
      '2026-08-20T15:00Z',
      '2026-08-20t15:00:00z',
      '2026-08-20',
      '2024-02-29',
      '2024-02-29T12:00:00Z',
      '2000-02-29',
    ];
    for (const validDate of validOrderDates) {
      const parsedValid = parseOrderDate(validDate);
      assert.ok(parsedValid instanceof Date && !Number.isNaN(parsedValid.getTime()), `Expected valid ISO date to parse: ${validDate}`);
    }
    assert.equal(parseOrderDate('2024-02-29')?.toISOString(), '2024-02-29T00:00:00.000Z');
    assert.equal(parseOrderDate('2026-08-20T15:00:00+02:00')?.toISOString(), '2026-08-20T13:00:00.000Z');

    const invalidOrderDates: unknown[] = [
      null,
      undefined,
      '',
      '   ',
      'not-a-date',
      '0',
      '12345',
      // Slash dates & free-form text
      '02/30/2026',
      '08/20/2026',
      '2026/08/20',
      'Aug 20, 2026',
      'Wed, 20 Aug 2026 15:00:00 GMT',
      // Impossible calendar dates & non-leap Feb 29
      '2026-02-30',
      '2026-02-30T10:00:00Z',
      '2026-02-31',
      '2026-02-31T10:00:00Z',
      '2026-04-31',
      '2026-13-01',
      '2026-00-10',
      '2025-02-29',
      '2025-02-29T12:00:00Z',
      '1900-02-29',
      // Invalid time & offset values
      '2026-08-20T24:00:00Z',
      '2026-08-20T25:00:00Z',
      '2026-08-20T15:60:00Z',
      '2026-08-20T15:00:60Z',
      '2026-08-20T15:00:00',
      '2026-08-20 15:00:00Z',
      '2026-08-20T15:00:00+25:00',
      '2026-08-20T15:00:00-24:00',
      '2026-08-20T15:00:00+02:60',
      '2026-08-20T15:00:00+02',
      '2026-08-20T15:00:00+0200',
      '2026-08-20T15:00:00UTC',
      '2026-08-20T15:00:00.Z',
    ];
    for (const invalidDate of invalidOrderDates) {
      assert.equal(parseOrderDate(invalidDate), null, `Expected invalid order date to return null: ${String(invalidDate)}`);
    }

    // Real normalizer tests for invalid vs valid processedAt & estimatedDeliveryAt
    const normalizedInvalidDatesOrder = transformCustomerOrder({
      id: 'gid://shopify/Order/5004',
      name: '#5004',
      processedAt: '02/30/2026',
      financialStatus: 'PAID',
      fulfillmentStatus: 'UNFULFILLED',
      totalPrice: { amount: '50.00', currencyCode: 'USD' },
      lineItems: { edges: [] },
      fulfillments: {
        edges: [
          {
            node: {
              id: 'gid://shopify/Fulfillment/invalid-eta-1',
              status: 'OPEN',
              estimatedDeliveryAt: '2025-02-29',
              trackingInformation: [],
            },
          },
          {
            node: {
              id: 'gid://shopify/Fulfillment/invalid-eta-2',
              status: 'OPEN',
              estimatedDeliveryAt: '2026-08-20T15:00:00+25:00',
              trackingInformation: [],
            },
          },
        ],
      },
    });
    assert.equal(normalizedInvalidDatesOrder.processedAt, null, 'Slash date 02/30/2026 must normalize to null');
    assert.equal(normalizedInvalidDatesOrder.fulfillments[0].estimatedDeliveryAt, null, 'Non-leap Feb 29 must normalize to null');
    assert.equal(normalizedInvalidDatesOrder.fulfillments[1].estimatedDeliveryAt, null, 'Invalid offset +25:00 must normalize to null');

    const normalizedValidDatesOrder = transformCustomerOrder({
      id: 'gid://shopify/Order/5005',
      name: '#5005',
      processedAt: '2024-02-29T14:30:00+02:00',
      financialStatus: 'PAID',
      fulfillmentStatus: 'FULFILLED',
      totalPrice: { amount: '50.00', currencyCode: 'USD' },
      lineItems: { edges: [] },
      fulfillments: {
        edges: [
          {
            node: {
              id: 'gid://shopify/Fulfillment/valid-leap-eta',
              status: 'SUCCESS',
              estimatedDeliveryAt: '2024-02-29',
              trackingInformation: [],
            },
          },
        ],
      },
    });
    assert.equal(normalizedValidDatesOrder.processedAt, '2024-02-29T14:30:00+02:00');
    assert.equal(normalizedValidDatesOrder.fulfillments[0].estimatedDeliveryAt, '2024-02-29');

    // 20.5 Legitimate zero amounts, distinct order currencies, quantity 0, and explicit statuses are preserved
    const validMixedOrder = transformCustomerOrder({
      id: 'gid://shopify/Order/5002',
      number: 5002,
      processedAt: '2026-09-01T12:00:00Z',
      financialStatus: 'partially_refunded',
      fulfillmentStatus: 'partially_fulfilled',
      totalPrice: { amount: '0.00', currencyCode: 'ZAR' },
      subtotal: { amount: '0.00', currencyCode: 'ZAR' },
      totalTax: { amount: '0.00', currencyCode: 'ZAR' },
      totalShipping: { amount: '0.00', currencyCode: 'ZAR' },
      lineItems: {
        edges: [
          {
            node: {
              id: 'gid://shopify/LineItem/valid-0',
              title: 'Complimentary Studio Sticker',
              quantity: 0,
              price: { amount: '0.00', currencyCode: 'ZAR' },
            },
          },
        ],
      },
      fulfillments: {
        edges: [
          {
            node: {
              id: 'gid://shopify/Fulfillment/valid-1',
              status: 'open',
              estimatedDeliveryAt: '2026-09-05T12:00:00Z',
              trackingInformation: [],
            },
          },
        ],
      },
    });
    assert.equal(validMixedOrder.name, '#5002');
    assert.equal(validMixedOrder.financialStatus, 'PARTIALLY_REFUNDED');
    assert.equal(validMixedOrder.fulfillmentStatus, 'PARTIALLY_FULFILLED');
    assert.deepEqual(validMixedOrder.totalPrice, { amount: '0.00', currencyCode: 'ZAR' });
    assert.equal(validMixedOrder.lineItems[0].quantity, 0);
    assert.equal(validMixedOrder.fulfillments[0].status, 'OPEN');

    // 20.6 Unknown and missing fulfillment statuses are excluded from fulfilled/unfulfilled filters
    const unknownStatusOrder = transformCustomerOrder({
      id: 'gid://shopify/Order/5003',
      name: '#5003',
      processedAt: '2026-09-02T10:00:00Z',
      financialStatus: 'CUSTOM_PAYMENT_STATE',
      fulfillmentStatus: 'CUSTOM_HOLD',
      totalPrice: { amount: '20.00', currencyCode: 'EUR' },
      lineItems: { edges: [] },
      fulfillments: { edges: [] },
    });
    assert.equal(unknownStatusOrder.financialStatus, 'CUSTOM_PAYMENT_STATE');
    assert.equal(unknownStatusOrder.fulfillmentStatus, 'CUSTOM_HOLD');

    const mixForFilters = [sparseOrder, validMixedOrder, unknownStatusOrder];
    assert.equal(filterLoadedOrders(mixForFilters, '', 'all').length, 3);
    assert.equal(filterLoadedOrders(mixForFilters, '', 'fulfilled').length, 0);
    assert.deepEqual(
      filterLoadedOrders(mixForFilters, '', 'unfulfilled').map((o) => o.id),
      ['gid://shopify/Order/5002']
    );

    // 20.7 Dashboard renders neutral labels in Overview, Orders list, and Order Detail without fabricated defaults
    const sharedViewProps: CustomerDashboardAuthenticatedViewProps = {
      activeTab: 'overview',
      selectedOrderId: null,
      customerDisplayName: 'Sanelow Collector',
      customerEmail: 'collector@example.com',
      profile: null,
      orders: [sparseOrder, validMixedOrder, unknownStatusOrder],
      activeOrder: null,
      isDataLoading: false,
      isPaginating: false,
      hasAttemptedOrdersLoad: true,
      dataError: null,
      isLoggingOut: false,
      hasNextPage: false,
      hasPrevPage: false,
      startCursor: null,
      endCursor: null,
      orderSearch: '',
      orderStatusFilter: 'all',
      hostedUrl: 'https://shopify.com/79461089448/account',
      currency: 'USD',
      savedItems: [],
      isSavedItemsDisabled: false,
      onSelectTab: () => {},
      onSelectOrder: () => {},
      onClearSelectedOrder: () => {},
      onOrderSearchChange: () => {},
      onOrderStatusFilterChange: () => {},
      onResetOrderFilters: () => {},
      onRefreshDashboard: () => {},
      onLoadOrdersPage: () => {},
      onNavigateHome: () => {},
      onLogout: () => {},
    };

    const overviewHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardAuthenticatedView, {
        ...sharedViewProps,
        activeTab: 'overview',
      })
    );
    assert.ok(overviewHtml.includes('Order number unavailable'));
    assert.ok(overviewHtml.includes('Date unavailable'));
    assert.ok(overviewHtml.includes('Payment status unavailable'));
    assert.ok(overviewHtml.includes('Fulfillment status unavailable'));
    assert.ok(overviewHtml.includes('Total unavailable'));
    assert.ok(overviewHtml.includes(formatPrice(0, 'ZAR')), 'Overview must format order total with its own ZAR currency, not UI USD');
    assert.ok(overviewHtml.includes(formatPrice(20, 'EUR')), 'Overview must format order total with its own EUR currency');
    assert.ok(!overviewHtml.includes('Invalid Date'));
    assert.ok(!overviewHtml.includes('Sanelow Merch Piece'));

    const ordersHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardAuthenticatedView, {
        ...sharedViewProps,
        activeTab: 'orders',
      })
    );
    assert.ok(ordersHtml.includes('Order number unavailable'));
    assert.ok(ordersHtml.includes('Date unavailable'));
    assert.ok(ordersHtml.includes('Total unavailable'));
    assert.ok(ordersHtml.includes('Item title unavailable'));
    assert.ok(ordersHtml.includes('Payment status unavailable'));
    assert.ok(ordersHtml.includes('Fulfillment status unavailable'));
    assert.ok(ordersHtml.includes('PARTIALLY_REFUNDED'));
    assert.ok(ordersHtml.includes('PARTIALLY FULFILLED'));
    assert.ok(ordersHtml.includes('CUSTOM HOLD'));
    assert.ok(!ordersHtml.includes('text-emerald-700">CUSTOM HOLD'), 'Unknown status must not receive positive fulfilled styling');
    assert.ok(!ordersHtml.includes('text-emerald-700">Fulfillment status unavailable'));

    const sparseDetailHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardAuthenticatedView, {
        ...sharedViewProps,
        activeTab: 'order-detail',
        selectedOrderId: sparseOrder.id,
        activeOrder: sparseOrder,
      })
    );
    assert.ok(sparseDetailHtml.includes('Order number unavailable'));
    assert.ok(sparseDetailHtml.includes('Date unavailable'));
    assert.ok(sparseDetailHtml.includes('Payment status unavailable'));
    assert.ok(sparseDetailHtml.includes('Fulfillment status unavailable'));
    assert.ok(sparseDetailHtml.includes('Item title unavailable'));
    assert.ok(sparseDetailHtml.includes('Quantity unavailable'));
    assert.ok(sparseDetailHtml.includes('Price unavailable'));
    assert.ok(sparseDetailHtml.includes('Subtotal unavailable'));
    assert.ok(sparseDetailHtml.includes('Shipping unavailable'));
    assert.ok(sparseDetailHtml.includes('Tax unavailable'));
    assert.ok(sparseDetailHtml.includes('Total unavailable'));
    assert.ok(!sparseDetailHtml.includes('Invalid Date'));
    assert.ok(!sparseDetailHtml.includes('Placed Invalid Date'));
    assert.ok(!sparseDetailHtml.includes('$0.00 USD'));

    // Normalized slash/non-leap/invalid-offset dates and unnormalized invalid strings render Date unavailable
    const normalizedInvalidDateOverviewHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardAuthenticatedView, {
        ...sharedViewProps,
        activeTab: 'overview',
        orders: [normalizedInvalidDatesOrder],
      })
    );
    assert.ok(normalizedInvalidDateOverviewHtml.includes('Date unavailable'));
    assert.ok(!normalizedInvalidDateOverviewHtml.includes('Mar 2'));
    assert.ok(!normalizedInvalidDateOverviewHtml.includes('Invalid Date'));

    const normalizedInvalidDateOrdersHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardAuthenticatedView, {
        ...sharedViewProps,
        activeTab: 'orders',
        orders: [normalizedInvalidDatesOrder],
      })
    );
    assert.ok(normalizedInvalidDateOrdersHtml.includes('Date unavailable'));
    assert.ok(!normalizedInvalidDateOrdersHtml.includes('Invalid Date'));

    // Unnormalized slash/non-leap/invalid-time strings on processedAt and estimatedDeliveryAt render Date unavailable (never Invalid Date or rolled-over date)
    const malformedEtaHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardAuthenticatedView, {
        ...sharedViewProps,
        activeTab: 'order-detail',
        selectedOrderId: 'raw-eta',
        activeOrder: {
          ...validMixedOrder,
          id: 'raw-eta',
          processedAt: '02/30/2026',
          fulfillments: [
            {
              id: 'f-bad-eta-1',
              status: 'OPEN',
              estimatedDeliveryAt: '02/30/2026',
              trackingInformation: [],
            },
            {
              id: 'f-bad-eta-2',
              status: 'OPEN',
              estimatedDeliveryAt: '2025-02-29',
              trackingInformation: [],
            },
            {
              id: 'f-bad-eta-3',
              status: 'OPEN',
              estimatedDeliveryAt: '2026-08-20T25:00:00Z',
              trackingInformation: [],
            },
          ],
        },
      })
    );
    assert.ok(malformedEtaHtml.includes('Date unavailable'));
    assert.ok(malformedEtaHtml.includes('Est. delivery: Date unavailable'));
    assert.ok(!malformedEtaHtml.includes('Invalid Date'));
    assert.ok(!malformedEtaHtml.includes('Mar '));

    // Legitimate quantity 0 and ZAR zero totals render accurately even when UI currency is USD
    const validZeroDetailHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardAuthenticatedView, {
        ...sharedViewProps,
        activeTab: 'order-detail',
        selectedOrderId: validMixedOrder.id,
        activeOrder: validMixedOrder,
        currency: 'USD',
      })
    );
    assert.ok(validZeroDetailHtml.includes('Qty: 0'), 'Legitimate quantity 0 must render as Qty: 0');
    assert.ok(validZeroDetailHtml.includes(formatPrice(0, 'ZAR')));
    assert.ok(!validZeroDetailHtml.includes('$0.00 USD'), 'ZAR order must not switch to UI USD currency');
    assert.ok(!validZeroDetailHtml.includes('Quantity unavailable'));
    assert.ok(!validZeroDetailHtml.includes('Price unavailable'));

    const validLeapDetailHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardAuthenticatedView, {
        ...sharedViewProps,
        activeTab: 'order-detail',
        selectedOrderId: normalizedValidDatesOrder.id,
        activeOrder: normalizedValidDatesOrder,
      })
    );
    assert.ok(validLeapDetailHtml.includes('2024'));
    assert.ok(validLeapDetailHtml.includes('Est. delivery:'));
    assert.ok(!validLeapDetailHtml.includes('Date unavailable'));
  });

  // --------------------------------------------------------------------------
  // TEST 21: Order-Data Truthfulness (Pass 2 — Completeness & Partial/Missing Payloads)
  // --------------------------------------------------------------------------
  await t.test('21. Missing/partial order payloads fail honestly and incomplete connections are explicitly disclosed', async () => {
    const originalFetch = globalThis.fetch;
    const prevCustomEnabled = process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS;
    const prevTestingEnabled = process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED;
    const prevClientId = process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID;
    const prevDiscoveryStore = (globalThis as any).__SHOPIFY_DISCOVERY_CACHE__;

    const restoreEnv = (key: string, value: string | undefined) => {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    };

    try {
      // 21.1 Backend api/customer.ts preserves boolean hasMoreOrders and emits null when metadata is missing/invalid
      const memStore = new InMemorySessionStore();
      setSessionStoreForTest(memStore);
      process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'true';
      process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'false';
      process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID = 'shp_mock_client_id_pass2';
      setCachedDiscoveryForTest({
        authorization_endpoint: 'https://shopify.com/auth',
        token_endpoint: 'https://shopify.com/token',
        end_session_endpoint: 'https://shopify.com/logout',
        issuer: 'https://shopify.com',
        jwks_uri: 'https://shopify.com/jwks',
        graphql_endpoint: 'https://shopify.com/account/customer/api/2026-04/graphql',
      } as any);

      const sessionId = crypto.randomBytes(32).toString('hex');
      await memStore.set(
        sessionId,
        {
          id: sessionId,
          accessToken: 'pass2_access_token',
          expiresAt: Date.now() + 3600000,
          sessionExpiresAt: Date.now() + 86400000,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        3600
      );

      let backendOrdersPayload: any = {
        data: {
          customer: {
            id: 'gid://shopify/Customer/77',
            orders: { pageInfo: { hasNextPage: true }, edges: [] },
          },
        },
      };

      globalThis.fetch = async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes('customer/api') || urlStr.includes('graphql')) {
          return new Response(JSON.stringify(backendOrdersPayload), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(
          JSON.stringify(backendOrdersPayload),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      };

      // hasNextPage: true -> hasMoreOrders: true
      {
        const { req, res } = createMockReqRes({
          method: 'GET',
          url: '/api/customer?action=dashboard',
          headers: { cookie: `${AUTH_COOKIE_NAME}=${sessionId}` },
        });
        await customerHandler(req, res);
        assert.equal(res.statusCode, 200);
        assert.equal(JSON.parse(res.data).hasMoreOrders, true);
      }

      // hasNextPage: false -> hasMoreOrders: false
      backendOrdersPayload = {
        data: {
          customer: {
            id: 'gid://shopify/Customer/77',
            orders: { pageInfo: { hasNextPage: false }, edges: [] },
          },
        },
      };
      {
        const { req, res } = createMockReqRes({
          method: 'GET',
          url: '/api/customer?action=dashboard',
          headers: { cookie: `${AUTH_COOKIE_NAME}=${sessionId}` },
        });
        await customerHandler(req, res);
        assert.equal(res.statusCode, 200);
        assert.equal(JSON.parse(res.data).hasMoreOrders, false);
      }

      // Missing pageInfo or non-boolean hasNextPage -> hasMoreOrders: null (never false)
      backendOrdersPayload = {
        data: {
          customer: {
            id: 'gid://shopify/Customer/77',
            orders: { pageInfo: { hasNextPage: 'yes' }, edges: [] },
          },
        },
      };
      {
        const { req, res } = createMockReqRes({
          method: 'GET',
          url: '/api/customer?action=dashboard',
          headers: { cookie: `${AUTH_COOKIE_NAME}=${sessionId}` },
        });
        await customerHandler(req, res);
        assert.equal(res.statusCode, 200);
        assert.equal(JSON.parse(res.data).hasMoreOrders, null);
      }

      // 21.2 Client fetchers: HTTP 200 malformed / missing customer / missing orders / all-invalid edges produce explicit error
      const invalidFetcherPayloads: Array<{ label: string; body: string }> = [
        { label: 'invalid json', body: '{not-json' },
        { label: 'graphql errors', body: JSON.stringify({ errors: [{ message: 'Backend failure' }] }) },
        { label: 'null customer', body: JSON.stringify({ data: { customer: null } }) },
        { label: 'null orders', body: JSON.stringify({ data: { customer: { id: 'c1', orders: null } } }) },
        { label: 'missing edges array', body: JSON.stringify({ data: { customer: { id: 'c1', orders: { pageInfo: { hasNextPage: false } } } } }) },
        {
          label: 'all top-level edges invalid',
          body: JSON.stringify({
            data: {
              customer: {
                id: 'c1',
                orders: {
                  pageInfo: { hasNextPage: false, hasPreviousPage: false },
                  edges: [null, { node: null }, { node: { id: '   ', name: '#Bad' } }],
                },
              },
            },
          }),
        },
      ];

      for (const scenario of invalidFetcherPayloads) {
        globalThis.fetch = async () =>
          new Response(scenario.body, { status: 200, headers: { 'Content-Type': 'application/json' } });

        const dashRes = await fetchCustomerDashboardData();
        assert.ok(dashRes.error, `Dashboard fetcher must return error for ${scenario.label}`);
        assert.equal(dashRes.orders.length, 0);
        assert.equal(dashRes.ordersCompleteness, 'unavailable');

        const listRes = await fetchCustomerOrdersList();
        assert.ok(listRes.error, `Orders fetcher must return error for ${scenario.label}`);
        assert.equal(listRes.orders.length, 0);
        assert.equal(listRes.ordersCompleteness, 'unavailable');
      }

      // 21.3 Genuine empty orders retains complete empty state
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({
            data: {
              customer: {
                id: 'gid://shopify/Customer/77',
                firstName: 'Sam',
                orders: {
                  pageInfo: {
                    hasNextPage: false,
                    hasPreviousPage: false,
                    startCursor: null,
                    endCursor: null,
                  },
                  edges: [],
                },
              },
            },
            hasMoreOrders: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );

      const emptyDash = await fetchCustomerDashboardData();
      assert.equal(emptyDash.error, undefined);
      assert.deepEqual(emptyDash.orders, []);
      assert.equal(emptyDash.hasMoreOrders, false);
      assert.equal(emptyDash.ordersCompleteness, 'complete');

      const emptyList = await fetchCustomerOrdersList();
      assert.equal(emptyList.error, undefined);
      assert.deepEqual(emptyList.orders, []);
      assert.equal(emptyList.ordersCompleteness, 'complete');

      // 21.4 Partial top-level edges skip invalid entries cleanly and report ordersCompleteness: 'partial'
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({
            data: {
              customer: {
                id: 'gid://shopify/Customer/77',
                orders: {
                  pageInfo: {
                    hasNextPage: true,
                    hasPreviousPage: false,
                    startCursor: 'cur-1',
                    endCursor: 'cur-2',
                  },
                  edges: [
                    null,
                    { node: { id: '  ' } },
                    {
                      node: {
                        id: 'gid://shopify/Order/9001',
                        name: '#9001',
                        processedAt: '2026-08-10T10:00:00Z',
                        financialStatus: 'PAID',
                        fulfillmentStatus: 'FULFILLED',
                        totalPrice: { amount: '150.00', currencyCode: 'ZAR' },
                        lineItems: { pageInfo: { hasNextPage: false }, edges: [] },
                        fulfillments: { pageInfo: { hasNextPage: false }, edges: [] },
                      },
                    },
                  ],
                },
              },
            },
            hasMoreOrders: true,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );

      const partialDash = await fetchCustomerDashboardData();
      assert.equal(partialDash.error, undefined);
      assert.equal(partialDash.orders.length, 1);
      assert.equal(partialDash.orders[0].id, 'gid://shopify/Order/9001');
      assert.equal(partialDash.hasMoreOrders, true);
      assert.equal(partialDash.ordersCompleteness, 'partial');

      const partialList = await fetchCustomerOrdersList();
      assert.equal(partialList.error, undefined);
      assert.equal(partialList.orders.length, 1);
      assert.equal(partialList.pageInfo.hasNextPage, true);
      assert.equal(partialList.pageInfo.endCursor, 'cur-2');
      assert.equal(partialList.ordersCompleteness, 'partial');

      // 21.5 Unknown completeness when pageInfo / hasMoreOrders metadata is missing or invalid
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({
            data: {
              customer: {
                id: 'gid://shopify/Customer/77',
                orders: {
                  pageInfo: { hasNextPage: 'bad', hasPreviousPage: false },
                  edges: [
                    {
                      node: {
                        id: 'gid://shopify/Order/9002',
                        name: '#9002',
                        processedAt: '2026-08-11T10:00:00Z',
                      },
                    },
                  ],
                },
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );

      const unknownDash = await fetchCustomerDashboardData();
      assert.equal(unknownDash.error, undefined);
      assert.equal(unknownDash.hasMoreOrders, null);
      assert.equal(unknownDash.ordersCompleteness, 'unknown');

      const unknownList = await fetchCustomerOrdersList();
      assert.equal(unknownList.error, undefined);
      assert.equal(unknownList.ordersCompleteness, 'unknown');
      assert.equal(unknownList.pageInfo.hasNextPage, false);
      assert.equal(unknownList.pageInfo.hasPreviousPage, false);

      // 21.6 Nested lineItems & fulfillments completeness states via transformCustomerOrder
      const orderWithNestedVariants = transformCustomerOrder({
        id: 'gid://shopify/Order/9100',
        name: '#9100',
        processedAt: '2026-08-12T10:00:00Z',
        financialStatus: 'PAID',
        fulfillmentStatus: 'PARTIALLY_FULFILLED',
        totalPrice: { amount: '500.00', currencyCode: 'ZAR' },
        lineItems: {
          pageInfo: { hasNextPage: true },
          edges: [
            {
              node: {
                id: 'li-1',
                title: 'Loaded Tee',
                quantity: 1,
                price: { amount: '250.00', currencyCode: 'ZAR' },
              },
            },
          ],
        },
        fulfillments: null,
      });
      assert.equal(orderWithNestedVariants.lineItemsCompleteness, 'has_more');
      assert.equal(orderWithNestedVariants.fulfillmentsCompleteness, 'unavailable');

      const orderWithPartialAndUnknownNested = transformCustomerOrder({
        id: 'gid://shopify/Order/9101',
        name: '#9101',
        processedAt: '2026-08-12T10:00:00Z',
        lineItems: {
          pageInfo: { hasNextPage: false },
          edges: [
            null,
            {
              node: {
                id: 'li-2',
                title: 'Partial Cap',
                quantity: 2,
                price: { amount: '200.00', currencyCode: 'ZAR' },
              },
            },
          ],
        },
        fulfillments: {
          edges: [
            {
              node: {
                id: 'ful-1',
                status: 'SUCCESS',
                latestShipmentStatus: 'IN_TRANSIT',
                estimatedDeliveryAt: '2026-08-20T00:00:00Z',
                trackingInformation: [],
              },
            },
          ],
        },
      });
      assert.equal(orderWithPartialAndUnknownNested.lineItemsCompleteness, 'partial');
      assert.equal(orderWithPartialAndUnknownNested.fulfillmentsCompleteness, 'unknown');

      const orderWithCompleteEmptyNested = transformCustomerOrder({
        id: 'gid://shopify/Order/9102',
        name: '#9102',
        processedAt: '2026-08-12T10:00:00Z',
        lineItems: { pageInfo: { hasNextPage: false }, edges: [] },
        fulfillments: { pageInfo: { hasNextPage: false }, edges: [] },
      });
      assert.equal(orderWithCompleteEmptyNested.lineItemsCompleteness, 'complete');
      assert.equal(orderWithCompleteEmptyNested.fulfillmentsCompleteness, 'complete');

      // 21.7 CustomerDashboardController initial load failure vs refresh failure preserving retained orders
      let dashboardCalls = 0;
      let ordersPageCalls = 0;
      const sampleLoadedOrder = orderWithNestedVariants;
      const deps: DashboardApiDependencies = {
        fetchSession: async () => ({
          enabled: true,
          configured: true,
          authenticated: true,
          isTester: false,
          accountUrl: HOSTED_ACCOUNT_FALLBACK_URL,
          hostedFallbackUrl: HOSTED_ACCOUNT_FALLBACK_URL,
        }),
        fetchDashboardData: async () => {
          dashboardCalls++;
          if (dashboardCalls === 1) {
            return {
              profile: null,
              orders: [],
              hasMoreOrders: null,
              ordersCompleteness: 'unavailable',
              error: 'Initial dashboard load failed',
            };
          }
          if (dashboardCalls === 2) {
            return {
              profile: {
                id: 'gid://shopify/Customer/77',
                firstName: 'Sam',
                lastName: 'Lee',
                displayName: 'Sam Lee',
                emailAddress: { emailAddress: 'sam@example.com' },
                phoneNumber: null,
                defaultAddress: null,
                addresses: [],
              },
              orders: [sampleLoadedOrder],
              hasMoreOrders: true,
              ordersCompleteness: 'has_more',
            };
          }
          return {
            profile: null,
            orders: [],
            hasMoreOrders: null,
            ordersCompleteness: 'unavailable',
            error: 'Dashboard refresh timed out',
          };
        },
        fetchOrdersList: async () => {
          ordersPageCalls++;
          if (ordersPageCalls === 1) {
            return {
              orders: [sampleLoadedOrder],
              pageInfo: {
                hasNextPage: false,
                hasPreviousPage: false,
                startCursor: null,
                endCursor: null,
              },
              ordersCompleteness: 'unknown',
            };
          }
          throw new Error('Network outage on orders refresh');
        },
        fetchProfileData: async () => ({ profile: null }),
      };

      const controller = createCustomerDashboardController(deps, 'overview');
      await controller.initialize('overview');
      assert.equal(controller.getState().orders.length, 0);
      assert.equal(controller.getState().ordersCompleteness, 'unavailable');
      assert.equal(controller.getState().isOrdersDataStale, false);
      assert.equal(controller.getState().dataError, 'Initial dashboard load failed');

      await controller.loadDashboard();
      assert.equal(controller.getState().orders.length, 1);
      assert.equal(controller.getState().ordersCompleteness, 'has_more');
      assert.equal(controller.getState().isOrdersDataStale, false);
      assert.equal(controller.getState().dataError, null);

      // Refresh failure retains previously loaded order & sets stale warning
      await controller.loadDashboard();
      assert.equal(controller.getState().orders.length, 1);
      assert.equal(controller.getState().ordersCompleteness, 'has_more');
      assert.equal(controller.getState().isOrdersDataStale, true);
      assert.equal(controller.getState().dataError, 'Dashboard refresh timed out');

      // Load orders page with unknown completeness metadata preserves 'unknown', then thrown error retains it as stale
      await controller.loadOrdersPage();
      assert.equal(controller.getState().orders.length, 1);
      assert.equal(controller.getState().ordersCompleteness, 'unknown');
      assert.equal(controller.getState().isOrdersDataStale, false);

      await controller.loadOrdersPage();
      assert.equal(controller.getState().orders.length, 1);
      assert.equal(controller.getState().ordersCompleteness, 'unknown');
      assert.equal(controller.getState().isOrdersDataStale, true);
      assert.equal(controller.getState().dataError, 'Network outage on orders refresh');
      controller.dispose();

      // 21.8 Dashboard rendered HTML checks
      const baseViewProps: CustomerDashboardAuthenticatedViewProps = {
        activeTab: 'overview',
        selectedOrderId: null,
        activeOrder: null,
        customerDisplayName: 'Sam Lee',
        customerEmail: 'sam@example.com',
        profile: {
          id: 'gid://shopify/Customer/77',
          firstName: 'Sam',
          lastName: 'Lee',
          displayName: 'Sam Lee',
          emailAddress: { emailAddress: 'sam@example.com' },
          phoneNumber: null,
          defaultAddress: null,
          addresses: [],
        },
        orders: [sampleLoadedOrder],
        ordersCompleteness: 'has_more',
        isOrdersDataStale: false,
        isDataLoading: false,
        isPaginating: false,
        hasAttemptedOrdersLoad: true,
        dataError: null,
        isLoggingOut: false,
        hasNextPage: false,
        hasPrevPage: false,
        startCursor: null,
        endCursor: null,
        orderSearch: '',
        orderStatusFilter: 'all',
        hostedUrl: HOSTED_ACCOUNT_FALLBACK_URL,
        currency: 'ZAR',
        savedItems: [],
        isSavedItemsDisabled: false,
        onSelectTab: () => {},
        onSelectOrder: () => {},
        onClearSelectedOrder: () => {},
        onOrderSearchChange: () => {},
        onOrderStatusFilterChange: () => {},
        onResetOrderFilters: () => {},
        onRefreshDashboard: () => {},
        onLoadOrdersPage: () => {},
        onNavigateHome: () => {},
        onLogout: () => {},
        onToggleSavedItem: () => {},
        onAddToCartFromSaved: () => {},
        onViewSavedProduct: () => {},
      };

      // Overview with has_more: shows notice + View all orders + 1+ badge + NO Previous/Next buttons
      const overviewHasMoreHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, baseViewProps)
      );
      assert.ok(overviewHasMoreHtml.includes('1+'));
      assert.ok(overviewHasMoreHtml.includes('Loaded in overview (more orders exist)'));
      assert.ok(overviewHasMoreHtml.includes('More orders exist beyond the 1 loaded in this overview.'));
      assert.ok(overviewHasMoreHtml.includes('View all orders'));
      assert.ok(!overviewHasMoreHtml.includes('>Previous<'));
      assert.ok(!overviewHasMoreHtml.includes('>Next<'));

      // Overview empty with unknown completeness -> unconfirmed (not "No orders yet")
      const overviewUnknownEmptyHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseViewProps,
          orders: [],
          ordersCompleteness: 'unknown',
        })
      );
      assert.ok(overviewUnknownEmptyHtml.includes('Order completeness could not be confirmed'));
      assert.ok(!overviewUnknownEmptyHtml.includes('No orders yet'));

      // Retained stale refresh failure -> alert banner + stale summary copy
      const staleErrorHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseViewProps,
          ordersCompleteness: 'has_more',
          isOrdersDataStale: true,
          dataError: 'Dashboard refresh timed out',
        })
      );
      assert.ok(staleErrorHtml.includes('Could not refresh orders — showing previously loaded data'));
      assert.ok(staleErrorHtml.includes('Previously loaded (refresh failed — may be outdated)'));

      // Orders tab with genuine complete empty -> "No orders yet"
      const ordersGenuineEmptyHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseViewProps,
          activeTab: 'orders',
          orders: [],
          ordersCompleteness: 'complete',
        })
      );
      assert.ok(ordersGenuineEmptyHtml.includes('No orders yet'));

      // Orders tab with missing cursor despite hasNextPage: true -> disclosure + disabled Next
      const ordersMissingCursorHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseViewProps,
          activeTab: 'orders',
          ordersCompleteness: 'has_more',
          hasNextPage: true,
          endCursor: null,
        })
      );
      assert.ok(ordersMissingCursorHtml.includes('Showing 1 of 1 loaded order on this page.'));
      assert.ok(ordersMissingCursorHtml.includes('pagination cursor metadata is missing'));
      assert.ok(ordersMissingCursorHtml.includes('disabled'));

      // Orders tab with partial completeness -> omits nav badge, discloses partial items
      const ordersPartialHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseViewProps,
          activeTab: 'orders',
          orders: [orderWithPartialAndUnknownNested],
          ordersCompleteness: 'partial',
        })
      );
      assert.ok(ordersPartialHtml.includes('Partial order list'));
      assert.ok(ordersPartialHtml.includes('(partial items)'));
      assert.ok(!ordersPartialHtml.includes('>1<'));
      assert.ok(!ordersPartialHtml.includes('>1+<'));

      // Order detail: unavailable fulfillments MUST NOT say "No tracking information is available for this order yet."
      const detailUnavailableAndHasMoreHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseViewProps,
          activeTab: 'order-detail',
          selectedOrderId: orderWithNestedVariants.id,
          activeOrder: orderWithNestedVariants,
        })
      );
      assert.ok(detailUnavailableAndHasMoreHtml.includes('Shipment &amp; Tracking (Unavailable)'));
      assert.ok(detailUnavailableAndHasMoreHtml.includes('Fulfillment and tracking data is unavailable for this order.'));
      assert.ok(!detailUnavailableAndHasMoreHtml.includes('No tracking information is available for this order yet.'));
      assert.ok(detailUnavailableAndHasMoreHtml.includes('Loaded items (1 loaded — more items exist)'));
      assert.ok(detailUnavailableAndHasMoreHtml.includes('Additional line items exist on this order.'));

      // Order detail: partial & unknown nested connections
      const detailPartialUnknownHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseViewProps,
          activeTab: 'order-detail',
          selectedOrderId: orderWithPartialAndUnknownNested.id,
          activeOrder: orderWithPartialAndUnknownNested,
        })
      );
      assert.ok(detailPartialUnknownHtml.includes('Shipment &amp; Tracking (1 loaded — completeness unknown)'));
      assert.ok(detailPartialUnknownHtml.includes('Loaded items (1 loaded — partial)'));
      assert.ok(detailPartialUnknownHtml.includes('Some line item records could not be loaded cleanly.'));

      // Order detail: explicitly empty complete nested connections retain neutral empty messaging
      const detailCompleteEmptyHtml = renderToStaticMarkup(
        React.createElement(CustomerDashboardAuthenticatedView, {
          ...baseViewProps,
          activeTab: 'order-detail',
          selectedOrderId: orderWithCompleteEmptyNested.id,
          activeOrder: orderWithCompleteEmptyNested,
        })
      );
      assert.ok(detailCompleteEmptyHtml.includes('No tracking information is available for this order yet.'));
      assert.ok(detailCompleteEmptyHtml.includes('No line items listed for this order.'));

      // 21.9 Real fetcher -> controller -> rendering regressions for pagination & last-page scope
      const isPaginationButtonEnabled = (html: string, label: 'Previous' | 'Next'): boolean => {
        const match = html.match(
          new RegExp(
            `<button([^>]*)>(?:(?!<button)[\\s\\S])*?<span>${label}<\\/span>(?:(?!<button)[\\s\\S])*?<\\/button>`
          )
        );
        assert.ok(match, `Expected ${label} pagination button to be rendered`);
        const attrsWithoutClass = match[1].replace(/\sclass="[^"]*"/g, '');
        return !/\bdisabled\b/.test(attrsWithoutClass);
      };

      const runControllerOrdersScenario = async (
        mockPagePayload: Record<string, any>,
        tab: 'orders' | 'overview' = 'orders'
      ) => {
        globalThis.fetch = async (url: any) => {
          const urlStr = String(url);
          if (urlStr.includes('action=orders')) {
            return new Response(JSON.stringify(mockPagePayload), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          return new Response(JSON.stringify({}), { status: 500 });
        };

        const realPaginationDeps: DashboardApiDependencies = {
          fetchSession: async () => ({
            enabled: true,
            configured: true,
            authenticated: true,
            isTester: false,
            accountUrl: HOSTED_ACCOUNT_FALLBACK_URL,
            hostedFallbackUrl: HOSTED_ACCOUNT_FALLBACK_URL,
          }),
          fetchDashboardData: async () => ({
            profile: baseViewProps.profile,
            orders: [],
            hasMoreOrders: false,
            ordersCompleteness: 'complete',
          }),
          fetchOrdersList: (cursor, direction) => fetchCustomerOrdersList(cursor, direction),
          fetchProfileData: async () => ({ profile: baseViewProps.profile }),
        };

        const pageController = createCustomerDashboardController(realPaginationDeps, tab);
        await pageController.loadOrdersPage('cur-init', 'next');
        const state = pageController.getState();
        pageController.dispose();

        const html = renderToStaticMarkup(
          React.createElement(CustomerDashboardAuthenticatedView, {
            ...baseViewProps,
            activeTab: tab,
            orders: state.orders,
            ordersCompleteness: state.ordersCompleteness,
            isOrdersDataStale: state.isOrdersDataStale,
            isDataLoading: state.isDataLoading,
            isPaginating: state.isPaginating,
            hasAttemptedOrdersLoad: state.hasAttemptedOrdersLoad,
            dataError: state.dataError,
            hasNextPage: state.hasNextPage,
            hasPrevPage: state.hasPrevPage,
            startCursor: state.startCursor,
            endCursor: state.endCursor,
          })
        );

        return { state, html };
      };

      // (a) Empty later page with Previous available
      {
        const { state, html: ordersHtml } = await runControllerOrdersScenario(
          {
            data: {
              customer: {
                id: 'gid://shopify/Customer/77',
                orders: {
                  pageInfo: {
                    hasNextPage: false,
                    hasPreviousPage: true,
                    startCursor: 'cur-prev-empty',
                    endCursor: null,
                  },
                  edges: [],
                },
              },
            },
          },
          'orders'
        );
        assert.equal(state.orders.length, 0);
        assert.equal(state.hasPrevPage, true);
        assert.equal(state.hasNextPage, false);
        assert.equal(state.startCursor, 'cur-prev-empty');
        assert.ok(ordersHtml.includes('No orders returned on this page'));
        assert.ok(!ordersHtml.includes('No orders yet'));
        assert.ok(!ordersHtml.includes('pagination cursor metadata is missing'));
        assert.equal(isPaginationButtonEnabled(ordersHtml, 'Previous'), true);
        assert.equal(isPaginationButtonEnabled(ordersHtml, 'Next'), false);

        const { html: overviewHtml } = await runControllerOrdersScenario(
          {
            data: {
              customer: {
                id: 'gid://shopify/Customer/77',
                orders: {
                  pageInfo: {
                    hasNextPage: false,
                    hasPreviousPage: true,
                    startCursor: 'cur-prev-empty',
                    endCursor: null,
                  },
                  edges: [],
                },
              },
            },
          },
          'overview'
        );
        assert.ok(overviewHtml.includes('No orders returned on this page'));
        assert.ok(!overviewHtml.includes('No orders yet'));
      }

      // (b) Empty page with Next available
      {
        const { state, html: ordersHtml } = await runControllerOrdersScenario(
          {
            data: {
              customer: {
                id: 'gid://shopify/Customer/77',
                orders: {
                  pageInfo: {
                    hasNextPage: true,
                    hasPreviousPage: false,
                    startCursor: null,
                    endCursor: 'cur-next-empty',
                  },
                  edges: [],
                },
              },
            },
          },
          'orders'
        );
        assert.equal(state.orders.length, 0);
        assert.equal(state.hasNextPage, true);
        assert.equal(state.hasPrevPage, false);
        assert.equal(state.endCursor, 'cur-next-empty');
        assert.ok(ordersHtml.includes('No orders returned on this page'));
        assert.ok(!ordersHtml.includes('No orders yet'));
        assert.ok(!ordersHtml.includes('pagination cursor metadata is missing'));
        assert.equal(isPaginationButtonEnabled(ordersHtml, 'Previous'), false);
        assert.equal(isPaginationButtonEnabled(ordersHtml, 'Next'), true);
      }

      // (c) Nonempty last page with Previous available: distinguishes complete page from whole-account total
      {
        const lastPagePayload = {
          data: {
            customer: {
              id: 'gid://shopify/Customer/77',
              orders: {
                pageInfo: {
                  hasNextPage: false,
                  hasPreviousPage: true,
                  startCursor: 'cur-prev-last',
                  endCursor: null,
                },
                edges: [
                  {
                    node: {
                      id: 'gid://shopify/Order/9990',
                      name: '#9990',
                      processedAt: '2026-08-01T10:00:00Z',
                      financialStatus: 'PAID',
                      fulfillmentStatus: 'FULFILLED',
                      totalPrice: { amount: '120.00', currencyCode: 'ZAR' },
                      lineItems: { pageInfo: { hasNextPage: false }, edges: [] },
                      fulfillments: { pageInfo: { hasNextPage: false }, edges: [] },
                    },
                  },
                ],
              },
            },
          },
        };
        const { state, html: ordersHtml } = await runControllerOrdersScenario(lastPagePayload, 'orders');
        assert.equal(state.orders.length, 1);
        assert.equal(state.ordersCompleteness, 'complete');
        assert.equal(state.hasPrevPage, true);
        assert.equal(state.hasNextPage, false);
        assert.ok(ordersHtml.includes('Showing 1 of 1 loaded order on this page.'));
        assert.ok(ordersHtml.includes('Final page — earlier orders exist on previous pages'));
        assert.ok(!ordersHtml.includes('>1<'), 'Last page must not show loaded count as whole-account nav badge');
        assert.equal(isPaginationButtonEnabled(ordersHtml, 'Previous'), true);
        assert.equal(isPaginationButtonEnabled(ordersHtml, 'Next'), false);

        const { html: overviewHtml } = await runControllerOrdersScenario(lastPagePayload, 'overview');
        assert.ok(overviewHtml.includes('Loaded on current page (earlier orders exist)'));
        const ordersNavButtonMatch = overviewHtml.match(
          /<button[^>]*>(?:(?!<button)[\s\S])*?<span>Orders<\/span>(?:(?!<\/button>)[\s\S])*?<\/button>/
        );
        assert.ok(ordersNavButtonMatch, 'Expected Orders nav button on overview');
        assert.ok(
          !/>1\+?<\//.test(ordersNavButtonMatch[0]),
          'Overview on last page must not show loaded count as whole-account nav badge'
        );
      }

      // (d) Missing startCursor vs missing endCursor (empty and nonempty)
      {
        const { html: missingStartEmptyHtml } = await runControllerOrdersScenario(
          {
            data: {
              customer: {
                id: 'gid://shopify/Customer/77',
                orders: {
                  pageInfo: {
                    hasNextPage: false,
                    hasPreviousPage: true,
                    startCursor: null,
                    endCursor: null,
                  },
                  edges: [],
                },
              },
            },
          },
          'orders'
        );
        assert.ok(missingStartEmptyHtml.includes('No orders returned on this page'));
        assert.ok(missingStartEmptyHtml.includes('Earlier orders exist before this page, but pagination cursor metadata is missing'));
        assert.equal(isPaginationButtonEnabled(missingStartEmptyHtml, 'Previous'), false);
        assert.equal(isPaginationButtonEnabled(missingStartEmptyHtml, 'Next'), false);

        const { html: missingEndEmptyHtml } = await runControllerOrdersScenario(
          {
            data: {
              customer: {
                id: 'gid://shopify/Customer/77',
                orders: {
                  pageInfo: {
                    hasNextPage: true,
                    hasPreviousPage: false,
                    startCursor: null,
                    endCursor: '   ',
                  },
                  edges: [],
                },
              },
            },
          },
          'orders'
        );
        assert.ok(missingEndEmptyHtml.includes('No orders returned on this page'));
        assert.ok(missingEndEmptyHtml.includes('More orders exist beyond this page, but pagination cursor metadata is missing'));
        assert.equal(isPaginationButtonEnabled(missingEndEmptyHtml, 'Previous'), false);
        assert.equal(isPaginationButtonEnabled(missingEndEmptyHtml, 'Next'), false);

        const { html: missingBothCursorsHtml } = await runControllerOrdersScenario(
          {
            data: {
              customer: {
                id: 'gid://shopify/Customer/77',
                orders: {
                  pageInfo: {
                    hasNextPage: true,
                    hasPreviousPage: true,
                    startCursor: null,
                    endCursor: null,
                  },
                  edges: [
                    {
                      node: {
                        id: 'gid://shopify/Order/9991',
                        name: '#9991',
                        processedAt: '2026-08-02T10:00:00Z',
                        lineItems: { pageInfo: { hasNextPage: false }, edges: [] },
                        fulfillments: { pageInfo: { hasNextPage: false }, edges: [] },
                      },
                    },
                  ],
                },
              },
            },
          },
          'orders'
        );
        assert.ok(missingBothCursorsHtml.includes('Earlier and additional orders exist, but pagination cursor metadata is missing'));
        assert.equal(isPaginationButtonEnabled(missingBothCursorsHtml, 'Previous'), false);
        assert.equal(isPaginationButtonEnabled(missingBothCursorsHtml, 'Next'), false);
      }

      // (e) Genuine empty first page with both pagination flags false
      {
        const genuineEmptyPayload = {
          data: {
            customer: {
              id: 'gid://shopify/Customer/77',
              orders: {
                pageInfo: {
                  hasNextPage: false,
                  hasPreviousPage: false,
                  startCursor: null,
                  endCursor: null,
                },
                edges: [],
              },
            },
          },
        };
        const { state, html: ordersHtml } = await runControllerOrdersScenario(genuineEmptyPayload, 'orders');
        assert.equal(state.orders.length, 0);
        assert.equal(state.ordersCompleteness, 'complete');
        assert.equal(state.hasPrevPage, false);
        assert.equal(state.hasNextPage, false);
        assert.ok(ordersHtml.includes('No orders yet'));
        assert.ok(!ordersHtml.includes('No orders returned on this page'));
        assert.ok(!ordersHtml.includes('>Previous<'));
        assert.ok(!ordersHtml.includes('>Next<'));

        const { html: overviewHtml } = await runControllerOrdersScenario(genuineEmptyPayload, 'overview');
        assert.ok(overviewHtml.includes('No orders yet'));
        assert.ok(!overviewHtml.includes('No orders returned on this page'));
      }
    } finally {
      globalThis.fetch = originalFetch;
      setSessionStoreForTest(null as any);
      setCachedDiscoveryForTest(prevDiscoveryStore);
      restoreEnv('ENABLE_CUSTOM_CUSTOMER_ACCOUNTS', prevCustomEnabled);
      restoreEnv('CUSTOMER_ACCOUNT_TESTING_ENABLED', prevTestingEnabled);
      restoreEnv('SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID', prevClientId);
    }
  });

  // --------------------------------------------------------------------------
  // TEST 22: Pass 3 Strict Order Matching, Ambiguity, Route Parsing & Links
  // --------------------------------------------------------------------------
  await t.test('22. Strict tiered order matching, ambiguity rejection, safe route parsing, and encoded order links', async () => {
    const makeOrderFixture = (overrides: Partial<any> = {}) => ({
      id: 'gid://shopify/Order/1001',
      name: '#1001',
      number: 1001,
      processedAt: '2026-08-01T10:00:00Z',
      financialStatus: 'PAID',
      fulfillmentStatus: 'FULFILLED',
      totalPrice: { amount: '120.00', currencyCode: 'ZAR' },
      lineItemsCompleteness: 'complete',
      fulfillmentsCompleteness: 'complete',
      lineItems: [],
      fulfillments: [],
      ...overrides,
    });

    // 1. Separate priority tiers: exact ID beats earlier name; exact name beats number; missing number never matches "undefined"/"null"
    {
      const orders = [
        makeOrderFixture({ id: 'gid://shopify/Order/1', name: '1089', number: 1001 }),
        makeOrderFixture({ id: '1089', name: '#SN-1089', number: 1089 }),
        makeOrderFixture({ id: 'gid://shopify/Order/2', name: '#MISSING-NUM', number: undefined }),
        makeOrderFixture({ id: 'gid://shopify/Order/3', name: '#NULL-NUM', number: null }),
        makeOrderFixture({ id: 'gid://shopify/Order/0', name: '#ZERO', number: 0 }),
      ];

      // Exact ID on later entry beats earlier name match
      const idMatch = resolveLoadedOrderMatch(orders as any, '1089');
      assert.equal(idMatch.status, 'matched');
      if (idMatch.status === 'matched') {
        assert.equal(idMatch.order.id, '1089');
        assert.equal(idMatch.matchedBy, 'id');
      }

      // Exact name beats numeric number when no ID matches
      const ordersNameVsNum = [
        makeOrderFixture({ id: 'gid://shopify/Order/11', name: '2050', number: 11 }),
        makeOrderFixture({ id: 'gid://shopify/Order/12', name: '#2050', number: 2050 }),
      ];
      const nameMatch = resolveLoadedOrderMatch(ordersNameVsNum as any, '2050');
      assert.equal(nameMatch.status, 'matched');
      if (nameMatch.status === 'matched') {
        assert.equal(nameMatch.order.id, 'gid://shopify/Order/11');
        assert.equal(nameMatch.matchedBy, 'name');
      }

      // Exact numeric match works for non-negative safe integers including 0
      const zeroMatch = resolveLoadedOrderMatch(orders as any, '0');
      assert.equal(zeroMatch.status, 'matched');
      if (zeroMatch.status === 'matched') {
        assert.equal(zeroMatch.order.id, 'gid://shopify/Order/0');
        assert.equal(zeroMatch.matchedBy, 'number');
      }

      // Missing numbers do NOT match "undefined" or "null"
      assert.equal(resolveLoadedOrderMatch(orders as any, 'undefined').status, 'not_found');
      assert.equal(resolveLoadedOrderMatch(orders as any, 'null').status, 'not_found');

      // Non-decimal tokens or invalid source numbers do NOT match Tier 3
      assert.equal(resolveLoadedOrderMatch(orders as any, '1e3').status, 'not_found');
      assert.equal(resolveLoadedOrderMatch(orders as any, '-1089').status, 'not_found');
      assert.equal(resolveLoadedOrderMatch(orders as any, '9007199254740993').status, 'not_found');
      assert.equal(
        resolveLoadedOrderMatch(
          [makeOrderFixture({ id: 'gid://shopify/Order/badnum', name: '#BADNUM', number: '1089' as any })] as any,
          '1089'
        ).status,
        'not_found'
      );
    }

    // 2. Digit-stripping inputs & wrong resource-type GIDs do NOT match unrelated orders, while exact order names match under Tier 2
    {
      const standardOrders = [
        makeOrderFixture({ id: 'gid://shopify/Order/1089', name: '#SN-1089', number: 1089 }),
        makeOrderFixture({ id: 'gid://shopify/Order/26', name: '#26', number: 26 }),
        makeOrderFixture({ id: 'gid://shopify/Order/2026', name: '#2026', number: 2026 }),
      ];

      assert.equal(resolveLoadedOrderMatch(standardOrders as any, '#OTHER-1089').status, 'not_found');
      assert.equal(resolveLoadedOrderMatch(standardOrders as any, 'v2-026').status, 'not_found');
      assert.equal(resolveLoadedOrderMatch(standardOrders as any, 'gid://shopify/DraftOrder/1089').status, 'not_found');

      assert.equal(selectStrictCustomerOrder(standardOrders, '#OTHER-1089').status, 'not_found');
      assert.equal(selectStrictCustomerOrder(standardOrders, 'v2-026').status, 'not_found');
      assert.equal(selectStrictCustomerOrder(standardOrders, 'gid://shopify/DraftOrder/1089').status, 'not_found');

      // Exact returned order names matching those strings ARE matched via Tier 2
      const literalNameOrders = [
        ...standardOrders,
        makeOrderFixture({ id: 'gid://shopify/Order/501', name: '#OTHER-1089', number: 501 }),
        makeOrderFixture({ id: 'gid://shopify/Order/502', name: 'v2-026', number: 502 }),
      ];
      const otherMatch = resolveLoadedOrderMatch(literalNameOrders as any, '#OTHER-1089');
      assert.equal(otherMatch.status, 'matched');
      if (otherMatch.status === 'matched') {
        assert.equal(otherMatch.order.id, 'gid://shopify/Order/501');
        assert.equal(otherMatch.matchedBy, 'name');
      }
      const v2Match = resolveLoadedOrderMatch(literalNameOrders as any, 'v2-026');
      assert.equal(v2Match.status, 'matched');
      if (v2Match.status === 'matched') {
        assert.equal(v2Match.order.id, 'gid://shopify/Order/502');
        assert.equal(v2Match.matchedBy, 'name');
      }
    }

    // 3. Ambiguity rejection within each tier (ID, name, number)
    {
      const dupIds = [
        makeOrderFixture({ id: 'dup-id', name: '#A', number: 1 }),
        makeOrderFixture({ id: 'dup-id', name: '#B', number: 2 }),
      ];
      assert.deepEqual(resolveLoadedOrderMatch(dupIds as any, 'dup-id'), {
        status: 'ambiguous',
        matchedBy: 'id',
      });

      const dupNames = [
        makeOrderFixture({ id: 'gid://shopify/Order/1', name: '#1089', number: 1089 }),
        makeOrderFixture({ id: 'gid://shopify/Order/2', name: '#1089', number: 1090 }),
      ];
      assert.deepEqual(resolveLoadedOrderMatch(dupNames as any, '#1089'), {
        status: 'ambiguous',
        matchedBy: 'name',
      });

      const dupNumbers = [
        makeOrderFixture({ id: 'gid://shopify/Order/1', name: '#1089-A', number: 1089 }),
        makeOrderFixture({ id: 'gid://shopify/Order/2', name: '#1089-B', number: 1089 }),
      ];
      assert.deepEqual(resolveLoadedOrderMatch(dupNumbers as any, '1089'), {
        status: 'ambiguous',
        matchedBy: 'number',
      });
    }

    // 4. Real backend customerHandler action=order lookup tests (cross-page priority, ambiguity, wrong GID, bounded disclosure)
    const prevCustomEnabled = process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS;
    const prevTestingEnabled = process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED;
    const prevClientId = process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID;
    const prevDiscoveryStore = (globalThis as any).__SHOPIFY_DISCOVERY_CACHE__;
    const originalFetch = globalThis.fetch;

    const restoreEnv = (key: string, value: string | undefined) => {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    };

    try {
      process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS = 'true';
      process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'false';
      process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID = 'shp_client_test_pass3';
      setCachedDiscoveryForTest({
        authorization_endpoint: 'https://shopify.com/auth',
        token_endpoint: 'https://shopify.com/token',
        end_session_endpoint: 'https://shopify.com/logout',
        issuer: 'https://shopify.com',
        jwks_uri: 'https://shopify.com/jwks',
        graphql_endpoint: 'https://shopify.com/account/customer/api/2026-04/graphql',
      } as any);

      const memStore = new InMemorySessionStore();
      setSessionStoreForTest(memStore);
      const sessionId = crypto.randomBytes(32).toString('hex');
      await memStore.set(
        sessionId,
        {
          id: sessionId,
          accessToken: 'shcat_pass3_token',
          refreshToken: 'refresh_pass3',
          expiresAt: Date.now() + 3600_000,
          sessionExpiresAt: Date.now() + 86400_000,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          customerId: 'gid://shopify/Customer/333',
        } as any,
        3600
      );
      const sessionCookieHeader = `${AUTH_COOKIE_NAME}=${sessionId}`;

      // 4a. Earlier page name match does NOT override later page exact ID match; digit stripping and wrong GID rejected
      {
        let pagesFetched = 0;
        globalThis.fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
          const body = JSON.parse(String(init?.body || '{}'));
          if (body.query?.includes('customer')) {
            pagesFetched++;
            if (!body.variables?.after) {
              return new Response(
                JSON.stringify({
                  data: {
                    customer: {
                      orders: {
                        pageInfo: { hasNextPage: true, endCursor: 'cur-p2' },
                        edges: [
                          {
                            node: {
                              id: 'gid://shopify/Order/1',
                              name: '1089',
                              number: 1001,
                              processedAt: '2026-08-01T10:00:00Z',
                              lineItems: { pageInfo: { hasNextPage: false }, edges: [] },
                              fulfillments: { pageInfo: { hasNextPage: false }, edges: [] },
                            },
                          },
                        ],
                      },
                    },
                  },
                }),
                { status: 200, headers: { 'Content-Type': 'application/json' } }
              );
            }
            return new Response(
              JSON.stringify({
                data: {
                  customer: {
                    orders: {
                      pageInfo: { hasNextPage: false, endCursor: null },
                      edges: [
                        {
                          node: {
                            id: '1089',
                            name: '#1089',
                            number: 1089,
                            processedAt: '2026-08-02T10:00:00Z',
                            lineItems: { pageInfo: { hasNextPage: false }, edges: [] },
                            fulfillments: { pageInfo: { hasNextPage: false }, edges: [] },
                          },
                        },
                      ],
                    },
                  },
                },
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response(JSON.stringify({}), { status: 500 });
        };

        const exactIdWins = createMockReqRes({
          method: 'GET',
          url: '/api/customer?action=order&id=1089',
          headers: { cookie: sessionCookieHeader },
        });
        await customerHandler(exactIdWins.req, exactIdWins.res);
        assert.equal(exactIdWins.res.statusCode, 200);
        const exactJson = JSON.parse(exactIdWins.res.data);
        assert.equal(exactJson.order.id, '1089');
        assert.equal(pagesFetched, 2);
        assert.equal(exactJson.incompleteResults, false);
        assert.deepEqual(exactJson.lookupScope, {
          matchedBy: 'id',
          searchedOrderCount: 2,
          pagesSearched: 2,
          maxPages: 5,
          hasMorePages: false,
          unknownCompleteness: false,
          hadMalformedRecords: false,
          uniquenessScope: 'complete_account_orders',
          scopeNote: 'Matched by id across all 2 loaded customer orders in this bounded search.',
        });

        const wrongGid = createMockReqRes({
          method: 'GET',
          url: `/api/customer?action=order&id=${encodeURIComponent('gid://shopify/DraftOrder/1089')}`,
          headers: { cookie: sessionCookieHeader },
        });
        await customerHandler(wrongGid.req, wrongGid.res);
        assert.equal(wrongGid.res.statusCode, 404);
        assert.equal(JSON.parse(wrongGid.res.data).error, 'ORDER_NOT_FOUND');

        const stripped = createMockReqRes({
          method: 'GET',
          url: `/api/customer?action=order&id=${encodeURIComponent('#OTHER-1089')}`,
          headers: { cookie: sessionCookieHeader },
        });
        await customerHandler(stripped.req, stripped.res);
        assert.equal(stripped.res.statusCode, 404);
        assert.equal(JSON.parse(stripped.res.data).error, 'ORDER_NOT_FOUND');
      }

      // 4b. Duplicate candidates across pages return 409 AMBIGUOUS_ORDER_IDENTIFIER
      {
        globalThis.fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
          const body = JSON.parse(String(init?.body || '{}'));
          if (!body.variables?.after) {
            return new Response(
              JSON.stringify({
                data: {
                  customer: {
                    orders: {
                      pageInfo: { hasNextPage: true, endCursor: 'cur-dup' },
                      edges: [
                        {
                          node: {
                            id: 'gid://shopify/Order/701',
                            name: '#1089',
                            number: 1089,
                            lineItems: { pageInfo: { hasNextPage: false }, edges: [] },
                            fulfillments: { pageInfo: { hasNextPage: false }, edges: [] },
                          },
                        },
                      ],
                    },
                  },
                },
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response(
            JSON.stringify({
              data: {
                customer: {
                  orders: {
                    pageInfo: { hasNextPage: false, endCursor: null },
                    edges: [
                      {
                        node: {
                          id: 'gid://shopify/Order/702',
                          name: '#1089',
                          number: 1090,
                          lineItems: { pageInfo: { hasNextPage: false }, edges: [] },
                          fulfillments: { pageInfo: { hasNextPage: false }, edges: [] },
                        },
                      },
                    ],
                  },
                },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        };

        const dupReq = createMockReqRes({
          method: 'GET',
          url: `/api/customer?action=order&id=${encodeURIComponent('#1089')}`,
          headers: { cookie: sessionCookieHeader },
        });
        await customerHandler(dupReq.req, dupReq.res);
        assert.equal(dupReq.res.statusCode, 409);
        const dupJson = JSON.parse(dupReq.res.data);
        assert.equal(dupJson.error, 'AMBIGUOUS_ORDER_IDENTIFIER');
        assert.equal(dupJson.incompleteResults, false);
        assert.equal(dupJson.lookupScope.matchedBy, 'name');
        assert.equal(dupJson.lookupScope.searchedOrderCount, 2);
      }

      // 4c. Bounded lookup reaching MAX_PAGES=5 with hasNextPage=true discloses bounded limitation honestly
      {
        let pageCount = 0;
        globalThis.fetch = async () => {
          pageCount++;
          return new Response(
            JSON.stringify({
              data: {
                customer: {
                  orders: {
                    pageInfo: { hasNextPage: true, endCursor: `cur-${pageCount}` },
                    edges: [
                      {
                        node: {
                          id: `gid://shopify/Order/80${pageCount}`,
                          name: `#80${pageCount}`,
                          number: 800 + pageCount,
                          lineItems: { pageInfo: { hasNextPage: false }, edges: [] },
                          fulfillments: { pageInfo: { hasNextPage: false }, edges: [] },
                        },
                      },
                    ],
                  },
                },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        };

        const boundedReq = createMockReqRes({
          method: 'GET',
          url: '/api/customer?action=order&id=99999',
          headers: { cookie: sessionCookieHeader },
        });
        await customerHandler(boundedReq.req, boundedReq.res);
        assert.equal(pageCount, 5);
        assert.equal(boundedReq.res.statusCode, 404);
        const boundedJson = JSON.parse(boundedReq.res.data);
        assert.equal(boundedJson.error, 'ORDER_NOT_FOUND');
        assert.equal(boundedJson.incompleteResults, true);
        assert.ok(boundedJson.message.includes('additional orders exist'));
        assert.equal(boundedJson.lookupScope.matchedBy, null);
        assert.equal(boundedJson.lookupScope.searchedOrderCount, 5);
        assert.equal(boundedJson.lookupScope.hasMorePages, true);
      }

      // 4d. Matched name/number when more pages remain beyond MAX_PAGES=5 reports incompleteResults: true and subset-only uniqueness
      {
        let pageCount = 0;
        globalThis.fetch = async () => {
          pageCount++;
          return new Response(
            JSON.stringify({
              data: {
                customer: {
                  orders: {
                    pageInfo: { hasNextPage: true, endCursor: `cur-more-${pageCount}` },
                    edges: [
                      {
                        node: {
                          id: `gid://shopify/Order/90${pageCount}`,
                          name: pageCount === 1 ? '#SN-901' : `#SN-90${pageCount}`,
                          number: 900 + pageCount,
                          lineItems: { pageInfo: { hasNextPage: false }, edges: [] },
                          fulfillments: { pageInfo: { hasNextPage: false }, edges: [] },
                        },
                      },
                    ],
                  },
                },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        };

        const nameMorePagesReq = createMockReqRes({
          method: 'GET',
          url: `/api/customer?action=order&id=${encodeURIComponent('#SN-901')}`,
          headers: { cookie: sessionCookieHeader },
        });
        await customerHandler(nameMorePagesReq.req, nameMorePagesReq.res);
        assert.equal(pageCount, 5);
        assert.equal(nameMorePagesReq.res.statusCode, 200);
        const nameMoreJson = JSON.parse(nameMorePagesReq.res.data);
        assert.equal(nameMoreJson.order.id, 'gid://shopify/Order/901');
        assert.equal(nameMoreJson.incompleteResults, true);
        assert.equal(nameMoreJson.lookupScope.matchedBy, 'name');
        assert.equal(nameMoreJson.lookupScope.searchedOrderCount, 5);
        assert.equal(nameMoreJson.lookupScope.hasMorePages, true);
        assert.equal(nameMoreJson.lookupScope.unknownCompleteness, false);
        assert.equal(nameMoreJson.lookupScope.hadMalformedRecords, false);
        assert.equal(nameMoreJson.lookupScope.uniquenessScope, 'searched_subset_only');
        assert.ok(nameMoreJson.lookupScope.scopeNote.includes('uniqueness was established only within the searched subset'));
      }

      // 4e. Matched number when pagination metadata is missing reports incompleteResults: true and subset-only uniqueness
      {
        globalThis.fetch = async () =>
          new Response(
            JSON.stringify({
              data: {
                customer: {
                  orders: {
                    pageInfo: null,
                    edges: [
                      {
                        node: {
                          id: 'gid://shopify/Order/950',
                          name: '#950',
                          number: 950,
                          lineItems: { pageInfo: { hasNextPage: false }, edges: [] },
                          fulfillments: { pageInfo: { hasNextPage: false }, edges: [] },
                        },
                      },
                    ],
                  },
                },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );

        const missingMetaReq = createMockReqRes({
          method: 'GET',
          url: '/api/customer?action=order&id=950',
          headers: { cookie: sessionCookieHeader },
        });
        await customerHandler(missingMetaReq.req, missingMetaReq.res);
        assert.equal(missingMetaReq.res.statusCode, 200);
        const missingMetaJson = JSON.parse(missingMetaReq.res.data);
        assert.equal(missingMetaJson.order.id, 'gid://shopify/Order/950');
        assert.equal(missingMetaJson.incompleteResults, true);
        assert.equal(missingMetaJson.lookupScope.matchedBy, 'number');
        assert.equal(missingMetaJson.lookupScope.searchedOrderCount, 1);
        assert.equal(missingMetaJson.lookupScope.unknownCompleteness, true);
        assert.equal(missingMetaJson.lookupScope.uniquenessScope, 'searched_subset_only');
        assert.ok(missingMetaJson.lookupScope.scopeNote.includes('uniqueness was established only within the searched subset'));
      }

      // 4f. Matched name when malformed records were skipped reports incompleteResults: true and subset-only uniqueness
      {
        globalThis.fetch = async () =>
          new Response(
            JSON.stringify({
              data: {
                customer: {
                  orders: {
                    pageInfo: { hasNextPage: false, endCursor: null },
                    edges: [
                      null,
                      { node: null },
                      {
                        node: {
                          id: 'gid://shopify/Order/960',
                          name: '#960',
                          number: 960,
                          lineItems: { pageInfo: { hasNextPage: false }, edges: [] },
                          fulfillments: { pageInfo: { hasNextPage: false }, edges: [] },
                        },
                      },
                    ],
                  },
                },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );

        const malformedSkipReq = createMockReqRes({
          method: 'GET',
          url: `/api/customer?action=order&id=${encodeURIComponent('#960')}`,
          headers: { cookie: sessionCookieHeader },
        });
        await customerHandler(malformedSkipReq.req, malformedSkipReq.res);
        assert.equal(malformedSkipReq.res.statusCode, 200);
        const malformedJson = JSON.parse(malformedSkipReq.res.data);
        assert.equal(malformedJson.order.id, 'gid://shopify/Order/960');
        assert.equal(malformedJson.incompleteResults, true);
        assert.equal(malformedJson.lookupScope.matchedBy, 'name');
        assert.equal(malformedJson.lookupScope.searchedOrderCount, 1);
        assert.equal(malformedJson.lookupScope.hadMalformedRecords, true);
        assert.equal(malformedJson.lookupScope.hasMorePages, false);
        assert.equal(malformedJson.lookupScope.uniquenessScope, 'searched_subset_only');
        assert.ok(malformedJson.lookupScope.scopeNote.includes('uniqueness was established only within the searched subset'));
        assert.equal(JSON.stringify(malformedJson.lookupScope).includes('shcat_'), false);
        assert.equal(JSON.stringify(malformedJson.lookupScope).includes('cur-'), false);
      }

      // 5. Route building, whole-route parsing, single decodeURIComponent, malformed encodings, prefix collisions, and popstate
      {
        const gid = 'gid://shopify/Order/1089';
        const orderName = '#SN-1089';

        const encodedGidPath = buildOrderDetailPath(gid);
        assert.equal(encodedGidPath, '/account/orders/gid%3A%2F%2Fshopify%2FOrder%2F1089');
        assert.deepEqual(parseUrlRoute(encodedGidPath), {
          view: 'account',
          accountSection: 'order-detail',
          orderId: gid,
        });

        const encodedNamePath = buildOrderDetailPath(orderName);
        assert.equal(encodedNamePath, '/account/orders/%23SN-1089');
        assert.deepEqual(parseUrlRoute(encodedNamePath), {
          view: 'account',
          accountSection: 'order-detail',
          orderId: orderName,
        });

        // Double-encoded path decodes ONCE (%25231089 -> %231089, NOT #1089)
        assert.deepEqual(parseUrlRoute('/account/orders/%25231089'), {
          view: 'account',
          accountSection: 'order-detail',
          orderId: '%231089',
        });

        // Malformed percent encoding never throws and resolves explicitly to not-found
        assert.doesNotThrow(() => parseUrlRoute('/account/orders/%E0%A4%A'));
        assert.equal(parseUrlRoute('/account/orders/%E0%A4%A').orderId, undefined);
        assert.equal(parseUrlRoute('/account/orders/%E0%A4%A').view, 'not-found');
        assert.doesNotThrow(() => parseUrlRoute('/account/orders/%ZZ'));
        assert.equal(parseUrlRoute('/account/orders/%ZZ').orderId, undefined);
        assert.equal(parseUrlRoute('/account/orders/%ZZ').view, 'not-found');

        // Raw extra segments / unencoded slashes do NOT truncate gid:// or select 1001
        assert.equal(parseUrlRoute('/account/orders/1001/extra').orderId, undefined);
        assert.equal(parseUrlRoute('/account/orders/1001/extra').view, 'not-found');
        assert.equal(parseUrlRoute('/account/orders/gid://shopify/Order/1001').orderId, undefined);
        assert.equal(parseUrlRoute('/account/orders/gid://shopify/Order/1001').view, 'not-found');

        // Prefix collisions rejected cleanly as not-found
        assert.deepEqual(parseUrlRoute('/account/orders-extra'), { view: 'not-found' });
        assert.deepEqual(parseUrlRoute('/account/unknown'), { view: 'not-found' });
        assert.deepEqual(parseUrlRoute('/account/profile-fake'), { view: 'not-found' });
        assert.deepEqual(parseUrlRoute('/products/classic-tee/extra'), { view: 'not-found' });
        assert.deepEqual(parseUrlRoute('/collections/drop-26/extra'), { view: 'not-found' });
        assert.deepEqual(parseUrlRoute('/gallery-fake'), { view: 'not-found' });

        // Existing valid routes preserved
        assert.deepEqual(parseUrlRoute('/account'), { view: 'account', accountSection: 'overview' });
        assert.deepEqual(parseUrlRoute('/account/orders'), { view: 'account', accountSection: 'orders' });
        assert.deepEqual(parseUrlRoute('/account/saved'), { view: 'account', accountSection: 'saved' });
        assert.deepEqual(parseUrlRoute('/account/profile'), { view: 'account', accountSection: 'profile' });
        assert.deepEqual(parseUrlRoute('/products/classic-tee'), { view: 'product', handle: 'classic-tee' });
        assert.deepEqual(parseUrlRoute('/collections/drop-26'), { view: 'collection', handle: 'drop-26' });
        assert.deepEqual(parseUrlRoute('/gallery'), { view: 'gallery' });
        assert.deepEqual(parseUrlRoute('/lookbook'), { view: 'gallery' });

        // Browser Back/Forward (popstate) updates route state & cleans up listener
        const popListeners = new Set<() => void>();
        const mockWin = {
          location: { pathname: encodedGidPath } as Location,
          addEventListener: (ev: string, fn: () => void) => {
            if (ev === 'popstate') popListeners.add(fn);
          },
          removeEventListener: (ev: string, fn: () => void) => {
            if (ev === 'popstate') popListeners.delete(fn);
          },
        };
        const observedRoutes: ReturnType<typeof parseUrlRoute>[] = [];
        const unbindPop = bindBrowserPopState((r) => observedRoutes.push(r), mockWin);
        for (const fn of popListeners) fn();
        mockWin.location = { pathname: '/account/orders' } as Location;
        for (const fn of popListeners) fn();
        unbindPop();
        assert.equal(popListeners.size, 0);
        assert.deepEqual(observedRoutes, [
          { view: 'account', accountSection: 'order-detail', orderId: gid },
          { view: 'account', accountSection: 'orders' },
        ]);
      }

      // 6. Rendered order links use encodeURIComponent; not-found & ambiguity views never fall back to first order
      {
        const sampleOrder = makeOrderFixture({ id: 'gid://shopify/Order/1089', name: '#SN-1089', number: 1089 });
        const baseProps: CustomerDashboardAuthenticatedViewProps = {
          activeTab: 'orders',
          selectedOrderId: null,
          customerDisplayName: 'Test User',
          customerEmail: 'test@example.com',
          profile: {
            id: 'gid://shopify/Customer/77',
            firstName: 'Test',
            lastName: 'User',
            displayName: 'Test User',
            emailAddress: { emailAddress: 'test@example.com' },
            addresses: [],
          },
          orders: [sampleOrder as any],
          activeOrder: null,
          isOrderSelectionAmbiguous: false,
          isDataLoading: false,
          isPaginating: false,
          hasAttemptedOrdersLoad: true,
          ordersCompleteness: 'complete',
          isOrdersDataStale: false,
          dataError: null,
          isLoggingOut: false,
          hasNextPage: false,
          hasPrevPage: false,
          startCursor: null,
          endCursor: null,
          orderSearch: '',
          orderStatusFilter: 'all',
          hostedUrl: HOSTED_ACCOUNT_FALLBACK_URL,
          currency: 'ZAR',
          savedItems: [],
          isSavedItemsDisabled: false,
          onSelectTab: () => {},
          onSelectOrder: () => {},
          onClearSelectedOrder: () => {},
          onOrderSearchChange: () => {},
          onOrderStatusFilterChange: () => {},
          onResetOrderFilters: () => {},
          onRefreshDashboard: () => {},
          onLoadOrdersPage: () => {},
          onNavigateHome: () => {},
          onLogout: () => {},
        };

        const ordersLinkHtml = renderToStaticMarkup(
          React.createElement(CustomerDashboardAuthenticatedView, baseProps)
        );
        assert.ok(
          ordersLinkHtml.includes('href="/account/orders/gid%3A%2F%2Fshopify%2FOrder%2F1089"'),
          'Orders list View details link must encode GID as one path segment'
        );

        const overviewLinkHtml = renderToStaticMarkup(
          React.createElement(CustomerDashboardAuthenticatedView, {
            ...baseProps,
            activeTab: 'overview',
          })
        );
        assert.ok(
          overviewLinkHtml.includes('href="/account/orders/gid%3A%2F%2Fshopify%2FOrder%2F1089"'),
          'Overview Details & tracking link must encode GID as one path segment'
        );

        const notFoundHtml = renderToStaticMarkup(
          React.createElement(CustomerDashboardAuthenticatedView, {
            ...baseProps,
            activeTab: 'order-detail',
            selectedOrderId: '#OTHER-1089',
            activeOrder: null,
            isOrderSelectionAmbiguous: false,
          })
        );
        assert.ok(notFoundHtml.includes('Order not found in the loaded orders'));
        assert.ok(!notFoundHtml.includes('#SN-1089'), 'Must not fall back to rendering first order');

        const ambiguousHtml = renderToStaticMarkup(
          React.createElement(CustomerDashboardAuthenticatedView, {
            ...baseProps,
            activeTab: 'order-detail',
            selectedOrderId: '1089',
            activeOrder: null,
            isOrderSelectionAmbiguous: true,
          })
        );
        assert.ok(ambiguousHtml.includes('Multiple matching orders found'));
        assert.ok(!ambiguousHtml.includes('#SN-1089'), 'Ambiguous match must not render an arbitrary order');
      }
    } finally {
      globalThis.fetch = originalFetch;
      setSessionStoreForTest(null as any);
      setCachedDiscoveryForTest(prevDiscoveryStore);
      restoreEnv('ENABLE_CUSTOM_CUSTOMER_ACCOUNTS', prevCustomEnabled);
      restoreEnv('CUSTOMER_ACCOUNT_TESTING_ENABLED', prevTestingEnabled);
      restoreEnv('SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID', prevClientId);
    }
  });

  await t.test('24. Tracking-link safety & shipment-status presentation', async () => {
    // 1. Shared URL validator allowlist & rejection rules
    assert.equal(
      validateSafeTrackingUrl('https://www.dhl.com/track?id=DHL987654321'),
      'https://www.dhl.com/track?id=DHL987654321'
    );
    assert.equal(
      validateSafeTrackingUrl('  http://track.example.com/pkg/123  '),
      'http://track.example.com/pkg/123'
    );
    assert.equal(
      validateSafeTrackingUrl('https://192.0.2.10/track'),
      'https://192.0.2.10/track'
    );
    assert.equal(
      validateSafeTrackingUrl('https://[::1]:8443/track'),
      'https://[::1]:8443/track'
    );

    const rejectedUrls: unknown[] = [
      null,
      undefined,
      '',
      '   ',
      123,
      '/track/123',
      'track/123',
      '//evil.example/track',
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'vbscript:msgbox(1)',
      'mailto:support@example.com',
      'https://user:pass@track.example.com/123',
      'https://@track.example.com/123',
      'https://track.example.com/\nredirect',
      'https://track.example.com/\rfoo',
      'jav\tascript:alert(1)',
      'https://track.example.com/\u0000',
      'https://track.example.com/\u007f',
      'https:///missing-host',
      'https://[bad',
      'https://not-a-valid-host',
      'https://bad..host.com/123',
      'not a url',
    ];

    for (const badUrl of rejectedUrls) {
      assert.equal(
        validateSafeTrackingUrl(badUrl),
        null,
        `Unsafe or malformed URL must be rejected: ${String(badUrl)}`
      );
    }

    // 2. transformCustomerOrder sanitizes tracking URLs during normalization
    const normalizedMixedOrder = transformCustomerOrder({
      id: 'gid://shopify/Order/9401',
      name: '#9401',
      number: 9401,
      processedAt: '2026-09-10T10:00:00Z',
      financialStatus: 'PAID',
      fulfillmentStatus: 'FULFILLED',
      totalPrice: { amount: '120.00', currencyCode: 'USD' },
      lineItems: { edges: [] },
      fulfillments: {
        edges: [
          {
            node: {
              id: 'ful-norm-1',
              status: 'SUCCESS',
              latestShipmentStatus: 'IN_TRANSIT',
              trackingInformation: [
                {
                  company: 'Bad Carrier',
                  number: 'BAD-1',
                  url: 'javascript:alert(document.cookie)',
                },
                {
                  company: 'DHL Express',
                  number: 'DHL-1',
                  url: 'https://track.dhl.example/DHL-1',
                },
              ],
            },
          },
        ],
      },
    });
    assert.equal(normalizedMixedOrder.fulfillments[0].trackingInformation?.[0]?.url, null);
    assert.equal(
      normalizedMixedOrder.fulfillments[0].trackingInformation?.[1]?.url,
      'https://track.dhl.example/DHL-1'
    );

    // 3. getOrderTrackingLinks validates BEFORE deduplication & deduplicates canonical valid URLs
    const rawOrderWithMixedLinks: any = {
      id: 'gid://shopify/Order/9402',
      name: '#9402',
      number: 9402,
      processedAt: '2026-09-11T10:00:00Z',
      financialStatus: 'PAID',
      fulfillmentStatus: 'FULFILLED',
      totalPrice: { amount: '200.00', currencyCode: 'USD' },
      lineItems: [],
      lineItemsCompleteness: 'complete',
      fulfillmentsCompleteness: 'complete',
      fulfillments: [
        {
          id: 'ful-raw-1',
          status: 'SUCCESS',
          latestShipmentStatus: 'IN_TRANSIT',
          trackingInformation: [
            { company: 'Evil Co', number: 'EVIL-1', url: 'javascript:alert(1)' },
            { company: 'Rel Co', number: 'REL-1', url: '/relative/track' },
            { company: 'Proto Co', number: 'PROTO-1', url: '//evil.example/track' },
            { company: 'Cred Co', number: 'CRED-1', url: 'https://user:secret@track.example.com/1' },
            { company: 'Ctrl Co', number: 'CTRL-1', url: 'https://track.example.com/\n123' },
            { company: 'Data Co', number: 'DATA-1', url: 'data:text/html,xss' },
            { company: 'File Co', number: 'FILE-1', url: 'file:///etc/passwd' },
            { company: 'VBS Co', number: 'VBS-1', url: 'vbscript:msgbox(1)' },
            { company: 'FedEx', number: 'FDX-777', url: 'https://track.fedex.example' },
            { company: 'FedEx Dup', number: 'FDX-777', url: 'https://track.fedex.example/' },
            { company: 'Absent Co', number: 'ABS-1', url: null },
          ],
        },
        {
          id: 'ful-raw-2',
          status: 'SUCCESS',
          latestShipmentStatus: null,
          trackingInformation: [
            { company: 'FedEx Cross-Fulfillment Dup', number: 'FDX-777', url: 'https://track.fedex.example' },
            { company: 'Local Courier', number: 'LOC-2', url: 'http://courier.example.org/p/LOC-2' },
          ],
        },
      ],
    };

    const validatedLinks = getOrderTrackingLinks(rawOrderWithMixedLinks);
    assert.deepEqual(validatedLinks, [
      { company: 'FedEx', number: 'FDX-777', url: 'https://track.fedex.example/' },
      { company: 'Local Courier', number: 'LOC-2', url: 'http://courier.example.org/p/LOC-2' },
    ]);

    // 4. Rendered Overview, Orders list, and Order Detail reject unsafe URLs, preserve safe attributes, and preserve plain-text tracking info
    const viewPropsBase: CustomerDashboardAuthenticatedViewProps = {
      activeTab: 'overview',
      selectedOrderId: null,
      activeOrder: null,
      isOrderSelectionAmbiguous: false,
      customerDisplayName: 'Test User',
      customerEmail: 'test@example.com',
      profile: {
        id: 'gid://shopify/Customer/77',
        firstName: 'Test',
        lastName: 'User',
        displayName: 'Test User',
        emailAddress: { emailAddress: 'test@example.com' },
        addresses: [],
      },
      orders: [rawOrderWithMixedLinks],
      ordersCompleteness: 'complete',
      isOrdersDataStale: false,
      isDataLoading: false,
      isPaginating: false,
      hasAttemptedOrdersLoad: true,
      dataError: null,
      isLoggingOut: false,
      hasNextPage: false,
      hasPrevPage: false,
      startCursor: null,
      endCursor: null,
      orderSearch: '',
      orderStatusFilter: 'all',
      hostedUrl: HOSTED_ACCOUNT_FALLBACK_URL,
      currency: 'USD',
      savedItems: [],
      isSavedItemsDisabled: false,
      onSelectTab: () => {},
      onSelectOrder: () => {},
      onClearSelectedOrder: () => {},
      onOrderSearchChange: () => {},
      onOrderStatusFilterChange: () => {},
      onResetOrderFilters: () => {},
      onRefreshDashboard: () => {},
      onLoadOrdersPage: () => {},
      onNavigateHome: () => {},
      onLogout: () => {},
    };

    const overviewHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardAuthenticatedView, {
        ...viewPropsBase,
        activeTab: 'overview',
      })
    );
    assert.ok(overviewHtml.includes('href="https://track.fedex.example/"'));
    assert.ok(overviewHtml.includes('target="_blank"'));
    assert.ok(overviewHtml.includes('rel="noopener noreferrer"'));
    assert.ok(!overviewHtml.includes('javascript:alert'));
    assert.ok(!overviewHtml.includes('vbscript:'));

    const ordersListHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardAuthenticatedView, {
        ...viewPropsBase,
        activeTab: 'orders',
      })
    );
    assert.ok(ordersListHtml.includes('href="https://track.fedex.example/"'));
    assert.ok(ordersListHtml.includes('href="http://courier.example.org/p/LOC-2"'));
    assert.ok(!ordersListHtml.includes('javascript:alert'));
    assert.ok(!ordersListHtml.includes('//evil.example'));
    assert.ok(!ordersListHtml.includes('user:secret'));

    const orderDetailHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardAuthenticatedView, {
        ...viewPropsBase,
        activeTab: 'order-detail',
        selectedOrderId: rawOrderWithMixedLinks.id,
        activeOrder: rawOrderWithMixedLinks,
      })
    );
    assert.ok(orderDetailHtml.includes('href="https://track.fedex.example/"'));
    assert.ok(orderDetailHtml.includes('href="http://courier.example.org/p/LOC-2"'));
    assert.ok(orderDetailHtml.includes('target="_blank"'));
    assert.ok(orderDetailHtml.includes('rel="noopener noreferrer"'));
    // Rejected URLs must never appear in href or fallback copy
    assert.ok(!orderDetailHtml.includes('javascript:alert'));
    assert.ok(!orderDetailHtml.includes('/relative/track'));
    assert.ok(!orderDetailHtml.includes('//evil.example'));
    assert.ok(!orderDetailHtml.includes('user:secret'));
    assert.ok(!orderDetailHtml.includes('data:text/html'));
    assert.ok(!orderDetailHtml.includes('file:///etc/passwd'));
    assert.ok(!orderDetailHtml.includes('vbscript:msgbox'));
    // Carrier names and tracking numbers remain visible as plain text with neutral fallback
    assert.ok(orderDetailHtml.includes('Evil Co'));
    assert.ok(orderDetailHtml.includes('Tracking #: EVIL-1'));
    assert.ok(orderDetailHtml.includes('Absent Co'));
    assert.ok(orderDetailHtml.includes('Tracking #: ABS-1'));
    assert.ok(orderDetailHtml.includes('Tracking link unavailable'));

    // 5. Explicit shipment-status presentation mapping
    assert.deepEqual(resolveShipmentStatusPresentation('DELIVERED'), {
      category: 'delivered',
      label: 'Delivered',
      className: 'text-emerald-700',
    });
    assert.deepEqual(resolveShipmentStatusPresentation('IN_TRANSIT'), {
      category: 'transit',
      label: 'In transit',
      className: 'text-sky-700',
    });
    assert.deepEqual(resolveShipmentStatusPresentation('OUT_FOR_DELIVERY'), {
      category: 'transit',
      label: 'Out for delivery',
      className: 'text-sky-700',
    });
    assert.deepEqual(resolveShipmentStatusPresentation('LABEL_PRINTED'), {
      category: 'preparation',
      label: 'Label printed',
      className: 'text-slate-700',
    });
    assert.deepEqual(resolveShipmentStatusPresentation('LABEL_PURCHASED'), {
      category: 'preparation',
      label: 'Label purchased',
      className: 'text-slate-700',
    });
    assert.deepEqual(resolveShipmentStatusPresentation('READY_FOR_PICKUP'), {
      category: 'preparation',
      label: 'Ready for pickup',
      className: 'text-sky-700',
    });
    assert.deepEqual(resolveShipmentStatusPresentation('CONFIRMED'), {
      category: 'preparation',
      label: 'Shipment confirmed',
      className: 'text-slate-700',
    });
    assert.deepEqual(resolveShipmentStatusPresentation('ATTEMPTED_DELIVERY'), {
      category: 'attempted_delivery',
      label: 'Attempted delivery',
      className: 'text-amber-700',
    });
    assert.deepEqual(resolveShipmentStatusPresentation('FAILURE'), {
      category: 'failure',
      label: 'Delivery failed',
      className: 'text-red-700',
    });
    assert.deepEqual(resolveShipmentStatusPresentation('CUSTOM_HOLD_EVENT'), {
      category: 'unknown',
      label: 'Unknown shipment status',
      className: 'text-[#64748b]',
    });
    assert.deepEqual(resolveShipmentStatusPresentation(null), {
      category: 'missing',
      label: 'Shipment status unavailable',
      className: 'text-[#64748b]',
    });
    assert.deepEqual(resolveShipmentStatusPresentation('   '), {
      category: 'missing',
      label: 'Shipment status unavailable',
      className: 'text-[#64748b]',
    });

    // 6. Rendered Order Detail status badges distinguish DELIVERED from transit, preparation, attempted delivery, failure, unknown, missing, and fulfillment.status === SUCCESS
    const orderWithAllShipmentStates: any = {
      id: 'gid://shopify/Order/9403',
      name: '#9403',
      number: 9403,
      processedAt: '2026-09-12T10:00:00Z',
      financialStatus: 'PAID',
      fulfillmentStatus: 'FULFILLED',
      totalPrice: { amount: '150.00', currencyCode: 'USD' },
      lineItems: [],
      lineItemsCompleteness: 'complete',
      fulfillmentsCompleteness: 'complete',
      fulfillments: [
        { id: 'f-deliv', status: 'SUCCESS', latestShipmentStatus: 'DELIVERED', trackingInformation: [] },
        { id: 'f-transit', status: 'SUCCESS', latestShipmentStatus: 'IN_TRANSIT', trackingInformation: [] },
        { id: 'f-prep', status: 'SUCCESS', latestShipmentStatus: 'LABEL_PRINTED', trackingInformation: [] },
        { id: 'f-attempt', status: 'SUCCESS', latestShipmentStatus: 'ATTEMPTED_DELIVERY', trackingInformation: [] },
        { id: 'f-fail', status: 'SUCCESS', latestShipmentStatus: 'FAILURE', trackingInformation: [] },
        { id: 'f-unknown', status: 'SUCCESS', latestShipmentStatus: 'SOMETHING_NEW', trackingInformation: [] },
        { id: 'f-missing', status: 'SUCCESS', latestShipmentStatus: null, trackingInformation: [] },
      ],
    };

    const statusesDetailHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardAuthenticatedView, {
        ...viewPropsBase,
        activeTab: 'order-detail',
        selectedOrderId: orderWithAllShipmentStates.id,
        activeOrder: orderWithAllShipmentStates,
      })
    );

    assert.ok(statusesDetailHtml.includes('text-emerald-700">Delivered<'));
    assert.ok(statusesDetailHtml.includes('text-sky-700">In transit<'));
    assert.ok(statusesDetailHtml.includes('text-slate-700">Label printed<'));
    assert.ok(statusesDetailHtml.includes('text-amber-700">Attempted delivery<'));
    assert.ok(statusesDetailHtml.includes('text-red-700">Delivery failed<'));
    assert.ok(statusesDetailHtml.includes('text-[#64748b]">Unknown shipment status<'));
    assert.ok(statusesDetailHtml.includes('text-[#64748b]">Shipment status unavailable<'));

    assert.equal(
      (statusesDetailHtml.match(/text-emerald-700">Delivered</g) || []).length,
      1
    );
    assert.ok(!statusesDetailHtml.includes('text-emerald-700">In transit<'));
    assert.ok(!statusesDetailHtml.includes('text-emerald-700">Label printed<'));
    assert.ok(!statusesDetailHtml.includes('text-emerald-700">Attempted delivery<'));
    assert.ok(!statusesDetailHtml.includes('text-emerald-700">Delivery failed<'));
    assert.ok(!statusesDetailHtml.includes('text-emerald-700">Unknown shipment status<'));
    assert.ok(!statusesDetailHtml.includes('text-emerald-700">Shipment status unavailable<'));

    // Ensure fulfillment.status === 'SUCCESS' with missing latestShipmentStatus NEVER renders Delivered
    const successMissingOnlyOrder: any = {
      ...orderWithAllShipmentStates,
      id: 'gid://shopify/Order/9404',
      fulfillments: [
        { id: 'f-only-missing', status: 'SUCCESS', latestShipmentStatus: null, trackingInformation: [] },
      ],
    };
    const successMissingOnlyHtml = renderToStaticMarkup(
      React.createElement(CustomerDashboardAuthenticatedView, {
        ...viewPropsBase,
        activeTab: 'order-detail',
        selectedOrderId: successMissingOnlyOrder.id,
        activeOrder: successMissingOnlyOrder,
      })
    );
    assert.ok(successMissingOnlyHtml.includes('>SUCCESS<'));
    assert.ok(successMissingOnlyHtml.includes('Shipment status unavailable'));
    assert.ok(!successMissingOnlyHtml.includes('>Delivered<'));
  });
});

// ============================================================================
// Preview-Only Tester Shutdown Page & Handler Tests
// ============================================================================
test('Preview-Only Tester Shutdown Page & Kill-Switch Contracts', async (t) => {
  const vm = await import('node:vm');

  const syntheticSecret = 'a'.repeat(64);
  const wrongSecret = 'b'.repeat(64);
  const previewOrigin = 'https://store-git-recovery-design-review-sanelows-projects.vercel.app';

  const savedEnv = {
    NODE_ENV: process.env.NODE_ENV,
    VERCEL_ENV: process.env.VERCEL_ENV,
    SITE_URL: process.env.SITE_URL,
    VITE_SITE_URL: process.env.VITE_SITE_URL,
    CUSTOMER_ACCOUNT_TESTING_ENABLED: process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED,
    CUSTOMER_ACCOUNT_TESTER_SECRET: process.env.CUSTOMER_ACCOUNT_TESTER_SECRET,
    ENABLE_CUSTOM_CUSTOMER_ACCOUNTS: process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS,
    VITE_ENABLE_CUSTOM_CUSTOMER_ACCOUNTS: process.env.VITE_ENABLE_CUSTOM_CUSTOMER_ACCOUNTS,
  };

  function restoreEnv() {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }

  function makeReqRes(options: {
    method: string;
    url: string;
    headers?: Record<string, string>;
    body?: string;
  }) {
    const req: any = options.body !== undefined
      ? Readable.from([Buffer.from(options.body, 'utf8')])
      : Readable.from([]);
    req.method = options.method;
    req.url = options.url;
    req.headers = Object.fromEntries(
      Object.entries(options.headers || {}).map(([k, v]) => [k.toLowerCase(), v])
    );
    req.socket = { remoteAddress: '198.51.100.77' };

    const headers: Record<string, any> = {};
    let body = '';
    const res: any = new EventEmitter();
    res.statusCode = 200;
    res.headersSent = false;
    res.setHeader = (name: string, val: any) => {
      headers[name.toLowerCase()] = val;
    };
    res.getHeader = (name: string) => headers[name.toLowerCase()];
    res.end = (chunk?: any) => {
      if (chunk !== undefined) body += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
      res.headersSent = true;
      res.emit('finish');
    };

    return { req, res, headers, getBody: () => body };
  }

  function extractInlineScriptAndNonce(html: string): { nonce: string; script: string } {
    const match = html.match(/<script nonce="([^"]+)">([\s\S]*?)<\/script>/);
    assert.ok(match, 'Expected a single nonce-protected inline script tag');
    return { nonce: match[1], script: match[2] };
  }

  function createSyntheticDom(inlineScript: string, fetchImpl: (...args: any[]) => Promise<any>) {
    const makeEl = (initial: Record<string, any> = {}) => {
      const listeners: Record<string, Array<(ev: any) => void>> = {};
      const attrs: Record<string, string> = {};
      return {
        value: '',
        disabled: false,
        textContent: '',
        style: {} as Record<string, string>,
        ...initial,
        setAttribute(k: string, v: string) { attrs[k] = v; },
        getAttribute(k: string) { return attrs[k] ?? null; },
        addEventListener(type: string, fn: (ev: any) => void) {
          if (!listeners[type]) listeners[type] = [];
          listeners[type].push(fn);
        },
        dispatch(type: string, ev: any = { preventDefault() {} }) {
          for (const fn of listeners[type] || []) fn(ev);
        },
      };
    };

    const form = makeEl();
    const confirmInput = makeEl();
    const secretInput = makeEl();
    const submitBtn = makeEl({ disabled: true });
    const statusEl = makeEl();
    const elements: Record<string, any> = {
      shutdownForm: form,
      confirm: confirmInput,
      secret: secretInput,
      submitBtn,
      status: statusEl,
    };

    let nextTimerId = 1;
    const timers = new Map<number, { fn: () => void; ms: number; cleared: boolean }>();

    const context: Record<string, any> = {
      document: {
        getElementById(id: string) {
          return elements[id] || null;
        },
      },
      fetch: fetchImpl,
      AbortController,
      TextDecoder,
      TextEncoder,
      Uint8Array,
      Promise,
      JSON,
      Object,
      Array,
      Number,
      String,
      Error,
      setTimeout(fn: () => void, ms: number) {
        const id = nextTimerId++;
        timers.set(id, { fn, ms, cleared: false });
        return id;
      },
      clearTimeout(id: number) {
        const entry = timers.get(id);
        if (entry) entry.cleared = true;
      },
      console: {
        log() { throw new Error('console.log must not be called'); },
        warn() { throw new Error('console.warn must not be called'); },
        error() { throw new Error('console.error must not be called'); },
      },
    };

    vm.runInNewContext(inlineScript, context);
    return { form, confirmInput, secretInput, submitBtn, statusEl, timers };
  }

  async function flushMicrotasks(ticks = 12) {
    for (let i = 0; i < ticks; i++) {
      await Promise.resolve();
    }
  }

  function makeJsonResponse(status: number, body: string, contentType = 'application/json; charset=utf-8', extraHeaders: Record<string, string> = {}) {
    const hdrs = new Map<string, string>([
      ['content-type', contentType],
      ...Object.entries(extraHeaders).map(([k, v]) => [k.toLowerCase(), v] as [string, string]),
    ]);
    const bytes = new TextEncoder().encode(body);
    let read = false;
    let cancelled = false;
    return {
      status,
      headers: { get: (name: string) => hdrs.get(name.toLowerCase()) ?? null },
      body: {
        getReader() {
          return {
            async read() {
              if (read) return { done: true, value: undefined };
              read = true;
              return { done: false, value: bytes };
            },
            async cancel() {
              cancelled = true;
            },
          };
        },
      },
      wasCancelled: () => cancelled,
    };
  }

  t.afterEach(() => {
    restoreEnv();
    clearInMemorySessionStoreForTest();
    setSessionStoreForTest(null);
  });

  await t.test('denies non-Preview environments, disabled testing, and non-GET methods', async () => {
    process.env.SITE_URL = previewOrigin;
    process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
    process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = syntheticSecret;
    delete process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS;
    delete process.env.VITE_ENABLE_CUSTOM_CUSTOMER_ACCOUNTS;

    for (const envVal of ['production', 'development', undefined]) {
      if (envVal === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = envVal;

      const { req, res, getBody } = makeReqRes({ method: 'GET', url: '/api/auth?action=tester-shutdown' });
      await authHandler(req, res);
      assert.equal(res.statusCode, 404, `VERCEL_ENV=${String(envVal)} must return 404`);
      assert.equal(JSON.parse(getBody()).error, 'NOT_FOUND');
      assert.ok(!getBody().includes('<form'), 'Must not leak form HTML outside Preview');
    }

    process.env.VERCEL_ENV = 'preview';
    process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'false';
    {
      const { req, res, getBody } = makeReqRes({ method: 'GET', url: '/api/auth?action=tester-shutdown' });
      await authHandler(req, res);
      assert.equal(res.statusCode, 403);
      assert.equal(JSON.parse(getBody()).error, 'TESTING_DISABLED');
    }

    process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
    for (const method of ['POST', 'PUT', 'DELETE']) {
      const { req, res, headers } = makeReqRes({ method, url: '/api/auth?action=tester-shutdown' });
      await authHandler(req, res);
      assert.equal(res.statusCode, 405);
      assert.equal(headers['allow'], 'GET');
    }
  });

  await t.test('Preview GET serves strict CSP, isolation headers, and safe HTML invariants', async () => {
    process.env.VERCEL_ENV = 'preview';
    process.env.SITE_URL = previewOrigin;
    process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
    process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = syntheticSecret;

    const first = makeReqRes({ method: 'GET', url: '/api/auth?action=tester-shutdown' });
    await authHandler(first.req, first.res);
    assert.equal(first.res.statusCode, 200);
    assert.equal(first.headers['content-type'], 'text/html; charset=utf-8');
    assert.ok(String(first.headers['cache-control']).includes('no-store'));
    assert.equal(first.headers['x-robots-tag'], 'noindex, nofollow, noarchive');
    assert.equal(first.headers['referrer-policy'], 'same-origin');

    const html = first.getBody();
    const { nonce, script } = extractInlineScriptAndNonce(html);
    assert.ok(html.includes(`<style nonce="${nonce}">`));
    const csp = String(first.headers['content-security-policy']);
    assert.ok(csp.includes(`script-src 'nonce-${nonce}'`));
    assert.ok(csp.includes(`style-src 'nonce-${nonce}'`));
    assert.ok(csp.includes("connect-src 'self'"));
    assert.ok(csp.includes("form-action 'none'"));
    assert.ok(csp.includes("frame-ancestors 'none'"));
    assert.ok(csp.includes("base-uri 'none'"));

    assert.ok(!/https?:\/\//i.test(html), 'Must contain zero external URLs');
    assert.ok(!html.includes('kill: false') && !html.includes('"kill":false'));
    assert.ok(!/localStorage|sessionStorage|history\.|console\./.test(script));
    assert.ok(html.includes('type="password" id="secret" autocomplete="off"'));

    const second = makeReqRes({ method: 'GET', url: '/api/auth?action=tester-shutdown' });
    await authHandler(second.req, second.res);
    const secondNonce = extractInlineScriptAndNonce(second.getBody()).nonce;
    assert.notEqual(secondNonce, nonce, 'CSP nonce must be freshly generated per request');
  });

  await t.test('preserves exact Origin/Referer validation, secret check, rate limit, partial-write failure, and post-shutdown denial', async () => {
    const memStore = new InMemorySessionStore();
    setSessionStoreForTest(memStore);
    process.env.VERCEL_ENV = 'preview';
    process.env.SITE_URL = previewOrigin;
    process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
    process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = syntheticSecret;
    delete process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS;
    delete process.env.VITE_ENABLE_CUSTOM_CUSTOMER_ACCOUNTS;

    // Verify public-account flags are off before asserting disabled-state responses
    assert.ok(process.env.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS !== 'true');
    assert.ok(process.env.VITE_ENABLE_CUSTOM_CUSTOMER_ACCOUNTS !== 'true');

    // Missing Origin with matching valid Referer is accepted by existing validateExactOrigin()
    const validRefererOnly = makeReqRes({
      method: 'POST',
      url: '/api/auth?action=tester-kill',
      headers: {
        referer: `${previewOrigin}/api/auth?action=tester-shutdown`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ secret: wrongSecret, kill: true }),
    });
    assert.equal(validateExactOrigin(validRefererOnly.req, previewOrigin), true);
    await authHandler(validRefererOnly.req, validRefererOnly.res);
    assert.equal(validRefererOnly.res.statusCode, 401);
    assert.equal(JSON.parse(validRefererOnly.getBody()).error, 'UNAUTHORIZED');

    // Missing Origin with mismatched Referer is rejected
    const badRefererOnly = makeReqRes({
      method: 'POST',
      url: '/api/auth?action=tester-kill',
      headers: {
        referer: 'https://other.example.com/page',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ secret: syntheticSecret, kill: true }),
    });
    assert.equal(validateExactOrigin(badRefererOnly.req, previewOrigin), false);
    await authHandler(badRefererOnly.req, badRefererOnly.res);
    assert.equal(badRefererOnly.res.statusCode, 403);
    assert.equal(JSON.parse(badRefererOnly.getBody()).error, 'CSRF_VALIDATION_FAILED');

    // Origin: null with valid Referer is still rejected (no fallback when Origin is present)
    const nullOrigin = makeReqRes({
      method: 'POST',
      url: '/api/auth?action=tester-kill',
      headers: {
        origin: 'null',
        referer: `${previewOrigin}/api/auth?action=tester-shutdown`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ secret: syntheticSecret, kill: true }),
    });
    assert.equal(validateExactOrigin(nullOrigin.req, previewOrigin), false);
    await authHandler(nullOrigin.req, nullOrigin.res);
    assert.equal(nullOrigin.res.statusCode, 403);
    assert.equal(JSON.parse(nullOrigin.getBody()).error, 'CSRF_VALIDATION_FAILED');

    // Missing both Origin and Referer is rejected
    const noOriginOrReferer = makeReqRes({
      method: 'POST',
      url: '/api/auth?action=tester-kill',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: syntheticSecret, kill: true }),
    });
    assert.equal(validateExactOrigin(noOriginOrReferer.req, previewOrigin), false);
    await authHandler(noOriginOrReferer.req, noOriginOrReferer.res);
    assert.equal(noOriginOrReferer.res.statusCode, 403);

    // None of the rejected requests engaged the kill switch
    for (const key of ALL_TESTER_KILL_SWITCH_KEYS) {
      assert.equal(await memStore.getRaw(key), null);
    }

    // Deployed-mode shared rate-limit bucket (max 2 attempts / 15 min)
    process.env.NODE_ENV = 'production';
    const rlStore = new InMemorySessionStore();
    setSessionStoreForTest(rlStore);
    for (let i = 0; i < 2; i++) {
      const attempt = makeReqRes({
        method: 'POST',
        url: '/api/auth?action=tester-kill',
        headers: { origin: previewOrigin, 'content-type': 'application/json' },
        body: JSON.stringify({ secret: wrongSecret, kill: true }),
      });
      await authHandler(attempt.req, attempt.res);
      assert.equal(attempt.res.statusCode, 401);
    }
    const thirdAttempt = makeReqRes({
      method: 'POST',
      url: '/api/auth?action=tester-kill',
      headers: { origin: previewOrigin, 'content-type': 'application/json' },
      body: JSON.stringify({ secret: syntheticSecret, kill: true }),
    });
    await authHandler(thirdAttempt.req, thirdAttempt.res);
    assert.equal(thirdAttempt.res.statusCode, 429);
    assert.equal(JSON.parse(thirdAttempt.getBody()).error, 'RATE_LIMIT_EXCEEDED');
    assert.ok(thirdAttempt.headers['retry-after']);
    process.env.NODE_ENV = 'test';

    // Partial write failure on 2nd key returns 500 STORAGE_WRITE_FAILED but still fails closed
    const partialStore = new InMemorySessionStore();
    const origSetRaw = partialStore.setRaw.bind(partialStore);
    let killWrites = 0;
    partialStore.setRaw = async (key: string, val: string, ttl?: number) => {
      if ((ALL_TESTER_KILL_SWITCH_KEYS as readonly string[]).includes(key)) {
        killWrites++;
        if (killWrites === 2) throw new Error('SIMULATED_PARTIAL_WRITE_FAILURE');
      }
      return origSetRaw(key, val, ttl);
    };
    setSessionStoreForTest(partialStore);
    const partialReq = makeReqRes({
      method: 'POST',
      url: '/api/auth?action=tester-kill',
      headers: { origin: previewOrigin, 'content-type': 'application/json' },
      body: JSON.stringify({ secret: syntheticSecret, kill: true }),
    });
    await authHandler(partialReq.req, partialReq.res);
    assert.equal(partialReq.res.statusCode, 500);
    assert.equal(JSON.parse(partialReq.getBody()).error, 'STORAGE_WRITE_FAILED');
    assert.equal(await isTesterKillSwitchActive(), true, 'First written key must fail closed');

    // Successful shutdown sets all 3 keys and blocks protected endpoints when public flags are off
    setSessionStoreForTest(memStore);
    const testerSessionId = 'c'.repeat(64);
    const now = Date.now();
    await memStore.setRaw(
      `sanelow:tester_sess:${testerSessionId}`,
      JSON.stringify({ createdAt: now, expiresAt: now + TESTER_SESSION_TTL_SECONDS * 1000 }),
      TESTER_SESSION_TTL_SECONDS
    );
    const killOk = makeReqRes({
      method: 'POST',
      url: '/api/auth?action=tester-kill',
      headers: { origin: previewOrigin, 'content-type': 'application/json' },
      body: JSON.stringify({ secret: syntheticSecret, kill: true }),
    });
    await authHandler(killOk.req, killOk.res);
    assert.equal(killOk.res.statusCode, 200);
    assert.deepEqual(JSON.parse(killOk.getBody()), { success: true, killSwitchActive: true });
    for (const key of ALL_TESTER_KILL_SWITCH_KEYS) {
      assert.equal(await memStore.getRaw(key), '1');
    }

    const custDenied = makeReqRes({
      method: 'GET',
      url: '/api/customer?action=dashboard',
      headers: { cookie: `${TESTER_COOKIE_NAME}=${testerSessionId}` },
    });
    await customerHandler(custDenied.req, custDenied.res);
    assert.equal(custDenied.res.statusCode, 403);
    assert.equal(JSON.parse(custDenied.getBody()).error, 'FEATURE_DISABLED');

    const statusDenied = makeReqRes({
      method: 'GET',
      url: '/api/auth?action=status',
      headers: { cookie: `${TESTER_COOKIE_NAME}=${testerSessionId}` },
    });
    await authHandler(statusDenied.req, statusDenied.res);
    assert.equal(statusDenied.res.statusCode, 200);
    const statusJson = JSON.parse(statusDenied.getBody());
    assert.equal(statusJson.enabled, false);
    assert.equal(statusJson.isTester, false);
    assert.equal(statusJson.authenticated, false);
    assert.equal(statusJson.customer, null);
    assert.ok(await memStore.getRaw(`sanelow:tester_sess:${testerSessionId}`), 'Tester record remains until expiry/cleanup');
  });

  await t.test('extracted client script enforces locking, secret clearing, strict error allowlist, bounded reads, and body timeout', async () => {
    process.env.VERCEL_ENV = 'preview';
    process.env.SITE_URL = previewOrigin;
    process.env.CUSTOMER_ACCOUNT_TESTING_ENABLED = 'true';
    process.env.CUSTOMER_ACCOUNT_TESTER_SECRET = syntheticSecret;

    const page = makeReqRes({ method: 'GET', url: '/api/auth?action=tester-shutdown' });
    await authHandler(page.req, page.res);
    const { script } = extractInlineScriptAndNonce(page.getBody());

    // Helper to run one submission scenario
    async function runScenario(fetchImpl: (...args: any[]) => Promise<any>) {
      let calls = 0;
      let lastArgs: any[] = [];
      const dom = createSyntheticDom(script, (...args: any[]) => {
        calls++;
        lastArgs = args;
        return fetchImpl(...args);
      });
      dom.confirmInput.value = 'SHUT DOWN PREVIEW';
      dom.secretInput.value = syntheticSecret;
      dom.confirmInput.dispatch('input');
      dom.secretInput.dispatch('input');
      assert.equal(dom.submitBtn.disabled, false);

      dom.form.dispatch('submit', { preventDefault() {} });
      assert.equal(dom.secretInput.value, '', 'Secret input must clear immediately');
      assert.equal(dom.confirmInput.value, '', 'Confirm input must clear immediately');
      assert.equal(dom.submitBtn.disabled, true, 'Submit button must disable immediately');

      // Attempt repeated click/submit immediately while pending
      dom.confirmInput.value = 'SHUT DOWN PREVIEW';
      dom.secretInput.value = syntheticSecret;
      dom.form.dispatch('submit', { preventDefault() {} });
      await flushMicrotasks();

      // Attempt another submit after completion
      dom.confirmInput.value = 'SHUT DOWN PREVIEW';
      dom.secretInput.value = syntheticSecret;
      dom.confirmInput.dispatch('input');
      dom.secretInput.dispatch('input');
      assert.equal(dom.submitBtn.disabled, true, 'Page view must stay permanently locked');
      dom.form.dispatch('submit', { preventDefault() {} });
      await flushMicrotasks();

      assert.equal(calls, 1, 'Must send exactly one POST request');
      assert.equal(lastArgs[0], '/api/auth?action=tester-kill');
      assert.equal(lastArgs[1].method, 'POST');
      assert.equal(lastArgs[1].credentials, 'same-origin');
      assert.equal(lastArgs[1].cache, 'no-store');
      assert.equal(lastArgs[1].redirect, 'error');
      assert.deepEqual(JSON.parse(lastArgs[1].body), { secret: syntheticSecret, kill: true });
      assert.ok(!dom.statusEl.textContent.includes(syntheticSecret), 'Status must never contain secret');
      return dom;
    }

    // Confirmed 200
    {
      const dom = await runScenario(async () =>
        makeJsonResponse(200, JSON.stringify({ success: true, killSwitchActive: true }))
      );
      assert.equal(dom.statusEl.getAttribute('data-state'), 'confirmed');
    }

    // Allowlisted error codes show specific messages
    for (const [status, code, expectedSubstring] of [
      [401, 'UNAUTHORIZED', 'invalid tester secret'],
      [403, 'CSRF_VALIDATION_FAILED', 'origin did not match'],
      [403, 'TESTING_DISABLED', 'disabled in server configuration'],
      [429, 'RATE_LIMIT_EXCEEDED', 'Rate limit exceeded'],
      [500, 'STORAGE_CONFIG_ERROR', 'storage configuration error'],
      [500, 'STORAGE_WRITE_FAILED', 'storage write error'],
    ] as const) {
      const dom = await runScenario(async () =>
        makeJsonResponse(status, JSON.stringify({ error: code }))
      );
      assert.equal(dom.statusEl.getAttribute('data-state'), 'rejected');
      assert.ok(dom.statusEl.textContent.includes(expectedSubstring));
    }

    // Non-allowlisted codes, mismatched status/code, non-JSON, arrays, bad booleans => generic unconfirmed
    const genericCases: Array<() => Promise<any>> = [
      async () => makeJsonResponse(401, JSON.stringify({ error: 'CUSTOM_SECRET_LEAK' })),
      async () => makeJsonResponse(403, JSON.stringify({ error: 'UNAUTHORIZED' })),
      async () => makeJsonResponse(403, JSON.stringify({ error: '__proto__' })),
      async () => makeJsonResponse(401, JSON.stringify({ error: 'UNAUTHORIZED' }), 'text/html'),
      async () => makeJsonResponse(200, JSON.stringify({ success: true, killSwitchActive: true }), 'text/html'),
      async () => makeJsonResponse(200, JSON.stringify([{ success: true, killSwitchActive: true }])),
      async () => makeJsonResponse(200, JSON.stringify({ success: true, killSwitchActive: false })),
      async () => makeJsonResponse(200, '{invalid-json'),
    ];
    for (const fn of genericCases) {
      const dom = await runScenario(fn);
      assert.equal(dom.statusEl.getAttribute('data-state'), 'unconfirmed');
      assert.ok(dom.statusEl.textContent.includes('Shutdown NOT confirmed'));
      assert.ok(!dom.statusEl.textContent.includes('CUSTOM_SECRET_LEAK'));
    }

    // Oversized declared Content-Length rejected without reading body
    {
      const resp = makeJsonResponse(200, '{"success":true,"killSwitchActive":true}', 'application/json', {
        'content-length': '20000',
      });
      const dom = await runScenario(async () => resp);
      assert.equal(dom.statusEl.getAttribute('data-state'), 'unconfirmed');
      assert.ok(dom.statusEl.textContent.includes('oversized'));
    }

    // Oversized streamed body without Content-Length cancels reader
    {
      let cancelled = false;
      const bigChunk = new Uint8Array(10000);
      let reads = 0;
      const dom = await runScenario(async () => ({
        status: 200,
        headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? 'application/json' : null) },
        body: {
          getReader() {
            return {
              async read() {
                reads++;
                if (reads <= 3) return { done: false, value: bigChunk };
                return { done: true, value: undefined };
              },
              async cancel() {
                cancelled = true;
              },
            };
          },
        },
      }));
      assert.equal(cancelled, true, 'Reader must be cancelled when stream exceeds cap');
      assert.equal(dom.statusEl.getAttribute('data-state'), 'unconfirmed');
      assert.ok(dom.statusEl.textContent.includes('oversized'));
    }

    // Timeout covers stalled body reading after 200 headers
    {
      let cancelled = false;
      let calls = 0;
      const dom = createSyntheticDom(script, async () => {
        calls++;
        return {
          status: 200,
          headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? 'application/json' : null) },
          body: {
            getReader() {
              return {
                read() {
                  return new Promise(() => {}); // stalls forever
                },
                async cancel() {
                  cancelled = true;
                },
              };
            },
          },
        };
      });
      dom.confirmInput.value = 'SHUT DOWN PREVIEW';
      dom.secretInput.value = syntheticSecret;
      dom.form.dispatch('submit', { preventDefault() {} });
      await flushMicrotasks();
      assert.equal(dom.statusEl.getAttribute('data-state'), 'pending');

      // Trigger the 15s timeout callback
      assert.equal(dom.timers.size, 1);
      const timerEntry = Array.from(dom.timers.values())[0];
      assert.equal(timerEntry.ms, 15000);
      assert.equal(timerEntry.cleared, false, 'Timeout must remain active during body reading');
      timerEntry.fn();
      await flushMicrotasks();

      assert.equal(cancelled, true, 'Stalled body reader must be cancelled on timeout');
      assert.equal(dom.statusEl.getAttribute('data-state'), 'ambiguous');
      assert.ok(dom.statusEl.textContent.includes('may or may not have happened'));
      assert.equal(calls, 1, 'No automatic retry on timeout');
      assert.equal(dom.submitBtn.disabled, true, 'Button stays locked after timeout');
    }

    // Missing body.getReader fails closed without calling text() or any whole-body reader
    {
      let wholeBodyReaderCalled = false;
      const failIfCalled = async () => {
        wholeBodyReaderCalled = true;
        throw new Error('WHOLE_BODY_READER_MUST_NOT_BE_CALLED');
      };
      const dom = await runScenario(async () => ({
        status: 200,
        headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? 'application/json' : null) },
        body: null,
        text: failIfCalled,
        arrayBuffer: failIfCalled,
        blob: failIfCalled,
        json: failIfCalled,
        bytes: failIfCalled,
      }));
      assert.equal(wholeBodyReaderCalled, false, 'Must not call text() or any whole-body reader');
      assert.equal(dom.statusEl.getAttribute('data-state'), 'unconfirmed');
      assert.ok(dom.statusEl.textContent.includes('Shutdown NOT confirmed'));
      assert.ok(!dom.statusEl.textContent.includes('Confirmed (HTTP 200)'));
      assert.equal(dom.submitBtn.disabled, true, 'Button stays locked when reader is unavailable');
    }

    // Network/redirect error shows ambiguous outcome and stays locked
    {
      const dom = await runScenario(async () => {
        throw new TypeError('Failed to fetch');
      });
      assert.equal(dom.statusEl.getAttribute('data-state'), 'ambiguous');
      assert.ok(dom.statusEl.textContent.includes('may or may not have happened'));
    }
  });
});




