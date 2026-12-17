// Developed by Builtify.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Enquiry, EnquiryStatus, EnquiryVenueSuggestion } from '@vomp/types';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '@vomp/sdk';

import {
  AdminIcon,
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  AdminSidePanel,
  AdminStatusBadge,
} from '@/components/admin';
import {
  enquiryStatusTone,
  buildWhatsAppHref,
  formatDate,
  formatDateTime,
  formatEnquirySource,
  formatStatusLabel,
  normalizeWhatsAppNumber,
} from '@/lib/formatting';
import { toErrorMessage } from '@/lib/errors';
import { useToast } from '@/lib/toast';
import {
  getEnquiryCity,
  getEnquiryEmail,
  getEnquiryEventDate,
  getEnquiryGuestCount,
  getEnquiryMobile,
  getEnquiryVenueName,
} from '@/lib/enquiry-display';
import { LogoLoader } from '@/components/logo-loader';

const enquiryStatusOptions: EnquiryStatus[] = [
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'CLOSED',
  'SPAM',
];

export function EnquiryDetailPage(): JSX.Element {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [adminNotes, setAdminNotes] = useState('');
  const [downloadingAttachmentId, setDownloadingAttachmentId] = useState<string | null>(null);
  const [attachmentDownloadError, setAttachmentDownloadError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const hydratedNotesForId = useRef<string | null>(null);

  const enquiryQuery = useQuery({
    queryKey: ['admin', 'enquiry', id],
    queryFn: () => api.adminGetEnquiry(id as string),
    enabled: !!id,
  });

  const adminSettingsQuery = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => api.adminSettings(),
  });

  const suggestionsQuery = useQuery({
    queryKey: ['admin', 'enquiry', id, 'suggestions'],
    queryFn: () => api.adminListEnquirySuggestions(id as string),
    enabled: !!id,
  });

  useEffect(() => {
    if (!id || hydratedNotesForId.current === id) {
      return;
    }
    if (enquiryQuery.data?.adminNotes !== undefined) {
      setAdminNotes(enquiryQuery.data.adminNotes);
      hydratedNotesForId.current = id;
    }
  }, [id, enquiryQuery.data?.adminNotes]);

  const transition = useMutation({
    mutationFn: (to: Exclude<EnquiryStatus, 'NEW'>) =>
      api.adminTransitionEnquiry(id as string, {
        to,
        adminNotes: adminNotes || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'enquiry', id] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'enquiries'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
    },
  });

  const generateSuggestions = useMutation({
    mutationFn: () => api.adminGenerateEnquirySuggestions(id as string),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'enquiry', id, 'suggestions'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.adminDeleteEnquiry(id as string),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'enquiries'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      toast({ tone: 'success', title: 'Enquiry deleted' });
      navigate('/enquiries');
    },
    onError: (error) => {
      toast({ tone: 'error', title: 'Delete failed', description: toErrorMessage(error, 'Please retry.') });
    },
  });

  const downloadAttachment = async (attachmentId: string): Promise<void> => {
    if (!id) return;
    setDownloadingAttachmentId(attachmentId);
    setAttachmentDownloadError(null);
    try {
      const file = await api.adminDownloadEnquiryAttachment(id, attachmentId);
      const href = window.URL.createObjectURL(file.blob);
      const link = document.createElement('a');
      link.href = href;
      link.download = file.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(href);
    } catch {
      setAttachmentDownloadError('Could not download the quotation file. Please try again.');
    } finally {
      setDownloadingAttachmentId(null);
    }
  };

  if (enquiryQuery.isLoading) {
    return <LogoLoader label="Loading enquiry…" className="py-16" />;
  }

  if (enquiryQuery.isError || !enquiryQuery.data) {
    return (
      <AdminPage>
        <div className="admin-alert-danger">
          <p className="font-semibold">
            {toErrorMessage(enquiryQuery.error, 'Enquiry not found.')}
          </p>
          <Link to="/enquiries" className="admin-btn-secondary mt-4">
            <AdminIcon name="arrowLeft" className="h-4 w-4" />
            Back to enquiries
          </Link>
        </div>
      </AdminPage>
    );
  }

  const enquiry = enquiryQuery.data as Enquiry;
  const adminSettingValues = Object.fromEntries(
    (adminSettingsQuery.data?.items ?? []).map((item) => [item.key, item.value]),
  );
  const settingsWhatsApp =
    typeof adminSettingValues['enquiry.teamWhatsApp'] === 'string'
      ? adminSettingValues['enquiry.teamWhatsApp']
      : '';
  const whatsAppTarget = normalizeWhatsAppNumber(
    settingsWhatsApp || import.meta.env.VITE_ENQUIRY_TEAM_WHATSAPP || '',
  );
  const whatsAppHref = whatsAppTarget
    ? buildWhatsAppHref(whatsAppTarget, buildWhatsAppMessage(enquiry))
    : null;
  const currentVenueId = enquiry.venueId ?? readContextString(enquiry.context, 'currentVenueId');
  const currentVenueSlug = readContextString(enquiry.context, 'currentVenueSlug');
  const currentVenueCity = readContextString(enquiry.context, 'currentVenueCity');
  const currentVenueLocality = readContextString(enquiry.context, 'currentVenueLocality');
  const displayEmail = getEnquiryEmail(enquiry);
  const displayCity = getEnquiryCity(enquiry);
  const displayMobile = getEnquiryMobile(enquiry);
  const displayVenueName = getEnquiryVenueName(enquiry);
  const displayGuestCount = getEnquiryGuestCount(enquiry);
  const displayEventDate = getEnquiryEventDate(enquiry);

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Lead operations"
        title={enquiry.name}
        description={`${formatEnquirySource(enquiry.source)} · ${formatDateTime(enquiry.createdAt)}`}
        backTo="/enquiries"
        backLabel="All enquiries"
        meta={
          <AdminStatusBadge
            label={formatStatusLabel(enquiry.status)}
            tone={enquiryStatusTone(enquiry.status)}
          />
        }
        actions={
          <button type="button" className="admin-btn-secondary text-[var(--danger,#dc2626)]" onClick={() => setConfirmDelete(true)}>
            Delete enquiry
          </button>
        }
      />

      {confirmDelete ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-[16px] border border-slate-200 bg-white p-5 shadow-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Delete enquiry</p>
            <h2 className="mt-2 text-lg font-semibold text-slate-950">Delete this enquiry permanently?</h2>
            <p className="mt-2 text-sm text-slate-600">This lead record will be removed permanently. This cannot be undone.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="admin-btn-secondary" onClick={() => setConfirmDelete(false)} disabled={deleteMutation.isPending}>Cancel</button>
              <button type="button" className="admin-btn-primary bg-red-600 hover:bg-red-700 border-red-600" onClick={() => deleteMutation.mutate()} disabled={deleteMutation.isPending}>
                {deleteMutation.isPending ? 'Deleting…' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-6">
          <AdminPanel eyebrow="Lead" title="Contact details">
            <div className="admin-detail-grid">
              <DetailItem label="Name" value={enquiry.name} />
              <DetailItem label="Mobile" value={displayMobile ?? '—'} />
              <DetailItem label="Email" value={displayEmail ?? '—'} />
              <DetailItem label="City" value={displayCity ?? '—'} />
            </div>
          </AdminPanel>

          <AdminPanel eyebrow="Request" title="Captured enquiry context">
            <div className="admin-detail-grid">
              <DetailItem label="Source" value={formatEnquirySource(enquiry.source)} />
              <DetailItem label="Campaign lead" value={enquiry.isCampaignLead ? 'Yes' : 'No'} />
              <DetailItem label="Campaign platform" value={enquiry.campaignSource ?? '—'} />
              <DetailItem label="Campaign medium" value={enquiry.campaignMedium ?? '—'} />
              <DetailItem label="Campaign name" value={enquiry.campaignName ?? '—'} />
              <DetailItem label="Campaign city" value={enquiry.campaignCity ?? '—'} />
              <DetailItem label="Venue" value={displayVenueName ?? '—'} />
              <DetailItem label="Venue ID" value={currentVenueId ?? '—'} mono />
              <DetailItem label="Venue slug" value={currentVenueSlug ?? '—'} mono />
              <DetailItem label="Viewed venue city" value={currentVenueCity ?? '—'} />
              <DetailItem label="Viewed venue locality" value={currentVenueLocality ?? '—'} />
              <DetailItem label="Event type" value={enquiry.eventType ?? '—'} />
              <DetailItem label="Event date" value={formatDate(displayEventDate ?? undefined)} />
              <DetailItem label="End date" value={formatDate(enquiry.eventDateEnd)} />
              <DetailItem label="Time preference" value={enquiry.preferredTimeWindow ? formatStatusLabel(enquiry.preferredTimeWindow) : '—'} />
              <DetailItem
                label="Guest count"
                value={displayGuestCount ? displayGuestCount.toLocaleString('en-IN') : '—'}
              />
              <DetailItem label="Locality preference" value={enquiry.localityPreference ?? '—'} />
              <DetailItem label="Venue type preference" value={enquiry.venueTypePreference ?? '—'} />
              <DetailItem label="Page path" value={enquiry.pagePath ?? '—'} mono />
            </div>

            {enquiry.message ? (
              <div className="mt-5 rounded-[12px] border border-slate-200 bg-slate-50/90 p-4">
                <p className="admin-section-title">Lead message</p>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                  {enquiry.message}
                </p>
              </div>
            ) : null}

            {enquiry.attachments.length > 0 ? (
              <div className="mt-5 rounded-[12px] border border-amber-200 bg-amber-50/80 p-4">
                <p className="admin-section-title text-amber-900">Uploaded quotation</p>
                {attachmentDownloadError ? (
                  <p className="mt-2 text-sm font-semibold text-rose-700">
                    {attachmentDownloadError}
                  </p>
                ) : null}
                <div className="mt-3 grid gap-2">
                  {enquiry.attachments.map((attachment) => (
                    <button
                      key={attachment.id}
                      type="button"
                      className="inline-flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 transition hover:border-amber-300 hover:text-amber-800"
                      disabled={downloadingAttachmentId === attachment.id}
                      onClick={() => {
                        void downloadAttachment(attachment.id);
                      }}
                    >
                      <span>{attachment.fileName ?? 'Quotation file'}</span>
                      <span className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">
                        {downloadingAttachmentId === attachment.id ? 'Downloading' : 'Download'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {Object.keys(enquiry.context).length > 0 ? (
              <div className="mt-5 rounded-[12px] border border-slate-200 bg-slate-950 p-4">
                <p className="admin-section-title text-slate-400">Captured form context</p>
                <pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-words text-xs leading-6 text-slate-200">
                  {JSON.stringify(enquiry.context, null, 2)}
                </pre>
              </div>
            ) : null}
          </AdminPanel>

          <AdminPanel
            eyebrow="Matching"
            title="Suggested venues"
            actions={
              <button
                type="button"
                className="admin-btn-secondary"
                disabled={generateSuggestions.isPending}
                onClick={() => generateSuggestions.mutate()}
              >
                <AdminIcon name="activity" className="h-4 w-4" />
                {generateSuggestions.isPending ? 'Generating…' : 'Generate suggestions'}
              </button>
            }
          >
            {suggestionsQuery.isLoading ? (
              <LogoLoader label="Loading suggestions…" size={64} />
            ) : suggestionsQuery.data?.items.length ? (
              <div className="grid gap-3">
                {suggestionsQuery.data.items.map((suggestion) => (
                  <SuggestionCard key={suggestion.id} suggestion={suggestion} />
                ))}
              </div>
            ) : (
              <div className="rounded-[12px] border border-dashed border-slate-300 bg-slate-50 p-5">
                <p className="text-sm font-semibold text-slate-950">No venue suggestions yet.</p>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Generate a shortlist from published venues using city, guest count, event type, partner priority, and media readiness.
                </p>
              </div>
            )}

            {generateSuggestions.isError ? (
              <p className="mt-3 text-sm font-medium text-rose-600">
                {toErrorMessage(generateSuggestions.error, 'Could not generate venue suggestions.')}
              </p>
            ) : null}
          </AdminPanel>
        </div>

        <AdminSidePanel
          title="Admin actions"
          description="Update lead status, keep internal notes current, and share details with the team."
        >
          <div className="rounded-[12px] border border-slate-200 bg-slate-50/90 p-4">
            <p className="admin-section-title">Status</p>
            <div className="mt-4 grid gap-2">
              {enquiryStatusOptions.map((status) => {
                const isCurrent = enquiry.status === status;
                const canTrigger = status !== 'NEW' && !isCurrent;

                return (
                  <button
                    key={status}
                    type="button"
                    disabled={!canTrigger || transition.isPending}
                    onClick={() => {
                      if (status !== 'NEW') transition.mutate(status);
                    }}
                    className={[
                      'rounded-[10px] border px-4 py-3 text-left transition',
                      isCurrent
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-[0_1px_2px_rgba(0,113,227,0.28)]'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50',
                      !canTrigger || transition.isPending ? 'cursor-not-allowed opacity-60' : '',
                    ].join(' ')}
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold">{formatStatusLabel(status)}</span>
                      {isCurrent ? (
                        <span className="rounded-full bg-white/10 px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.16em]">
                          Current
                        </span>
                      ) : null}
                    </span>
                    <span className={`mt-1 block text-xs ${isCurrent ? 'text-slate-300' : 'text-slate-500'}`}>
                      {status === 'NEW'
                        ? 'Created state'
                        : isCurrent
                          ? 'Already selected'
                          : `Move this enquiry to ${formatStatusLabel(status).toLowerCase()}.`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex flex-col gap-2">
            <span className="admin-section-title">Internal notes</span>
            <textarea
              rows={5}
              className="admin-textarea"
              value={adminNotes}
              onChange={(event) => setAdminNotes(event.target.value)}
              placeholder="Visible only to admins."
            />
          </label>

          {whatsAppHref ? (
            <a
              href={whatsAppHref}
              target="_blank"
              rel="noreferrer"
              className="admin-btn-secondary w-full justify-center"
            >
              <AdminIcon name="phone" className="h-4 w-4" />
              Send to team on WhatsApp
            </a>
          ) : null}

          {transition.isError ? (
            <p className="text-sm font-medium text-rose-600">
              {toErrorMessage(transition.error, 'Could not update enquiry status.')}
            </p>
          ) : null}
        </AdminSidePanel>
      </div>
    </AdminPage>
  );
}

function buildWhatsAppMessage(enquiry: Enquiry): string {
  const email = getEnquiryEmail(enquiry);
  const city = getEnquiryCity(enquiry);
  const venueName = getEnquiryVenueName(enquiry);
  const guestCount = getEnquiryGuestCount(enquiry);
  const eventDate = getEnquiryEventDate(enquiry);
  const lines = [
    'Enquiry details',
    `Name: ${enquiry.name}`,
    `Mobile: ${getEnquiryMobile(enquiry) ?? enquiry.mobile}`,
    `Status: ${formatStatusLabel(enquiry.status)}`,
    `Source: ${formatEnquirySource(enquiry.source)}`,
  ];

  if (email) lines.push(`Email: ${email}`);
  if (city) lines.push(`City: ${city}`);
  if (venueName) lines.push(`Venue: ${venueName}`);
  if (enquiry.eventType) lines.push(`Event type: ${enquiry.eventType}`);
  if (eventDate) lines.push(`Event date: ${formatDate(eventDate)}`);
  if (enquiry.eventDateEnd) lines.push(`End date: ${formatDate(enquiry.eventDateEnd)}`);
  if (enquiry.preferredTimeWindow) {
    lines.push(`Time preference: ${formatStatusLabel(enquiry.preferredTimeWindow)}`);
  }
  if (guestCount) lines.push(`Guest count: ${guestCount.toLocaleString('en-IN')}`);
  if (enquiry.message) lines.push(`Message: ${enquiry.message}`);

  return lines.join('\n');
}

function SuggestionCard({ suggestion }: { suggestion: EnquiryVenueSuggestion }): JSX.Element {
  return (
    <article className="rounded-[12px] border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-950">{suggestion.venueName}</p>
          <p className="mt-1 text-sm text-slate-500">
            {suggestion.locality ? `${suggestion.locality}, ` : ''}
            {suggestion.city} · {suggestion.capacityMin.toLocaleString('en-IN')}-
            {suggestion.capacityMax.toLocaleString('en-IN')} guests
          </p>
        </div>
        <AdminStatusBadge label={`${suggestion.score} score`} tone="success" />
      </div>
      {suggestion.reasons.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {suggestion.reasons.map((reason) => (
            <span key={reason} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              {reason}
            </span>
          ))}
        </div>
      ) : null}
      <Link
        to={`/venues/${suggestion.venueId}`}
        className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-sky-700 transition hover:text-sky-900"
      >
        Open venue
        <AdminIcon name="arrowRight" className="h-4 w-4" />
      </Link>
    </article>
  );
}

function DetailItem({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}): JSX.Element {
  return (
    <div className="admin-detail-item">
      <p className="admin-section-title">{label}</p>
      <p className={`mt-2 text-sm text-slate-800 ${mono ? 'font-mono break-all' : ''}`}>{value}</p>
    </div>
  );
}

function readContextString(context: Enquiry['context'], key: string): string | null {
  const value = context[key];
  if (value === null || value === undefined) return null;
  return String(value);
}
