// Developed by Builtify.

import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  AdminVenueImportCandidate,
  AdminVenueImportPreviewResponse,
  AdminVenueImportSkipReason,
  AdminVenueImportSkippedRow,
} from '@vomp/types';
import { api } from '@vomp/sdk';

import {
  AdminEmptyState,
  AdminIcon,
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  AdminStatusBadge,
} from '@/components/admin';
import { toErrorMessage } from '@/lib/errors';
import { useToast } from '@/lib/toast';

type Tone = 'default' | 'success' | 'warning' | 'info' | 'error';

const SKIP_REASON_META: Record<AdminVenueImportSkipReason, { label: string; tone: Tone }> = {
  'scrape-failed': { label: 'Scrape failed', tone: 'error' },
  'listing-page-row': { label: 'Listing page row', tone: 'default' },
  'missing-required-fields': { label: 'Missing required fields', tone: 'warning' },
  'duplicate-of-prepared-row': { label: 'Duplicate of prepared row', tone: 'info' },
  'duplicate-of-skipped-row': { label: 'Duplicate of skipped row', tone: 'default' },
};

export function VenueBulkImportPage(): JSX.Element {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [publishAfterImport, setPublishAfterImport] = useState(false);
  const [preview, setPreview] = useState<AdminVenueImportPreviewResponse | null>(null);
  const [selectedRowNumbers, setSelectedRowNumbers] = useState<number[]>([]);
  const [previewCandidate, setPreviewCandidate] = useState<AdminVenueImportCandidate | null>(null);

  const previewMutation = useMutation({
    mutationFn: async () => {
      if (!csvFile) {
        throw new Error('Choose a CSV file first.');
      }
      return api.adminPreviewVenueImport({
        csvFileName: csvFile.name,
        csvContent: await csvFile.text(),
      });
    },
    onSuccess: (result) => {
      setPreview(result);
      setSelectedRowNumbers(result.candidates.map((candidate) => candidate.rowNumber));
      toast({
        tone: 'success',
        title: 'Import preview ready',
        description: `${result.preparedCount} venue rows are ready for review. Images will stay excluded.`,
      });
    },
    onError: (error) => {
      setPreview(null);
      setSelectedRowNumbers([]);
      toast({
        tone: 'error',
        title: 'Could not read this CSV path',
        description: toErrorMessage(error, 'Check that the API server can access this absolute file path.'),
      });
    },
  });

  const commitMutation = useMutation({
    mutationFn: async () => {
      if (!csvFile) {
        throw new Error('Choose a CSV file first.');
      }
      return api.adminCommitVenueImport({
        csvFileName: csvFile.name,
        csvContent: await csvFile.text(),
        selectedRowNumbers,
        publish: publishAfterImport,
      });
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'venues'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      toast({
        tone: 'success',
        title: 'Venue import completed',
        description: `${result.importedCount} venues imported. Created ${result.createdCount}, updated ${result.updatedCount}.`,
      });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Bulk import failed',
        description: toErrorMessage(error, 'Please review the preview and try again.'),
      });
    },
  });

  const selectedCount = selectedRowNumbers.length;
  const allSelected = preview !== null && selectedCount > 0 && selectedCount === preview.candidates.length;

  const sortedCandidates = useMemo(
    () => [...(preview?.candidates ?? [])].sort((left, right) => left.name.localeCompare(right.name)),
    [preview],
  );

  function toggleRow(rowNumber: number): void {
    setSelectedRowNumbers((current) =>
      current.includes(rowNumber) ? current.filter((value) => value !== rowNumber) : [...current, rowNumber],
    );
  }

  function downloadSampleCsv(): void {
    const headers = [
      'input_hotel_name',
      'input_city',
      'input_reference_url',
      'matched_name',
      'matched_url',
      'match_score',
      'match_type',
      'venue_name',
      'rating',
      'review_count',
      'address',
      'per_plate',
      'seating',
      'rooms',
      'parking',
      'per_day',
      'available_areas',
      'amenities',
      'facilities',
      'gallery_url',
      'image_count',
      'image_urls',
      'video_urls',
      'downloaded_image_paths',
      'status',
      'error',
    ];
    const sampleRow = [
      'Hotel Udaimedian',
      'Udaipur',
      'https://www.example.com/venue/hotel-udaimedian',
      'Hotel Udaimedian',
      'https://www.theweddingcompany.com/wedding-venues/udaipur/hotel-udaimedian-123',
      '0.98',
      'exact',
      'Hotel Udaimedian',
      '4.4',
      '118',
      'Malla Talai, Udaipur, Rajasthan 313001',
      '',
      '80 - 120',
      '54 rooms',
      'Valet parking available',
      '',
      '[{"name":"Banquet Hall","kind":"INDOOR","capacity":"80 seating | 120 floating","minCapacity":50}]',
      '["Air Conditioning","Generator Backup","Dressing Room"]',
      '["Outside DJ Allowed","In-house Catering Only"]',
      'https://cdn.example.com/gallery/hotel-udaimedian',
      '3',
      '["https://cdn.example.com/gallery/hotel-udaimedian-1.jpg","https://cdn.example.com/gallery/hotel-udaimedian-2.jpg"]',
      '[]',
      '[]',
      'success',
      '',
    ];
    const csv = [
      headers.map((h) => `"${h}"`).join(','),
      sampleRow.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','),
    ].join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'venue-import-sample.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Venue operations"
        title="Bulk import venues"
        description="Upload a CSV, remove unwanted rows, and import only the cleaned venue records. Scraped images are always ignored."
        backTo="/venues"
        backLabel="Back to venues"
      />

      <AdminPanel
        title="CSV source"
        eyebrow="Step 1"
        actions={
          <button
            type="button"
            className="admin-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
            onClick={() => previewMutation.mutate()}
            disabled={!csvFile || previewMutation.isPending}
          >
            <AdminIcon name="search" className="h-4 w-4" />
            {previewMutation.isPending ? 'Preparing preview…' : 'Preview CSV'}
          </button>
        }
      >
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
          <label className="flex flex-col gap-2">
            <span className="admin-section-title">CSV file</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="admin-input py-2"
              onChange={(event) => {
                const nextFile = event.target.files?.[0] ?? null;
                setCsvFile(nextFile);
                setPreview(null);
                setSelectedRowNumbers([]);
              }}
            />
            <span className="text-sm text-slate-500">
              Upload the CSV from your machine. The browser sends the file content to the API for preview and import.
            </span>
            {csvFile ? (
              <span className="text-sm font-medium text-slate-700">
                Selected: {csvFile.name} · {(csvFile.size / 1024).toFixed(1)} KB
              </span>
            ) : null}
            <button
              type="button"
              className="admin-btn-secondary self-start text-xs"
              onClick={downloadSampleCsv}
            >
              <AdminIcon name="download" className="h-3.5 w-3.5" />
              Download sample CSV
            </button>
          </label>

          <div className="rounded-[12px] border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">Safety rules locked in</p>
            <ul className="mt-3 space-y-2 text-[13px] leading-6">
              <li>Images are never imported from this scraped CSV.</li>
              <li>TWC / The Wedding Company branding is stripped during sanitization.</li>
              <li>Listing pages and category rows are skipped automatically.</li>
              <li>New venues import as draft unless you explicitly publish them.</li>
            </ul>
          </div>
        </div>
      </AdminPanel>

      {preview ? (
        <>
          <AdminPanel
            title="Review prepared venues"
            eyebrow="Step 2"
            actions={
              <>
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() =>
                    setSelectedRowNumbers(
                      allSelected ? [] : preview.candidates.map((candidate) => candidate.rowNumber),
                    )
                  }
                >
                  <AdminIcon name={allSelected ? 'close' : 'checkCircle'} className="h-4 w-4" />
                  {allSelected ? 'Clear selection' : 'Select all'}
                </button>
                <button
                  type="button"
                  className="admin-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
                  onClick={() => commitMutation.mutate()}
                  disabled={selectedCount === 0 || commitMutation.isPending}
                >
                  <AdminIcon name="plus" className="h-4 w-4" />
                  {commitMutation.isPending ? 'Importing…' : `Import ${selectedCount} venues`}
                </button>
              </>
            }
          >
            <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 pb-5">
              <AdminStatusBadge label={`${preview.preparedCount} prepared`} tone="success" />
              <AdminStatusBadge label={`${preview.skippedCount} skipped`} tone="warning" />
              <AdminStatusBadge label="Images excluded" tone="info" />
              <label className="ml-auto inline-flex items-center gap-3 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  className="admin-checkbox"
                  checked={publishAfterImport}
                  onChange={(event) => setPublishAfterImport(event.target.checked)}
                />
                Publish selected venues immediately
              </label>
            </div>

            <div className="mt-5 grid gap-4 xl:grid-cols-2">
              {sortedCandidates.map((candidate) => {
                const selected = selectedRowNumbers.includes(candidate.rowNumber);
                return (
                  <label
                    key={candidate.rowNumber}
                    className={[
                      'flex cursor-pointer gap-4 rounded-[12px] border p-4 transition',
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_1px_2px_rgba(0,113,227,0.12)]'
                        : 'border-slate-200 bg-white hover:border-slate-300',
                    ].join(' ')}
                  >
                    <input
                      type="checkbox"
                      className="admin-checkbox mt-1"
                      checked={selected}
                      onChange={() => toggleRow(candidate.rowNumber)}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-base font-semibold text-slate-950">{candidate.name}</p>
                        <AdminStatusBadge label={`row ${candidate.rowNumber}`} tone="default" />
                        {candidate.isPartner ? <AdminStatusBadge label="Partner" tone="info" /> : null}
                        <AdminStatusBadge label={candidate.status} tone={candidate.status === 'PUBLISHED' ? 'success' : 'default'} />
                      </div>
                      <p className="mt-1 text-sm text-slate-500">
                        {candidate.locality ? `${candidate.locality}, ` : ''}
                        {candidate.city}, {candidate.state}
                      </p>
                      <p className="mt-3 text-sm leading-6 text-slate-700">{candidate.summary}</p>
                      <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500">
                        <span>Slug: {candidate.slug}</span>
                        <span>Capacity: {candidate.capacityMin} - {candidate.capacityMax}</span>
                        <span>Type: {candidate.venueType ?? 'Wedding venue'}</span>
                        {candidate.spaces.length > 0 ? <span>{candidate.spaces.length} spaces</span> : null}
                        {candidate.amenities.length > 0 ? <span>{candidate.amenities.length} amenities</span> : null}
                        {candidate.facilities.length > 0 ? <span>{candidate.facilities.length} facilities</span> : null}
                      </div>
                      <div className="mt-3">
                        <button
                          type="button"
                          className="admin-btn-secondary text-xs"
                          onClick={(event) => {
                            event.preventDefault();
                            setPreviewCandidate(candidate);
                          }}
                        >
                          <AdminIcon name="search" className="h-3.5 w-3.5" />
                          Preview as venue
                        </button>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </AdminPanel>

          <AdminPanel title="Skipped rows" eyebrow="Step 3">
            {preview.skippedRows.length === 0 ? (
              <AdminEmptyState
                illustration="/brand/vomp-logo.png"
                title="No skipped rows"
                description="Every non-empty row in this CSV was treated as a candidate venue."
              />
            ) : (
              <div className="space-y-3">
                {preview.skippedRows.map((row) => (
                  <SkippedRowItem key={`${row.rowNumber}-${row.venueName}`} row={row} />
                ))}
              </div>
            )}
          </AdminPanel>
        </>
      ) : (
        <AdminPanel title="Review queue" eyebrow="Step 2">
          <AdminEmptyState
            illustration="/brand/vomp-logo.png"
            title="Preview a CSV to start"
            description="We will show only cleaned venue rows here so you can deselect anything that should not be imported."
          />
        </AdminPanel>
      )}

      {previewCandidate ? (
        <CandidatePreviewModal
          candidate={previewCandidate}
          onClose={() => setPreviewCandidate(null)}
        />
      ) : null}
    </AdminPage>
  );
}

