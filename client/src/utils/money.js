const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

/**
 * Single boundary converting rupee amounts entered in the UI to integer paise for the API.
 */
export function rupeesToPaise(rupees) {
  const numeric = Number(rupees);
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  return Math.round(numeric * 100);
}

/**
 * Formats an integer paise amount as whole Indian Rupees (e.g. ₹7,77,672).
 */
export function formatINR(paise) {
  const numeric = Number(paise);
  if (!Number.isFinite(numeric)) {
    return inrFormatter.format(0);
  }
  return inrFormatter.format(Math.round(numeric / 100));
}

/**
 * Formats integer basis points as a clean annual percentage (e.g. 850 -> "8.5%").
 */
export function formatBps(bps) {
  return `${Number((Number(bps) / 100).toFixed(2))}%`;
}
