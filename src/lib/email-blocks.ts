// Developed by Builtify.

/**
 * Pure builders for email-safe HTML blocks inserted by the rich-text editor.
 *
 * Every string produced here uses only inline styles and tags that survive the
 * server-side EMAIL sanitizer (`sanitizeEmailHtml`). Buttons are real `<a>`
 * anchors (never `<button>`), images are referenced by https URL (never
 * base64), and there are no scripts, iframes, forms or background-image
 * overlays. Authors compose with these blocks; the API remains the source of
 * truth and re-sanitizes on save.
 */

export type ButtonPreset = 'gold' | 'dark' | 'outline';
export type BlockAlign = 'left' | 'center' | 'right';

const BUTTON_BASE =
  'display:inline-block;padding:12px 28px;border-radius:9999px;text-decoration:none;font-weight:bold;font-family:Manrope,Arial,sans-serif;font-size:15px;';

export const BUTTON_PRESET_STYLE: Record<ButtonPreset, string> = {
  gold: `${BUTTON_BASE}background-color:#c8a24a;color:#1a1a1a;`,
  dark: `${BUTTON_BASE}background-color:#16131d;color:#ffffff;`,
  outline: `${BUTTON_BASE}background-color:#ffffff;color:#16131d;border:1px solid #16131d;`,
};

export const BUTTON_PRESET_LABEL: Record<ButtonPreset, string> = {
  gold: 'Gold primary',
  dark: 'Dark primary',
  outline: 'Outline',
};

/** Branded inline style applied to every divider (`<hr>`). */
export const DIVIDER_STYLE = 'border:none;border-top:1px solid #e8d8e0;margin:28px 0;';

const PLACEHOLDER_NAME = /^[a-z][a-z0-9_]*$/;

/** Escape text content so author text cannot inject markup. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

/**
 * Normalise a URL entered for a button/link.
 *
 * - `<name>`, `{{name}}` or a bare `name` placeholder → `{{name}}` Handlebars
 *   (a scheme-less relative URL that survives sanitisation and is replaced at
 *   send time). This is how URL placeholders such as `<venue_list_url>` work.
 * - https / mailto / tel URLs are kept as-is.
 * - Anything else returns `null` (caller should reject it).
 */
export function normalizeLinkHref(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;

  const angle = value.match(/^<([a-z][a-z0-9_]*)>$/i);
  if (angle?.[1]) return `{{${angle[1].toLowerCase()}}}`;

  const handlebars = value.match(/^\{\{\s*([a-z][a-z0-9_]*)\s*\}\}$/i);
  if (handlebars?.[1]) return `{{${handlebars[1].toLowerCase()}}}`;

  if (PLACEHOLDER_NAME.test(value)) return `{{${value}}}`;

  if (/^https:\/\//i.test(value) || /^mailto:/i.test(value) || /^tel:/i.test(value)) {
    return value;
  }
  return null;
}

export interface ButtonBlockInput {
  text: string;
  href: string;
  align: BlockAlign;
  preset: ButtonPreset;
}

/** Build a centred/aligned email button as a styled `<a>` inside a paragraph. */
export function buildButtonHtml(input: ButtonBlockInput): string {
  const style = BUTTON_PRESET_STYLE[input.preset];
  const text = escapeHtml(input.text.trim() || 'Get best price for you');
  const anchor = `<a href="${escapeAttr(input.href)}" style="${style}">${text}</a>`;
  return `<p style="text-align:${input.align}">${anchor}</p>`;
}

export interface HeroBlockInput {
  imageUrl: string;
  imageAlt: string;
  title: string;
  subtitle: string;
  buttonText: string;
  buttonHref: string | null;
  /** Fallback colour shown behind the image (e.g. while it loads). */
  backgroundColor: string;
}

/**
 * Build a hero section as stacked, email-client-safe blocks: a full-width image
 * on top, then heading, subtitle and an optional CTA button below. No absolute
 * positioning or background-image overlays — those render poorly across email
 * clients, so text always sits below the image.
 */
export function buildHeroHtml(input: HeroBlockInput): string {
  const parts: string[] = [];
  if (input.imageUrl) {
    const bg = input.backgroundColor
      ? `background-color:${input.backgroundColor};`
      : '';
    parts.push(
      `<img src="${escapeAttr(input.imageUrl)}" alt="${escapeAttr(input.imageAlt || input.title)}" style="width:100%;max-width:600px;border-radius:12px;${bg}" />`,
    );
  }
  if (input.title.trim()) {
    parts.push(
      `<h2 style="font-family:Manrope,Arial,sans-serif;color:#16131d;margin:20px 0 8px">${escapeHtml(input.title.trim())}</h2>`,
    );
  }
  if (input.subtitle.trim()) {
    parts.push(
      `<p style="font-family:Arial,Helvetica,sans-serif;color:#4b5563;margin:0 0 16px">${escapeHtml(input.subtitle.trim())}</p>`,
    );
  }
  if (input.buttonText.trim() && input.buttonHref) {
    parts.push(
      buildButtonHtml({
        text: input.buttonText,
        href: input.buttonHref,
        align: 'left',
        preset: 'gold',
      }),
    );
  }
  return parts.join('');
}

/** Build a divider (`<hr>`) with the branded inline style. */
export function buildDividerHtml(): string {
  return `<hr style="${DIVIDER_STYLE}" />`;
}

export interface EmailSnippet {
  id: string;
  label: string;
  build: () => string;
}

/**
 * Curated, single-column, email-safe snippets. Each uses only native blocks
 * (paragraphs, headings, links, dividers, images) so it round-trips cleanly
 * through the visual editor. Multi-column table layouts are best authored in
 * HTML source mode.
 */
export const EMAIL_SNIPPETS: EmailSnippet[] = [
  {
    id: 'hero-cta',
    label: 'Hero + CTA',
    build: () =>
      buildHeroHtml({
        imageUrl: '',
        imageAlt: '',
        title: 'Find your perfect venue',
        subtitle: 'Tell us your date and guest count — we will share curated options.',
        buttonText: 'Get best price for you',
        buttonHref: '{{venue_list_url}}',
        backgroundColor: '#f6eef2',
      }),
  },
  {
    id: 'divider',
    label: 'Divider',
    build: buildDividerHtml,
  },
  {
    id: 'footer-unsubscribe',
    label: 'Footer with unsubscribe',
    build: () =>
      `${buildDividerHtml()}<p style="font-family:Arial,Helvetica,sans-serif;color:#6b7280;font-size:12px">Venue On My Plate · India<br />You are receiving this email because you enquired with us. <a href="{{unsubscribe_url}}" style="color:#ad2364">Unsubscribe</a>.</p>`,
  },
  {
    id: 'signature',
    label: 'Branded signature',
    build: () =>
      `<p style="font-family:Arial,Helvetica,sans-serif;color:#1f2937;margin:16px 0 0">Warm regards,<br /><strong>Team Venue On My Plate</strong></p>`,
  },
];
