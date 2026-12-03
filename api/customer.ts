import type { IncomingMessage, ServerResponse } from 'http';
import { parse as parseUrl } from 'url';
import {
  getSession,
  isCustomAccountsEnabled,
  hasTesterAccess,
  SHOPIFY_SHOP_ID,
  HOSTED_ACCOUNT_FALLBACK_URL,
} from './auth.js';

export const CUSTOMER_ACCOUNT_API_VERSION = '2026-10';

export const CUSTOMER_GRAPHQL_QUERIES = {
  GetCustomerDashboard: `
    query GetCustomerDashboard {
      customer {
        id
        firstName
        lastName
        displayName
        emailAddress {
          emailAddress
        }
        phoneNumber {
          phoneNumber
        }
        defaultAddress {
          id
          address1
          address2
          city
          province
          zip
          country
          formatted
        }
        orders(first: 10, sortKey: PROCESSED_AT, reverse: true) {
          pageInfo {
            hasNextPage
            hasPreviousPage
            startCursor
            endCursor
          }
          edges {
            node {
              id
              name
              number
              processedAt
              financialStatus
              fulfillmentStatus
              totalPrice {
                amount
                currencyCode
              }
              subtotal {
                amount
                currencyCode
              }
              totalTax {
                amount
                currencyCode
              }
              totalShipping {
                amount
                currencyCode
              }
              lineItems(first: 50) {
                pageInfo {
                  hasNextPage
                  endCursor
                }
                edges {
                  node {
                    id
                    title
                    quantity
                    variantTitle
                    price {
                      amount
                      currencyCode
                    }
                    image {
                      url
                      altText
                    }
                  }
                }
              }
              fulfillments(first: 10) {
                pageInfo {
                  hasNextPage
                }
                edges {
                  node {
                    id
                    status
                    latestShipmentStatus
                    estimatedDeliveryAt
                    trackingInformation {
                      company
                      number
                      url
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  `,

  GetCustomerOrders: `
    query GetCustomerOrders($first: Int, $after: String, $last: Int, $before: String) {
      customer {
        orders(first: $first, after: $after, last: $last, before: $before, sortKey: PROCESSED_AT, reverse: true) {
          pageInfo {
            hasNextPage
            hasPreviousPage
            startCursor
            endCursor
          }
          edges {
            node {
              id
              name
              number
              processedAt
              financialStatus
              fulfillmentStatus
              totalPrice {
                amount
                currencyCode
              }
              subtotal {
                amount
                currencyCode
              }
              totalTax {
                amount
                currencyCode
              }
              totalShipping {
                amount
                currencyCode
              }
              lineItems(first: 50) {
                pageInfo {
                  hasNextPage
                  endCursor
                }
                edges {
                  node {
                    id
                    title
                    quantity
                    variantTitle
                    price {
                      amount
                      currencyCode
                    }
                    image {
                      url
                      altText
                    }
                  }
                }
              }
              fulfillments(first: 10) {
                pageInfo {
                  hasNextPage
                }
                edges {
                  node {
                    id
                    status
                    latestShipmentStatus
                    estimatedDeliveryAt
                    trackingInformation {
                      company
                      number
                      url
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  `,

  GetCustomerOrder: `
    query GetCustomerOrder($id: ID!) {
      order(id: $id) {
        id
        name
        number
        processedAt
        financialStatus
        fulfillmentStatus
        totalPrice {
          amount
          currencyCode
        }
        subtotal {
          amount
          currencyCode
        }
        totalTax {
          amount
          currencyCode
        }
        totalShipping {
          amount
          currencyCode
        }
        lineItems(first: 50) {
          pageInfo {
            hasNextPage
            hasPreviousPage
            startCursor
            endCursor
          }
          edges {
            node {
              id
              title
              quantity
              variantTitle
              price {
                amount
                currencyCode
              }
              image {
                url
                altText
              }
            }
          }
        }
        fulfillments(first: 20) {
          pageInfo {
            hasNextPage
            hasPreviousPage
            startCursor
            endCursor
          }
          edges {
            node {
              id
              status
              latestShipmentStatus
              estimatedDeliveryAt
              trackingInformation {
                company
                number
                url
              }
            }
          }
        }
      }
    }
  `,

  GetCustomerProfile: `
    query GetCustomerProfile {
      customer {
        id
        firstName
        lastName
        displayName
        emailAddress {
          emailAddress
        }
        phoneNumber {
          phoneNumber
        }
        defaultAddress {
          id
          address1
          address2
          city
          province
          zip
          country
          formatted
        }
        addresses(first: 10) {
          pageInfo {
            hasNextPage
          }
          edges {
            node {
              id
              address1
              address2
              city
              province
              zip
              country
              formatted
            }
          }
        }
      }
    }
  `,
};

