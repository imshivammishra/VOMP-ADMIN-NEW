// Admin messaging: templates CRUD + preview, recipient preparation
// (validate/preview), validated campaign send, broadcast send, and logs.

import { problems, queryString } from '../http.mjs';
import {
  Validator,
  patterns,
  isUuid,
  isPlainObject,
  parsePagination,
  paginated,
  newId,
  nowIso,
  likePattern,
} from '../validate.mjs';
import { makeSessionAudit } from '../auth.mjs';
import {
  SYSTEM_PLACEHOLDERS,
  RECIPIENT_VALUE_MAX_LENGTH,
  RECIPIENT_BATCH_MAX,
  CAMPAIGN_SEND_BATCH_MAX,
  CAMPAIGN_SEND_CONCURRENCY,
  PREVIEW_UNSUBSCRIBE_URL,
  isSystemPlaceholder,
  normalizeSystemPlaceholderName,
  isUrlPlaceholder,
  partitionPlaceholders,
  convertSubjectPlaceholders,
  convertBodyPlaceholders,
  extractPlaceholderNames,
  sanitizeEmailHtml,
  renderTemplate,
  validateTemplateSyntax,
  isSafeHttpsUrl,
  validateRecipients,
  categoryRequiresUnsubscribe,
  buildUnsubscribeUrl,
  bodyContainsUnsubscribeUrl,
  buildUnsubscribeFooter,
  maskRecipient,
  safeSerializeVariables,
} from '../messaging-domain.mjs';
import { issueUnsubscribeToken } from './subscribers.mjs';

const CHANNELS = ['SMS', 'EMAIL', 'WHATSAPP'];
const CATEGORIES = ['OTP', 'TRANSACTIONAL', 'MARKETING', 'PROMOTIONAL'];
const LOG_STATUSES = ['QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'BOUNCED'];

function ensureObject(body) {
  if (!isPlainObject(body)) throw problems.badRequest('Request body must be a JSON object.');
  return body;
}

// ── Template payload validation ─────────────────────────────────────────────

function parseVariables(v, raw) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    v.add('variables', 'variables must be an array.');
    return [];
  }
  const out = [];
  raw.forEach((item, index) => {
    const prefix = `variables.${index}`;
    if (!isPlainObject(item)) {
      v.add(prefix, 'Variable must be an object.');
      return;
    }
    const name = v.string(`${prefix}.name`, item.name, { required: true, min: 1, max: 60 });
    let label;
    if (item.label !== undefined && item.label !== null) {
      label = v.string(`${prefix}.label`, item.label, { required: false, min: 1, max: 120 });
    }
    let description;
    if (item.description !== undefined && item.description !== null) {
      description = v.string(`${prefix}.description`, item.description, { required: false, max: 255 });
    }
    let required = true;
    if (item.required !== undefined && item.required !== null) {
      const checked = v.bool(`${prefix}.required`, item.required);
      if (typeof checked === 'boolean') required = checked;
    }
    let example;
    if (item.example !== undefined && item.example !== null) {
      example = v.string(`${prefix}.example`, item.example, { required: false, max: 200 });
    }
    const descriptor = { name: name ?? '' };
    if (label !== undefined) descriptor.label = label;
    if (description !== undefined) descriptor.description = description;
    descriptor.required = required;
    if (example !== undefined) descriptor.example = example;
    out.push(descriptor);
  });
  return out;
}

function parseTemplateCreate(body) {
  const input = ensureObject(body);
  const v = new Validator();
  const key = v.string('key', input.key, {
    required: true,
    min: 1,
    max: 120,
    pattern: patterns.templateKey,
    patternMessage: 'Key must be UPPER_SNAKE_CASE',
  });
  const channel = v.enumValue('channel', input.channel, CHANNELS);
  const category = v.enumValue('category', input.category, CATEGORIES);
  const name = v.string('name', input.name, { required: true, min: 1, max: 200 });
  let description = null;
  if (input.description !== undefined && input.description !== null) {
    const checked = v.string('description', input.description, { required: false, max: 2000 });
    if (checked !== undefined) description = checked;
  }
  let subject = null;
  if (input.subject !== undefined && input.subject !== null) {
    const checked = v.string('subject', input.subject, { required: false, max: 300, trim: false });
    if (checked !== undefined) subject = checked;
  }
  const templateBody = v.string('body', input.body, {
    required: true,
    min: 1,
    trim: false,
  });
  const variables = parseVariables(v, input.variables);
  let isActive = true;
  if (input.isActive !== undefined && input.isActive !== null) {
    const checked = v.bool('isActive', input.isActive);
    if (typeof checked === 'boolean') isActive = checked;
  }
  let dltTemplateId = null;
  if (input.dltTemplateId !== undefined && input.dltTemplateId !== null) {
    const checked = v.string('dltTemplateId', input.dltTemplateId, { required: false, max: 60 });
    if (checked !== undefined) dltTemplateId = checked;
  }
  let msg91FlowId = null;
  if (input.msg91FlowId !== undefined && input.msg91FlowId !== null) {
    const checked = v.string('msg91FlowId', input.msg91FlowId, { required: false, max: 60 });
    if (checked !== undefined) msg91FlowId = checked;
  }
  let sortOrder = 0;
  if (input.sortOrder !== undefined && input.sortOrder !== null) {
    const checked = v.int('sortOrder', input.sortOrder, { min: 0 });
    if (typeof checked === 'number') sortOrder = checked;
  }
  v.check();
  return {
    key,
    channel,
    category,
    name,
    description,
    subject,
    body: templateBody,
    variables,
    isActive,
    dltTemplateId,
    msg91FlowId,
    sortOrder,
  };
}

