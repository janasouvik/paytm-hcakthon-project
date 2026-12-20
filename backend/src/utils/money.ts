/**
 * Decimal-safe integer paise arithmetic for INR currency calculations.
 * Prevents binary floating-point drift across aggregations, MDR fees, refunds, and exports.
 */

export function toPaise(inrAmount: number): number {
  if (!Number.isFinite(inrAmount)) return 0;
  return Math.round(inrAmount * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function roundInr(inrAmount: number): number {
  return fromPaise(toPaise(inrAmount));
}

export function sumInr(values: number[]): number {
  let totalPaise = 0;
  for (const v of values) {
    totalPaise += toPaise(v);
  }
  return fromPaise(totalPaise);
}

export function applyPercentInr(baseInr: number, percent: number): number {
  if (!Number.isFinite(baseInr) || !Number.isFinite(percent)) return 0;
  const paise = toPaise(baseInr);
  const basisPoints = Math.round(percent * 100);
  return fromPaise(Math.round((paise * basisPoints) / 10000));
}

export function calcNetProceedsInr(
  settledGrossInr: number,
  refundInr: number,
  estimatedMdrInr: number
): number {
  const netPaise = Math.max(
    0,
    toPaise(settledGrossInr) - toPaise(refundInr) - toPaise(estimatedMdrInr)
  );
  return fromPaise(netPaise);
}

export function roundPercent(numerator: number, denominator: number): number {
  if (!Number.isFinite(denominator) || denominator <= 0) return 0;
  return Math.round(((numerator / denominator) * 100 + Number.EPSILON) * 100) / 100;
}

/**
 * RFC-4180 CSV cell escaping with formula-injection neutralization (=, +, -, @).
 */
export function csvEscapeCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
