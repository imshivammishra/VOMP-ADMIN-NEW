// Developed by Builtify.

import { zodResolver } from '@hookform/resolvers/zod';
import { contactOfficeCreateSchema, type ContactOffice } from '@vomp/types';
import { useEffect } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { z } from 'zod';

import { AdminField, AdminIcon, AdminModalShell } from '@/components/admin';

export const contactOfficeFormSchema = contactOfficeCreateSchema.extend({
  mapUrl: z.union([z.literal(''), z.string().trim().url().max(500)]).default(''),
});

export type ContactOfficeFormValues = z.infer<typeof contactOfficeFormSchema>;

export const EMPTY_CONTACT_OFFICE_FORM: ContactOfficeFormValues = {
  title: '',
  officeTypeLabel: '',
  description: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
  country: '',
  phone: '',
  mapUrl: '',
  sortOrder: 0,
  isFeatured: false,
  isActive: true,
};

export function useContactOfficeForm(
  office: ContactOffice | null,
): UseFormReturn<ContactOfficeFormValues> {
  const form = useForm<ContactOfficeFormValues>({
    resolver: zodResolver(contactOfficeFormSchema),
    defaultValues: EMPTY_CONTACT_OFFICE_FORM,
  });

  useEffect(() => {
    form.reset(
      office
        ? {
            title: office.title,
            officeTypeLabel: office.officeTypeLabel ?? '',
            description: office.description ?? '',
            addressLine1: office.addressLine1,
            addressLine2: office.addressLine2 ?? '',
            city: office.city,
            state: office.state ?? '',
            postalCode: office.postalCode ?? '',
            country: office.country,
            phone: office.phone ?? '',
            mapUrl: office.mapUrl ?? '',
            sortOrder: office.sortOrder,
            isFeatured: office.isFeatured,
            isActive: office.isActive,
          }
        : EMPTY_CONTACT_OFFICE_FORM,
    );
  }, [form, office]);

  return form;
}

export function OfficeEditorModal({
  office,
  form,
  pending,
  onClose,
  onSubmit,
}: {
  office: ContactOffice | null;
  form: UseFormReturn<ContactOfficeFormValues>;
  pending: boolean;
  onClose: () => void;
  onSubmit: (values: ContactOfficeFormValues) => void;
}): JSX.Element {
  return (
    <AdminModalShell
      title={office ? 'Edit office' : 'Add office'}
      eyebrow="Office locations"
      subtitle="Keep public office cards compact, accurate, and safe for visitors."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="admin-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="admin-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
            disabled={pending}
            onClick={form.handleSubmit(onSubmit)}
          >
            <AdminIcon name="checkCircle" className="h-4 w-4" />
            {pending ? 'Saving office…' : office ? 'Save office' : 'Create office'}
          </button>
        </>
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        <AdminField label="Office name" required error={form.formState.errors.title?.message}>
          <input className="admin-input" placeholder="Udaipur support office" {...form.register('title')} />
        </AdminField>
        <AdminField
          label="Badge label"
          error={form.formState.errors.officeTypeLabel?.message}
        >
          <input className="admin-input" placeholder="Registered office" {...form.register('officeTypeLabel')} />
        </AdminField>
        <AdminField label="City" required error={form.formState.errors.city?.message}>
          <input className="admin-input" {...form.register('city')} />
        </AdminField>
        <AdminField label="State / region" error={form.formState.errors.state?.message}>
          <input className="admin-input" placeholder="Rajasthan" {...form.register('state')} />
        </AdminField>
        <AdminField label="Postal code" error={form.formState.errors.postalCode?.message}>
          <input className="admin-input" placeholder="313001" {...form.register('postalCode')} />
        </AdminField>
        <AdminField label="Country" required error={form.formState.errors.country?.message}>
          <input className="admin-input" {...form.register('country')} />
        </AdminField>
        <AdminField label="Office phone" error={form.formState.errors.phone?.message}>
          <input className="admin-input" placeholder="+91 94624 60555" {...form.register('phone')} />
        </AdminField>
        <AdminField label="Sort order" required error={form.formState.errors.sortOrder?.message}>
          <input
            type="number"
            min={0}
            max={50}
            className="admin-input"
            {...form.register('sortOrder', { valueAsNumber: true })}
          />
        </AdminField>
        <AdminField
          label="Address line 1"
          required
          error={form.formState.errors.addressLine1?.message}
          className="md:col-span-2"
        >
          <textarea className="admin-textarea min-h-[96px]" {...form.register('addressLine1')} />
        </AdminField>
        <AdminField
          label="Address line 2"
          error={form.formState.errors.addressLine2?.message}
          className="md:col-span-2"
        >
          <input className="admin-input" placeholder="Shyam Nagar, Sukher" {...form.register('addressLine2')} />
        </AdminField>
        <AdminField
          label="Short description"
          error={form.formState.errors.description?.message}
          className="md:col-span-2"
        >
          <textarea
            className="admin-textarea min-h-[96px]"
            placeholder="Best for local partner meetings and venue support walk-ins."
            {...form.register('description')}
          />
        </AdminField>
        <AdminField
          label="Map URL"
          error={form.formState.errors.mapUrl?.message}
          className="md:col-span-2"
        >
          <input
            className="admin-input"
            placeholder="https://maps.google.com/..."
            {...form.register('mapUrl')}
          />
        </AdminField>
        <label className="md:col-span-2 flex items-center gap-3 rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          <input type="checkbox" className="admin-checkbox" {...form.register('isActive')} />
          Keep this office active on the public Contact page
        </label>
        <label className="md:col-span-2 flex items-center gap-3 rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          <input type="checkbox" className="admin-checkbox" {...form.register('isFeatured')} />
          Feature this office in the primary Contact page highlight
        </label>
      </div>
    </AdminModalShell>
  );
}