function parseTemplateUpdate(body) {
  const input = ensureObject(body);
  const v = new Validator();
  const out = {};

  if (input.category !== undefined) {
    const checked = v.enumValue('category', input.category, CATEGORIES);
    if (checked !== undefined) out.category = checked;
  }
  if (input.name !== undefined) {
    const checked = v.string('name', input.name, { required: true, min: 1, max: 200 });
    if (checked !== undefined) out.name = checked;
  }
  if (input.description !== undefined) {
    if (input.description === null) out.description = null;
    else if (typeof input.description !== 'string') v.add('description', 'description must be text.');
    else if (input.description.trim().length > 2000) {
      v.add('description', 'description must be at most 2000 characters.');
    } else out.description = input.description.trim();
  }
  if (input.subject !== undefined) {
    if (input.subject === null) out.subject = null;
    else if (typeof input.subject !== 'string') v.add('subject', 'subject must be text.');
    else if (input.subject.length > 300) v.add('subject', 'subject must be at most 300 characters.');
    else out.subject = input.subject;
  }
  if (input.body !== undefined) {
    const checked = v.string('body', input.body, { required: true, min: 1, trim: false });
    if (checked !== undefined) out.body = checked;
  }
  if (input.variables !== undefined) out.variables = parseVariables(v, input.variables);
  if (input.isActive !== undefined) {
    const checked = v.bool('isActive', input.isActive);
    if (typeof checked === 'boolean') out.isActive = checked;
  }
  for (const [field, column] of [
    ['dltTemplateId', 'dltTemplateId'],
    ['msg91FlowId', 'msg91FlowId'],
  ]) {
    if (input[field] === undefined) continue;
    if (input[field] === null) out[column] = null;
    else if (typeof input[field] !== 'string') v.add(field, `${field} must be text.`);
    else if (input[field].trim().length > 60) v.add(field, `${field} must be at most 60 characters.`);
    else out[column] = input[field].trim() === '' ? null : input[field].trim();
  }
  if (input.sortOrder !== undefined) {
    const checked = v.int('sortOrder', input.sortOrder, { min: 0 });
    if (typeof checked === 'number') out.sortOrder = checked;
  }
  v.check();
  return out;
}

function mergePlaceholderVariables(declared, subject, body) {
  const detected = extractPlaceholderNames({ subject, body });
  const byName = new Map();
  for (const variable of declared ?? []) {
    if (variable?.name) byName.set(variable.name, variable);
  }
  for (const name of detected) {
    if (!byName.has(name)) byName.set(name, { name, required: true });
  }
  return [...byName.values()];
}

function prepareContent(channel, { subject, body, variables }) {
  if (channel !== 'EMAIL') {
    return { subject, body, variables };
  }
  const nextSubject = subject ? convertSubjectPlaceholders(subject) : subject;
  const nextBody = convertBodyPlaceholders(sanitizeEmailHtml(body));
  const nextVariables = mergePlaceholderVariables(variables, nextSubject, nextBody);
  return { subject: nextSubject, body: nextBody, variables: nextVariables };
}

function parseTemplateListQuery(query) {
  const { page, pageSize, offset } = parsePagination(query);
  const v = new Validator();
  const q = queryString(query, 'q');
  const channelRaw = queryString(query, 'channel');
  const categoryRaw = queryString(query, 'category');
  const isActiveRaw = queryString(query, 'isActive');
  let channel;
  let category;
  let isActive;
  if (channelRaw !== undefined) channel = v.enumValue('channel', channelRaw, CHANNELS);
  if (categoryRaw !== undefined) category = v.enumValue('category', categoryRaw, CATEGORIES);
  if (isActiveRaw !== undefined) {
    if (isActiveRaw !== 'true' && isActiveRaw !== 'false') {
      v.add('isActive', 'isActive must be true or false.');
    } else {
      isActive = isActiveRaw === 'true';
    }
  }
  v.check();
  return { page, pageSize, offset, q, channel, category, isActive };
}

function parseLogFilters(query) {
  const v = new Validator();
  const templateKey = queryString(query, 'templateKey');
  const channelRaw = queryString(query, 'channel');
  const statusRaw = queryString(query, 'status');
  const source = queryString(query, 'source');
  const fromRaw = queryString(query, 'from');
  const toRaw = queryString(query, 'to');
  let channel;
  let status;
  let from;
  let to;
  if (channelRaw !== undefined) channel = v.enumValue('channel', channelRaw, CHANNELS);
  if (statusRaw !== undefined) status = v.enumValue('status', statusRaw, LOG_STATUSES);
  if (source !== undefined && source.length > 120) {
    v.add('source', 'source must be at most 120 characters.');
  }
  const parseDate = (field, raw) => {
    if (raw === undefined) return undefined;
    if (!patterns.isoDateTime.test(raw) || Number.isNaN(Date.parse(raw))) {
      v.add(field, 'Invalid datetime');
      return undefined;
    }
    return new Date(raw).toISOString();
  };
  from = parseDate('from', fromRaw);
  to = parseDate('to', toRaw);
  v.check();
  return { templateKey, channel, status, source, from, to };
}

function buildLogWhere(filters) {
  const clauses = [];
  const params = [];
  if (filters.templateKey) {
    clauses.push('template_key = ?');
    params.push(filters.templateKey);
  }
  if (filters.channel) {
    clauses.push('channel = ?');
    params.push(filters.channel);
  }
  if (filters.status) {
    clauses.push('status = ?');
    params.push(filters.status);
  }
  if (filters.source) {
    clauses.push(
      "((CASE WHEN json_valid(metadata) THEN json_extract(metadata, '$.source') END) = ? OR source = ?)",
    );
    params.push(filters.source, filters.source);
  }
  if (filters.from) {
    clauses.push('created_at >= ?');
    params.push(filters.from);
  }
  if (filters.to) {
    clauses.push('created_at <= ?');
    params.push(filters.to);
  }
  return {
    where: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '',
    params,
  };
}

