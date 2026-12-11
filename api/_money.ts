export interface ServerMoneyInput {
  amount?: unknown;
  currencyCode?: unknown;
}

export interface ParsedServerMoney {
  amount: string;
  currencyCode: string;
}

const DISALLOWED_PLACEHOLDER_CURRENCIES = new Set(['XXX', 'ZZZ', 'XTS']);

function getSupportedCurrencySet(): Set<string> | null {
  try {
    const intlObj = Intl as { supportedValuesOf?: (key: string) => string[] };
    if (typeof intlObj?.supportedValuesOf !== 'function') {
      return null;
    }
    const values = intlObj.supportedValuesOf('currency');
    if (!Array.isArray(values) || values.length === 0) {
      return null;
    }
    return new Set(values.map((code) => String(code).trim().toUpperCase()));
  } catch {
    return null;
  }
}

export function isValidServerCurrencyCode(rawCurrency: unknown): rawCurrency is string {
  if (typeof rawCurrency !== 'string') return false;
  const code = rawCurrency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return false;
  if (DISALLOWED_PLACEHOLDER_CURRENCIES.has(code)) return false;
  const supportedCurrencies = getSupportedCurrencySet();
  if (!supportedCurrencies || !supportedCurrencies.has(code)) {
    return false;
  }
  return true;
}

/**
 * Validates a single Shopify MoneyV2 object as an atomic (amount, currencyCode) pair.
 * Never infers a fallback currency or 0.00 amount, and never mixes fields across objects.
 */
export function parseServerMoneyPair(money: unknown): ParsedServerMoney | null {
  if (!money || typeof money !== 'object' || Array.isArray(money)) {
    return null;
  }

  const candidate = money as ServerMoneyInput;
  if (!isValidServerCurrencyCode(candidate.currencyCode)) {
    return null;
  }
  const currencyCode = (candidate.currencyCode as string).trim().toUpperCase();

  let amountStr = '';
  if (typeof candidate.amount === 'number') {
    if (!Number.isFinite(candidate.amount) || candidate.amount < 0 || Object.is(candidate.amount, -0)) {
      return null;
    }
    const serialized = String(candidate.amount);
    if (!/^\d+(?:\.\d+)?$/.test(serialized)) {
      return null;
    }
    amountStr = serialized;
  } else if (typeof candidate.amount === 'string') {
    const trimmed = candidate.amount.trim();
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(trimmed)) {
      return null;
    }
    const numeric = Number(trimmed);
    if (!Number.isFinite(numeric) || numeric < 0) {
      return null;
    }
    amountStr = trimmed.startsWith('.') ? `0${trimmed}` : trimmed;
  } else {
    return null;
  }

  return {
    amount: amountStr,
    currencyCode,
  };
}

export function formatServerMoneyText(money: unknown): string {
  const parsed = parseServerMoneyPair(money);
  if (!parsed) {
    return 'Price unavailable';
  }
  return `${parsed.currencyCode} ${parsed.amount}`;
}

export function buildTruthfulSchemaOffer(params: {
  money: unknown;
  url: string;
  availableForSale: boolean;
  sku?: string | null;
}): Record<string, any> | undefined {
  const parsed = parseServerMoneyPair(params.money);
  if (!parsed) {
    return undefined;
  }

  const offer: Record<string, any> = {
    '@type': 'Offer',
    url: params.url,
    price: parsed.amount,
    priceCurrency: parsed.currencyCode,
    availability: params.availableForSale
      ? 'https://schema.org/InStock'
      : 'https://schema.org/OutOfStock',
    itemCondition: 'https://schema.org/NewCondition',
  };

  if (typeof params.sku === 'string' && params.sku.trim()) {
    offer.sku = params.sku.trim();
  }

  return offer;
}
