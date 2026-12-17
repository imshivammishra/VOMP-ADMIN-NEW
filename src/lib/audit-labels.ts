// Developed by Builtify.

/**
 * Human-readable labels for audit log action codes.
 *
 * Keep this list in lock-step with the @AuditLog(...) decorators in
 * apps/api/src/modules. Unknown actions fall back to the raw action code.
 */
const ACTION_LABELS: Record<string, string> = {
  'settings.update': 'Settings updated',
  'settings.sql_runner.run': 'SQL runner used',
  'venue.create': 'Venue created',
  'venue.update': 'Venue updated',
  'venue.publish': 'Venue published',
  'venue.archive': 'Venue archived',
  'venue.delete': 'Venue permanently deleted',
  'enquiry.delete': 'Enquiry deleted',
  'reel.create': 'Reel added',
  'reel.bulk_create': 'Reels bulk imported',
  'reel.update': 'Reel updated',
  'reel.delete': 'Reel deleted',
  'reel.reorder': 'Reels reordered',
  'venue.media.upload': 'Venue media uploaded',
  'venue.media.attach': 'Venue media attached',
  'venue.media.reorder': 'Venue media reordered',
  'venue.media.delete': 'Venue media removed',
  'venue.media.cover': 'Venue cover updated',
  'enquiry.transition': 'Enquiry status changed',
  'enquiry.note': 'Enquiry note added',
  'admin.login': 'Admin signed in',
  'admin.logout': 'Admin signed out',
  'admin.refresh': 'Admin session refreshed',
};

export function describeAuditAction(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

/**
 * Redact obviously secret-looking values inside an audit diff before
 * displaying them in the UI. The server already strips authorization
 * headers and OTPs; this is a defence-in-depth pass for any new key
 * that slips through.
 */
const SECRET_KEY_RE = /(secret|token|password|salt|key|otp|cookie)/i;

export function maskAuditValue(key: string, value: unknown): string {
  if (SECRET_KEY_RE.test(key)) return '[REDACTED]';
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') {
    return value.length > 120 ? `${value.slice(0, 117)}…` : value;
  }
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  try {
    const json = JSON.stringify(value);
    return json.length > 200 ? `${json.slice(0, 197)}…` : json;
  } catch {
    return '[unserialisable]';
  }
}

export function humaniseKey(key: string): string {
  return key
    .replace(/[._]/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
