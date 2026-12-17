// Developed by Builtify.

import type { Enquiry } from '@vomp/types';

import {
  getEnquiryCity,
  getEnquiryEmail,
  getEnquiryEventDate,
  getEnquiryGuestCount,
  getEnquiryMobile,
  getEnquiryVenueName,
} from './enquiry-display';

/**
 * Converts an enquiry list to a CSV download. Used for offline review of
 * price-beat challenges and other sourced lead segments — we serialise
 * only the operations-relevant fields (PII included intentionally so
 * operators can copy contact details into outreach tools).
 */
export function downloadEnquiriesCsv(enquiries: readonly Enquiry[], fileName: string): void {
  const header = [
    'Created',
    'Name',
    'Mobile',
    'Email',
    'City',
    'Venue',
    'Event date',
    'Guest count',
    'Source',
    'Status',
    'Attachments',
    'Message',
  ];

  const rows = enquiries.map((enquiry) => [
    enquiry.createdAt,
    enquiry.name,
    getEnquiryMobile(enquiry) ?? enquiry.mobile,
    getEnquiryEmail(enquiry) ?? '',
    getEnquiryCity(enquiry) ?? '',
    getEnquiryVenueName(enquiry) ?? '',
    getEnquiryEventDate(enquiry) ?? '',
    getEnquiryGuestCount(enquiry)?.toString() ?? '',
    enquiry.source,
    enquiry.status,
    (enquiry.attachments ?? []).length.toString(),
    enquiry.message ?? '',
  ]);

  const csv = [header, ...rows].map(toCsvRow).join('\r\n');

  // Prepend the UTF-8 BOM so Excel opens the file with the correct
  // encoding when operators double-click it instead of importing.
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function toCsvRow(values: readonly string[]): string {
  return values.map(escapeCell).join(',');
}

function escapeCell(value: string): string {
  if (value === '') return '';
  const needsQuote = /[",\r\n]/.test(value);
  const safe = value.replace(/"/g, '""');
  return needsQuote ? `"${safe}"` : safe;
}
