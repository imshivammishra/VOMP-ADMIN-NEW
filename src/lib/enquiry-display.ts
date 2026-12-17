// Developed by Builtify.

import type { Enquiry } from '@vomp/types';

type EnquiryContext = Enquiry['context'];

// Public enquiry forms persist some fields at the top level (mapped to
// dedicated DB columns) and mirror supplementary detail inside `context`.
// Older or partially-mapped submissions occasionally carry a value in only one
// of those places, so the admin UI reads through both with a defined
// precedence rather than trusting a single source. These helpers centralise
// that precedence so the list and detail views stay consistent.

function readContextString(context: EnquiryContext, key: string): string | null {
  const value = context[key];
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function readContextNumber(context: EnquiryContext, key: string): number | null {
  const value = context[key];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const digits = value.replace(/[\D]/g, '');
    if (!digits) return null;
    const parsed = Number(digits);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function getEnquiryEmail(enquiry: Enquiry): string | null {
  if (enquiry.email && enquiry.email.trim().length > 0) return enquiry.email.trim();
  return readContextString(enquiry.context, 'email');
}

export function getEnquiryVenueName(enquiry: Enquiry): string | null {
  const topLevel = enquiry.venueName?.trim() ?? '';
  const contextVenueName =
    readContextString(enquiry.context, 'currentVenueName') ??
    readContextString(enquiry.context, 'venueName');

  // Guard against the historical mapping bug where the customer's name leaked
  // into `venueName`. When the stored venue name is identical to the lead's
  // name and the context preserved the real venue, trust the context value.
  if (topLevel && topLevel === enquiry.name.trim() && contextVenueName) {
    return contextVenueName;
  }

  if (topLevel) return topLevel;
  return contextVenueName;
}

export function getEnquiryCity(enquiry: Enquiry): string | null {
  if (enquiry.city && enquiry.city.trim().length > 0) return enquiry.city.trim();
  return (
    readContextString(enquiry.context, 'currentVenueCity') ??
    readContextString(enquiry.context, 'city')
  );
}

export function getEnquiryMobile(enquiry: Enquiry): string | null {
  if (enquiry.mobile && enquiry.mobile.trim().length > 0) return enquiry.mobile.trim();
  const number = readContextString(enquiry.context, 'mobile_number');
  if (!number) return null;
  const countryCode = readContextString(enquiry.context, 'country_code');
  const digits = number.replace(/\D/g, '');
  if (countryCode) {
    const normalizedCode = countryCode.startsWith('+') ? countryCode : `+${countryCode}`;
    return `${normalizedCode}${digits}`;
  }
  return digits;
}

export function getEnquiryGuestCount(enquiry: Enquiry): number | null {
  if (typeof enquiry.guestCount === 'number') return enquiry.guestCount;
  return (
    readContextNumber(enquiry.context, 'guestCount') ??
    readContextNumber(enquiry.context, 'expected_guest_count')
  );
}

export function getEnquiryEventDate(enquiry: Enquiry): string | null {
  if (enquiry.eventDate) return enquiry.eventDate;
  return readContextString(enquiry.context, 'eventDate');
}

export function getEnquiryMarketingConsent(enquiry: Enquiry): boolean | null {
  if (typeof enquiry.marketingConsent === 'boolean') return enquiry.marketingConsent;
  const value = enquiry.context.marketingConsent;
  if (typeof value === 'boolean') return value;
  return null;
}
