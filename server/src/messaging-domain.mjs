// Zero-dependency messaging domain helpers: author-facing placeholders,
// Handlebars-compatible rendering, email HTML sanitisation, recipient
// validation, masking and campaign helpers. Pure functions — no I/O.

import { problems } from './http.mjs';

export const SYSTEM_PLACEHOLDERS = ['unsubscribe_url', 'unsubscribeUrl'];
export const RECIPIENT_VALUE_MAX_LENGTH = 2000;
export const RECIPIENT_BATCH_MAX = 2000;
export const CAMPAIGN_SEND_BATCH_MAX = 500;
export const CAMPAIGN_SEND_CONCURRENCY = 4;

export const PREVIEW_UNSUBSCRIBE_URL = 'https://venueonmyplate.in/unsubscribe?token=preview-sample';

// ── System placeholder helpers ───────────────────────────────────────────────

export function isSystemPlaceholderName(name) {
  return SYSTEM_PLACEHOLDERS.includes(name);
}

export function normalizeSystemPlaceholderName(name) {
  return name === 'unsubscribeUrl' ? 'unsubscribe_url' : name;
}

export function isSystemPlaceholder(name) {
  return isSystemPlaceholderName(name);
}

export function isUrlPlaceholder(name) {
  return String(name).endsWith('_url');
}

export function partitionPlaceholders(all) {
  const unique = [...new Set(all)];
  return {
    all: unique,
    required: unique.filter((name) => !isSystemPlaceholder(name)),
    system: unique.filter((name) => isSystemPlaceholder(name)),
  };
}

// ── Author-facing placeholders ───────────────────────────────────────────────

export const PLACEHOLDER_NAME_RE = /^[a-z][a-z0-9_]*$/;

