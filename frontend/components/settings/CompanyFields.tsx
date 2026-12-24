'use client';

import { useState } from 'react';
import type { CompanyPayload } from '@/lib/api/settings';
import { monthNames } from '@/lib/utils/dates';
import { t } from '@/lib/i18n';
import { Field, NativeSelect } from '@/components/forms';
import { Input } from '@/components/ui/input';

const CURRENCIES = ['EGP', 'SAR', 'AED', 'KWD', 'QAR', 'BHD', 'OMR', 'JOD', 'USD', 'EUR', 'GBP'];

/** The details of a company, when adding one and in its settings. */
export function CompanyFields({ form, onChange }: { form: CompanyPayload; onChange: (form: CompanyPayload) => void }) {
  const [saved] = useState(form.currency); // stays a choice even when it is not one of the usual ones
  const set = (change: Partial<CompanyPayload>) => onChange({ ...form, ...change });

  return (
    <>
      <Field label={t('Company name')} required>
        <Input value={form.name} maxLength={255} onChange={(e) => set({ name: e.target.value })} required />
      </Field>
      <Field label={t('Tax number')}>
        <Input value={form.tax_number ?? ''} maxLength={50} onChange={(e) => set({ tax_number: e.target.value })} />
      </Field>
      <Field label={t('Address')} className="sm:col-span-2" hint={t('Printed under the company name')}>
        <textarea rows={2} maxLength={1000} value={form.address ?? ''} onChange={(e) => set({ address: e.target.value })}
          className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50" />
      </Field>
      <Field label={t('Currency')} required hint={t('Changes the name of the currency only. Saved amounts are not converted.')}>
        <NativeSelect value={form.currency} onChange={(e) => set({ currency: e.target.value })}>
          {Array.from(new Set([saved, ...CURRENCIES])).map((c) => <option key={c} value={c}>{c}</option>)}
        </NativeSelect>
      </Field>
      <Field label={t('VAT rate %')} required hint={t('Added on top of prices. 0 means no VAT. A product can have its own rate.')}>
        <Input type="number" min="0" max="100" step="0.01" value={Number.isNaN(form.tax_rate) ? '' : form.tax_rate}
          onChange={(e) => set({ tax_rate: e.target.valueAsNumber })} required />
      </Field>
      <Field label={t('Financial year starts in')} required hint={t('The ledger and statements start from this month')}>
        <NativeSelect value={form.fiscal_year_start_month} onChange={(e) => set({ fiscal_year_start_month: Number(e.target.value) })}>
          {monthNames().map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </NativeSelect>
      </Field>
    </>
  );
}
