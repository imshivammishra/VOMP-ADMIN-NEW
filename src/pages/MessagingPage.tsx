// Developed by Builtify.

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AdminMessageTemplateListResponse,
  AdminMessageLogListResponse,
  AdminMessageLogStatsResponse,
  MessageTemplate,
  MessageChannel,
  MessageCategory,
  MessageTemplateVariable,
  AdminMessageTemplateCreate,
  AdminMessageTemplateUpdate,
  AdminTemplatePreviewResult,
  BroadcastRecipient,
  EnquiryContact,
} from '@vomp/types';
import {
  adminMessageTemplateCreateSchema,
  adminMessageTemplateUpdateSchema,
} from '@vomp/types';
import { useMemo, useRef, useState } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { api } from '@vomp/sdk';

import {
  AdminEmptyState,
  AdminField,
  AdminFilterBar,
  AdminFilterField,
  AdminFormSection,
  AdminIcon,
  AdminModalShell,
  AdminPage,
  AdminPageHeader,
  AdminMetricCard,
  AdminPagination,
  AdminStatusBadge,
  AdminTableCell,
  AdminTableHeadCell,
  AdminTableShell,
} from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { EmailRichTextEditor } from '@/components/email-rich-text-editor';
import { RecipientPreparationModal } from '@/pages/messaging/RecipientPreparationModal';
import { toErrorMessage } from '@/lib/errors';
import { useToast } from '@/lib/toast';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const CHANNEL_LABELS: Record<MessageChannel, string> = {
  SMS: 'SMS',
  EMAIL: 'Email',
  WHATSAPP: 'WhatsApp',
};

const CATEGORY_LABELS: Record<MessageCategory, string> = {
  OTP: 'OTP',
  TRANSACTIONAL: 'Transactional',
  MARKETING: 'Marketing',
  PROMOTIONAL: 'Promotional',
  SYSTEM: 'System',
};

type PlaceholderLibraryItem = {
  name: string;
  label: string;
  description: string;
  example?: string;
};

const TEMPLATE_PLACEHOLDER_LIBRARY: ReadonlyArray<{
  title: string;
  items: readonly PlaceholderLibraryItem[];
}> = [
  {
    title: 'Global',
    items: [
      { name: 'companyName', label: 'Company Name', description: 'Brand or company display name', example: 'Venue On My Plate' },
      { name: 'websiteUrl', label: 'Website URL', description: 'Public website URL', example: 'https://venueonmyplate.in' },
      { name: 'logoUrl', label: 'Logo URL', description: 'Absolute logo image URL for email headers', example: 'https://venueonmyplate.in/brand/vomp-logo.png' },
      { name: 'supportEmail', label: 'Support Email', description: 'Reply-to or support inbox', example: 'hello@venueonmyplate.in' },
      { name: 'supportPhone', label: 'Support Phone', description: 'Support phone number', example: '+919462460555' },
      { name: 'currentYear', label: 'Current Year', description: 'Current display year for footer copy', example: '2026' },
    ],
  },
  {
    title: 'Enquiry',
    items: [
      { name: 'userName', label: 'User Name', description: 'Lead or customer name', example: 'Adarsh Sharma' },
      { name: 'userEmail', label: 'User Email', description: 'Lead email address', example: 'adarsh@example.com' },
      { name: 'mobile', label: 'Mobile', description: 'Lead mobile number', example: '+919999991234' },
      { name: 'venueName', label: 'Venue Name', description: 'Selected venue name', example: 'Raffles Udaipur' },
      { name: 'venueUrl', label: 'Venue URL', description: 'Public venue detail URL', example: 'https://venueonmyplate.in/venues/udaipur/raffles-udaipur' },
      { name: 'city', label: 'City', description: 'Selected city', example: 'Udaipur' },
      { name: 'eventType', label: 'Event Type', description: 'Lead event type', example: 'Wedding' },
      { name: 'eventDate', label: 'Event Date', description: 'Preferred event date', example: '2026-09-20' },
      { name: 'guestCount', label: 'Guest Count', description: 'Expected guests', example: '300' },
      { name: 'budgetRangeLabel', label: 'Budget', description: 'Budget range label', example: '20 crore+' },
      { name: 'enquiryRef', label: 'Enquiry Ref', description: 'Short user-facing enquiry reference', example: 'ENQ-A1B2' },
      { name: 'submittedAt', label: 'Submitted At', description: 'Submission timestamp or display string', example: '2026-06-23T08:30:00.000Z' },
      { name: 'pagePath', label: 'Page Path', description: 'Origin page path', example: '/venues/udaipur/raffles-udaipur' },
    ],
  },
  {
    title: 'Campaign & system',
    items: [
      { name: 'campaignTitle', label: 'Campaign Title', description: 'Campaign subject or title', example: 'Luxury venue ideas for winter weddings' },
      { name: 'campaignBody', label: 'Campaign Body', description: 'Campaign message body', example: 'Explore private venue ideas curated around your style.' },
      { name: 'ctaLine', label: 'CTA Line', description: 'Call-to-action support line', example: 'Reply to this email for a shortlist.' },
      { name: 'customMessage', label: 'Custom Message', description: 'Ad hoc copy for one-off sends', example: 'We have handpicked premium venue ideas for you.' },
      { name: 'unsubscribe_url', label: 'Unsubscribe URL', description: 'System-managed unsubscribe link for campaigns', example: 'https://venueonmyplate.in/unsubscribe?token=preview-sample' },
      { name: 'otp', label: 'OTP', description: 'One-time password value', example: '483920' },
      { name: 'ttlMinutes', label: 'TTL Minutes', description: 'OTP validity in minutes', example: '5' },
    ],
  },
] as const;

// AdminStatusTone: 'default' | 'success' | 'warning' | 'error' | 'info'
const CHANNEL_TONE: Record<MessageChannel, 'info' | 'success' | 'warning'> = {
  SMS: 'info',
  EMAIL: 'success',
  WHATSAPP: 'warning',
};

const LOG_STATUS_TONE: Record<string, 'default' | 'success' | 'warning' | 'error' | 'info'> = {
  QUEUED: 'default',
  SENT: 'info',
  DELIVERED: 'success',
  FAILED: 'error',
  BOUNCED: 'warning',
};

const emptyTemplateList: AdminMessageTemplateListResponse = {
  items: [],
  total: 0,
  page: 1,
  pageSize: 20,
};

const emptyLogList: AdminMessageLogListResponse = {
  items: [],
  total: 0,
  page: 1,
  pageSize: 20,
};

type Tab = 'templates' | 'logs' | 'compose';

// ─── Page ─────────────────────────────────────────────────────────────────────

