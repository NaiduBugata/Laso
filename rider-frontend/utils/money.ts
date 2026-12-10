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

export function toMinorUnits(majorAmount: number, currencyCode = "BTN"): number {
  const decimals = CURRENCY_DECIMALS[currencyCode.toUpperCase()] ?? 2;
  return Math.round(majorAmount * Math.pow(10, decimals));
}

export function toMajorUnits(minorAmount: number, currencyCode = "BTN"): number {
  const decimals = CURRENCY_DECIMALS[currencyCode.toUpperCase()] ?? 2;
  return Number((minorAmount / Math.pow(10, decimals)).toFixed(decimals));
}

export function formatZoneMoney(majorAmount: number, currencyCode = "BTN"): string {
  const code = (currencyCode || "BTN").toUpperCase();
  const formatted = Number(majorAmount || 0).toFixed(CURRENCY_DECIMALS[code] ?? 2).replace(/\.00$/, "");
  if (code === "BTN") return `Nu. ${formatted}`;
  if (code === "INR") return `₹${formatted}`;
  return `${code} ${formatted}`;
}
