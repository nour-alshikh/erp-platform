'use client';

import { useState } from 'react';
import type { CompanyPayload } from '@/lib/api/settings';
import { monthNames } from '@/lib/utils/dates';
import { msg, t } from '@/lib/i18n';
import { Field, SelectField } from '@/components/forms';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

export const CURRENCIES: Record<string, string> = {
  EGP: msg('Egyptian Pound'), SAR: msg('Saudi Riyal'), AED: msg('UAE Dirham'), KWD: msg('Kuwaiti Dinar'), QAR: msg('Qatari Riyal'),
  BHD: msg('Bahraini Dinar'), OMR: msg('Omani Rial'), JOD: msg('Jordanian Dinar'), USD: msg('US Dollar'), EUR: msg('Euro'), GBP: msg('Pound Sterling'),
  CNY: msg('Chinese Yuan'), TRY: msg('Turkish Lira'),
};

/** The details of a company, when adding one and in its settings. */
export function CompanyFields({ form, onChange }: { form: CompanyPayload; onChange: (form: CompanyPayload) => void }) {
  const [saved] = useState(form.currency); // stays a choice even when it is not one of the usual ones
  const set = (change: Partial<CompanyPayload>) => onChange({ ...form, ...change });

  return (
    <>
      <Field name="name" label={t('Company name')} required>
        <Input value={form.name} maxLength={255} onChange={(e) => set({ name: e.target.value })} required />
      </Field>
      <Field name="tax_number" label={t('Tax number')}>
        <Input value={form.tax_number ?? ''} maxLength={50} onChange={(e) => set({ tax_number: e.target.value })} />
      </Field>
      <Field name="address" label={t('Address')} className="sm:col-span-2" hint={t('Printed under the company name')}>
        <Textarea rows={2} maxLength={1000} value={form.address ?? ''} onChange={(e) => set({ address: e.target.value })} />
      </Field>
      <Field name="currency" label={t('Currency')} required hint={t('Changes the name of the currency only. Saved amounts are not converted.')}>
        <SelectField value={form.currency} onChange={(e) => set({ currency: e.target.value })}>
          {Array.from(new Set([saved, ...Object.keys(CURRENCIES)])).map((c) => <option key={c} value={c}>{c}</option>)}
        </SelectField>
      </Field>
      <Field name="tax_rate" label={t('VAT rate %')} required hint={t('Added on top of prices. 0 means no VAT. A product can have its own rate.')}>
        <Input type="number" min="0" max="100" step="0.01" value={Number.isNaN(form.tax_rate) ? '' : form.tax_rate}
          onChange={(e) => set({ tax_rate: e.target.value === '' ? NaN : Number(e.target.value) })} required />
      </Field>
      <Field name="fiscal_year_start_month" label={t('Financial year starts in')} required hint={t('The ledger and statements start from this month')}>
        <SelectField value={form.fiscal_year_start_month} onChange={(e) => set({ fiscal_year_start_month: Number(e.target.value) })}>
          {monthNames().map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </SelectField>
      </Field>
    </>
  );
}
