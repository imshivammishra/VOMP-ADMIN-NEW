// Developed by Builtify.

import type {
  CampaignSendResult,
  MessageTemplate,
  RecipientPreviewResult,
  RecipientValidateResult,
} from '@vomp/types';
import { SYSTEM_PLACEHOLDERS } from '@vomp/types';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { api } from '@vomp/sdk';

import {
  AdminField,
  AdminFormSection,
  AdminIcon,
  AdminModalShell,
  SearchableLocationField,
  AdminStatusBadge,
} from '@/components/admin';
import {
  buildSampleCsv,
  createRecipientRow,
  downloadCsv,
  parseRecipientCsv,
  type ParsedRecipient,
} from '@/lib/recipient-csv';
import { toErrorMessage } from '@/lib/errors';
import { useToast } from '@/lib/toast';

/** Placeholders filled by the system at send time — never required from input. */
const SYSTEM_PLACEHOLDER_NAMES = new Set<string>(SYSTEM_PLACEHOLDERS);

interface RecipientPreparationModalProps {
  template: MessageTemplate;
  onClose: () => void;
}

/**
 * Phase 4 recipient-preparation surface for EMAIL templates. Lets an admin
 * prepare and validate a recipient list (manual grid + CSV import), export a
 * subscriber-based recipient CSV, and preview the rendered email per recipient.
 * No email is sent and no recipient list is stored in this phase.
 */
