// Developed by Builtify.

import type { EnquirySource, EnquiryStatus } from '@vomp/types';

export function formatDateTime(value?: string): string {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

export function formatDate(value?: string): string {
  if (!value) return '—';
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

export function formatStatusLabel(status: string): string {
  return status
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatEnquirySource(source: EnquirySource | string): string {
  const mapping: Record<string, string> = {
    QUICK_QUOTE: 'Quick quote',
    VENUE_DETAIL_QUOTE: 'Venue detail quote',
    PRICE_BEAT_CHALLENGE: 'Price beat challenge',
    VENUE_PARTNER: 'Venue partner',
    CONTACT: 'Contact',
  };
  return mapping[source] ?? formatStatusLabel(source);
}

export function maskMobileNumber(mobile?: string | null): string {
  if (!mobile) return '—';
  const digits = mobile.replace(/\D/g, '');
  if (digits.length < 5) return mobile;
  return `+91XXXXX${digits.slice(-5)}`;
}

export function enquiryStatusTone(
  status: EnquiryStatus,
): 'warning' | 'info' | 'success' | 'default' | 'error' {
  if (status === 'NEW') return 'warning';
  if (status === 'CONTACTED') return 'info';
  if (status === 'QUALIFIED') return 'success';
  if (status === 'SPAM') return 'error';
  return 'default';
}

export function normalizeWhatsAppNumber(value?: string | null): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

export function buildWhatsAppHref(target: string, message: string): string {
  return `https://wa.me/${target}?text=${encodeURIComponent(message)}`;
}