const ANGLE_TEXT_RE = /<([a-z][a-z0-9_]*)>/g;
const ESCAPED_ANGLE_RE = /&lt;([a-z][a-z0-9_]*)&gt;/g;
const HANDLEBARS_RE = /\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g;
const HANDLEBARS_BLOCK_RE = /\{\{#(?:if|each|unless|with)\s+([a-z][a-z0-9_]*)/g;
const PLACEHOLDER_SPAN_RE =
  /<span\b[^>]*\bdata-vomp-placeholder=["']([a-z][a-z0-9_]*)["'][^>]*>.*?<\/span>/gis;

export function isValidPlaceholderName(name) {
  return PLACEHOLDER_NAME_RE.test(name);
}

export function convertSubjectPlaceholders(text) {
  if (!text) return text;
  return String(text).replace(ANGLE_TEXT_RE, (_match, name) => `{{${name}}}`);
}

export function convertBodyPlaceholders(html) {
  if (!html) return html;
  return String(html)
    .replace(PLACEHOLDER_SPAN_RE, (_match, name) => `{{${name}}}`)
    .replace(ESCAPED_ANGLE_RE, (_match, name) => `{{${name}}}`);
}

function collectNames(source, regexes, into) {
  if (!source) return;
  for (const regex of regexes) {
    regex.lastIndex = 0;
    let match;
    while ((match = regex.exec(source)) !== null) {
      const name = match[1];
      if (name && isValidPlaceholderName(name)) into.add(name);
    }
  }
}

export function extractPlaceholderNames(input) {
  const names = new Set();
  collectNames(input?.subject ?? '', [ANGLE_TEXT_RE, HANDLEBARS_RE, HANDLEBARS_BLOCK_RE], names);
  collectNames(
    input?.body ?? '',
    [PLACEHOLDER_SPAN_RE, ESCAPED_ANGLE_RE, HANDLEBARS_RE, HANDLEBARS_BLOCK_RE],
    names,
  );
  return [...names];
}

// ── Email HTML sanitizer (approximates sanitize-html allowlist) ──────────────

const COLOR_VALUE = [
  /^#[0-9a-fA-F]{3,8}$/,
  /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/,
  /^rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(?:0|1|0?\.\d+)\s*\)$/,
  /^hsl\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*\)$/,
  /^hsla\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*,\s*(?:0|1|0?\.\d+)\s*\)$/,
  /^[a-zA-Z]+$/,
];
const SAFE_LENGTH_VALUE = [/^[#a-zA-Z0-9\s.,%-]+$/];
const STYLE_RULES = {
  color: COLOR_VALUE,
  'background-color': COLOR_VALUE,
  'border-color': COLOR_VALUE,
  background: COLOR_VALUE,
  'text-align': [/^(left|right|center|justify)$/],
  'font-weight': [/^(normal|bold|bolder|lighter|[1-9]00)$/],
  'font-style': [/^(normal|italic|oblique)$/],
  'text-decoration': [/^(none|underline|line-through|overline)$/],
  'text-transform': [/^(none|uppercase|lowercase|capitalize)$/],
  display: [/^(block|inline|inline-block|none|table|table-cell|table-row)$/],
  'font-size': SAFE_LENGTH_VALUE,
  'font-family': SAFE_LENGTH_VALUE,
  'line-height': SAFE_LENGTH_VALUE,
  'letter-spacing': SAFE_LENGTH_VALUE,
  margin: SAFE_LENGTH_VALUE,
  'margin-top': SAFE_LENGTH_VALUE,
  'margin-right': SAFE_LENGTH_VALUE,
  'margin-bottom': SAFE_LENGTH_VALUE,
  'margin-left': SAFE_LENGTH_VALUE,
  padding: SAFE_LENGTH_VALUE,
  'padding-top': SAFE_LENGTH_VALUE,
  'padding-right': SAFE_LENGTH_VALUE,
  'padding-bottom': SAFE_LENGTH_VALUE,
  'padding-left': SAFE_LENGTH_VALUE,
  border: SAFE_LENGTH_VALUE,
  'border-top': SAFE_LENGTH_VALUE,
  'border-right': SAFE_LENGTH_VALUE,
  'border-bottom': SAFE_LENGTH_VALUE,
  'border-left': SAFE_LENGTH_VALUE,
  'border-radius': SAFE_LENGTH_VALUE,
  'border-width': SAFE_LENGTH_VALUE,
  'border-style': [/^(none|solid|dashed|dotted|double)$/],
  'max-width': SAFE_LENGTH_VALUE,
  width: SAFE_LENGTH_VALUE,
  height: SAFE_LENGTH_VALUE,
};

const ALLOWED_TAGS = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'a', 'img',
  'span', 'div', 'blockquote', 'hr', 'table', 'thead', 'tbody', 'tr', 'td', 'th',
]);
const VOID_TAGS = new Set(['br', 'img', 'hr']);
const DROP_CONTENT_TAGS = new Set([
  'script', 'style', 'iframe', 'textarea', 'noscript', 'object', 'embed', 'svg', 'math',
  'template', 'title', 'xmp', 'plaintext',
]);
const ALLOWED_ATTRS = {
  a: ['href', 'target', 'rel', 'style'],
  img: ['src', 'alt', 'width', 'height', 'style'],
  table: ['width', 'align', 'cellpadding', 'cellspacing', 'role', 'style'],
  tr: ['width', 'align', 'valign', 'style'],
  td: ['width', 'align', 'valign', 'colspan', 'rowspan', 'style'],
  th: ['width', 'align', 'valign', 'colspan', 'rowspan', 'style'],
  span: ['style', 'data-vomp-placeholder'],
  div: ['style'],
  hr: ['style'],
  p: ['style'],
  h1: ['style'],
  h2: ['style'],
  h3: ['style'],
  h4: ['style'],
  li: ['style'],
};