function SkippedRowItem({ row }: { row: AdminVenueImportSkippedRow }): JSX.Element {
  const meta = SKIP_REASON_META[row.reason];
  return (
    <div className="rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <AdminStatusBadge label={`row ${row.rowNumber}`} tone="warning" />
        <AdminStatusBadge label={meta?.label ?? row.reason} tone={meta?.tone ?? 'default'} />
        <p className="font-medium text-slate-900">{row.venueName || '(no name)'}</p>
      </div>
      {row.detail ? <p className="mt-2 text-sm text-slate-600">{row.detail}</p> : null}
      {row.duplicateOfRowNumber ? (
        <p className="mt-1 text-xs text-slate-500">Duplicate of row {row.duplicateOfRowNumber}.</p>
      ) : null}
    </div>
  );
}

function CandidatePreviewModal({
  candidate,
  onClose,
}: {
  candidate: AdminVenueImportCandidate;
  onClose: () => void;
}): JSX.Element {
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 px-4 py-10"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl rounded-[12px] bg-white shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">Row {candidate.rowNumber} preview</p>
            <h2 className="text-xl font-semibold text-slate-950">{candidate.name}</h2>
            <p className="text-sm text-slate-500">
              {candidate.locality ? `${candidate.locality}, ` : ''}
              {candidate.city}, {candidate.state}
            </p>
          </div>
          <button type="button" className="admin-btn-secondary" onClick={onClose}>
            <AdminIcon name="close" className="h-4 w-4" />
            Close
          </button>
        </div>

        <div className="max-h-[70vh] space-y-6 overflow-y-auto px-6 py-5 text-sm">
          <PreviewKVs
            rows={[
              ['Slug', candidate.slug],
              ['Status', candidate.status],
              ['Partner', candidate.isPartner ? 'Yes' : 'No'],
              ['Venue type', candidate.venueType ?? '—'],
              ['Capacity', `${candidate.capacityMin} – ${candidate.capacityMax}`],
              ['Rating', candidate.rating != null ? candidate.rating.toFixed(1) : '—'],
              ['Review label', candidate.reviewLabel ?? '—'],
              ['Rooms', candidate.rooms ?? '—'],
              ['Parking', candidate.parking ?? '—'],
              ['Address', candidate.addressLine],
            ]}
          />

          <PreviewSection title="Summary">
            <p className="leading-6 text-slate-700">{candidate.summary}</p>
          </PreviewSection>

          {candidate.description ? (
            <PreviewSection title="Description">
              <p className="whitespace-pre-wrap leading-6 text-slate-700">{candidate.description}</p>
            </PreviewSection>
          ) : null}

          <PreviewChips title="Badges" items={candidate.badges} />
          <PreviewChips title="Tags" items={candidate.tags} />
          <PreviewChips title="Venue areas" items={candidate.venueAreas} />
          <PreviewChips title="Facilities" items={candidate.facilities} />
          <PreviewChips title="Amenities" items={candidate.amenities} />

          {candidate.spaces.length > 0 ? (
            <PreviewSection title={`Spaces (${candidate.spaces.length})`}>
              <div className="overflow-x-auto rounded-[10px] border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Kind</th>
                      <th className="px-3 py-2">Seating</th>
                      <th className="px-3 py-2">Floating</th>
                      <th className="px-3 py-2">Min</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {candidate.spaces.map((space, index) => (
                      <tr key={`${space.name}-${index}`}>
                        <td className="px-3 py-2 font-medium text-slate-900">{space.name}</td>
                        <td className="px-3 py-2 text-slate-600">{space.kind}</td>
                        <td className="px-3 py-2 text-slate-600">{space.capacitySeating ?? '—'}</td>
                        <td className="px-3 py-2 text-slate-600">{space.capacityFloating ?? '—'}</td>
                        <td className="px-3 py-2 text-slate-600">{space.minCapacity ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </PreviewSection>
          ) : null}

          {candidate.policies ? (
            <PreviewSection title="Policies">
              <p className="whitespace-pre-wrap leading-6 text-slate-700">{candidate.policies}</p>
            </PreviewSection>
          ) : null}

          <p className="text-xs text-slate-500">
            Images are not imported from this CSV. Add cover and gallery media after importing.
          </p>
        </div>
      </div>
    </div>
  );
}

function PreviewSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): JSX.Element {
  return (
    <section>
      <h3 className="admin-section-title mb-2">{title}</h3>
      {children}
    </section>
  );
}

function PreviewChips({ title, items }: { title: string; items: string[] }): JSX.Element | null {
  if (items.length === 0) return null;
  return (
    <PreviewSection title={`${title} (${items.length})`}>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <span
            key={item}
            className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700"
          >
            {item}
          </span>
        ))}
      </div>
    </PreviewSection>
  );
}

function PreviewKVs({ rows }: { rows: Array<[string, string]> }): JSX.Element {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex flex-col">
          <dt className="text-xs uppercase tracking-wide text-slate-500">{k}</dt>
          <dd className="mt-0.5 text-sm text-slate-900">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
