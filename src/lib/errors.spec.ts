// Developed by Builtify.

import { describe, expect, it } from 'vitest';

import { getProblemFieldErrors, toErrorMessage } from './errors';

describe('errors', () => {
  it('prefers structured payload messages over generic Error text', () => {
    const error = {
      body: {
        message: 'State is required.',
        detail: 'Please review the form.',
      },
      message: 'Bad Request Exception',
    };

    expect(toErrorMessage(error, 'Fallback')).toBe('State is required.');
  });

  it('supports string and array payload messages from SDK-like errors', () => {
    expect(toErrorMessage({ body: 'Import failed for row 2.' }, 'Fallback')).toBe(
      'Import failed for row 2.',
    );
    expect(
      toErrorMessage(
        {
          response: {
            message: ['State is required.', 'City is required.'],
          },
        },
        'Fallback',
      ),
    ).toBe('State is required., City is required.');
  });

  it('extracts field errors from body or response payloads', () => {
    expect(
      getProblemFieldErrors({
        response: {
          errors: {
            state: ['State is required.'],
          },
        },
      }),
    ).toEqual({ state: ['State is required.'] });
  });

  it('extracts field errors from key and message arrays', () => {
    expect(
      getProblemFieldErrors({
        body: {
          errors: [
            { key: 'tracking.metaPixel.pixelId', message: 'Use the numeric Meta Pixel ID.' },
            { key: 'support.email', message: 'Enter a valid email address.' },
            { key: 'tracking.metaPixel.pixelId', message: 'This value is required.' },
          ],
        },
      }),
    ).toEqual({
      'tracking.metaPixel.pixelId': [
        'Use the numeric Meta Pixel ID.',
        'This value is required.',
      ],
      'support.email': ['Enter a valid email address.'],
    });
  });
});