function escapeAttrValue(value) {
  return String(value)
    .replace(/&(?!(?:[a-zA-Z][a-zA-Z0-9]{1,31}|#\d{1,7}|#x[0-9a-fA-F]{1,6});)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function decodeEntitiesForCheck(value) {
  return String(value)
    .replace(/&#x([0-9a-fA-F]+);?/g, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);?/g, (_m, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&(colon|tab|newline|amp|lt|gt|quot|apos|#39);/gi, (_m, name) => {
      const map = {
        colon: ':', tab: '\t', newline: '\n', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'",
      };
      return map[String(name).toLowerCase()] ?? '';
    });
}

function isSafeUrl(value, tag, attr) {
  const raw = String(value ?? '').trim();
  if (!raw) return true;
  if (raw.startsWith('//')) return false;
  // Decode entities only for the scheme check; control chars / whitespace are ignored.
  const decoded = decodeEntitiesForCheck(raw).replace(/[\u0000-\u0020\u007f]+/g, '');
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(decoded);
  if (!schemeMatch) return true; // relative URL, handlebars token or angle placeholder
  const scheme = schemeMatch[1].toLowerCase();
  if (tag === 'img' && attr === 'src') return scheme === 'https';
  return ['https', 'mailto', 'tel'].includes(scheme);
}

function sanitizeStyle(raw) {
  const out = [];
  for (const decl of String(raw ?? '').split(';')) {
    const idx = decl.indexOf(':');
    if (idx < 0) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const value = decl.slice(idx + 1).trim();
    if (!prop || !value) continue;
    const rules = STYLE_RULES[prop];
    if (!rules) continue;
    if (!rules.some((re) => re.test(value))) continue;
    out.push(`${prop}:${value}`);
  }
  return out.join(';');
}

function parseAttributes(source) {
  const attrs = [];
  let i = 0;
  const len = source.length;
  while (i < len) {
    while (i < len && /\s/.test(source[i])) i += 1;
    if (i >= len) break;
    if (source[i] === '/' || source[i] === '>') {
      i += 1;
      continue;
    }
    const nameStart = i;
    while (i < len && !/[\s=/>]/.test(source[i])) i += 1;
    const name = source.slice(nameStart, i).toLowerCase();
    if (!name) {
      i += 1;
      continue;
    }
    while (i < len && /\s/.test(source[i])) i += 1;
    let value = '';
    let hasValue = false;
    if (source[i] === '=') {
      hasValue = true;
      i += 1;
      while (i < len && /\s/.test(source[i])) i += 1;
      const quote = source[i];
      if (quote === '"' || quote === "'") {
        i += 1;
        const start = i;
        while (i < len && source[i] !== quote) i += 1;
        value = source.slice(start, i);
        if (source[i] === quote) i += 1;
      } else {
        const start = i;
        while (i < len && !/[\s>]/.test(source[i])) i += 1;
        value = source.slice(start, i);
      }
    }
    attrs.push({ name, value, hasValue });
  }
  return attrs;
}

function tokenizeHtml(html) {
  const tokens = [];
  let i = 0;
  let textStart = 0;
  const pushText = (end) => {
    if (end > textStart) tokens.push({ type: 'text', value: html.slice(textStart, end) });
  };
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt === -1) break;
    const next = html[lt + 1];
    if (html.startsWith('<!--', lt)) {
      pushText(lt);
      const end = html.indexOf('-->', lt + 4);
      i = end === -1 ? html.length : end + 3;
      textStart = i;
      continue;
    }
    if (next === '!' || next === '?') {
      pushText(lt);
      const end = html.indexOf('>', lt + 2);
      i = end === -1 ? html.length : end + 1;
      textStart = i;
      continue;
    }
    if (next === '/' || (next && /[a-zA-Z]/.test(next))) {
      pushText(lt);
      let j = lt + 1;
      let quote = null;
      while (j < html.length) {
        const ch = html[j];
        if (quote) {
          if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === '>') {
          break;
        }
        j += 1;
      }
      if (j >= html.length) {
        i = html.length;
        textStart = i;
        break;
      }
      tokens.push({ type: 'tag', raw: html.slice(lt + 1, j) });
      i = j + 1;
      textStart = i;
      continue;
    }
    // A lone '<' that does not begin a tag is plain text.
    i = lt + 1;
  }
  pushText(html.length);
  return tokens;
}

