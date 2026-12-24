'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import type { Company, CompanyPayload } from '@/lib/api/settings';
import { useCompany, useRemoveLogo, useUpdateCompany, useUploadLogo } from '@/lib/hooks/useSettings';
import { monthNames } from '@/lib/utils/dates';
import { t } from '@/lib/i18n';
import { Field, NativeSelect, apiError } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const CURRENCIES = ['EGP', 'SAR', 'AED', 'KWD', 'QAR', 'BHD', 'OMR', 'JOD', 'USD', 'EUR', 'GBP'];
const MAX_LOGO_KB = 512;

export default function CompanyPage() {
  const { data: company, isLoading } = useCompany();

  if (isLoading) return <p className="text-muted-foreground">{t('Loading…')}</p>;
  if (!company) return <p className="text-destructive">{t('Could not load the company settings.')}</p>;

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold">{t('Company Settings')}</h1>
      <LogoPanel company={company} />
      <DetailsForm company={company} />
    </div>
  );
}

function LogoPanel({ company }: { company: Company }) {
  const upload = useUploadLogo();
  const remove = useRemoveLogo();

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same file can be chosen again
    if (!file) return;
    if (file.size > MAX_LOGO_KB * 1024) { toast.error(t('The logo must be {size} KB or smaller', { size: MAX_LOGO_KB })); return; }
    upload.mutate(file, {
      onSuccess: () => toast.success(t('Logo saved')),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="border rounded-xl p-6 bg-muted/20 flex flex-wrap items-center gap-6">
      <div className="h-24 w-24 rounded-lg border bg-white flex items-center justify-center overflow-hidden shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- a data URI, nothing for next/image to optimise */}
        {company.logo ? <img src={company.logo} alt={t('Company logo')} className="max-h-full max-w-full object-contain" />
          : <span className="text-xs text-neutral-500">{t('No logo')}</span>}
      </div>
      <div className="space-y-2">
        <h2 className="font-semibold">{t('Logo')}</h2>
        <input type="file" accept="image/png,image/jpeg,image/webp" aria-label={t('Upload logo')} className="block text-sm"
          onChange={handleFile} disabled={upload.isPending} />
        <p className="text-xs text-muted-foreground">{t('Printed on vouchers, receipts and payslips. PNG, JPG or WebP, up to {size} KB.', { size: MAX_LOGO_KB })}</p>
        {company.logo && (
          <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={remove.isPending}
            onClick={() => remove.mutate(undefined, { onSuccess: () => toast.success(t('Logo removed')), onError: (err) => toast.error(apiError(err)) })}>
            {t('Remove logo')}
          </Button>
        )}
      </div>
    </div>
  );
}

function DetailsForm({ company }: { company: Company }) {
  const update = useUpdateCompany();
  const [form, setForm] = useState<CompanyPayload>({
    name: company.name,
    address: company.address ?? '',
    tax_number: company.tax_number ?? '',
    currency: company.currency,
    tax_rate: company.tax_rate,
    fiscal_year_start_month: company.fiscal_year_start_month,
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    update.mutate(form, {
      onSuccess: () => toast.success(t('Company settings saved')),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="border rounded-xl p-6 bg-muted/20 grid grid-cols-1 sm:grid-cols-2 gap-4">
      <Field label={t('Company name')} required>
        <Input value={form.name} maxLength={255} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
      </Field>
      <Field label={t('Tax number')}>
        <Input value={form.tax_number ?? ''} maxLength={50} onChange={(e) => setForm({ ...form, tax_number: e.target.value })} />
      </Field>
      <Field label={t('Address')} className="sm:col-span-2" hint={t('Printed under the company name')}>
        <textarea rows={2} maxLength={1000} value={form.address ?? ''} onChange={(e) => setForm({ ...form, address: e.target.value })}
          className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50" />
      </Field>
      <Field label={t('Currency')} required hint={t('Changes the name of the currency only. Saved amounts are not converted.')}>
        <NativeSelect value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
          {Array.from(new Set([company.currency, ...CURRENCIES])).map((c) => <option key={c} value={c}>{c}</option>)}
        </NativeSelect>
      </Field>
      <Field label={t('VAT rate %')} required hint={t('Added on top of prices. 0 means no VAT. A product can have its own rate.')}>
        <Input type="number" min="0" max="100" step="0.01" value={Number.isNaN(form.tax_rate) ? '' : form.tax_rate}
          onChange={(e) => setForm({ ...form, tax_rate: e.target.valueAsNumber })} required />
      </Field>
      <Field label={t('Financial year starts in')} required hint={t('The ledger and statements start from this month')}>
        <NativeSelect value={form.fiscal_year_start_month} onChange={(e) => setForm({ ...form, fiscal_year_start_month: Number(e.target.value) })}>
          {monthNames().map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </NativeSelect>
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={update.isPending}>{update.isPending ? t('Saving…') : t('Save')}</Button>
      </div>
    </form>
  );
}