function sanitizeIdentifier(input?: string | null, maxLength = 128): string | null {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > maxLength) return null;
  if (!/^[a-zA-Z0-9_:\-/#]+$/.test(trimmed)) return null;
  return trimmed;
}

function sanitizeCursor(input?: string | null): string | null {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 256) return null;
  if (!/^[A-Za-z0-9+/=_-]+$/.test(trimmed)) return null;
  return trimmed;
}

function parseStrictOrderNumberToken(token: string): number | null {
  if (!/^\d+$/.test(token)) return null;
  const parsed = Number(token);
  if (!Number.isSafeInteger(parsed) || parsed < 0) return null;
  return parsed;
}

function isValidSourceOrderNumber(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    !Object.is(value, -0)
  );
}

export type StrictCustomerOrderMatchResult<T = any> =
  | { status: 'matched'; order: T; matchedBy: 'id' | 'name' | 'number' }
  | { status: 'ambiguous'; matchedBy: 'id' | 'name' | 'number' }
  | { status: 'not_found' };

export function selectStrictCustomerOrder<
  T extends { id?: unknown; name?: unknown; number?: unknown }
>(orders: readonly T[], rawTarget: string | null | undefined): StrictCustomerOrderMatchResult<T> {
  if (typeof rawTarget !== 'string') {
    return { status: 'not_found' };
  }
  const target = rawTarget.trim();
  if (!target) {
    return { status: 'not_found' };
  }

  // Wrong resource-type GIDs (e.g. DraftOrder, Customer) must never fall through to numeric matching.
  if (target.startsWith('gid://') && !target.startsWith('gid://shopify/Order/')) {
    return { status: 'not_found' };
  }

  const candidates = orders.filter((o): o is T => Boolean(o && typeof o === 'object'));

  // Tier 1: Exact order ID
  const idMatches = candidates.filter(
    (o) => typeof o.id === 'string' && o.id.trim().length > 0 && o.id === target
  );
  if (idMatches.length === 1) {
    return { status: 'matched', order: idMatches[0], matchedBy: 'id' };
  }
  if (idMatches.length > 1) {
    return { status: 'ambiguous', matchedBy: 'id' };
  }

  // Tier 2: Exact order name
  const nameMatches = candidates.filter(
    (o) => typeof o.name === 'string' && o.name.trim().length > 0 && o.name === target
  );
  if (nameMatches.length === 1) {
    return { status: 'matched', order: nameMatches[0], matchedBy: 'name' };
  }
  if (nameMatches.length > 1) {
    return { status: 'ambiguous', matchedBy: 'name' };
  }

  // Tier 3: Strictly validated decimal-integer order number
  const targetNumber = parseStrictOrderNumberToken(target);
  if (targetNumber !== null) {
    const numberMatches = candidates.filter(
      (o) => isValidSourceOrderNumber(o.number) && o.number === targetNumber
    );
    if (numberMatches.length === 1) {
      return { status: 'matched', order: numberMatches[0], matchedBy: 'number' };
    }
    if (numberMatches.length > 1) {
      return { status: 'ambiguous', matchedBy: 'number' };
    }
  }

  return { status: 'not_found' };
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');

  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Allow', 'GET');
    res.end(JSON.stringify({ error: 'Method not allowed. Use GET.' }));
    return;
  }

  // 1. Enforce Server-Side Feature Flag or Authorized Tester Access
  const globalEnabled = isCustomAccountsEnabled();
  const testerAccess = await hasTesterAccess(req);
  if (!globalEnabled && !testerAccess) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: 'FEATURE_DISABLED',
        message: 'Custom customer accounts are currently disabled.',
        hostedFallbackUrl: HOSTED_ACCOUNT_FALLBACK_URL,
      })
    );
    return;
  }

  // 2. Validate Authenticated Session
  const session = await getSession(req, res);
  if (!session || !session.accessToken) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: 'UNAUTHENTICATED',
        message: 'No active customer account session. Please sign in.',
        hostedFallbackUrl: HOSTED_ACCOUNT_FALLBACK_URL,
      })
    );
    return;
  }

  const parsedUrl = parseUrl(req.url || '', true);
  const action = (parsedUrl.query.action as string) || (parsedUrl.pathname?.split('/').pop()) || 'dashboard';
  const customerApiEndpoint = `https://shopify.com/${SHOPIFY_SHOP_ID}/account/customer/api/${CUSTOMER_ACCOUNT_API_VERSION}/graphql.json`;

  try {
    // ------------------------------------------------------------------------
    // ACTION: ORDER (Customer-authorized direct or paginated order lookup)
    // ------------------------------------------------------------------------
    if (action === 'order') {
      const rawId = parsedUrl.query.id as string;
      const sanitizedId = sanitizeIdentifier(rawId);

      if (!sanitizedId) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'INVALID_ORDER_ID', message: 'A valid order identifier is required.' }));
        return;
      }

      // Case A: The identifier is an actual Shopify Order GraphQL GID
      if (
        sanitizedId.startsWith('gid://shopify/Order/') &&
        sanitizedId.length > 'gid://shopify/Order/'.length
      ) {
        const queryRes = await fetch(customerApiEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: session.accessToken,
          },
          body: JSON.stringify({
            query: CUSTOMER_GRAPHQL_QUERIES.GetCustomerOrder,
            variables: { id: sanitizedId },
          }),
          signal: AbortSignal.timeout(10000),
        });

        if (!queryRes.ok) {
          if (queryRes.status === 401) {
            res.statusCode = 401;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error: 'SESSION_EXPIRED',
                message: 'Your customer session has expired. Please sign in again.',
                hostedFallbackUrl: HOSTED_ACCOUNT_FALLBACK_URL,
              })
            );
            return;
          }

          console.error('[Customer Account API Order Request Failed]: HTTP', queryRes.status);
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              error: 'SHOPIFY_API_ERROR',
              message: 'Unable to communicate with Shopify Customer Account API.',
            })
          );
          return;
        }

        const data = await queryRes.json();

        // Handle GraphQL errors honestly without converting to ORDER_NOT_FOUND
        if (data.errors && Array.isArray(data.errors) && data.errors.length > 0) {
          const firstError = data.errors[0];
          console.error('[Customer Account GraphQL Order Error]:', firstError?.message);
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              error: 'GRAPHQL_ERROR',
              message: firstError?.message || 'Customer Account API query execution error',
            })
          );
          return;
        }

        const order = data.data?.order;
        if (!order) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              error: 'ORDER_NOT_FOUND',
              message: 'Order not found for authenticated customer.',
              incompleteResults: false,
            })
          );
          return;
        }

        const hasMoreLineItems = Boolean(order.lineItems?.pageInfo?.hasNextPage);
        const hasMoreFulfillments = Boolean(order.fulfillments?.pageInfo?.hasNextPage);

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            order: {
              ...order,
              hasMoreLineItems,
              hasMoreFulfillments,
            },
            incompleteResults: false,
          })
        );
        return;
      }

      // Reject wrong resource-type GIDs (or empty Order GID prefix) without scanning orders or matching numerically
      if (sanitizedId.startsWith('gid://')) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            error: 'ORDER_NOT_FOUND',
            message: 'Order not found for authenticated customer.',
            incompleteResults: false,
          })
        );
        return;
      }

      // Case B: Bounded customer-authorized paginated search across up to 250 recent orders (5 pages x 50)
      let cursor: string | null = null;
      let page = 0;
      const MAX_PAGES = 5;
      const collectedOrders: any[] = [];
      let hasMorePages = false;
      let unknownCompleteness = false;
      let hadMalformedEdges = false;

      while (page < MAX_PAGES) {
        page++;
        const pageRes = await fetch(customerApiEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: session.accessToken,
          },
          body: JSON.stringify({
            query: CUSTOMER_GRAPHQL_QUERIES.GetCustomerOrders,
            variables: cursor ? { first: 50, after: cursor } : { first: 50 },
          }),
          signal: AbortSignal.timeout(10000),
        });

        if (!pageRes.ok) {
          if (pageRes.status === 401) {
            res.statusCode = 401;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error: 'SESSION_EXPIRED',
                message: 'Your customer session has expired. Please sign in again.',
                hostedFallbackUrl: HOSTED_ACCOUNT_FALLBACK_URL,
              })
            );
            return;
          }

          console.error('[Customer Account API Paginated Search Failed]: HTTP', pageRes.status);
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              error: 'SHOPIFY_API_ERROR',
              message: 'Unable to communicate with Shopify Customer Account API.',
            })
          );
          return;
        }

        const pageJson = await pageRes.json();

        if (pageJson.errors && Array.isArray(pageJson.errors) && pageJson.errors.length > 0) {
          const firstError = pageJson.errors[0];
          console.error('[Customer Account GraphQL Search Error]:', firstError?.message);
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              error: 'GRAPHQL_ERROR',
              message: firstError?.message || 'Customer Account API query execution error',
            })
          );
          return;
        }

        const ordersConnection = pageJson.data?.customer?.orders;
        if (!ordersConnection || typeof ordersConnection !== 'object' || !Array.isArray(ordersConnection.edges)) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              error: 'SHOPIFY_API_ERROR',
              message: 'Malformed orders response from Shopify Customer Account API.',
            })
          );
          return;
        }

        for (const edge of ordersConnection.edges) {
          if (
            edge &&
            typeof edge === 'object' &&
            !Array.isArray(edge) &&
            edge.node &&
            typeof edge.node === 'object' &&
            !Array.isArray(edge.node)
          ) {
            collectedOrders.push(edge.node);
          } else {
            hadMalformedEdges = true;
          }
        }

        const pageInfo = ordersConnection.pageInfo;
        if (!pageInfo || typeof pageInfo !== 'object' || typeof pageInfo.hasNextPage !== 'boolean') {
          unknownCompleteness = true;
          hasMorePages = false;
          break;
        }

        hasMorePages = pageInfo.hasNextPage;
        if (!hasMorePages) {
          break;
        }
        if (typeof pageInfo.endCursor !== 'string' || !pageInfo.endCursor.trim()) {
          unknownCompleteness = true;
          break;
        }
        cursor = pageInfo.endCursor.trim();
      }

      const matchResult = selectStrictCustomerOrder(collectedOrders, sanitizedId);
      const isBoundedIncomplete = hasMorePages || unknownCompleteness || hadMalformedEdges;

      const buildLookupScope = (
        matchedBy: 'id' | 'name' | 'number' | null,
        matchStatus: 'matched' | 'ambiguous' | 'not_found'
      ) => {
        let scopeNote: string;
        if (matchStatus === 'matched') {
          if (isBoundedIncomplete && (matchedBy === 'name' || matchedBy === 'number')) {
            scopeNote = `Matched by ${matchedBy} across ${collectedOrders.length} loaded customer orders; uniqueness was established only within the searched subset because additional pages or unknown/partial results remain.`;
          } else if (isBoundedIncomplete) {
            scopeNote = `Matched by ${matchedBy} across ${collectedOrders.length} loaded customer orders; additional pages or unknown/partial results remain beyond the searched subset.`;
          } else {
            scopeNote = `Matched by ${matchedBy} across all ${collectedOrders.length} loaded customer orders in this bounded search.`;
          }
        } else if (matchStatus === 'ambiguous') {
          scopeNote = isBoundedIncomplete
            ? `Multiple orders matched by ${matchedBy} within the ${collectedOrders.length} loaded customer orders searched; additional pages or unknown/partial results remain.`
            : `Multiple orders matched by ${matchedBy} across ${collectedOrders.length} loaded customer orders.`;
        } else if (hasMorePages) {
          scopeNote = `Searched ${collectedOrders.length} recent customer orders across ${page} pages (limit ${MAX_PAGES} pages); additional pages remain.`;
        } else if (isBoundedIncomplete) {
          scopeNote = `Searched ${collectedOrders.length} loaded customer orders; search completeness could not be confirmed due to missing pagination metadata or malformed records.`;
        } else {
          scopeNote = `Searched all ${collectedOrders.length} customer orders returned.`;
        }

        return {
          matchedBy,
          searchedOrderCount: collectedOrders.length,
          pagesSearched: page,
          maxPages: MAX_PAGES,
          hasMorePages,
          unknownCompleteness,
          hadMalformedRecords: hadMalformedEdges,
          uniquenessScope:
            matchStatus === 'matched'
              ? isBoundedIncomplete
                ? 'searched_subset_only'
                : 'complete_account_orders'
              : null,
          scopeNote,
        };
      };

      if (matchResult.status === 'matched') {
        const matchedOrder = matchResult.order;
        const hasMoreLineItems = Boolean(matchedOrder.lineItems?.pageInfo?.hasNextPage);
        const hasMoreFulfillments = Boolean(matchedOrder.fulfillments?.pageInfo?.hasNextPage);

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            order: {
              ...matchedOrder,
              hasMoreLineItems,
              hasMoreFulfillments,
            },
            incompleteResults: isBoundedIncomplete,
            lookupScope: buildLookupScope(matchResult.matchedBy, 'matched'),
          })
        );
        return;
      }

      if (matchResult.status === 'ambiguous') {
        res.statusCode = 409;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            error: 'AMBIGUOUS_ORDER_IDENTIFIER',
            message: 'Multiple customer orders matched that identifier. Please select an order by its unique ID.',
            incompleteResults: isBoundedIncomplete,
            lookupScope: buildLookupScope(matchResult.matchedBy, 'ambiguous'),
          })
        );
        return;
      }

      // Not found after bounded paginated search
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: 'ORDER_NOT_FOUND',
          message: hasMorePages
            ? `Order not found within the ${collectedOrders.length} searched recent customer orders (bounded to up to 250 orders); additional orders exist.`
            : isBoundedIncomplete
            ? `Order not found within the ${collectedOrders.length} loaded customer orders; search completeness could not be confirmed.`
            : 'Order not found for authenticated customer.',
          incompleteResults: isBoundedIncomplete,
          lookupScope: buildLookupScope(null, 'not_found'),
        })
      );
      return;
    }

    // ------------------------------------------------------------------------
    // ACTION: DASHBOARD, ORDERS, or PROFILE
    // ------------------------------------------------------------------------
    let query: string;
    let variables: Record<string, any> = {};

    if (action === 'dashboard') {
      query = CUSTOMER_GRAPHQL_QUERIES.GetCustomerDashboard;
    } else if (action === 'orders') {
      query = CUSTOMER_GRAPHQL_QUERIES.GetCustomerOrders;
      const rawCursor = parsedUrl.query.cursor as string;
      const direction = parsedUrl.query.direction as string;
      const cursor = sanitizeCursor(rawCursor);

      if (direction === 'prev' && cursor) {
        variables = { last: 10, before: cursor };
      } else if (cursor) {
        variables = { first: 10, after: cursor };
      } else {
        variables = { first: 10 };
      }
    } else if (action === 'profile') {
      query = CUSTOMER_GRAPHQL_QUERIES.GetCustomerProfile;
    } else {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: `Unknown customer action: "${action}"` }));
      return;
    }

    const shopifyRes = await fetch(customerApiEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: session.accessToken,
      },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(10000),
    });

    if (!shopifyRes.ok) {
      if (shopifyRes.status === 401) {
        res.statusCode = 401;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            error: 'SESSION_EXPIRED',
            message: 'Your customer session has expired. Please sign in again.',
            hostedFallbackUrl: HOSTED_ACCOUNT_FALLBACK_URL,
          })
        );
        return;
      }

      console.error('[Customer Account API Request Failed]: HTTP', shopifyRes.status);
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: 'SHOPIFY_API_ERROR',
          message: 'Unable to communicate with Shopify Customer Account API.',
        })
      );
      return;
    }

    const data = await shopifyRes.json();

    if (data.errors && Array.isArray(data.errors) && data.errors.length > 0) {
      const firstError = data.errors[0];
      console.error('[Customer Account GraphQL Error]:', firstError?.message);
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: 'GRAPHQL_ERROR',
          message: firstError?.message || 'Customer Account API query execution error',
        })
      );
      return;
    }

    // Attach consistent pagination indicators without inventing false when metadata is missing
    const ordersConnection = data.data?.customer?.orders;
    const rawHasNextPage = ordersConnection?.pageInfo?.hasNextPage;
    const hasMoreOrders = typeof rawHasNextPage === 'boolean' ? rawHasNextPage : null;

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ...data,
        hasMoreOrders,
      })
    );
  } catch (err: any) {
    console.error('[Customer Handler Error]: Request processing error');
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'INTERNAL_ERROR', message: 'Internal server error processing customer request.' }));
    }
  }
}