export function RecipientPreparationModal({
  template,
  onClose,
}: RecipientPreparationModalProps): JSX.Element {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const templatePlaceholders = useMemo(() => {
    const names = Array.isArray(template.variables)
      ? (template.variables as Array<{ name: string }>).map((v) => v.name)
      : [];
    return [...new Set(names)].filter((name) => Boolean(name));
  }, [template.variables]);

  const placeholders = useMemo(
    () => templatePlaceholders.filter((name) => !SYSTEM_PLACEHOLDER_NAMES.has(name)),
    [templatePlaceholders],
  );

  const [rows, setRows] = useState<ParsedRecipient[]>([createRecipientRow()]);
  const [importNote, setImportNote] = useState<string | null>(null);
  const [validation, setValidation] = useState<RecipientValidateResult | null>(null);
  const [preview, setPreview] = useState<RecipientPreviewResult | null>(null);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sendResult, setSendResult] = useState<CampaignSendResult | null>(null);

  const requiresUnsubscribe =
    template.category === 'MARKETING' || template.category === 'PROMOTIONAL';

  // Subscriber export filters.
  const [exportCity, setExportCity] = useState('');
  const [exportSource, setExportSource] = useState('');
  const [exportFrom, setExportFrom] = useState('');
  const [exportTo, setExportTo] = useState('');

  const filterOptionsQuery = useQuery({
    queryKey: ['admin', 'subscribers', 'filter-options'],
    queryFn: () => api.adminSubscriberFilterOptions(),
  });

  const exportIncludesUnsubscribeUrl = templatePlaceholders.some((name) =>
    SYSTEM_PLACEHOLDER_NAMES.has(name),
  );
  const cityOptions = (filterOptionsQuery.data?.cities ?? []).map((name: string) => ({
    id: name,
    name,
  }));
  const sourceOptions = filterOptionsQuery.data?.sources ?? [];

  const validateMutation = useMutation({
    mutationFn: async () => {
      const result = await api.adminValidateRecipients({
        templateId: template.id,
        recipients: rows.map((row) => ({ email: row.email, values: row.values })),
      });
      return result;
    },
    onSuccess: (result) => setValidation(result),
    onError: (err) =>
      toast({ tone: 'error', title: toErrorMessage(err, 'Could not validate recipients.') }),
  });

  const previewMutation = useMutation({
    mutationFn: async (index: number) => {
      const row = rows[index];
      if (!row) {
        throw new Error('Recipient row not found.');
      }
      const result = await api.adminPreviewRecipient({
        templateId: template.id,
        recipient: { email: row.email, values: row.values },
      });
      return { result, index };
    },
    onSuccess: ({ result, index }) => {
      setPreview(result);
      setPreviewIndex(index);
    },
    onError: (err) =>
      toast({ tone: 'error', title: toErrorMessage(err, 'Could not render preview.') }),
  });

  const exportMutation = useMutation({
    mutationFn: async () => {
      const { blob, fileName } = await api.adminExportSubscriberRecipients({
        filters: {
          ...(exportCity.trim() ? { city: exportCity.trim() } : {}),
          ...(exportSource.trim() ? { source: exportSource.trim() } : {}),
          ...(exportFrom ? { from: exportFrom } : {}),
          ...(exportTo ? { to: exportTo } : {}),
        },
        placeholders,
      });
      triggerBlobDownload(blob, fileName);
    },
    onSuccess: () => {
      toast({
        tone: 'success',
        title: 'Subscriber recipient CSV downloaded',
        description: exportIncludesUnsubscribeUrl
          ? 'System-managed unsubscribe links were kept out of the CSV. Validated sends still inject them automatically.'
          : undefined,
      });
    },
    onError: (err) =>
      toast({ tone: 'error', title: toErrorMessage(err, 'Could not export subscribers.') }),
  });

  const sendMutation = useMutation({
    mutationFn: async () => {
      return api.adminSendValidatedCampaign({
        templateId: template.id,
        recipients: rows.map((row) => ({ email: row.email, values: row.values })),
        dryRun: false,
      });
    },
    onSuccess: (result) => {
      setSendResult(result);
      setConfirmOpen(false);
      const { sent, failed, skipped } = result.summary;
      toast({
        tone: failed > 0 ? 'info' : 'success',
        title: `Sent ${sent}, failed ${failed}, skipped ${skipped}.`,
      });
    },
    onError: (err) =>
      toast({ tone: 'error', title: toErrorMessage(err, 'Could not send the campaign.') }),
  });

  function resetDerivedState(): void {
    setValidation(null);
    setPreview(null);
    setPreviewIndex(null);
    setSendResult(null);
  }

  function updateEmail(rowId: string, value: string): void {
    resetDerivedState();
    setRows((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, email: value } : row)),
    );
  }

  function updateValue(rowId: string, name: string, value: string): void {
    resetDerivedState();
    setRows((prev) =>
      prev.map((row) =>
        row.id === rowId ? { ...row, values: { ...row.values, [name]: value } } : row,
      ),
    );
  }

  function addRow(): void {
    resetDerivedState();
    setRows((prev) => [...prev, createRecipientRow()]);
  }

  function removeRow(rowId: string): void {
    resetDerivedState();
    setRows((prev) =>
      prev.length === 1 ? [createRecipientRow()] : prev.filter((row) => row.id !== rowId),
    );
  }

  async function handleFile(file: File): Promise<void> {
    try {
      const text = await file.text();
      const parsed = parseRecipientCsv(text, placeholders);
      setRows(parsed.rows.length > 0 ? parsed.rows : [createRecipientRow()]);
      resetDerivedState();
      const notes: string[] = [`Imported ${parsed.rows.length} row(s).`];
      if (parsed.missingColumns.length > 0) {
        notes.push(`Missing columns: ${parsed.missingColumns.join(', ')}.`);
      }
      if (parsed.extraColumns.length > 0) {
        notes.push(`Ignored extra columns: ${parsed.extraColumns.join(', ')}.`);
      }
      setImportNote(notes.join(' '));
    } catch (err) {
      setImportNote(null);
      toast({ tone: 'error', title: toErrorMessage(err, 'Could not read the CSV file.') });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handleDownloadSample(): void {
    downloadCsv(buildSampleCsv(placeholders), `recipients-sample-${template.key}.csv`);
  }

  const rowResultByIndex = useMemo(() => {
    const map = new Map<number, RecipientValidateResult['rows'][number]>();
    for (const row of validation?.rows ?? []) map.set(row.index, row);
    return map;
  }, [validation]);

  return (
    <>
    <AdminModalShell title={`Recipients — ${template.name}`} onClose={onClose} wide>
      <div className="space-y-6">
        <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Prepare and validate your recipient list, then send. Each address is re-checked
          on the server: invalid, duplicate, unsubscribed, suppressed, and bounced contacts
          are skipped automatically.
          {requiresUnsubscribe
            ? ' This is a marketing template, so unsubscribe links are added automatically during send and never need manual entry.'
            : ''}
        </p>

        <AdminFormSection
          title="Detected placeholders"
          description="Columns are generated from this template's placeholders. System-managed fields stay out of manual entry, and unsubscribe links are generated automatically when needed."
        >
          {templatePlaceholders.length === 0 ? (
            <p className="text-sm text-slate-500">
              This template has no recipient placeholders. Only an email address is required
              per recipient.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {templatePlaceholders.map((name) => (
                <span
                  key={name}
                  className={`rounded-full px-3 py-1 font-mono text-xs ${
                    SYSTEM_PLACEHOLDER_NAMES.has(name)
                      ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {name}
                  {SYSTEM_PLACEHOLDER_NAMES.has(name) ? ' · generated' : ''}
                </span>
              ))}
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="admin-btn-secondary" onClick={handleDownloadSample}>
              <AdminIcon name="download" className="mr-1.5 h-4 w-4" />
              Download sample CSV
            </button>
            <button
              type="button"
              className="admin-btn-secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              <AdminIcon name="note" className="mr-1.5 h-4 w-4" />
              Upload recipients CSV
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleFile(file);
              }}
            />
          </div>
          {importNote && <p className="mt-2 text-sm text-slate-600">{importNote}</p>}
        </AdminFormSection>

        <AdminFormSection
          title="Recipients"
          description="Add or correct recipients manually. CSV upload is the main way to add many recipients; the grid is for review and small edits."
        >
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-2 py-2">Email</th>
                  {placeholders.map((name) => (
                    <th key={name} className="px-2 py-2 font-mono normal-case">
                      {name}
                    </th>
                  ))}
                  <th className="px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  const result = rowResultByIndex.get(index);
                  return (
                    <tr key={row.id} className="border-b border-slate-100 align-top">
                      <td className="px-2 py-1.5">
                        <input
                          value={row.email}
                          onChange={(event) => updateEmail(row.id, event.target.value)}
                          placeholder="guest@example.com"
                          className="admin-input w-56 text-sm"
                        />
                      </td>
                      {placeholders.map((name) => (
                        <td key={name} className="px-2 py-1.5">
                          <input
                            value={row.values[name] ?? ''}
                            onChange={(event) => updateValue(row.id, name, event.target.value)}
                            className="admin-input w-48 font-mono text-sm"
                          />
                        </td>
                      ))}
                      <td className="px-2 py-1.5">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title="Preview this recipient"
                            className="admin-icon-btn"
                            onClick={() => previewMutation.mutate(index)}
                          >
                            <AdminIcon name="sparkles" className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            title="Remove row"
                            className="admin-icon-btn text-rose-500 hover:text-rose-700"
                            onClick={() => removeRow(row.id)}
                          >
                            <AdminIcon name="close" className="h-4 w-4" />
                          </button>
                        </div>
                        {result && !result.valid && (
                          <ul className="mt-1 space-y-0.5 text-xs text-rose-600">
                            {result.errors.map((error) => (
                              <li key={error}>{error}</li>
                            ))}
                          </ul>
                        )}
                        {result && result.warnings.length > 0 && (
                          <ul className="mt-1 space-y-0.5 text-xs text-amber-600">
                            {result.warnings.map((warning) => (
                              <li key={warning}>{warning}</li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className="admin-btn-secondary" onClick={addRow}>
              <AdminIcon name="plus" className="mr-1.5 h-4 w-4" />
              Add recipient
            </button>
            <button
              type="button"
              className="admin-btn-primary"
              disabled={validateMutation.isPending}
              onClick={() => validateMutation.mutate()}
            >
              {validateMutation.isPending ? 'Validating…' : 'Validate recipients'}
            </button>
          </div>

          {validation && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <AdminStatusBadge
                label={`${validation.summary.validRows} valid`}
                tone={validation.summary.invalidRows === 0 ? 'success' : 'default'}
              />
              {validation.summary.invalidRows > 0 && (
                <AdminStatusBadge
                  label={`${validation.summary.invalidRows} invalid`}
                  tone="error"
                />
              )}
              {validation.summary.duplicateEmails > 0 && (
                <AdminStatusBadge
                  label={`${validation.summary.duplicateEmails} duplicate email(s)`}
                  tone="warning"
                />
              )}
              {validation.summary.missingColumns.length > 0 && (
                <span className="text-amber-700">
                  Missing values for: {validation.summary.missingColumns.join(', ')}
                </span>
              )}
            </div>
          )}

          {validation && validation.summary.validRows > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="admin-btn-primary"
                disabled={sendMutation.isPending}
                onClick={() => setConfirmOpen(true)}
              >
                <AdminIcon name="mail" className="mr-1.5 h-4 w-4" />
                {sendMutation.isPending
                  ? 'Sending…'
                  : `Send to ${validation.summary.validRows} recipient(s)`}
              </button>
              <span className="text-xs text-slate-500">
                Some valid rows may still be skipped if they unsubscribed, bounced, or were
                suppressed.
              </span>
            </div>
          )}
        </AdminFormSection>

        {sendResult && (
          <AdminFormSection
            title="Send results"
            description="Outcome of the last send. Addresses are masked; nothing about the recipient list is stored."
          >
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <AdminStatusBadge label={`${sendResult.summary.sent} sent`} tone="success" />
              {sendResult.summary.failed > 0 && (
                <AdminStatusBadge label={`${sendResult.summary.failed} failed`} tone="error" />
              )}
              {sendResult.summary.skipped > 0 && (
                <AdminStatusBadge
                  label={`${sendResult.summary.skipped} skipped`}
                  tone="warning"
                />
              )}
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              {sendResult.summary.skippedInvalid > 0 && (
                <li>Invalid: {sendResult.summary.skippedInvalid}</li>
              )}
              {sendResult.summary.skippedDuplicate > 0 && (
                <li>Duplicate: {sendResult.summary.skippedDuplicate}</li>
              )}
              {sendResult.summary.skippedUnsubscribed > 0 && (
                <li>Unsubscribed: {sendResult.summary.skippedUnsubscribed}</li>
              )}
              {sendResult.summary.skippedSuppressed > 0 && (
                <li>Suppressed: {sendResult.summary.skippedSuppressed}</li>
              )}
              {sendResult.summary.skippedBounced > 0 && (
                <li>Bounced: {sendResult.summary.skippedBounced}</li>
              )}
            </ul>
            <div className="mt-3 max-h-64 overflow-y-auto rounded-lg border border-slate-200">
              <table className="min-w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-2">Recipient</th>
                    <th className="px-3 py-2">Outcome</th>
                    <th className="px-3 py-2">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {sendResult.results.map((r) => (
                    <tr key={r.index} className="border-b border-slate-100">
                      <td className="px-3 py-1.5 font-mono text-xs">{r.email}</td>
                      <td className="px-3 py-1.5">
                        <AdminStatusBadge
                          label={r.outcome}
                          tone={
                            r.outcome === 'sent'
                              ? 'success'
                              : r.outcome === 'failed'
                                ? 'error'
                                : 'warning'
                          }
                        />
                      </td>
                      <td className="px-3 py-1.5 text-xs text-slate-500">{r.reason ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminFormSection>
        )}

        <AdminFormSection
          title="Export subscribers as recipients"
          description={
            requiresUnsubscribe
              ? 'Marketing emails automatically receive unsubscribe links during send. The CSV only includes editable recipient fields.'
              : 'Export subscribed contacts with the current placeholder columns, fill blank fields like venue_list_url, then upload the edited CSV back here.'
          }
        >
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <AdminField label="City (optional)">
              <SearchableLocationField
                value={exportCity}
                onValueChange={setExportCity}
                options={cityOptions}
                onSelect={(option) => setExportCity(option.name)}
                placeholder={filterOptionsQuery.isLoading ? 'Loading cities…' : 'Search subscriber city'}
                emptyMessage={exportCity.trim() ? 'No matching subscriber cities' : 'No subscriber cities yet'}
              />
            </AdminField>
            <AdminField label="Source (optional)">
              <select
                className="admin-select text-sm"
                value={exportSource}
                onChange={(event) => setExportSource(event.target.value)}
              >
                <option value="">All sources</option>
                {sourceOptions.map((option: string) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </AdminField>
            <AdminField label="Subscribed from (optional)">
              <input
                type="date"
                value={exportFrom}
                onChange={(event) => setExportFrom(event.target.value)}
                className="admin-input text-sm"
              />
            </AdminField>
            <AdminField label="Subscribed to (optional)">
              <input
                type="date"
                value={exportTo}
                onChange={(event) => setExportTo(event.target.value)}
                className="admin-input text-sm"
              />
            </AdminField>
          </div>
          <button
            type="button"
            className="admin-btn-secondary mt-3"
            disabled={exportMutation.isPending}
            onClick={() => exportMutation.mutate()}
          >
            <AdminIcon name="download" className="mr-1.5 h-4 w-4" />
            {exportMutation.isPending ? 'Exporting…' : 'Export subscriber recipients'}
          </button>
          <p className="mt-2 text-xs text-slate-500">
            {exportIncludesUnsubscribeUrl
              ? 'This template uses unsubscribe_url, but that field is system-managed. The export leaves it out, and validated sends still auto-generate the link for every email.'
              : 'The CSV only includes editable recipient fields. System-managed fields like unsubscribe_url are added automatically during send and do not need to be filled manually.'}
          </p>
        </AdminFormSection>

        {preview && previewIndex !== null && (
          <AdminFormSection
            title={`Preview — row ${previewIndex + 1}`}
            description="Rendered exactly as this recipient would receive it. No email is sent."
          >
            {preview.missingPlaceholders.length > 0 && (
              <p className="mb-2 text-sm text-amber-700">
                Missing values: {preview.missingPlaceholders.join(', ')}
              </p>
            )}
            {preview.warnings.map((warning) => (
              <p key={warning} className="mb-2 text-sm text-amber-700">
                {warning}
              </p>
            ))}
            <div className="rounded-lg border border-slate-200">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-sm">
                <span className="font-medium text-slate-500">Subject:</span>{' '}
                {preview.renderedSubject ?? <span className="text-slate-400">—</span>}
              </div>
              <div
                className="prose prose-sm max-w-none px-4 py-3"
                // Body is sanitized server-side before it is returned.
                dangerouslySetInnerHTML={{ __html: preview.renderedBodyHtml }}
              />
            </div>
          </AdminFormSection>
        )}
      </div>
    </AdminModalShell>

    {confirmOpen && validation && (
      <AdminModalShell title="Confirm send" onClose={() => setConfirmOpen(false)}>
        <div className="space-y-4 text-sm text-slate-700">
          <p>
            Send <span className="font-semibold">{template.name}</span> to{' '}
            <span className="font-semibold">{validation.summary.validRows}</span> valid
            recipient(s)?
          </p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
            <dt className="text-slate-500">Template</dt>
            <dd className="font-medium">{template.name}</dd>
            <dt className="text-slate-500">Category</dt>
            <dd className="font-medium">{template.category}</dd>
            <dt className="text-slate-500">Recipients</dt>
            <dd className="font-medium">{validation.summary.validRows}</dd>
          </dl>
          {requiresUnsubscribe && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              This is a marketing template. An unsubscribe link is added to every email and
              previously unsubscribed contacts are skipped automatically.
            </p>
          )}
          <p className="text-xs text-slate-500">
            Invalid, duplicate, unsubscribed, suppressed, and bounced addresses are skipped on
            the server and reported back. This action cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="admin-btn-secondary"
              disabled={sendMutation.isPending}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="admin-btn-primary"
              disabled={sendMutation.isPending}
              onClick={() => sendMutation.mutate()}
            >
              {sendMutation.isPending
                ? 'Sending…'
                : `Send to ${validation.summary.validRows} recipient(s)`}
            </button>
          </div>
        </div>
      </AdminModalShell>
    )}
    </>
  );
}

/** Trigger a download for a Blob returned by an SDK binary endpoint. */
function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
