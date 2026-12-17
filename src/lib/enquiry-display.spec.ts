// Developed by Builtify.

import { describe, expect, it } from 'vitest';
import type { Enquiry } from '@vomp/types';

import {
  getEnquiryCity,
  getEnquiryEmail,
  getEnquiryEventDate,
  getEnquiryGuestCount,
  getEnquiryMarketingConsent,
  getEnquiryMobile,
  getEnquiryVenueName,
} from './enquiry-display';

function makeEnquiry(overrides: Partial<Enquiry> = {}): Enquiry {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    source: 'VENUE_DETAIL_QUOTE',
    name: 'Adarsh Sharma',
    mobile: '+919644488821',
    status: 'NEW',
    isCampaignLead: false,
    attachments: [],
    context: {},
    createdAt: '2026-05-02T10:00:00.000Z',
    updatedAt: '2026-05-02T10:00:00.000Z',
    ...overrides,
  } as Enquiry;
}

describe('enquiry-display', () => {
  describe('getEnquiryEmail', () => {
    it('prefers the top-level email', () => {
      const enquiry = makeEnquiry({
        email: 'top@example.com',
        context: { email: 'ctx@example.com' },
      });
      expect(getEnquiryEmail(enquiry)).toBe('top@example.com');
    });

    it('falls back to context.email when top-level is missing', () => {
      const enquiry = makeEnquiry({ context: { email: 'ctx@example.com' } });
      expect(getEnquiryEmail(enquiry)).toBe('ctx@example.com');
    });

    it('returns null when neither source has an email', () => {
      expect(getEnquiryEmail(makeEnquiry())).toBeNull();
    });
  });

  describe('getEnquiryVenueName', () => {
    it('uses the top-level venue name when present and trustworthy', () => {
      const enquiry = makeEnquiry({
        venueName: 'Sayaji Resorts and Spa Udaipur',
        context: { currentVenueName: 'Sayaji Resorts and Spa Udaipur' },
      });
      expect(getEnquiryVenueName(enquiry)).toBe('Sayaji Resorts and Spa Udaipur');
    });

    it('falls back to context.currentVenueName when top-level is missing', () => {
      const enquiry = makeEnquiry({
        context: { currentVenueName: 'Sayaji Resorts and Spa Udaipur' },
      });
      expect(getEnquiryVenueName(enquiry)).toBe('Sayaji Resorts and Spa Udaipur');
    });

    it('prefers context when the stored venue name equals the customer name (legacy bug guard)', () => {
      const enquiry = makeEnquiry({
        name: 'Adarsh Sharma',
        venueName: 'Adarsh Sharma',
        context: { currentVenueName: 'Sayaji Resorts and Spa Udaipur' },
      });
      expect(getEnquiryVenueName(enquiry)).toBe('Sayaji Resorts and Spa Udaipur');
    });

    it('keeps the top-level value when it equals the name but context has no venue', () => {
      const enquiry = makeEnquiry({ name: 'Adarsh Sharma', venueName: 'Adarsh Sharma' });
      expect(getEnquiryVenueName(enquiry)).toBe('Adarsh Sharma');
    });
  });

  describe('getEnquiryCity', () => {
    it('falls back to context.currentVenueCity then context.city', () => {
      expect(getEnquiryCity(makeEnquiry({ city: 'Udaipur' }))).toBe('Udaipur');
      expect(
        getEnquiryCity(makeEnquiry({ context: { currentVenueCity: 'Udaipur' } })),
      ).toBe('Udaipur');
      expect(getEnquiryCity(makeEnquiry({ context: { city: 'Jaipur' } }))).toBe('Jaipur');
    });
  });

  describe('getEnquiryMobile', () => {
    it('prefers the top-level mobile', () => {
      expect(getEnquiryMobile(makeEnquiry({ mobile: '+919644488821' }))).toBe('+919644488821');
    });

    it('reconstructs from context country_code and mobile_number', () => {
      const enquiry = makeEnquiry({
        mobile: '',
        context: { country_code: '+91', mobile_number: '9644488821' },
      });
      expect(getEnquiryMobile(enquiry)).toBe('+919644488821');
    });
  });

  describe('getEnquiryGuestCount', () => {
    it('prefers the top-level guest count', () => {
      expect(getEnquiryGuestCount(makeEnquiry({ guestCount: 233 }))).toBe(233);
    });

    it('falls back to context guestCount/expected_guest_count', () => {
      expect(getEnquiryGuestCount(makeEnquiry({ context: { guestCount: 150 } }))).toBe(150);
      expect(
        getEnquiryGuestCount(makeEnquiry({ context: { expected_guest_count: '233' } })),
      ).toBe(233);
    });
  });

  describe('getEnquiryEventDate', () => {
    it('falls back to context.eventDate', () => {
      expect(getEnquiryEventDate(makeEnquiry({ eventDate: '2026-12-01' }))).toBe('2026-12-01');
      expect(
        getEnquiryEventDate(makeEnquiry({ context: { eventDate: '2026-12-01' } })),
      ).toBe('2026-12-01');
    });
  });

  describe('getEnquiryMarketingConsent', () => {
    it('reads the boolean from context when not at the top level', () => {
      expect(
        getEnquiryMarketingConsent(makeEnquiry({ context: { marketingConsent: true } })),
      ).toBe(true);
      expect(getEnquiryMarketingConsent(makeEnquiry())).toBeNull();
    });
  });
});
