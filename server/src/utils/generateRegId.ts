/**
 * Generates a GFix Digital registration ID in the format: GFX-YYYY-XXXX
 *
 * @param sequenceNumber - The sequence number (1-based) to pad to 4 digits
 * @returns A formatted registration ID string
 *
 * @example
 *   generateRegId(1)  → "GFX-2026-0001"
 *   generateRegId(42) → "GFX-2026-0042"
 */
export function generateRegId(sequenceNumber: number): string {
  const year = new Date().getFullYear();
  const padded = String(sequenceNumber).padStart(4, '0');
  return `GFX-${year}-${padded}`;
}