export function sanitizeEmailHtml(html) {
  if (!html) return '';
  const tokens = tokenizeHtml(String(html));
  let out = '';
  let skipTag = null;
  let skipDepth = 0;
  for (const token of tokens) {
    if (token.type === 'text') {
      if (!skipTag) out += token.value;
      continue;
    }
    const raw = token.raw.trim();
    if (!raw) continue;
    if (raw.startsWith('/')) {
      const name = (/^\/\s*([a-zA-Z][a-zA-Z0-9-]*)/.exec(raw)?.[1] ?? '').toLowerCase();
      if (skipTag) {
        if (name === skipTag) {
          skipDepth -= 1;
          if (skipDepth <= 0) {
            skipTag = null;
            skipDepth = 0;
          }
        }
        continue;
      }
      if (name && ALLOWED_TAGS.has(name) && !VOID_TAGS.has(name)) out += `</${name}>`;
      continue;
    }
    const openMatch = /^([a-zA-Z][a-zA-Z0-9-]*)([\s\S]*)$/.exec(raw);
    if (!openMatch) continue;
    const name = openMatch[1].toLowerCase();
    const rest = openMatch[2];
    const selfClosing = /\/\s*$/.test(rest);
    if (skipTag) {
      if (name === skipTag && !selfClosing) skipDepth += 1;
      continue;
    }
    if (DROP_CONTENT_TAGS.has(name)) {
      if (!selfClosing) {
        skipTag = name;
        skipDepth = 1;
      }
      continue;
    }
    if (!ALLOWED_TAGS.has(name)) continue;
    const allowedList = ALLOWED_ATTRS[name] ?? [];
    const parsed = parseAttributes(rest.replace(/\/\s*$/, ''));
    const emitted = [];
    let hrefSeen = false;
    let styleValue = null;
    for (const attr of parsed) {
      if (!allowedList.includes(attr.name)) continue;
      if (name === 'a' && (attr.name === 'rel' || attr.name === 'target')) continue;
      if (attr.name === 'href' || attr.name === 'src') {
        if (!isSafeUrl(attr.value, name, attr.name)) continue;
        if (name === 'a' && attr.name === 'href') hrefSeen = true;
        emitted.push(`${attr.name}="${escapeAttrValue(attr.value)}"`);
        continue;
      }
      if (attr.name === 'style') {
        const clean = sanitizeStyle(attr.value);
        if (clean) styleValue = clean;
        continue;
      }
      if (attr.name === 'data-vomp-placeholder') {
        if (!isValidPlaceholderName(attr.value)) continue;
        emitted.push(`data-vomp-placeholder="${escapeAttrValue(attr.value)}"`);
        continue;
      }
      emitted.push(`${attr.name}="${escapeAttrValue(attr.value)}"`);
    }
    if (name === 'a') {
      if (!hrefSeen) {
        // Keep the anchor but without the unsafe href.
      }
      emitted.push('rel="noopener noreferrer"');
      emitted.push('target="_blank"');
    }
    if (styleValue) emitted.push(`style="${escapeAttrValue(styleValue)}"`);
    const attrText = emitted.length ? ` ${emitted.join(' ')}` : '';
    if (VOID_TAGS.has(name)) {
      out += `<${name}${attrText} />`;
    } else {
      out += `<${name}${attrText}>`;
    }
  }
  return out;
}

// ── Handlebars-compatible rendering ──────────────────────────────────────────

const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#x27;',
  '`': '&#x60;',
  '=': '&#x3D;',
};

