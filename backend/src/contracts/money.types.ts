export const CURRENCY_DECIMALS: Record<string, number> = {
  BTN: 2,
  INR: 2,
  USD: 2,
  NPR: 2,
  BDT: 2,
  JPY: 0,
  KWD: 3,
  BHD: 3,
};

export function getCurrencyDecimals(currencyCode: string): number {
  const code = currencyCode.toUpperCase();
  return CURRENCY_DECIMALS[code] ?? 2;
}

export function toMinorUnits(majorAmount: number, currencyCode: string): number {
  const factor = Math.pow(10, getCurrencyDecimals(currencyCode));
  const minor = Math.round(majorAmount * factor);
  if (!Number.isSafeInteger(minor)) {
    throw new Error(`Monetary value exceeds safe integer range for ${currencyCode}`);
  }
  return minor;
}

export function toMajorUnits(minorAmount: number, currencyCode: string): number {
  const factor = Math.pow(10, getCurrencyDecimals(currencyCode));
  return Number((minorAmount / factor).toFixed(getCurrencyDecimals(currencyCode)));
}

export function assertNonNegativeSafeInt(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Invalid minor-unit monetary amount for ${label}: ${value}`);
  }
  return value;
}

export function serializeMinorAmount(minorAmount: number | bigint): string | number {
  if (typeof minorAmount === 'bigint') {
    return minorAmount <= BigInt(Number.MAX_SAFE_INTEGER) && minorAmount >= BigInt(Number.MIN_SAFE_INTEGER)
      ? Number(minorAmount)
      : minorAmount.toString();
  }
  return minorAmount;
}