// ── Recipient payload validation ─────────────────────────────────────────────

function parseRecipientInputs(v, raw, { max }) {
  if (!Array.isArray(raw)) {
    v.add('recipients', 'recipients must be an array.');
    return [];
  }
  if (raw.length < 1) {
    v.add('recipients', 'At least one recipient is required.');
    return [];
  }
  if (raw.length > max) {
    v.add('recipients', `Maximum ${max} recipients per request.`);
    return [];
  }
  const out = [];
  raw.forEach((item, index) => {
    const prefix = `recipients.${index}`;
    if (!isPlainObject(item)) {
      v.add(prefix, 'Recipient must be an object.');
      out.push({ email: '', values: {} });
      return;
    }
    let email = '';
    if (item.email !== undefined && item.email !== null) {
      if (typeof item.email !== 'string') v.add(`${prefix}.email`, 'Email must be text.');
      else if (item.email.length > 320) v.add(`${prefix}.email`, 'Email must be at most 320 characters.');
      else email = item.email;
    }
    const values = {};
    if (item.values !== undefined && item.values !== null) {
      if (!isPlainObject(item.values)) {
        v.add(`${prefix}.values`, 'Values must be an object.');
      } else {
        for (const [key, val] of Object.entries(item.values)) {
          if (typeof val !== 'string') {
            v.add(`${prefix}.values.${key}`, 'Value must be text.');
          } else if (val.length > RECIPIENT_VALUE_MAX_LENGTH) {
            v.add(
              `${prefix}.values.${key}`,
              `Value must be at most ${RECIPIENT_VALUE_MAX_LENGTH} characters.`,
            );
          } else {
            values[key] = val;
          }
        }
      }
    }
    out.push({ email, values });
  });
  return out;
}

function parseRecipientValidateRequest(body) {
  const input = ensureObject(body);
  const v = new Validator();
  let templateId;
  if (input.templateId !== undefined) templateId = v.uuid('templateId', input.templateId);
  let subject;
  if (input.subject !== undefined) {
    if (typeof input.subject !== 'string') v.add('subject', 'subject must be text.');
    else if (input.subject.length > 2000) v.add('subject', 'subject must be at most 2000 characters.');
    else subject = input.subject;
  }
  let inlineBody;
  if (input.body !== undefined) {
    if (typeof input.body !== 'string') v.add('body', 'body must be text.');
    else if (input.body.length > 200000) v.add('body', 'body must be at most 200000 characters.');
    else inlineBody = input.body;
  }
  const recipients = parseRecipientInputs(v, input.recipients, { max: RECIPIENT_BATCH_MAX });
  if (!input.templateId && !input.body) {
    v.add('templateId', 'Provide a templateId or an inline body to detect placeholders from.');
  }
  v.check();
  return { templateId, subject, body: inlineBody, recipients };
}

function parseRecipientPreviewRequest(body) {
  const input = ensureObject(body);
  const v = new Validator();
  const templateId = v.uuid('templateId', input.templateId);
  let recipient = { email: '', values: {} };
  if (input.recipient === undefined || input.recipient === null) {
    v.add('recipient', 'recipient is required.');
  } else if (!isPlainObject(input.recipient)) {
    v.add('recipient', 'recipient must be an object.');
  } else {
    const email = input.recipient.email ?? '';
    if (typeof email !== 'string') v.add('recipient.email', 'Email must be text.');
    const values = {};
    if (input.recipient.values !== undefined && input.recipient.values !== null) {
      if (!isPlainObject(input.recipient.values)) {
        v.add('recipient.values', 'Values must be an object.');
      } else {
        for (const [key, val] of Object.entries(input.recipient.values)) {
          if (typeof val !== 'string') v.add(`recipient.values.${key}`, 'Value must be text.');
          else if (val.length > RECIPIENT_VALUE_MAX_LENGTH) {
            v.add(
              `recipient.values.${key}`,
              `Value must be at most ${RECIPIENT_VALUE_MAX_LENGTH} characters.`,
            );
          } else values[key] = val;
        }
      }
    }
    recipient = { email: typeof email === 'string' ? email : '', values };
  }
  v.check();
  return { templateId, recipient };
}

function parseVariableRecord(v, field, raw) {
  if (raw === undefined || raw === null) return {};
  if (!isPlainObject(raw)) {
    v.add(field, `${field} must be an object.`);
    return {};
  }
  const out = {};
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val === 'string') out[key] = val;
    else if (typeof val === 'number' && Number.isFinite(val)) out[key] = val;
    else v.add(`${field}.${key}`, 'Value must be a string or number.');
  }
  return out;
}