export function MessagingPage(): JSX.Element {
  const [tab, setTab] = useState<Tab>('templates');
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [logChannelFilter, setLogChannelFilter] = useState('');
  const [logStatusFilter, setLogStatusFilter] = useState('');
  const [logSourceFilter, setLogSourceFilter] = useState('');
  const [page, setPage] = useState(1);
  const [editingTemplate, setEditingTemplate] = useState<MessageTemplate | null>(null);
  const [creatingTemplate, setCreatingTemplate] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<MessageTemplate | null>(null);
  const [composeTarget, setComposeTarget] = useState<MessageTemplate | null>(null);
  const [recipientsTarget, setRecipientsTarget] = useState<MessageTemplate | null>(null);
  const [selectedLog, setSelectedLog] = useState<AdminMessageLogListResponse['items'][number] | null>(null);

  // Compose tab state
  const [composeChannelFilter, setComposeChannelFilter] = useState('EMAIL');
  const [composeCategoryFilter, setComposeCategoryFilter] = useState('');

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const templatesQuery = useQuery({
    queryKey: [
      'admin', 'messaging', 'templates',
      { search, channelFilter, categoryFilter, activeFilter, page },
    ],
    queryFn: () =>
      api.adminListMessageTemplates({
        q: search || undefined,
        channel: (channelFilter as MessageChannel) || undefined,
        category: (categoryFilter as MessageCategory) || undefined,
        isActive: activeFilter === '' ? undefined : activeFilter === 'true',
        page,
        pageSize: 20,
      }),
    placeholderData: (prev) => prev,
    enabled: tab === 'templates',
  });

  const logsQuery = useQuery({
    queryKey: [
      'admin', 'messaging', 'logs',
      { logChannelFilter, logStatusFilter, logSourceFilter, page },
    ],
    queryFn: () =>
      api.adminListMessageLogs({
        channel: (logChannelFilter as MessageChannel) || undefined,
        status: (logStatusFilter as 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED' | 'BOUNCED' | '') || undefined,
        source: logSourceFilter || undefined,
        page,
        pageSize: 20,
      }),
    placeholderData: (prev) => prev,
    enabled: tab === 'logs',
  });

  const logStatsQuery = useQuery({
    queryKey: ['admin', 'messaging', 'logs', 'stats', { logChannelFilter, logStatusFilter, logSourceFilter }],
    queryFn: () =>
      api.adminMessageLogStats({
        channel: (logChannelFilter as MessageChannel) || undefined,
        status: (logStatusFilter as 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED' | 'BOUNCED' | '') || undefined,
        source: logSourceFilter || undefined,
      }),
    placeholderData: (prev) => prev,
    enabled: tab === 'logs',
  });

  const composeTemplatesQuery = useQuery({
    queryKey: [
      'admin', 'messaging', 'templates', 'compose',
      { composeChannelFilter, composeCategoryFilter },
    ],
    queryFn: () =>
      api.adminListMessageTemplates({
        channel: (composeChannelFilter as MessageChannel) || undefined,
        category: (composeCategoryFilter as MessageCategory) || undefined,
        isActive: true,
        page: 1,
        pageSize: 100,
      }),
    placeholderData: (prev) => prev,
    enabled: tab === 'compose',
  });

  const templates = templatesQuery.data ?? emptyTemplateList;
  const logs = logsQuery.data ?? emptyLogList;
  const composeTemplates = composeTemplatesQuery.data ?? emptyTemplateList;
  const logStats = logStatsQuery.data as AdminMessageLogStatsResponse | undefined;

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.adminDeleteMessageTemplate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'messaging', 'templates'] });
      toast({ tone: 'success', title: 'Template deleted.' });
    },
    onError: (err) => toast({ tone: 'error', title: toErrorMessage(err, 'Could not delete template.') }),
  });

  function handleTabChange(t: Tab) {
    setTab(t);
    setPage(1);
  }

  const smsCount = templates.items.filter((t) => t.channel === 'SMS').length;
  const emailCount = templates.items.filter((t) => t.channel === 'EMAIL').length;
  const activeCount = templates.items.filter((t) => t.isActive).length;

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Communications"
        title="Messaging templates"
        description="Manage SMS, email, and WhatsApp templates for OTP, transactional, and marketing messages."
        actions={
          tab === 'templates' ? (
            <button
              type="button"
              onClick={() => setCreatingTemplate(true)}
              className="admin-btn admin-btn-primary"
            >
              <AdminIcon name="plus" className="h-4 w-4" />
              New template
            </button>
          ) : undefined
        }
      />

      {tab === 'templates' && (
        <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          <AdminMetricCard
            label="Total templates"
            value={templates.total.toLocaleString('en-IN')}
            icon="messaging"
            tone="slate"
          />
          <AdminMetricCard
            label="Active"
            value={activeCount.toLocaleString('en-IN')}
            icon="checkCircle"
            tone="emerald"
          />
          <AdminMetricCard
            label="SMS"
            value={smsCount.toLocaleString('en-IN')}
            icon="phone"
            tone="sky"
          />
          <AdminMetricCard
            label="Email"
            value={emailCount.toLocaleString('en-IN')}
            icon="mail"
            tone="amber"
          />
        </section>
      )}

      <div className="flex gap-1 border-b border-slate-200">
        {(['templates', 'compose', 'logs'] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => handleTabChange(t)}
            className={[
              'px-4 py-2.5 text-sm font-medium capitalize transition-colors',
              tab === t
                ? '-mb-px border-b-2 border-[var(--accent)] text-[var(--accent)]'
                : 'text-slate-500 hover:text-slate-700',
            ].join(' ')}
          >
            {t === 'templates' ? 'Templates' : t === 'compose' ? 'Compose & Send' : 'Message log'}
          </button>
        ))}
      </div>

      {tab === 'templates' && (
        <>
          <AdminFilterBar>
            <AdminFilterField label="Search">
              <input
                className="admin-input"
                placeholder="Key or name…"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              />
            </AdminFilterField>
            <AdminFilterField label="Channel">
              <select
                className="admin-select"
                value={channelFilter}
                onChange={(e) => { setChannelFilter(e.target.value); setPage(1); }}
              >
                <option value="">All channels</option>
                <option value="SMS">SMS</option>
                <option value="EMAIL">Email</option>
                <option value="WHATSAPP">WhatsApp</option>
              </select>
            </AdminFilterField>
            <AdminFilterField label="Category">
              <select
                className="admin-select"
                value={categoryFilter}
                onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
              >
                <option value="">All categories</option>
                <option value="OTP">OTP</option>
                <option value="TRANSACTIONAL">Transactional</option>
                <option value="MARKETING">Marketing</option>
                <option value="PROMOTIONAL">Promotional</option>
                <option value="SYSTEM">System</option>
              </select>
            </AdminFilterField>
            <AdminFilterField label="Status">
              <select
                className="admin-select"
                value={activeFilter}
                onChange={(e) => { setActiveFilter(e.target.value); setPage(1); }}
              >
                <option value="">All</option>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </AdminFilterField>
          </AdminFilterBar>

          {templatesQuery.isLoading ? (
            <div className="flex justify-center py-20">
              <LogoLoader />
            </div>
          ) : templates.items.length === 0 ? (
            <AdminEmptyState
              illustration="/theme/illustrations/rocket.png"
              title="No templates found"
              description="Create your first message template to start sending OTP, transactional, and marketing messages."
              action={
                <button
                  type="button"
                  onClick={() => setCreatingTemplate(true)}
                  className="admin-btn admin-btn-primary"
                >
                  <AdminIcon name="plus" className="h-4 w-4" />
                  New template
                </button>
              }
            />
          ) : (
            <AdminTableShell
              footer={
                <AdminPagination
                  page={page}
                  pageSize={20}
                  total={templates.total}
                  onChange={setPage}
                />
              }
            >
              <thead>
                <tr>
                  <AdminTableHeadCell>Key</AdminTableHeadCell>
                  <AdminTableHeadCell>Name</AdminTableHeadCell>
                  <AdminTableHeadCell>Channel</AdminTableHeadCell>
                  <AdminTableHeadCell>Category</AdminTableHeadCell>
                  <AdminTableHeadCell>Status</AdminTableHeadCell>
                  <AdminTableHeadCell>Variables</AdminTableHeadCell>
                  <AdminTableHeadCell>Actions</AdminTableHeadCell>
                </tr>
              </thead>
              <tbody>
                {templates.items.map((tpl) => (
                  <tr key={tpl.id} className="group hover:bg-slate-50">
                    <AdminTableCell>
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-slate-700">
                        {tpl.key}
                      </code>
                    </AdminTableCell>
                    <AdminTableCell>
                      <p className="font-medium text-slate-800">{tpl.name}</p>
                      {tpl.description && (
                        <p className="mt-0.5 text-xs text-slate-500 line-clamp-1">
                          {tpl.description}
                        </p>
                      )}
                    </AdminTableCell>
                    <AdminTableCell>
                      <AdminStatusBadge
                        label={CHANNEL_LABELS[tpl.channel as MessageChannel]}
                        tone={CHANNEL_TONE[tpl.channel as MessageChannel]}
                      />
                    </AdminTableCell>
                    <AdminTableCell>
                      <span className="text-sm text-slate-600">
                        {CATEGORY_LABELS[tpl.category as MessageCategory]}
                      </span>
                    </AdminTableCell>
                    <AdminTableCell>
                      <AdminStatusBadge
                        label={tpl.isActive ? 'Active' : 'Inactive'}
                        tone={tpl.isActive ? 'success' : 'default'}
                      />
                    </AdminTableCell>
                    <AdminTableCell>
                      <span className="text-sm text-slate-500">
                        {Array.isArray(tpl.variables) ? tpl.variables.length : 0} var
                        {Array.isArray(tpl.variables) && tpl.variables.length !== 1 ? 's' : ''}
                      </span>
                    </AdminTableCell>
                    <AdminTableCell>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          title="Preview"
                          onClick={() => setPreviewTarget(tpl)}
                          className="admin-icon-btn"
                        >
                          <AdminIcon name="sparkles" className="h-4 w-4" />
                        </button>
                        {tpl.channel === 'EMAIL' && (
                          <button
                            type="button"
                            title="Prepare recipients"
                            onClick={() => setRecipientsTarget(tpl)}
                            className="admin-icon-btn"
                          >
                            <AdminIcon name="user" className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Edit"
                          onClick={() => setEditingTemplate(tpl)}
                          className="admin-icon-btn"
                        >
                          <AdminIcon name="edit" className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Delete"
                          disabled={deleteMutation.isPending}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Delete template "${tpl.key}"? This cannot be undone.`,
                              )
                            ) {
                              deleteMutation.mutate(tpl.id);
                            }
                          }}
                          className="admin-icon-btn text-rose-500 hover:text-rose-700"
                        >
                          <AdminIcon name="close" className="h-4 w-4" />
                        </button>
                      </div>
                    </AdminTableCell>
                  </tr>
                ))}
              </tbody>
            </AdminTableShell>
          )}
        </>
      )}

      {tab === 'logs' && (
        <>
          <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            <AdminMetricCard
              label="Message logs"
              value={(logStats?.total ?? 0).toLocaleString('en-IN')}
              icon="mail"
              tone="amber"
            />
            <AdminMetricCard
              label="Sent Messages"
              value={(logStats?.sent ?? 0).toLocaleString('en-IN')}
              icon="checkCircle"
              tone="emerald"
            />
            <AdminMetricCard
              label="Failed / bounced"
              value={((logStats?.failed ?? 0) + (logStats?.bounced ?? 0)).toLocaleString('en-IN')}
              icon="alert"
              tone="rose"
            />
          </section>

          <AdminFilterBar>
            <AdminFilterField label="Channel">
              <select
                className="admin-select"
                value={logChannelFilter}
                onChange={(e) => { setLogChannelFilter(e.target.value); setPage(1); }}
              >
                <option value="">All channels</option>
                <option value="SMS">SMS</option>
                <option value="EMAIL">Email</option>
                <option value="WHATSAPP">WhatsApp</option>
              </select>
            </AdminFilterField>
            <AdminFilterField label="Status">
              <select
                className="admin-select"
                value={logStatusFilter}
                onChange={(e) => { setLogStatusFilter(e.target.value); setPage(1); }}
              >
                <option value="">All statuses</option>
                <option value="QUEUED">Queued</option>
                <option value="SENT">Sent</option>
                <option value="DELIVERED">Delivered</option>
                <option value="FAILED">Failed</option>
                <option value="BOUNCED">Bounced</option>
              </select>
            </AdminFilterField>
            <AdminFilterField label="Source">
              <select
                className="admin-select"
                value={logSourceFilter}
                onChange={(e) => { setLogSourceFilter(e.target.value); setPage(1); }}
              >
                <option value="">All sources</option>
                <option value="QUICK_QUOTE">Quick quote</option>
                <option value="VENUE_DETAIL_QUOTE">Venue detail</option>
                <option value="PRICE_BEAT_CHALLENGE">Price beat</option>
                <option value="CONTACT">Contact</option>
                <option value="VENUE_PARTNER">Venue partner</option>
                <option value="admin_compose">Admin compose</option>
              </select>
            </AdminFilterField>
          </AdminFilterBar>

          {logsQuery.isLoading ? (
            <div className="flex justify-center py-20">
              <LogoLoader />
            </div>
          ) : logs.items.length === 0 ? (
            <AdminEmptyState
              illustration="/theme/illustrations/timeline.png"
              title="No messages logged yet"
              description="Message dispatch logs will appear here once templates are triggered."
            />
          ) : (
            <AdminTableShell
              footer={
                <AdminPagination
                  page={page}
                  pageSize={20}
                  total={logs.total}
                  onChange={setPage}
                />
              }
            >
              <thead>
                <tr>
                  <AdminTableHeadCell>Template</AdminTableHeadCell>
                  <AdminTableHeadCell>Source</AdminTableHeadCell>
                  <AdminTableHeadCell>Channel</AdminTableHeadCell>
                  <AdminTableHeadCell>Recipient</AdminTableHeadCell>
                  <AdminTableHeadCell>Status</AdminTableHeadCell>
                  <AdminTableHeadCell>Provider ID</AdminTableHeadCell>
                  <AdminTableHeadCell>Sent at</AdminTableHeadCell>
                </tr>
              </thead>
              <tbody>
                {logs.items.map((log) => (
                  <tr
                    key={log.id}
                    className="group cursor-pointer hover:bg-slate-50"
                    onClick={() => setSelectedLog(log)}
                  >
                    <AdminTableCell>
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-slate-700">
                        {log.templateKey}
                      </code>
                    </AdminTableCell>
                    <AdminTableCell>
                      <span className="text-xs text-slate-500">
                        {String(readLogMetadata(log.metadata, 'source') ?? '—')}
                      </span>
                    </AdminTableCell>
                    <AdminTableCell>
                      <AdminStatusBadge
                        label={CHANNEL_LABELS[log.channel as MessageChannel] ?? log.channel}
                        tone={CHANNEL_TONE[log.channel as MessageChannel] ?? 'default'}
                      />
                    </AdminTableCell>
                    <AdminTableCell>
                      <span className="font-mono text-xs text-slate-600">{log.recipient}</span>
                    </AdminTableCell>
                    <AdminTableCell>
                      <AdminStatusBadge
                        label={log.status}
                        tone={LOG_STATUS_TONE[log.status] ?? 'default'}
                      />
                      {log.errorMessage && (
                        <p className="mt-0.5 text-xs text-rose-500 line-clamp-1">
                          {log.errorMessage}
                        </p>
                      )}
                    </AdminTableCell>
                    <AdminTableCell>
                      <span className="font-mono text-xs text-slate-400">
                        {log.providerMessageId ?? '—'}
                      </span>
                    </AdminTableCell>
                    <AdminTableCell>
                      <span className="text-xs text-slate-500">
                        {log.sentAt
                          ? new Date(log.sentAt).toLocaleString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })
                          : '—'}
                      </span>
                    </AdminTableCell>
                  </tr>
                ))}
              </tbody>
            </AdminTableShell>
          )}
        </>
      )}

      {tab === 'compose' && (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Channel</span>
              <select
                className="admin-select"
                value={composeChannelFilter}
                onChange={(e) => setComposeChannelFilter(e.target.value)}
              >
                <option value="">All channels</option>
                <option value="SMS">SMS</option>
                <option value="EMAIL">Email</option>
                <option value="WHATSAPP">WhatsApp</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Category</span>
              <select
                className="admin-select"
                value={composeCategoryFilter}
                onChange={(e) => setComposeCategoryFilter(e.target.value)}
              >
                <option value="">All categories</option>
                <option value="OTP">OTP</option>
                <option value="TRANSACTIONAL">Transactional</option>
                <option value="MARKETING">Marketing</option>
                <option value="PROMOTIONAL">Promotional</option>
                <option value="SYSTEM">System</option>
              </select>
            </div>
          </div>

          {composeTemplatesQuery.isLoading ? (
            <div className="flex justify-center py-20">
              <LogoLoader />
            </div>
          ) : composeTemplates.items.length === 0 ? (
            <AdminEmptyState
              illustration="/theme/illustrations/rocket.png"
              title="No templates to compose"
              description="No active templates found for the selected filters. Create or activate one first."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {composeTemplates.items.map((tpl) => (
                <TemplateComposeCard
                  key={tpl.id}
                  template={tpl}
                  onCompose={() => setComposeTarget(tpl)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {(creatingTemplate || editingTemplate) && (        <TemplateFormModal
          template={editingTemplate}
          onClose={() => {
            setCreatingTemplate(false);
            setEditingTemplate(null);
          }}
          onSaved={() => {
            setCreatingTemplate(false);
            setEditingTemplate(null);
            queryClient.invalidateQueries({
              queryKey: ['admin', 'messaging', 'templates'],
            });
          }}
        />
      )}

      {previewTarget && (
        <TemplatePreviewModal
          template={previewTarget}
          onClose={() => setPreviewTarget(null)}
        />
      )}

      {composeTarget && (
        <ComposeModal
          template={composeTarget}
          onClose={() => setComposeTarget(null)}
          onSent={() => {
            setComposeTarget(null);
            queryClient.invalidateQueries({ queryKey: ['admin', 'messaging', 'logs'] });
          }}
        />
      )}

      {recipientsTarget && (
        <RecipientPreparationModal
          template={recipientsTarget}
          onClose={() => setRecipientsTarget(null)}
        />
      )}

      {selectedLog && (
        <MessageLogDetailModal
          log={selectedLog}
          onClose={() => setSelectedLog(null)}
        />
      )}
    </AdminPage>
  );
}

// ─── Template form modal ─────────────────────────────────────────────────────

interface TemplateFormModalProps {
  template: MessageTemplate | null;
  onClose: () => void;
  onSaved: () => void;
}

function TemplateFormModal({ template, onClose, onSaved }: TemplateFormModalProps): JSX.Element {
  const { toast } = useToast();
  const isEdit = template !== null;

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<AdminMessageTemplateCreate>({
    resolver: zodResolver(
      isEdit ? adminMessageTemplateUpdateSchema : adminMessageTemplateCreateSchema,
    ),
    defaultValues: isEdit
      ? {
          key: template.key,
          channel: template.channel,
          category: template.category as MessageCategory,
          name: template.name,
          description: template.description ?? undefined,
          subject: template.subject ?? undefined,
          body: template.body,
          variables: (template.variables as MessageTemplateVariable[]) ?? [],
          isActive: template.isActive,
          dltTemplateId: template.dltTemplateId ?? undefined,
          msg91FlowId: template.msg91FlowId ?? undefined,
          sortOrder: template.sortOrder,
        }
      : {
          channel: 'SMS',
          category: 'TRANSACTIONAL',
          isActive: true,
          sortOrder: 0,
          variables: [],
        },
  });

  const channel = watch('channel');
  const bodyField = register('body');
  const varErrors = errors.variables as { name?: { message?: string } }[] | undefined;

  const { fields: varFields, append: appendVar, remove: removeVar } = useFieldArray({
    control,
    name: 'variables' as never,
  });
  const variables = varFields as Array<{
    id: string;
    name: string;
    label?: string;
    description?: string;
    required?: boolean;
    example?: string;
  }>;
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);

  const variableNames = variables.map((variable) => variable.name).filter(Boolean);
  const suggestedPlaceholders = useMemo(
    () =>
      TEMPLATE_PLACEHOLDER_LIBRARY.map((section) => ({
        ...section,
        items: section.items.filter((item) => !variableNames.includes(item.name)),
      })).filter((section) => section.items.length > 0),
    [variableNames],
  );
  const watchedSubject = watch('subject');
  const watchedBody = watch('body');
  const detectedPlaceholders =
    channel === 'EMAIL'
      ? analyzeEmailPlaceholders(watchedSubject, watchedBody)
      : EMPTY_PLACEHOLDER_ANALYSIS;

  function insertPlaceholder(variableName: string) {
    const token = toPlaceholderToken(variableName);
    const field = bodyRef.current;
    if (!field) return;
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? start;
    const next = `${field.value.slice(0, start)}${token}${field.value.slice(end)}`;
    field.value = next;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.focus();
    const caret = start + token.length;
    field.setSelectionRange(caret, caret);
  }

  function addVariableTemplate(item: PlaceholderLibraryItem) {
    if (variableNames.includes(item.name)) return;
    appendVar({
      name: item.name,
      label: item.label,
      description: item.description,
      example: item.example ?? '',
      required: true,
    } as never);
  }

  const createMutation = useMutation({
    mutationFn: (data: AdminMessageTemplateCreate) => api.adminCreateMessageTemplate(data),
    onSuccess: () => { toast({ tone: 'success', title: 'Template created.' }); onSaved(); },
    onError: (err) => toast({ tone: 'error', title: toErrorMessage(err, 'Could not create template.') }),
  });

  const updateMutation = useMutation({
    mutationFn: (data: AdminMessageTemplateUpdate) =>
      api.adminUpdateMessageTemplate(template!.id, data),
    onSuccess: () => { toast({ tone: 'success', title: 'Template saved.' }); onSaved(); },
    onError: (err) => toast({ tone: 'error', title: toErrorMessage(err, 'Could not save template.') }),
  });

  async function onSubmit(data: AdminMessageTemplateCreate) {
    // EMAIL bodies are rich HTML — the API sanitizes and converts author-facing
    // <name> placeholders to Handlebars. SMS/WhatsApp keep the client-side
    // friendly-placeholder conversion against declared variable names.
    const isEmail = data.channel === 'EMAIL';
    const payload: AdminMessageTemplateCreate = isEmail
      ? data
      : {
          ...data,
          subject: convertFriendlyPlaceholders(data.subject, variableNames),
          body: convertFriendlyPlaceholders(data.body, variableNames) ?? data.body,
        };
    if (isEdit) {
      const { key: _key, channel: _channel, ...updateData } = payload;
      await updateMutation.mutateAsync(updateData);
    } else {
      await createMutation.mutateAsync(payload);
    }
  }

  return (
    <AdminModalShell
      title={isEdit ? `Edit template — ${template.key}` : 'New message template'}
      onClose={onClose}
      wide
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <AdminFormSection title="Identity">
          <div className="grid gap-4 md:grid-cols-2">
            <AdminField label="Key" required error={errors.key?.message}>
              {isEdit ? (
                <>
                  {/* Read-only in edit mode — key cannot change after creation */}
                  <input type="hidden" {...register('key')} />
                  <p className="admin-input bg-slate-50 text-slate-500 font-mono cursor-default">
                    {template?.key}
                  </p>
                </>
              ) : (
                <input
                  {...register('key')}
                  placeholder="OTP_LOGIN"
                  className="admin-input font-mono uppercase"
                />
              )}
              <p className="mt-1 text-xs text-slate-400">
                UPPER_SNAKE_CASE. Cannot be changed after creation.
              </p>
            </AdminField>
            <AdminField label="Name" required error={errors.name?.message}>
              <input {...register('name')} placeholder="OTP – Login / Verification" className="admin-input" />
            </AdminField>
          </div>
          <AdminField label="Description" error={errors.description?.message}>
            <textarea
              {...register('description')}
              rows={2}
              placeholder="Internal description of when and how this template is used."
              className="admin-input resize-none"
            />
          </AdminField>
        </AdminFormSection>

        <AdminFormSection title="Channel & category">
          <div className="grid gap-4 md:grid-cols-3">
            <AdminField label="Channel" required error={errors.channel?.message}>
              {isEdit ? (
                <>
                  <input type="hidden" {...register('channel')} />
                  <p className="admin-input bg-slate-50 text-slate-500 cursor-default">
                    {template?.channel}
                  </p>
                </>
              ) : (
                <select {...register('channel')} className="admin-input">
                  <option value="SMS">SMS</option>
                  <option value="EMAIL">Email</option>
                  <option value="WHATSAPP">WhatsApp</option>
                </select>
              )}
            </AdminField>
            <AdminField label="Category" required error={errors.category?.message}>
              <select {...register('category')} className="admin-input">
                <option value="OTP">OTP</option>
                <option value="TRANSACTIONAL">Transactional</option>
                <option value="MARKETING">Marketing</option>
                <option value="PROMOTIONAL">Promotional</option>
                <option value="SYSTEM">System</option>
              </select>
            </AdminField>
            <AdminField label="Sort order" required error={errors.sortOrder?.message}>
              <input
                {...register('sortOrder', { valueAsNumber: true })}
                type="number"
                min="0"
                className="admin-input"
              />
            </AdminField>
          </div>
        </AdminFormSection>

        <AdminFormSection title="Content">
          {channel === 'EMAIL' && (
            <AdminField label="Subject" error={errors.subject?.message} hint="Use <placeholder> or {{handlebars}} — both work.">
              <input
                {...register('subject')}
                placeholder="Your OTP for Venue On My Plate: <otp>"
                className="admin-input font-mono text-sm"
              />
            </AdminField>
          )}
          {channel === 'EMAIL' ? (
            <AdminField
              label="Body"
              required
              error={errors.body?.message}
              hint="Rich email content. Images upload to S3; placeholders insert as <name> and convert to Handlebars on save."
            >
              <input type="hidden" {...register('body')} />
              <EmailRichTextEditor
                value={watch('body') ?? ''}
                onChange={(html) =>
                  setValue('body', html, { shouldValidate: true, shouldDirty: true })
                }
                placeholders={variableNames}
              />
              {(detectedPlaceholders.valid.length > 0 ||
                detectedPlaceholders.invalid.length > 0) && (
                <div className="mt-2 space-y-1">
                  {detectedPlaceholders.valid.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-slate-500">Detected:</span>
                      {detectedPlaceholders.valid.map((name) => (
                        <span
                          key={name}
                          className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700"
                        >
                          {`<${name}>`}
                        </span>
                      ))}
                    </div>
                  )}
                  {detectedPlaceholders.invalid.length > 0 && (
                    <p className="text-xs text-rose-600">
                      Invalid placeholder{detectedPlaceholders.invalid.length > 1 ? 's' : ''}:{' '}
                      {detectedPlaceholders.invalid.map((n) => `<${n}>`).join(', ')}. Use lowercase
                      letters, numbers and underscores, starting with a letter.
                    </p>
                  )}
                  <p className="text-xs text-slate-400">
                    Any text shaped like {'<word>'} is treated as a placeholder. To show literal
                    angle-bracket text, rephrase it.
                  </p>
                </div>
              )}
            </AdminField>
          ) : (
            <AdminField label="Body" required error={errors.body?.message} hint="Use placeholder chips for quick insert. Stored format remains Handlebars under the hood.">
              <textarea
                {...bodyField}
                ref={(node) => {
                  bodyField.ref(node);
                  bodyRef.current = node;
                }}
                rows={8}
                placeholder="Your OTP is {{otp}}. Valid for {{ttlMinutes}} minutes."
                className="admin-input resize-y font-mono text-sm"
              />
            </AdminField>
          )}
          {channel !== 'EMAIL' && variables.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {variables.map((variable) => (
                <button
                  key={variable.id}
                  type="button"
                  onClick={() => insertPlaceholder(variable.name)}
                  className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700"
                >
                  {toPlaceholderToken(variable.name)}
                </button>
              ))}
            </div>
          )}
        </AdminFormSection>

        <AdminFormSection title="Variables">
          <p className="mb-3 text-xs text-slate-500">
            Declare the Handlebars placeholders used in this template.
            The Compose form will show these as fill-in fields.
          </p>
          {suggestedPlaceholders.length > 0 && (
            <div className="mb-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Suggested placeholders
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Select from common placeholders to prefill the variable list, then use them in subject/body as needed.
                </p>
              </div>
              {suggestedPlaceholders.map((section) => (
                <div key={section.title} className="space-y-2">
                  <p className="text-xs font-semibold text-slate-600">{section.title}</p>
                  <div className="flex flex-wrap gap-2">
                    {section.items.map((item) => (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() => addVariableTemplate(item)}
                        className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-amber-300 hover:text-amber-700"
                        title={item.description}
                      >
                        {item.label}
                        <span className="ml-1 font-mono text-slate-400">{`<${item.name}>`}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          {variables.map((v, idx) => (
            <div key={v.id} className="mb-2 grid grid-cols-[1fr,1fr,1.4fr,1fr,auto] items-start gap-2">
              <AdminField label={idx === 0 ? 'Name ({{var}})' : ''} error={varErrors?.[idx]?.name?.message}>
                <input
                  {...register(`variables.${idx}.name` as const)}
                  placeholder="varName"
                  className="admin-input font-mono text-sm"
                />
              </AdminField>
              <AdminField label={idx === 0 ? 'Label' : ''}>
                <input
                  {...register(`variables.${idx}.label` as const)}
                  placeholder="User Name"
                  className="admin-input text-sm"
                />
              </AdminField>
              <AdminField label={idx === 0 ? 'Description' : ''}>
                <input
                  {...register(`variables.${idx}.description` as const)}
                  placeholder="What this variable represents"
                  className="admin-input text-sm"
                />
              </AdminField>
              <AdminField label={idx === 0 ? 'Example' : ''}>
                <input
                  {...register(`variables.${idx}.example` as const)}
                  placeholder="Sample value"
                  className="admin-input text-sm"
                />
              </AdminField>
              <div className={idx === 0 ? 'mt-5' : ''}>
                <button
                  type="button"
                  onClick={() => removeVar(idx)}
                  className="admin-icon-btn text-rose-500 hover:text-rose-700"
                  title="Remove variable"
                >
                  <AdminIcon name="close" className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => appendVar({ name: '', label: '', required: true, description: '', example: '' } as never)}
            className="mt-1 text-xs font-medium text-amber-600 hover:text-amber-700"
          >
            + Add variable
          </button>
        </AdminFormSection>

        <AdminFormSection title="Provider configuration">
          <div className="grid gap-4 md:grid-cols-2">
            <AdminField
              label="DLT Template ID"
              error={errors.dltTemplateId?.message}
              hint="Required for India SMS (TRAI DLT registration)"
            >
              <input
                {...register('dltTemplateId')}
                placeholder="1507167062958151427"
                className="admin-input font-mono text-sm"
              />
            </AdminField>
            <AdminField
              label="MSG91 Flow ID"
              error={errors.msg91FlowId?.message}
              hint="MSG91 Flow ID used by the SMS adapter for this template"
            >
              <input
                {...register('msg91FlowId')}
                placeholder="6745abc..."
                className="admin-input font-mono text-sm"
              />
            </AdminField>
          </div>
        </AdminFormSection>

        <AdminFormSection title="Status">
          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              {...register('isActive')}
              className="h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <span className="text-sm text-slate-700">Active — template can be dispatched</span>
          </label>
        </AdminFormSection>

        <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
          <button type="button" onClick={onClose} className="admin-btn admin-btn-ghost">
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || createMutation.isPending || updateMutation.isPending}
            className="admin-btn admin-btn-primary"
          >
            {isSubmitting || createMutation.isPending || updateMutation.isPending
              ? 'Saving…'
              : isEdit
              ? 'Save changes'
              : 'Create template'}
          </button>
        </div>
      </form>
    </AdminModalShell>
  );
}

// ─── Preview modal ────────────────────────────────────────────────────────────

interface TemplatePreviewModalProps {
  template: MessageTemplate;
  onClose: () => void;
}

function TemplatePreviewModal({ template, onClose }: TemplatePreviewModalProps): JSX.Element {
  const [previewWidth, setPreviewWidth] = useState<'desktop' | 'mobile'>('desktop');
  const [varValues, setVarValues] = useState<Record<string, string>>(() => {
    const defaults: Record<string, string> = {};
    if (Array.isArray(template.variables)) {
      for (const v of template.variables as Array<{ name: string; example?: string }>) {
        defaults[v.name] = v.example ?? '';
      }
    }
    return defaults;
  });

  const previewQuery = useQuery({
    queryKey: ['admin', 'messaging', 'preview', template.id, varValues],
    queryFn: () => api.adminPreviewMessageTemplate(template.id, { variables: varValues }),
    enabled: true,
  });

  const preview = previewQuery.data as AdminTemplatePreviewResult | undefined;

  return (
    <AdminModalShell title={`Preview — ${template.key}`} onClose={onClose} wide>
      <div className="space-y-6">
        {Array.isArray(template.variables) && template.variables.length > 0 && (
          <AdminFormSection title="Variables">
            <div className="grid gap-3 md:grid-cols-2">
              {(template.variables as Array<{ name: string; description?: string; example?: string }>).map((v) => (
                <AdminField
                  key={v.name}
                  label={v.name}
                  hint={v.description}
                >
                  <input
                    value={varValues[v.name] ?? ''}
                    onChange={(e) =>
                      setVarValues((prev) => ({ ...prev, [v.name]: e.target.value }))
                    }
                    placeholder={v.example ?? `Enter ${v.name}`}
                    className="admin-input font-mono text-sm"
                  />
                </AdminField>
              ))}
            </div>
          </AdminFormSection>
        )}

        <AdminFormSection title="Rendered output">
          {previewQuery.isLoading ? (
            <p className="text-sm text-slate-400">Rendering…</p>
          ) : previewQuery.isError ? (
            <p className="text-sm text-rose-500">{toErrorMessage(previewQuery.error, "Preview failed.")}</p>
          ) : preview ? (
            <div className="space-y-4">
              {preview.subject && (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Subject
                  </p>
                  <p className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
                    {preview.subject}
                  </p>
                </div>
              )}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Body
                  </p>
                  {template.channel === 'EMAIL' && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPreviewWidth('desktop')}
                        className={`rounded px-2 py-1 text-xs font-semibold ${
                          previewWidth === 'desktop'
                            ? 'bg-amber-100 text-amber-700'
                            : 'text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        🖥 Desktop
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewWidth('mobile')}
                        className={`rounded px-2 py-1 text-xs font-semibold ${
                          previewWidth === 'mobile'
                            ? 'bg-amber-100 text-amber-700'
                            : 'text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        📱 Mobile
                      </button>
                    </div>
                  )}
                </div>
                {template.channel === 'EMAIL' ? (
                  <div className="rounded border border-slate-200 bg-slate-100 p-4">
                    <div
                      className="mx-auto"
                      style={{ maxWidth: previewWidth === 'mobile' ? '375px' : '640px' }}
                    >
                      <iframe
                        title="Email preview"
                        srcDoc={buildEmailPreviewDocument(preview.body)}
                        sandbox=""
                        className="h-[520px] w-full rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                ) : (
                  <pre className="whitespace-pre-wrap rounded border border-slate-200 bg-slate-50 px-3 py-3 font-mono text-sm text-slate-800">
                    {preview.body}
                  </pre>
                )}
              </div>
              <p className="text-xs text-slate-400">
                Rendered at{' '}
                {new Date(preview.renderedAt).toLocaleString('en-IN', {
                  timeZone: 'Asia/Kolkata',
                })}
              </p>
            </div>
          ) : null}
        </AdminFormSection>

        <div className="flex justify-end border-t border-slate-200 pt-4">
          <button type="button" onClick={onClose} className="admin-btn admin-btn-ghost">
            Close
          </button>
        </div>
      </div>
    </AdminModalShell>
  );
}

// ─── Template compose card ────────────────────────────────────────────────────

interface TemplateComposeCardProps {
  template: MessageTemplate;
  onCompose: () => void;
}

function TemplateComposeCard({ template, onCompose }: TemplateComposeCardProps): JSX.Element {
  const varCount = Array.isArray(template.variables) ? template.variables.length : 0;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="truncate font-semibold text-slate-800">{template.name}</p>
          {template.description && (
            <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">{template.description}</p>
          )}
        </div>
        <AdminStatusBadge
          label={CHANNEL_LABELS[template.channel as MessageChannel]}
          tone={CHANNEL_TONE[template.channel as MessageChannel]}
        />
      </div>

      <div className="flex items-center gap-2 text-xs text-slate-400">
        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-600 text-xs">
          {template.key}
        </code>
        <span>·</span>
        <span>{CATEGORY_LABELS[template.category as MessageCategory]}</span>
        <span>·</span>
        <span>{varCount} variable{varCount !== 1 ? 's' : ''}</span>
      </div>

      <button
        type="button"
        onClick={onCompose}
        className="admin-btn admin-btn-primary w-full justify-center"
      >
        <AdminIcon name="messaging" className="h-4 w-4" />
        Compose &amp; Send
      </button>
    </div>
  );
}

// ─── Compose modal ────────────────────────────────────────────────────────────

interface ComposeModalProps {
  template: MessageTemplate;
  onClose: () => void;
  onSent: () => void;
}

function ComposeModal({ template, onClose, onSent }: ComposeModalProps): JSX.Element {
  const { toast } = useToast();
  const isEmail = template.channel === 'EMAIL';
  const recipientPlaceholder = isEmail
    ? 'email,userName,budget,eventDate\nadarsh@example.com,Adarsh Sharma,20 crore+,2026-09-20\ngaurav@example.com,Gaurav Radhey,10 crore+,2026-06-10'
    : '9876543210, Priya Sharma\n+918765432109, Rahul\n9123456789';
  const recipientHint = isEmail
    ? 'Paste email rows or upload a CSV. Header must include email. Remaining columns can match template variable keys.'
    : 'One mobile per line. Optionally add name after a comma: 9876543210, Priya Sharma. If name is omitted the template default is used.';
  const variableDefs = Array.isArray(template.variables)
    ? (template.variables as Array<{ name: string; label?: string; description?: string; example?: string; required?: boolean }>)
    : [];

  // Variable values — pre-filled with example values from the template
  const [varValues, setVarValues] = useState<Record<string, string>>(() => {
    const defaults: Record<string, string> = {};
    if (Array.isArray(template.variables)) {
      for (const v of variableDefs) {
        defaults[v.name] = v.example ?? '';
      }
    }
    return defaults;
  });

  const [recipientsRaw, setRecipientsRaw] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [sendConfirmed, setSendConfirmed] = useState(false);

  // Live preview — triggered only when preview pane is open
  const previewQuery = useQuery({
    queryKey: ['admin', 'messaging', 'preview', template.id, varValues],
    queryFn: () => api.adminPreviewMessageTemplate(template.id, { variables: varValues }),
    enabled: showPreview,
  });
  const preview = previewQuery.data as AdminTemplatePreviewResult | undefined;

  function parseSmsRecipients(raw: string): BroadcastRecipient[] {
    return raw
      .split('\n')
      .map((line): BroadcastRecipient | null => {
        const commaIdx = line.indexOf(',');
        const rawAddr = (commaIdx >= 0 ? line.slice(0, commaIdx) : line)
          .trim()
          .replace(/\s/g, '');
        if (!rawAddr) return null;
        // Normalize 10-digit Indian mobiles to E.164
        const addr = (!isEmail && /^\d{10}$/.test(rawAddr)) ? `+91${rawAddr}` : rawAddr;
        const name = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : '';
        return { to: addr, ...(name ? { vars: { name } } : {}) };
      })
      .filter((r): r is BroadcastRecipient => r !== null && r.to.length > 0);
  }

  const emailParse = isEmail
    ? parseEmailRecipients({
        raw: recipientsRaw,
        variableDefs,
        globalValues: varValues,
      })
    : null;

  async function handleLoadFromEnquiries() {
    setLoadingContacts(true);
    try {
      const contacts = await api.adminGetEnquiryContacts() as EnquiryContact[];
      const lines = isEmail
        ? contacts
            .filter((contact) => contact.email)
            .map((contact) =>
              `${contact.email},${csvCell(contact.name ?? '')}`,
            )
        : contacts.map((c) => (c.name ? `${c.mobile}, ${c.name}` : c.mobile));
      setRecipientsRaw((prev) => {
        const existing = prev.trim();
        const payload = isEmail
          ? ['email,userName', ...lines].join('\n')
          : lines.join('\n');
        return existing ? `${existing}\n${payload}` : payload;
      });
      toast({ tone: 'success', title: `Loaded ${contacts.length} contacts from enquiries.` });
    } catch (err) {
      toast({ tone: 'error', title: toErrorMessage(err, 'Failed to load contacts.') });
    } finally {
      setLoadingContacts(false);
    }
  }

  const recipients = isEmail ? emailParse?.recipients ?? [] : parseSmsRecipients(recipientsRaw);
  const recipientCount = recipients.length;
  const requiresConfirmation = template.category === 'TRANSACTIONAL' || template.category === 'SYSTEM';
  const hasRecipientErrors = Boolean(emailParse && emailParse.errors.length > 0);

  const sendMutation = useMutation({
    mutationFn: () =>
      api.adminSendMessage({
        templateId: template.id,
        recipients,
        variables: varValues,
        mode: 'manual_compose',
        source: 'admin_compose',
      }),
    onSuccess: (result) => {
      toast({
        tone: result.rejected > 0 ? 'info' : 'success',
        title: `Queued ${result.dispatched} message${result.dispatched !== 1 ? 's' : ''} via ${result.channel}.`,
      });
      onSent();
    },
    onError: (err) => toast({ tone: 'error', title: toErrorMessage(err, 'Send failed.') }),
  });
  const canSend =
    recipientCount > 0 &&
    !sendMutation.isPending &&
    (!requiresConfirmation || sendConfirmed) &&
    !hasRecipientErrors;

  return (
    <AdminModalShell title={`Compose — ${template.name}`} onClose={onClose} wide>
      <div className="space-y-6">
        {/* Template summary */}
        <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-700">{template.name}</p>
            <code className="mt-0.5 text-xs font-mono text-slate-400">{template.key}</code>
          </div>
          <AdminStatusBadge
            label={CHANNEL_LABELS[template.channel as MessageChannel]}
            tone={CHANNEL_TONE[template.channel as MessageChannel]}
          />
          <AdminStatusBadge
            label={CATEGORY_LABELS[template.category as MessageCategory]}
            tone="default"
          />
        </div>

        {/* Variables */}
        {Array.isArray(template.variables) && template.variables.length > 0 && (
          <AdminFormSection title="Template variables">
            <div className="grid gap-3 md:grid-cols-2">
              {variableDefs.map((v) => (
                <AdminField
                  key={v.name}
                  label={`${v.label ?? v.name}${v.required !== false ? ' *' : ''}`}
                  hint={v.description}
                >
                  <input
                    value={varValues[v.name] ?? ''}
                    onChange={(e) =>
                      setVarValues((prev) => ({ ...prev, [v.name]: e.target.value }))
                    }
                    placeholder={v.example ?? `Enter ${v.name}`}
                    className="admin-input font-mono text-sm"
                  />
                </AdminField>
              ))}
            </div>
          </AdminFormSection>
        )}

        {/* Preview toggle */}
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-slate-600">Preview rendered output</span>
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="text-sm text-amber-600 hover:text-amber-700 font-medium"
          >
            {showPreview ? 'Hide preview' : 'Show preview'}
          </button>
        </div>

        {showPreview && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            {previewQuery.isLoading ? (
              <p className="text-sm text-slate-400">Rendering…</p>
            ) : previewQuery.isError ? (
              <p className="text-sm text-rose-500">{toErrorMessage(previewQuery.error, 'Preview failed.')}</p>
            ) : preview ? (
              <div className="space-y-3">
                {preview.subject && (
                  <div>
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Subject</p>
                    <p className="text-sm text-slate-800">{preview.subject}</p>
                  </div>
                )}
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Body</p>
                  {isEmail ? (
                    <div
                      className="prose prose-sm max-w-none text-sm"
                      dangerouslySetInnerHTML={{ __html: preview.body }}
                    />
                  ) : (
                    <pre className="whitespace-pre-wrap font-mono text-sm text-slate-800">{preview.body}</pre>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* Recipients */}
        <AdminFormSection title="Recipients">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">
              {isEmail ? 'Email addresses' : 'Mobile numbers'}
            </span>
            {!isEmail && (
              <button
                type="button"
                onClick={() => void handleLoadFromEnquiries()}
                disabled={loadingContacts}
                className="text-xs font-medium text-amber-600 hover:text-amber-700 disabled:opacity-50"
              >
                {loadingContacts ? 'Loading…' : 'Load from enquiries'}
              </button>
            )}
            {isEmail && (
              <label className="text-xs font-medium text-amber-600 hover:text-amber-700">
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    const text = await file.text();
                    setRecipientsRaw(text);
                    event.currentTarget.value = '';
                  }}
                />
                <span className="cursor-pointer">Upload CSV</span>
              </label>
            )}
          </div>
          <AdminField label="" hint={recipientHint}>
            <textarea
              rows={5}
              value={recipientsRaw}
              onChange={(e) => setRecipientsRaw(e.target.value)}
              placeholder={recipientPlaceholder}
              className="admin-input resize-y font-mono text-sm"
            />
          </AdminField>
          {isEmail && (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                CSV rules
              </p>
              <p className="text-xs text-slate-500">
                Include an <code className="rounded bg-white px-1 py-0.5">email</code> column.
                Other columns should match template variable keys such as{' '}
                {variableDefs.map((variable) => (
                  <code key={variable.name} className="ml-1 rounded bg-white px-1 py-0.5">
                    {variable.name}
                  </code>
                ))}
                .
              </p>
            </div>
          )}
          {recipientCount > 0 && (
            <p className="mt-1 text-xs text-emerald-600 font-medium">
              {recipientCount} recipient{recipientCount !== 1 ? 's' : ''} ready to send
            </p>
          )}
          {isEmail && emailParse?.unknownHeaders.length ? (
            <p className="mt-1 text-xs text-amber-600">
              Unknown columns: {emailParse.unknownHeaders.join(', ')}
            </p>
          ) : null}
          {isEmail && emailParse?.errors.length ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              {emailParse.errors.map((error) => (
                <p key={error}>{error}</p>
              ))}
            </div>
          ) : null}
          {isEmail && emailParse?.sample ? (
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Sample resolved row
              </p>
              <p className="mt-2 text-xs text-slate-600">
                <strong>{emailParse.sample.to}</strong>
              </p>
              <pre className="mt-2 whitespace-pre-wrap rounded bg-slate-50 p-2 text-xs text-slate-700">
                {JSON.stringify(emailParse.sample.vars ?? {}, null, 2)}
              </pre>
            </div>
          ) : null}
          {recipientCount > 100 && (
            <p className="mt-1 text-xs text-amber-600">
              Sending to {recipientCount} recipients. Large batches may take a moment.
            </p>
          )}
        </AdminFormSection>

        {requiresConfirmation && (
          <label className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <input
              type="checkbox"
              checked={sendConfirmed}
              onChange={(event) => setSendConfirmed(event.target.checked)}
              className="mt-1 h-4 w-4 rounded border-amber-300 text-amber-600"
            />
            <span>
              This is a {template.category.toLowerCase()} email template. Confirm that you want to send it manually from the admin panel.
            </span>
          </label>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <button type="button" onClick={onClose} className="admin-btn admin-btn-ghost">
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSend}
            onClick={() => sendMutation.mutate()}
            className="admin-btn admin-btn-primary disabled:opacity-50"
          >
            {sendMutation.isPending
              ? `Sending to ${recipientCount}…`
              : `Send to ${recipientCount || '—'} recipient${recipientCount !== 1 ? 's' : ''}`}
          </button>
        </div>
      </div>
    </AdminModalShell>
  );
}

interface MessageLogDetailModalProps {
  log: AdminMessageLogListResponse['items'][number];
  onClose: () => void;
}

function MessageLogDetailModal({ log, onClose }: MessageLogDetailModalProps): JSX.Element {
  return (
    <AdminModalShell title={`Message log — ${log.templateKey}`} onClose={onClose} wide>
      <div className="space-y-4 text-sm text-slate-700">
        <div className="grid gap-4 md:grid-cols-2">
          <DetailItem label="Recipient" value={log.recipient} mono />
          <DetailItem label="Channel" value={log.channel} />
          <DetailItem label="Status" value={log.status} />
          <DetailItem label="Provider ID" value={log.providerMessageId ?? '—'} mono />
          <DetailItem label="Source" value={String(readLogMetadata(log.metadata, 'source') ?? '—')} />
          <DetailItem label="Subject" value={String(readLogMetadata(log.metadata, 'renderedSubject') ?? '—')} />
        </div>
        {log.errorMessage ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700">
            {log.errorMessage}
          </div>
        ) : null}
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Metadata</p>
          <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
            {JSON.stringify(log.metadata ?? {}, null, 2)}
          </pre>
        </div>
        <div className="flex justify-end border-t border-slate-200 pt-4">
          <button type="button" onClick={onClose} className="admin-btn admin-btn-ghost">
            Close
          </button>
        </div>
      </div>
    </AdminModalShell>
  );
}

function DetailItem({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}): JSX.Element {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className={mono ? 'mt-1 font-mono text-xs text-slate-700' : 'mt-1 text-sm text-slate-700'}>{value}</p>
    </div>
  );
}

function toPlaceholderToken(name: string): string {
  return `<${name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/_/g, '-').toLowerCase()}>`;
}

function convertFriendlyPlaceholders(
  value: string | undefined,
  variableNames: string[],
): string | undefined {
  if (!value) return value;
  return variableNames.reduce((acc, variableName) => {
    const token = toPlaceholderToken(variableName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return acc.replace(new RegExp(token, 'g'), `{{${variableName}}}`);
  }, value);
}

interface PlaceholderAnalysis {
  valid: string[];
  invalid: string[];
}

const EMPTY_PLACEHOLDER_ANALYSIS: PlaceholderAnalysis = { valid: [], invalid: [] };

const EMAIL_PLACEHOLDER_NAME_RE = /^[a-z][a-z0-9_]*$/;

/**
 * Display-only detection of placeholders inside an EMAIL subject + body. The
 * authoritative extraction/validation happens server-side; this drives the
 * "detected" chips and invalid-name warnings in the editor.
 */
function analyzeEmailPlaceholders(
  subject: string | undefined,
  bodyHtml: string | undefined,
): PlaceholderAnalysis {
  const valid = new Set<string>();
  const invalid = new Set<string>();

  const classify = (raw: string | undefined) => {
    if (!raw) return;
    if (EMAIL_PLACEHOLDER_NAME_RE.test(raw)) valid.add(raw);
    else invalid.add(raw);
  };

  const scan = (text: string, regex: RegExp) => {
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) classify(match[1]);
  };

  if (subject) {
    scan(subject, /<([^<>\s]+)>/g);
    scan(subject, /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g);
  }
  if (bodyHtml) {
    scan(bodyHtml, /&lt;([^&<>\s]+?)&gt;/g);
    scan(bodyHtml, /data-vomp-placeholder=["']([^"']+)["']/g);
    scan(bodyHtml, /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g);
  }

  return { valid: [...valid], invalid: [...invalid] };
}

/**
 * Wrap server-rendered (already sanitized) EMAIL body HTML in an email-like
 * document for the preview iframe. The body has been sanitized and rendered
 * with sample values by the API, so buttons, images and styles appear as the
 * recipient would see them.
 */
function buildEmailPreviewDocument(body: string): string {
  return `<!doctype html><html><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><style>body{margin:0;background:#f3eef1;padding:16px;font-family:Arial,Helvetica,sans-serif;color:#1f2937;}.vomp-email{max-width:600px;margin:0 auto;background:#fff;padding:24px;border-radius:16px;}img{max-width:100%;height:auto;}</style></head><body><div class="vomp-email">${body}</div></body></html>`;
}

function getHeaderIndex(headers: string[], headerName: string): number {
  return headers.findIndex((header) => header === headerName);
}

function readLogMetadata(
  metadata: Record<string, unknown> | undefined,
  key: string,
): unknown {
  if (!metadata || typeof metadata !== 'object') return undefined;
  return metadata[key];
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function parseEmailRecipients(params: {
  raw: string;
  variableDefs: Array<{ name: string; required?: boolean }>;
  globalValues: Record<string, string>;
}): {
  recipients: BroadcastRecipient[];
  unknownHeaders: string[];
  errors: string[];
  sample: BroadcastRecipient | null;
} {
  const raw = params.raw.trim();
  if (!raw) {
    return { recipients: [], unknownHeaders: [], errors: [], sample: null };
  }

  const lines = raw.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    return { recipients: [], unknownHeaders: [], errors: [], sample: null };
  }

  const firstLine = lines[0] ?? '';
  const hasCsvHeader = /^email\s*,/i.test(firstLine) || firstLine.split(',').length > 1;
  if (!hasCsvHeader) {
    const recipients = lines
      .map((line) => line.trim())
      .filter(Boolean)
      .map((email) => ({ to: email, vars: params.globalValues }));
    const errors = recipients
      .filter((recipient) => !isValidEmail(recipient.to))
      .map((recipient) => `Invalid email: ${recipient.to}`);
    for (const variable of params.variableDefs.filter((item) => item.required !== false)) {
      if (!params.globalValues[variable.name]) {
        errors.push(`Provide a default value for required variable ${variable.name}.`);
      }
    }
    return {
      recipients,
      unknownHeaders: [],
      errors,
      sample: recipients[0] ?? null,
    };
  }

  const rows = lines.map(parseCsvLine);
  const headers = rows[0]?.map((header) => header.trim()) ?? [];
  const emailIndex = headers.findIndex((header) => header.toLowerCase() === 'email');
  const variableNames = new Set(params.variableDefs.map((variable) => variable.name));
  const unknownHeaders = headers.filter(
    (header, index) => index !== emailIndex && header && !variableNames.has(header),
  );

  const errors: string[] = [];
  const recipients: BroadcastRecipient[] = [];

  if (emailIndex < 0) {
    errors.push('CSV header must include an email column.');
    return { recipients: [], unknownHeaders, errors, sample: null };
  }

  rows.slice(1).forEach((row, rowIndex) => {
    const rowNumber = rowIndex + 2;
    const email = (row[emailIndex] ?? '').trim();
    if (!email) {
      errors.push(`Row ${rowNumber}: missing email.`);
      return;
    }
    if (!isValidEmail(email)) {
      errors.push(`Row ${rowNumber}: invalid email ${email}.`);
      return;
    }

    const rowVars: Record<string, string | number> = {};
    for (const variable of params.variableDefs) {
      const headerIndex = getHeaderIndex(headers, variable.name);
      const rowValue = headerIndex >= 0 ? (row[headerIndex] ?? '').trim() : '';
      const value = rowValue || params.globalValues[variable.name] || '';
      if (!value && variable.required !== false) {
        errors.push(`Row ${rowNumber}: missing required value for ${variable.name}.`);
      }
      if (value) rowVars[variable.name] = value;
    }

    recipients.push({
      to: email,
      vars: rowVars,
      metadata: { rowNumber, source: 'csv' },
    });
  });

  return {
    recipients,
    unknownHeaders,
    errors,
    sample: recipients[0] ?? null,
  };
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (char === ',' && !inQuotes) {
      cells.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  cells.push(current);
  return cells;
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
