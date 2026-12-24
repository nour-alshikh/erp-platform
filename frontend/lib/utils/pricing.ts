/** A percentage of an amount in cents. The API rounds the same way: half a cent goes up. */
export const percentOf = (cents: number, rate: number) =>
  Math.floor((cents * Math.round(rate * 100) + 5000) / 10000);

export interface PricedLine {
  qty: number;
  unit_price: number; // cents
  discount?: number;  // cents, on the whole line
  tax_rate: number;
}

/**
 * Totals of a document, worked out like the API does: a discount on the whole sale is shared
 * between the lines by their value, then VAT is added to each line.
 */
export function priceLines(lines: PricedLine[], saleDiscount = 0) {
  const values = lines.map((l) => l.qty * l.unit_price - (l.discount ?? 0));
  const value = values.reduce((sum, v) => sum + v, 0);
  const shareUpTo = (seen: number) => (value > 0 ? Math.floor((saleDiscount * seen) / value) : 0);

  let seen = 0;
  let tax = 0;
  lines.forEach((line, i) => {
    const share = shareUpTo(seen + values[i]) - shareUpTo(seen);
    seen += values[i];
    tax += percentOf(values[i] - share, line.tax_rate);
  });

  return { value, net: value - saleDiscount, tax, total: value - saleDiscount + tax };
}