function parseBroadcastSend(body) {
  const input = ensureObject(body);
  const v = new Validator();
  const templateId = v.uuid('templateId', input.templateId);
  const variables = parseVariableRecord(v, 'variables', input.variables);
  const mode =
    input.mode === undefined ? 'manual_compose' : v.enumValue('mode', input.mode, ['manual_compose']);
  const source =
    input.source === undefined
      ? 'admin_compose'
      : v.string('source', input.source, { required: true, min: 1, max: 120 });
  const recipients = [];
  const raw = input.recipients;
  if (!Array.isArray(raw)) {
    v.add('recipients', 'recipients must be an array.');
  } else if (raw.length < 1) {
    v.add('recipients', 'At least one recipient is required');
  } else if (raw.length > 500) {
    v.add('recipients', 'Maximum 500 recipients per send');
  } else {
    raw.forEach((item, index) => {
      const prefix = `recipients.${index}`;
      if (!isPlainObject(item)) {
        v.add(prefix, 'Recipient must be an object.');
        return;
      }
      const to = v.string(`${prefix}.to`, item.to, {
        required: true,
        min: 1,
        max: 320,
        trim: false,
      });
      const vars = item.vars === undefined ? undefined : parseVariableRecord(v, `${prefix}.vars`, item.vars);
      let metadata;
      if (item.metadata !== undefined && item.metadata !== null) {
        if (!isPlainObject(item.metadata)) {
          v.add(`${prefix}.metadata`, 'metadata must be an object.');
        } else {
          metadata = {};
          if (item.metadata.rowNumber !== undefined) {
            const checked = v.int(`${prefix}.metadata.rowNumber`, item.metadata.rowNumber, { min: 1 });
            if (typeof checked === 'number') metadata.rowNumber = checked;
          }
          if (item.metadata.source !== undefined) {
            const checked = v.string(`${prefix}.metadata.source`, item.metadata.source, {
              required: true,
              min: 1,
              max: 120,
            });
            if (checked !== undefined) metadata.source = checked;
          }
          if (item.metadata.note !== undefined) {
            const checked = v.string(`${prefix}.metadata.note`, item.metadata.note, {
              required: false,
              max: 255,
            });
            if (checked !== undefined) metadata.note = checked;
          }
        }
      }
      recipients.push({ to: to ?? '', vars, metadata });
    });
  }
  v.check();
  return { templateId, recipients, variables, mode, source };
}

function parseCampaignSend(body) {
  const input = ensureObject(body);
  const v = new Validator();
  const templateId = v.uuid('templateId', input.templateId);
  let dryRun = false;
  if (input.dryRun !== undefined && input.dryRun !== null) {
    const checked = v.bool('dryRun', input.dryRun);
    if (typeof checked === 'boolean') dryRun = checked;
  }
  const recipients = parseRecipientInputs(v, input.recipients, { max: CAMPAIGN_SEND_BATCH_MAX });
  v.check();
  return { templateId, recipients, dryRun };
}

// ── Log persistence + local dispatch ─────────────────────────────────────────

function createMessageLog(app, { templateKey, channel, recipient, status = 'QUEUED', metadata = {}, source = null }) {
  const id = newId();
  const ts = nowIso();
  app.db.run(
    `INSERT INTO message_logs (id, template_key, channel, recipient, provider_message_id, status, error_message, source, metadata, sent_at, delivered_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, NULL, ?, NULL, ?, ?, NULL, NULL, ?, ?)`,
    id,
    templateKey,
    channel,
    recipient,
    status,
    source ?? metadata?.source ?? null,
    JSON.stringify(metadata ?? {}),
    ts,
    ts,
  );
  return id;
}

function updateMessageLog(app, id, patch) {
  const sets = [];
  const params = [];
  if (patch.status !== undefined) {
    sets.push('status = ?');
    params.push(patch.status);
  }
  if (patch.providerMessageId !== undefined) {
    sets.push('provider_message_id = ?');
    params.push(patch.providerMessageId);
  }
  if (patch.errorMessage !== undefined) {
    sets.push('error_message = ?');
    params.push(patch.errorMessage);
  }
  if (patch.sentAt !== undefined) {
    sets.push('sent_at = ?');
    params.push(patch.sentAt);
  }
  if (patch.deliveredAt !== undefined) {
    sets.push('delivered_at = ?');
    params.push(patch.deliveredAt);
  }
  sets.push('updated_at = ?');
  params.push(nowIso());
  app.db.run(`UPDATE message_logs SET ${sets.join(', ')} WHERE id = ?`, ...params, id);
}

function dispatchMessage(app, { template, recipient, channel, variables, metadata, source }) {
  const renderedSubject = template.subject ? renderTemplate(template.subject, variables) : null;
  const _renderedBody =
    channel === 'EMAIL'
      ? sanitizeEmailHtml(renderTemplate(template.body, variables))
      : renderTemplate(template.body, variables);
  const logMetadata = {
    ...(metadata ?? {}),
    templateFamily: template.category,
    renderedSubject,
    resolvedVariables: safeSerializeVariables(variables),
  };
  const logId = createMessageLog(app, {
    templateKey: template.key,
    channel,
    recipient: maskRecipient(recipient, channel),
    status: 'QUEUED',
    metadata: logMetadata,
    source: source ?? metadata?.source ?? null,
  });
  try {
    // Local mailer/SMS transport: delivery is always accepted so the log row
    // moves straight from QUEUED to SENT.
    const providerMessageId = `local-${newId()}`;
    updateMessageLog(app, logId, { status: 'SENT', providerMessageId, sentAt: nowIso() });
  } catch (err) {
    updateMessageLog(app, logId, {
      status: 'FAILED',
      errorMessage: err instanceof Error ? err.message : 'Unknown send error',
    });
  }
  return logId;
}

async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

function findTemplateById(app, id) {
  const row = app.db.get('SELECT * FROM message_templates WHERE id = ?', id);
  return row ? app.ser.messageTemplate(row) : null;
}

function getSubscriberStatus(app, email) {
  const row = app.db.get('SELECT status FROM subscribers WHERE lower(email) = ?', email);
  return row?.status ?? null;
}

