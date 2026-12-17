// Developed by Builtify.

import { describe, expect, it } from 'vitest';

import {
  BUTTON_PRESET_STYLE,
  buildButtonHtml,
  buildDividerHtml,
  buildHeroHtml,
  normalizeLinkHref,
} from './email-blocks';

describe('normalizeLinkHref', () => {
  it('converts an angle placeholder to Handlebars', () => {
    expect(normalizeLinkHref('<venue_list_url>')).toBe('{{venue_list_url}}');
  });

  it('keeps an existing Handlebars placeholder', () => {
    expect(normalizeLinkHref('{{ venue_list_url }}')).toBe('{{venue_list_url}}');
  });

  it('treats a bare valid name as a placeholder', () => {
    expect(normalizeLinkHref('unsubscribe_url')).toBe('{{unsubscribe_url}}');
  });

  it('keeps https / mailto / tel URLs unchanged', () => {
    expect(normalizeLinkHref('https://venueonmyplate.in/venues')).toBe(
      'https://venueonmyplate.in/venues',
    );
    expect(normalizeLinkHref('mailto:hello@venueonmyplate.in')).toBe(
      'mailto:hello@venueonmyplate.in',
    );
    expect(normalizeLinkHref('tel:+919999999999')).toBe('tel:+919999999999');
  });

  it('rejects unsafe schemes and empty input', () => {
    expect(normalizeLinkHref('javascript:alert(1)')).toBeNull();
    expect(normalizeLinkHref('http://insecure.example')).toBeNull();
    expect(normalizeLinkHref('   ')).toBeNull();
  });
});

describe('buildButtonHtml', () => {
  it('renders an anchor, never a <button>', () => {
    const html = buildButtonHtml({
      text: 'Get best price for you',
      href: '{{venue_list_url}}',
      align: 'center',
      preset: 'gold',
    });
    expect(html).toContain('<a ');
    expect(html).not.toContain('<button');
    expect(html).toContain('href="{{venue_list_url}}"');
    expect(html).toContain('text-align:center');
    expect(html).toContain(BUTTON_PRESET_STYLE.gold);
  });

  it('escapes button text to prevent markup injection', () => {
    const html = buildButtonHtml({
      text: '<script>alert(1)</script>',
      href: 'https://example.com',
      align: 'left',
      preset: 'dark',
    });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('uses inline styles only, no class or event handlers', () => {
    const html = buildButtonHtml({
      text: 'Click',
      href: 'https://example.com',
      align: 'right',
      preset: 'outline',
    });
    expect(html).not.toMatch(/on\w+=/i);
    expect(html).not.toContain('class=');
  });
});

describe('buildHeroHtml', () => {
  it('places the image before the text (no overlay/background-image)', () => {
    const html = buildHeroHtml({
      imageUrl: 'https://cdn.example/public/email/hero.jpg',
      imageAlt: 'Venue',
      title: 'Find your perfect venue',
      subtitle: 'Tell us your date.',
      buttonText: 'Get best price for you',
      buttonHref: '{{venue_list_url}}',
      backgroundColor: '#f6eef2',
    });
    const imgIndex = html.indexOf('<img');
    const headingIndex = html.indexOf('<h2');
    expect(imgIndex).toBeGreaterThanOrEqual(0);
    expect(headingIndex).toBeGreaterThan(imgIndex);
    expect(html).not.toContain('background-image');
    expect(html).not.toContain('position:');
    expect(html).toContain('<a ');
    expect(html).not.toContain('<button');
  });

  it('omits the button when no href is provided', () => {
    const html = buildHeroHtml({
      imageUrl: '',
      imageAlt: '',
      title: 'Title only',
      subtitle: '',
      buttonText: 'Ignored',
      buttonHref: null,
      backgroundColor: '#ffffff',
    });
    expect(html).not.toContain('<a ');
    expect(html).toContain('Title only');
  });
});

describe('buildDividerHtml', () => {
  it('renders a styled hr', () => {
    const html = buildDividerHtml();
    expect(html).toContain('<hr');
    expect(html).toContain('border-top');
  });
});
