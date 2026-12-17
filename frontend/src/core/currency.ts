/**
 * Converts integer satang (BIGINT from backend) into formatted Thai Baht string.
 * Never performs floating-point money calculations for storage or totals.
 */
export function formatSatangToBaht(satang: number): string {
  if (!Number.isFinite(satang)) {
    return '฿0.00';
  }

  const safeSatang = Math.trunc(satang);
  const isNegative = safeSatang < 0;
  const absSatang = Math.abs(safeSatang);
  const baht = Math.floor(absSatang / 100);
  const remainder = absSatang % 100;

  const formattedBaht = baht.toLocaleString('en-US');
  const formattedSatang = remainder.toString().padStart(2, '0');

  return `${isNegative ? '-' : ''}฿${formattedBaht}.${formattedSatang}`;
}