export function registerMessagingRoutes(router) {
  const requireAdmin = { auth: true };

  // ── Templates ────────────────────────────────────────────────────────────

  router.get(
    '/api/v1/admin/messaging/templates',
    async (ctx) => {
      const { app, query, ser } = ctx;
      const { page, pageSize, offset, q, channel, category, isActive } = parseTemplateListQuery(query);
      const clauses = [];
      const params = [];
      if (q) {
        clauses.push("(key LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\')");
        const pattern = likePattern(q);
        params.push(pattern, pattern);
      }
      if (channel) {
        clauses.push('channel = ?');
        params.push(channel);
      }
      if (category) {
        clauses.push('category = ?');
        params.push(category);
      }
      if (isActive !== undefined) {
        clauses.push('is_active = ?');
        params.push(isActive ? 1 : 0);
      }
      const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const total = app.db.get(`SELECT COUNT(*) AS count FROM message_templates ${where}`, ...params).count;
      const rows = app.db.all(
        `SELECT * FROM message_templates ${where} ORDER BY sort_order ASC, created_at DESC LIMIT ? OFFSET ?`,
        ...params,
        pageSize,
        offset,
      );
      return paginated(rows.map(ser.messageTemplate), Number(total), page, pageSize);
    },
    requireAdmin,
  );

  router.post(
    '/api/v1/admin/messaging/templates',
    async (ctx) => {
      const { app, body, user, req, ser } = ctx;
      const input = parseTemplateCreate(body);
      const existing = app.db.get('SELECT id FROM message_templates WHERE key = ?', input.key);
      if (existing) {
        throw problems.conflict(`A template with key "${input.key}" already exists.`);
      }
      const prepared = prepareContent(input.channel, {
        subject: input.subject,
        body: input.body,
        variables: input.variables,
      });
      validateTemplateSyntax(prepared.body ?? input.body, 'body');
      if (prepared.subject) validateTemplateSyntax(prepared.subject, 'subject');
      const id = newId();
      const ts = nowIso();
      app.db.run(
        `INSERT INTO message_templates (id, key, channel, category, name, description, subject, body, variables, is_active,
           dlt_template_id, msg91_flow_id, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        input.key,
        input.channel,
        input.category,
        input.name,
        input.description,
        prepared.subject ?? null,
        prepared.body ?? input.body,
        JSON.stringify(prepared.variables ?? []),
        input.isActive ? 1 : 0,
        input.dltTemplateId,
        input.msg91FlowId,
        input.sortOrder,
        ts,
        ts,
      );
      makeSessionAudit(app, {
        action: 'messaging.template.create',
        actor: user,
        req,
        entityType: 'MessageTemplate',
        entityId: id,
        statusCode: 200,
      });
      return ser.messageTemplate(app.db.get('SELECT * FROM message_templates WHERE id = ?', id));
    },
    requireAdmin,
  );

  router.get(
    '/api/v1/admin/messaging/templates/:id',
    async (ctx) => {
      const { app, params, ser } = ctx;
      if (!isUuid(params.id)) throw problems.badRequest('Invalid template id.');
      const row = app.db.get('SELECT * FROM message_templates WHERE id = ?', params.id);
      if (!row) throw problems.notFound('Message template not found.');
      return ser.messageTemplate(row);
    },
    requireAdmin,
  );

  router.put(
    '/api/v1/admin/messaging/templates/:id',
    async (ctx) => {
      const { app, params, body, user, req, ser } = ctx;
      if (!isUuid(params.id)) throw problems.badRequest('Invalid template id.');
      const row = app.db.get('SELECT * FROM message_templates WHERE id = ?', params.id);
      if (!row) throw problems.notFound('Message template not found.');
      const tpl = ser.messageTemplate(row);
      const patch = parseTemplateUpdate(body);
      const isEmail = tpl.channel === 'EMAIL';

      let nextSubject = patch.subject;
      let nextBody = patch.body;
      if (isEmail) {
        if (patch.subject !== undefined && patch.subject !== null) {
          nextSubject = convertSubjectPlaceholders(patch.subject);
        }
        if (patch.body !== undefined) {
          nextBody = convertBodyPlaceholders(sanitizeEmailHtml(patch.body));
        }
      }
      if (nextBody !== undefined) validateTemplateSyntax(nextBody, 'body');
      if (nextSubject) validateTemplateSyntax(nextSubject, 'subject');

      let nextVariables = patch.variables;
      if (isEmail && (patch.body !== undefined || patch.subject !== undefined)) {
        const effectiveSubject = nextSubject !== undefined ? nextSubject : (tpl.subject ?? null);
        const effectiveBody = nextBody !== undefined ? nextBody : tpl.body;
        const declared = patch.variables ?? tpl.variables ?? [];
        nextVariables = mergePlaceholderVariables(declared, effectiveSubject, effectiveBody);
      }

      const sets = [];
      const values = [];
      const push = (column, value) => {
        sets.push(`${column} = ?`);
        values.push(value);
      };
      if (patch.category !== undefined) push('category', patch.category);
      if (patch.name !== undefined) push('name', patch.name);
      if (patch.description !== undefined) push('description', patch.description);
      if (nextSubject !== undefined) push('subject', nextSubject);
      if (nextBody !== undefined) push('body', nextBody);
      if (nextVariables !== undefined) push('variables', JSON.stringify(nextVariables));
      if (patch.isActive !== undefined) push('is_active', patch.isActive ? 1 : 0);
      if (patch.dltTemplateId !== undefined) push('dlt_template_id', patch.dltTemplateId);
      if (patch.msg91FlowId !== undefined) push('msg91_flow_id', patch.msg91FlowId);
      if (patch.sortOrder !== undefined) push('sort_order', patch.sortOrder);
      push('updated_at', nowIso());
      app.db.run(`UPDATE message_templates SET ${sets.join(', ')} WHERE id = ?`, ...values, params.id);
      makeSessionAudit(app, {
        action: 'messaging.template.update',
        actor: user,
        req,
        entityType: 'MessageTemplate',
        entityId: params.id,
        statusCode: 200,
      });
      return ser.messageTemplate(app.db.get('SELECT * FROM message_templates WHERE id = ?', params.id));
    },
    requireAdmin,
  );

  router.delete(
    '/api/v1/admin/messaging/templates/:id',
    async (ctx) => {
      const { app, params, user, req } = ctx;
      if (!isUuid(params.id)) throw problems.badRequest('Invalid template id.');
      const row = app.db.get('SELECT * FROM message_templates WHERE id = ?', params.id);
      if (!row) throw problems.notFound('Message template not found.');
      const used = app.db.get('SELECT COUNT(*) AS count FROM message_logs WHERE template_key = ?', row.key);
      if (Number(used?.count ?? 0) > 0) {
        throw problems.conflict(
          'Template has message log entries and cannot be deleted. Set isActive to false to disable it.',
        );
      }
      app.db.run('DELETE FROM message_templates WHERE id = ?', params.id);
      makeSessionAudit(app, {
        action: 'messaging.template.delete',
        actor: user,
        req,
        entityType: 'MessageTemplate',
        entityId: params.id,
        statusCode: 204,
      });
      return undefined;
    },
    requireAdmin,
  );

  router.post(
    '/api/v1/admin/messaging/templates/:id/preview',
    async (ctx) => {
      const { app, params, body, ser } = ctx;
      if (!isUuid(params.id)) throw problems.badRequest('Invalid template id.');
      const row = app.db.get('SELECT * FROM message_templates WHERE id = ?', params.id);
      if (!row) throw problems.notFound('Message template not found.');
      const tpl = ser.messageTemplate(row);
      const input = ensureObject(body);
      const v = new Validator();
      const variables = {};
      if (input.variables !== undefined && input.variables !== null) {
        if (!isPlainObject(input.variables)) {
          v.add('variables', 'variables must be an object.');
        } else {
          for (const [key, val] of Object.entries(input.variables)) {
            if (typeof val === 'string') variables[key] = val;
            else if (typeof val === 'number' && Number.isFinite(val)) variables[key] = val;
            else v.add(`variables.${key}`, 'Value must be a string or number.');
          }
        }
      }
      v.check();
      const renderedBody = renderTemplate(tpl.body, variables);
      const renderedSubject = tpl.subject ? renderTemplate(tpl.subject, variables) : null;
      const renderedOut = tpl.channel === 'EMAIL' ? sanitizeEmailHtml(renderedBody) : renderedBody;
      return { subject: renderedSubject, body: renderedOut, renderedAt: nowIso() };
    },
    requireAdmin,
  );

  // ── Recipient preparation (no send) ──────────────────────────────────────

  router.post(
    '/api/v1/admin/messaging/recipients/validate',
    async (ctx) => {
      const { app, body } = ctx;
      const input = parseRecipientValidateRequest(body);
      let placeholderNames;
      if (input.templateId) {
        const tpl = findTemplateById(app, input.templateId);
        if (!tpl) throw problems.notFound('Message template not found.');
        placeholderNames = extractPlaceholderNames({ subject: tpl.subject ?? null, body: tpl.body });
      } else {
        const subject = input.subject ? convertSubjectPlaceholders(input.subject) : null;
        const bodyHtml = input.body ? convertBodyPlaceholders(input.body) : '';
        placeholderNames = extractPlaceholderNames({ subject, body: bodyHtml });
      }
      return validateRecipients(
        placeholderNames,
        input.recipients.map((recipient) => ({
          email: recipient.email ?? '',
          values: recipient.values ?? {},
        })),
      );
    },
    requireAdmin,
  );

  router.post(
    '/api/v1/admin/messaging/preview-recipient',
    async (ctx) => {
      const { app, body } = ctx;
      const input = parseRecipientPreviewRequest(body);
      const tpl = findTemplateById(app, input.templateId);
      if (!tpl) throw problems.notFound('Message template not found.');
      if (tpl.channel !== 'EMAIL') {
        throw problems.badRequest('Recipient preview is only available for EMAIL templates.');
      }
      const detected = extractPlaceholderNames({ subject: tpl.subject ?? null, body: tpl.body });
      const { required, system } = partitionPlaceholders(detected);
      const provided = input.recipient.values ?? {};
      const warnings = [];
      const missingPlaceholders = [];
      const variables = {};
      for (const name of required) {
        const raw = provided[name];
        const value = typeof raw === 'string' ? raw.trim() : '';
        if (!value) {
          missingPlaceholders.push(name);
        } else if (isUrlPlaceholder(name) && !isSafeHttpsUrl(value)) {
          warnings.push(`${name} is not a valid https URL.`);
        }
        variables[name] = raw ?? '';
      }
      for (const name of system) {
        variables[name] =
          normalizeSystemPlaceholderName(name) === 'unsubscribe_url' ? PREVIEW_UNSUBSCRIBE_URL : '';
      }
      for (const key of Object.keys(provided)) {
        if (!required.includes(key) && !isSystemPlaceholder(key) && (provided[key] ?? '').trim()) {
          warnings.push(`Value "${key}" is not used by this template and will be ignored.`);
        }
      }
      const renderedSubject = tpl.subject ? renderTemplate(tpl.subject, variables) : null;
      const renderedBody = renderTemplate(tpl.body, variables);
      const renderedBodyHtml =
        tpl.channel === 'EMAIL' ? sanitizeEmailHtml(renderedBody) : renderedBody;
      return { renderedSubject, renderedBodyHtml, missingPlaceholders, warnings };
    },
    requireAdmin,
  );

  // ── Logs ─────────────────────────────────────────────────────────────────

  router.get(
    '/api/v1/admin/messaging/logs/stats',
    async (ctx) => {
      const { app, query } = ctx;
      const filters = parseLogFilters(query);
      const { where, params } = buildLogWhere(filters);
      const countWhere = (clause, extra = []) =>
        Number(
          app.db.get(
            `SELECT COUNT(*) AS count FROM message_logs ${where ? `${where} AND ${clause}` : `WHERE ${clause}`}`,
            ...params,
            ...extra,
          )?.count ?? 0,
        );
      const total = Number(
        app.db.get(`SELECT COUNT(*) AS count FROM message_logs ${where}`, ...params)?.count ?? 0,
      );
      const emailTemplates = Number(
        app.db.get("SELECT COUNT(*) AS count FROM message_templates WHERE channel = 'EMAIL'")?.count ?? 0,
      );
      return {
        total,
        queued: countWhere('status = ?', ['QUEUED']),
        sent: countWhere('status = ?', ['SENT']),
        delivered: countWhere('status = ?', ['DELIVERED']),
        failed: countWhere('status = ?', ['FAILED']),
        bounced: countWhere('status = ?', ['BOUNCED']),
        emailTemplates,
      };
    },
    requireAdmin,
  );

  router.get(
    '/api/v1/admin/messaging/logs',
    async (ctx) => {
      const { app, query, ser } = ctx;
      const { page, pageSize, offset } = parsePagination(query);
      const filters = parseLogFilters(query);
      const { where, params } = buildLogWhere(filters);
      const total = Number(
        app.db.get(`SELECT COUNT(*) AS count FROM message_logs ${where}`, ...params)?.count ?? 0,
      );
      const rows = app.db.all(
        `SELECT * FROM message_logs ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
        ...params,
        pageSize,
        offset,
      );
      return paginated(rows.map(ser.messageLog), total, page, pageSize);
    },
    requireAdmin,
  );

  // ── Broadcast send (admin compose) ───────────────────────────────────────

  router.post(
    '/api/v1/admin/messaging/send',
    async (ctx) => {
      const { app, body, user, req } = ctx;
      const input = parseBroadcastSend(body);
      const tpl = findTemplateById(app, input.templateId);
      if (!tpl || !tpl.isActive) {
        throw problems.notFound(`Active template "${input.templateId}" not found.`);
      }
      if (tpl.channel !== 'EMAIL') {
        throw problems.badRequest('Manual compose currently supports email templates only.');
      }
      if (tpl.category === 'OTP' && input.source === 'admin_compose') {
        throw problems.forbidden('OTP templates cannot be manually dispatched from admin compose.');
      }

      // Deduplicate by trimmed recipient address; the first entry wins.
      const seen = new Set();
      const unique = [];
      for (const recipient of input.recipients) {
        const addr = recipient.to.trim();
        if (!addr || seen.has(addr)) continue;
        seen.add(addr);
        unique.push({ ...recipient, to: addr });
      }

      await Promise.all(
        unique.map((recipient) =>
          Promise.resolve().then(() =>
            dispatchMessage(app, {
              template: tpl,
              recipient: recipient.to,
              channel: tpl.channel,
              variables: { ...input.variables, ...(recipient.vars ?? {}) },
              metadata: {
                mode: input.mode,
                source: input.source,
                initiatedByAdminId: user.id,
                csvRowNumber: recipient.metadata?.rowNumber,
                rowSource: recipient.metadata?.source,
              },
              source: input.source,
            }),
          ),
        ),
      );

      makeSessionAudit(app, {
        action: 'messaging.broadcast.send',
        actor: user,
        req,
        entityType: 'MessageTemplate',
        entityId: input.templateId,
        statusCode: 200,
      });

      return {
        dispatched: unique.length,
        accepted: unique.length,
        rejected: 0,
        templateKey: tpl.key,
        channel: tpl.channel,
      };
    },
    requireAdmin,
  );

  // ── Validated campaign send ──────────────────────────────────────────────

  router.post(
    '/api/v1/admin/messaging/send-validated',
    async (ctx) => {
      const { app, body, user, req } = ctx;
      const input = parseCampaignSend(body);
      const tpl = findTemplateById(app, input.templateId);
      if (!tpl || !tpl.isActive) {
        throw problems.notFound(`Active template "${input.templateId}" not found.`);
      }
      if (tpl.channel !== 'EMAIL') {
        throw problems.badRequest('Validated campaign send supports EMAIL templates only.');
      }
      if (tpl.category === 'OTP') {
        throw problems.forbidden('OTP templates cannot be sent as a campaign.');
      }

      const placeholderNames = extractPlaceholderNames({
        subject: tpl.subject ?? null,
        body: tpl.body,
      });
      const validation = validateRecipients(
        placeholderNames,
        input.recipients.map((recipient) => ({
          email: recipient.email ?? '',
          values: recipient.values ?? {},
        })),
      );
      const requiresUnsubscribe = categoryRequiresUnsubscribe(tpl.category);
      const warnings = [];
      const summary = {
        total: input.recipients.length,
        sent: 0,
        failed: 0,
        skipped: 0,
        skippedInvalid: 0,
        skippedDuplicate: 0,
        skippedUnsubscribed: 0,
        skippedSuppressed: 0,
        skippedBounced: 0,
      };
      const results = new Array(input.recipients.length);
      const publicBase = app.config.publicWebUrl || 'https://venueonmyplate.in';

      const recordSkip = (index, reason, rawEmail) => {
        summary.skipped += 1;
        if (reason === 'invalid') summary.skippedInvalid += 1;
        else if (reason === 'duplicate') summary.skippedDuplicate += 1;
        else if (reason === 'unsubscribed') summary.skippedUnsubscribed += 1;
        else if (reason === 'suppressed') summary.skippedSuppressed += 1;
        else if (reason === 'bounced') summary.skippedBounced += 1;
        results[index] = {
          index,
          email: maskRecipient(rawEmail, 'EMAIL'),
          outcome: 'skipped',
          reason,
          messageLogId: null,
        };
      };

      // Phase A — decide per recipient (no send).
      const toSend = [];
      const seen = new Set();
      for (let i = 0; i < input.recipients.length; i += 1) {
        const rowResult = validation.rows[i];
        const rawEmail = (input.recipients[i]?.email ?? '').trim();
        const normalized = rawEmail.toLowerCase();
        const hasBlockingError = rowResult.errors.some((e) => !e.includes('Duplicate email'));
        if (hasBlockingError) {
          recordSkip(i, 'invalid', rawEmail);
          continue;
        }
        if (seen.has(normalized)) {
          recordSkip(i, 'duplicate', rawEmail);
          continue;
        }
        seen.add(normalized);
        const status = getSubscriberStatus(app, normalized);
        if (status === 'UNSUBSCRIBED') {
          recordSkip(i, 'unsubscribed', rawEmail);
          continue;
        }
        if (status === 'SUPPRESSED') {
          recordSkip(i, 'suppressed', rawEmail);
          continue;
        }
        if (status === 'BOUNCED') {
          recordSkip(i, 'bounced', rawEmail);
          continue;
        }
        toSend.push({ index: i, email: rawEmail, values: input.recipients[i]?.values ?? {} });
      }

      let autoFooterAppended = false;

      if (input.dryRun) {
        for (const item of toSend) {
          results[item.index] = {
            index: item.index,
            email: maskRecipient(item.email, 'EMAIL'),
            outcome: 'sent',
            reason: 'dry_run',
            messageLogId: null,
          };
        }
        makeSessionAudit(app, {
          action: 'messaging.campaign.send',
          actor: user,
          req,
          entityType: 'MessageTemplate',
          entityId: input.templateId,
          statusCode: 200,
        });
        return {
          templateKey: tpl.key,
          channel: tpl.channel,
          category: tpl.category,
          dryRun: true,
          unsubscribeEnforced: requiresUnsubscribe,
          autoFooterAppended: false,
          warnings,
          summary,
          results,
        };
      }

      // Phase B — send with bounded concurrency. Per-recipient failures are
      // captured and never abort the batch.
      const sendOutcomes = await runWithConcurrency(
        toSend,
        CAMPAIGN_SEND_CONCURRENCY,
        async (item) => {
          const variables = { ...item.values };
          let unsubscribeUrl = null;
          if (requiresUnsubscribe) {
            const issued = issueUnsubscribeToken(app, {
              email: item.email,
              name: typeof item.values.name === 'string' ? item.values.name : null,
              city: typeof item.values.city === 'string' ? item.values.city : null,
              source: 'admin_campaign',
            });
            unsubscribeUrl = buildUnsubscribeUrl(publicBase, issued.token);
            for (const placeholder of SYSTEM_PLACEHOLDERS) {
              if (normalizeSystemPlaceholderName(placeholder) === 'unsubscribe_url') {
                variables[placeholder] = unsubscribeUrl;
              }
            }
          }
          const renderedSubject = tpl.subject ? renderTemplate(tpl.subject, variables) : null;
          let renderedBody = sanitizeEmailHtml(renderTemplate(tpl.body, variables));
          let footerAppended = false;
          if (unsubscribeUrl && !bodyContainsUnsubscribeUrl(renderedBody, unsubscribeUrl)) {
            renderedBody += buildUnsubscribeFooter(unsubscribeUrl);
            footerAppended = true;
          }
          const logId = createMessageLog(app, {
            templateKey: tpl.key,
            channel: 'EMAIL',
            recipient: maskRecipient(item.email, 'EMAIL'),
            status: 'QUEUED',
            source: 'admin_campaign',
            metadata: {
              mode: 'campaign_send',
              source: 'admin_campaign',
              initiatedByAdminId: user.id,
              renderedSubject,
              unsubscribeEnforced: Boolean(unsubscribeUrl),
              autoFooterAppended: footerAppended,
            },
          });
          try {
            const providerMessageId = `local-${newId()}`;
            updateMessageLog(app, logId, { status: 'SENT', providerMessageId, sentAt: nowIso() });
            return { item, outcome: 'sent', messageLogId: logId, footerAppended };
          } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Unknown send error';
            updateMessageLog(app, logId, { status: 'FAILED', errorMessage });
            return {
              item,
              outcome: 'failed',
              messageLogId: logId,
              footerAppended,
              errorMessage,
            };
          }
        },
      );

      for (const outcome of sendOutcomes) {
        if (outcome.footerAppended) autoFooterAppended = true;
        if (outcome.outcome === 'sent') summary.sent += 1;
        else summary.failed += 1;
        results[outcome.item.index] = {
          index: outcome.item.index,
          email: maskRecipient(outcome.item.email, 'EMAIL'),
          outcome: outcome.outcome,
          reason: outcome.outcome === 'failed' ? 'send_failed' : null,
          messageLogId: outcome.messageLogId,
        };
      }

      makeSessionAudit(app, {
        action: 'messaging.campaign.send',
        actor: user,
        req,
        entityType: 'MessageTemplate',
        entityId: input.templateId,
        statusCode: 200,
      });

      return {
        templateKey: tpl.key,
        channel: tpl.channel,
        category: tpl.category,
        dryRun: false,
        unsubscribeEnforced: requiresUnsubscribe,
        autoFooterAppended,
        warnings,
        summary,
        results,
      };
    },
    requireAdmin,
  );
}