export function escapeExpression(value) {
  return String(value).replace(/[&<>"'`=]/g, (ch) => HTML_ESCAPES[ch]);
}

function lookupValue(context, name) {
  if (context === null || context === undefined) return undefined;
  if (Object.prototype.hasOwnProperty.call(Object(context), name)) return context[name];
  const parts = String(name).split('.');
  let current = context;
  for (const part of parts) {
    if (current === null || current === undefined) return undefined;
    if (typeof current !== 'object' && typeof current !== 'function') return undefined;
    current = current[part];
  }
  return current;
}

function isTruthy(value) {
  if (value === null || value === undefined || value === false || value === 0 || value === '') return false;
  if (Array.isArray(value) && value.length === 0) return false;
  return true;
}

const BLOCK_OPEN_RE = /\{\{#(if|unless|with|each)\s+([^{}\s]+)\s*\}\}/g;
const BLOCK_TAG_RE = /\{\{(?:#(if|unless|with|each)\s+[^{}\s]+\s*|\/(if|unless|with|each)\s*)\}\}/g;

function findBlockEnd(template, startIndex, openName) {
  BLOCK_TAG_RE.lastIndex = startIndex;
  const stack = [openName];
  let m;
  while ((m = BLOCK_TAG_RE.exec(template)) !== null) {
    if (m[1]) {
      stack.push(m[1]);
    } else {
      stack.pop();
      if (stack.length === 0) {
        return { inner: template.slice(startIndex, m.index), end: BLOCK_TAG_RE.lastIndex };
      }
    }
  }
  return null;
}

function splitElse(inner) {
  BLOCK_TAG_RE.lastIndex = 0;
  let depth = 0;
  let cursor = 0;
  let m;
  while ((m = BLOCK_TAG_RE.exec(inner)) !== null) {
    if (m[1]) depth += 1;
    else depth -= 1;
    cursor = BLOCK_TAG_RE.lastIndex;
  }
  void cursor;
  // Walk again looking for a top-level {{else}}.
  let index = 0;
  let level = 0;
  const tagRe = /\{\{(#(?:if|unless|with|each)\s+[^{}\s]+\s*|\/(?:if|unless|with|each)\s*|else)\}\}/g;
  let match;
  while ((match = tagRe.exec(inner)) !== null) {
    const token = match[1];
    if (token === 'else') {
      if (level === 0) {
        return [inner.slice(0, match.index), inner.slice(tagRe.lastIndex)];
      }
    } else if (token.startsWith('#')) {
      level += 1;
    } else {
      level -= 1;
    }
    index = tagRe.lastIndex;
  }
  void index;
  return [inner, ''];
}

const MUSTACHE_RE = /\{\{\{\s*([\s\S]*?)\s*\}\}\}|\{\{\s*([\s\S]*?)\s*\}\}/g;

function substituteMustaches(text, variables) {
  return text.replace(MUSTACHE_RE, (_match, rawName, escapedName) => {
    const isRaw = rawName !== undefined;
    const name = String((isRaw ? rawName : escapedName) ?? '').trim();
    if (!name) return '';
    if (!isRaw && (name.startsWith('!') || name.startsWith('/') || name === 'else')) return '';
    const value = lookupValue(variables, name);
    if (value === null || value === undefined) return '';
    if (typeof value === 'object') return isRaw ? JSON.stringify(value) : escapeExpression(JSON.stringify(value));
    return isRaw ? String(value) : escapeExpression(value);
  });
}

export function renderTemplate(template, variables = {}) {
  const source = String(template ?? '');
  let out = '';
  let cursor = 0;
  for (;;) {
    BLOCK_OPEN_RE.lastIndex = cursor;
    const open = BLOCK_OPEN_RE.exec(source);
    if (!open) {
      out += substituteMustaches(source.slice(cursor), variables);
      break;
    }
    out += substituteMustaches(source.slice(cursor, open.index), variables);
    const openerEnd = BLOCK_OPEN_RE.lastIndex;
    const found = findBlockEnd(source, openerEnd, open[1]);
    if (!found) {
      // Unclosed block: skip the opening tag and keep scanning.
      cursor = openerEnd;
      continue;
    }
    const [truthyBranch, falsyBranch] = splitElse(found.inner);
    const helper = open[1];
    const name = open[2];
    const value = lookupValue(variables, name);
    if (helper === 'if') {
      out += renderTemplate(isTruthy(value) ? truthyBranch : falsyBranch, variables);
    } else if (helper === 'unless') {
      out += renderTemplate(!isTruthy(value) ? truthyBranch : falsyBranch, variables);
    } else if (helper === 'with') {
      if (isTruthy(value) && typeof value === 'object') {
        const merged = Array.isArray(value)
          ? { ...variables, ...value, this: value }
          : { ...variables, ...value, this: value };
        out += renderTemplate(truthyBranch, merged);
      } else {
        out += renderTemplate(falsyBranch, variables);
      }
    } else if (helper === 'each') {
      if (Array.isArray(value) && value.length > 0) {
        value.forEach((item, index) => {
          const frame =
            item && typeof item === 'object'
              ? { ...variables, ...item, this: item, '@index': index, '@first': index === 0, '@last': index === value.length - 1 }
              : { ...variables, this: item, '@index': index, '@first': index === 0, '@last': index === value.length - 1 };
          out += renderTemplate(truthyBranch, frame);
        });
      } else if (value && typeof value === 'object' && !Array.isArray(value)) {
        for (const [key, item] of Object.entries(value)) {
          const frame =
            item && typeof item === 'object'
              ? { ...variables, ...item, this: item, '@key': key }
              : { ...variables, this: item, '@key': key };
          out += renderTemplate(truthyBranch, frame);
        }
      } else {
        out += renderTemplate(falsyBranch, variables);
      }
    }
    cursor = found.end;
  }
  return out;
}

export function validateTemplateSyntax(template, field) {
  const source = String(template ?? '');
  const fail = (message) => {
    throw problems.badRequest(`Invalid Handlebars syntax in ${field}: ${message}`);
  };
  const withoutTriple = source.replace(/\{\{\{[\s\S]*?\}\}\}/g, '');
  const withoutDouble = withoutTriple.replace(/\{\{[\s\S]*?\}\}/g, '');
  if (withoutDouble.includes('{{')) fail('Unclosed mustache expression.');
  if (withoutDouble.includes('}}')) fail('Unmatched closing braces.');
  const blockRe = /\{\{\s*([#/])\s*([A-Za-z][A-Za-z0-9_]*)?[^{}]*\}\}/g;
  const stack = [];
  let m;
  while ((m = blockRe.exec(source)) !== null) {
    const marker = m[1];
    const helper = m[2] ?? '';
    if (marker === '#') {
      if (!['if', 'unless', 'with', 'each'].includes(helper)) {
        fail(`Unsupported block helper "{{#${helper}}}".`);
      }
      stack.push(helper);
    } else {
      const top = stack.pop();
      if (top === undefined) fail(`Unexpected closing tag "{{/${helper}}}".`);
      if (top !== helper) fail(`Mismatched closing tag "{{/${helper}}}" — expected "{{/${top}}}".`);
    }
  }
  if (stack.length > 0) fail(`Unclosed block helper "{{#${stack[stack.length - 1]}}}".`);
}

// ── Recipient validation ─────────────────────────────────────────────────────

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value) {
  return EMAIL_RE.test(String(value ?? ''));
}

export function isSafeHttpsUrl(value) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateRecipients(placeholderNames, recipients) {
  const placeholders = partitionPlaceholders(placeholderNames);
  const requiredSet = new Set(placeholders.required);
  const seenRequiredColumns = new Set();
  const extraColumns = new Set();
  const emailCounts = new Map();
  for (const recipient of recipients) {
    const key = String(recipient.email ?? '').trim().toLowerCase();
    if (key) emailCounts.set(key, (emailCounts.get(key) ?? 0) + 1);
  }

  const rows = recipients.map((recipient, index) => {
    const errors = [];
    const warnings = [];
    const email = String(recipient.email ?? '').trim();
    const emailKey = email.toLowerCase();
    if (!email) errors.push('Email is required.');
    else if (!isValidEmail(email)) errors.push(`Invalid email: ${email}`);
    const duplicate = Boolean(emailKey) && (emailCounts.get(emailKey) ?? 0) > 1;
    if (duplicate) errors.push('Duplicate email in this list.');

    const values = recipient.values ?? {};
    for (const name of placeholders.required) {
      const raw = values[name];
      const value = typeof raw === 'string' ? raw.trim() : '';
      if (value) seenRequiredColumns.add(name);
      if (!value) {
        errors.push(`Missing required value for ${name}.`);
        continue;
      }
      if (value.length > RECIPIENT_VALUE_MAX_LENGTH) {
        errors.push(`Value for ${name} exceeds ${RECIPIENT_VALUE_MAX_LENGTH} characters.`);
      }
      if (isUrlPlaceholder(name) && !isSafeHttpsUrl(value)) {
        errors.push(`${name} must be a valid https URL.`);
      }
    }

    for (const key of Object.keys(values)) {
      if (requiredSet.has(key) || isSystemPlaceholder(key)) continue;
      extraColumns.add(key);
      if (String(values[key] ?? '').trim()) {
        warnings.push(`Column "${key}" is not used by this template and will be ignored.`);
      }
    }
    return { index, email, valid: errors.length === 0, duplicate, errors, warnings };
  });

  const missingColumns = placeholders.required.filter((name) => !seenRequiredColumns.has(name));
  const validRows = rows.filter((row) => row.valid).length;
  const duplicateEmails = [...emailCounts.values()].filter((count) => count > 1).length;
  return {
    placeholders,
    summary: {
      totalRows: rows.length,
      validRows,
      invalidRows: rows.length - validRows,
      duplicateEmails,
      missingColumns,
      extraColumns: [...extraColumns],
    },
    rows,
  };
}

// ── Campaign helpers ─────────────────────────────────────────────────────────

export function categoryRequiresUnsubscribe(category) {
  return category === 'MARKETING' || category === 'PROMOTIONAL';
}

export function buildUnsubscribeUrl(publicBaseUrl, token) {
  const url = new URL('/unsubscribe', publicBaseUrl);
  url.searchParams.set('token', token);
  return url.toString();
}

export function bodyContainsUnsubscribeUrl(html, unsubscribeUrl) {
  return String(html).includes(unsubscribeUrl);
}

export function buildUnsubscribeFooter(unsubscribeUrl) {
  return (
    '<hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0" />' +
    '<p style="font-size:12px;color:#6b7280;line-height:1.5">' +
    'You are receiving this email from Venue On My Plate. ' +
    `If you no longer wish to receive these emails, you can <a href="${unsubscribeUrl}">unsubscribe here</a>.` +
    '</p>'
  );
}

// ── Masking + log metadata helpers ───────────────────────────────────────────

export function maskRecipient(recipient, channel) {
  const value = String(recipient ?? '');
  if (channel === 'SMS' || channel === 'WHATSAPP') {
    return value.replace(/(\+\d{2})\d{5}(\d{5})$/, '$1XXXXX$2');
  }
  const atIdx = value.indexOf('@');
  if (atIdx > 1) return value[0] + '***' + value.slice(atIdx);
  return '***';
}

export function shouldRedactVariable(key, value) {
  if (/otp/i.test(key)) return true;
  if (isSystemPlaceholderName(key) && normalizeSystemPlaceholderName(key) === 'unsubscribe_url') return true;
  return typeof value === 'string' && /([?&]token=|\/unsubscribe\?token=)/i.test(value);
}

export function safeSerializeVariables(variables) {
  return Object.fromEntries(
    Object.entries(variables ?? {}).map(([key, value]) => [key, shouldRedactVariable(key, value) ? '***' : value]),
  );
}

export function htmlToPlainText(html) {
  return String(html ?? '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
