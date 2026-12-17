// Developed by Builtify.

/** Format a number as Indian Rupee budget display. */
export const formatINR = (amount: number): string => {
  if (amount >= 1_00_00_000) return `₹${(amount / 1_00_00_000).toFixed(1)}Cr`;
  if (amount >= 1_00_000) return `₹${(amount / 1_00_000).toFixed(1)}L`;
  if (amount >= 1_000) return `₹${(amount / 1_000).toFixed(0)}K`;
  return `₹${amount}`;
};

/** Mask mobile for safe logging — never log full number per copilot rules §7. */
export const maskMobile = (mobile: string): string => {
  if (!/^\+91\d{10}$/.test(mobile)) return '+91XXXXXXXXXX';
  return `${mobile.slice(0, 6)}XXXXX${mobile.slice(-2)}`;
};

/** Pluralize an English word based on count. */
export const pluralize = (count: number, singular: string, plural?: string): string =>
  count === 1 ? singular : plural ?? `${singular}s`;
