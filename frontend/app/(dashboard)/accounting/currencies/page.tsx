'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { Currency } from '@/lib/api/currencies';
import { useCurrencies, useDeleteCurrency, useSaveCurrency } from '@/lib/hooks/useCurrencies';
import { useCompany } from '@/lib/hooks/useSettings';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatRate } from '@/lib/utils/money';
import { Field, SelectField, apiError } from '@/components/forms';
import { CURRENCIES } from '@/components/settings/CompanyFields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/ui/icon';
import { LocalTable } from '@/components/DataTable';

const emptyForm = { code: '', name: '', rate: '' };

export default function CurrenciesPage() {
  const { data: currencies, isError } = useCurrencies();
  const { data: company } = useCompany();
  const { hasPermission } = usePermissions();
  const save = useSaveCurrency();
  const remove = useDeleteCurrency();
  const [editing, setEditing] = useState<Currency | 'new' | null>(null);
  const [form, setForm] = useState(emptyForm);

  const current = editing === 'new' ? null : editing;
  const canEdit = hasPermission('manage-journals');
  const own = company?.currency ?? '';
  const choices = Object.keys(CURRENCIES).filter((code) => code !== own && !currencies?.some((c) => c.code === code));

  function open(currency: Currency | 'new') {
    setEditing(currency);
    setForm(currency === 'new' ? emptyForm : { code: currency.code, name: currency.name, rate: String(currency.exchange_rate) });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    save.mutate({ id: current?.id ?? null, data: { ...(current ? {} : { code: form.code }), name: form.name, exchange_rate: Number(form.rate) } }, {
      onSuccess: () => { toast.success(t('Currency saved')); setEditing(null); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  async function handleDelete(currency: Currency) {
    if (!(await confirm({ title: t('Delete {name}?', { name: currency.code }), text: t('Saved documents in it stay as they are.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
    remove.mutate(currency.id, {
      onSuccess: () => toast.success(t('Currency deleted')),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Currencies')}</h1>
        {canEdit && <Button onClick={() => open('new')}><Icon name="currency_exchange" />{t('New Currency')}</Button>}
      </div>
      <p className="text-sm text-muted-foreground max-w-3xl">
        {t('Add the currencies you sell or buy in besides {currency}. New documents start with the rate written here, and each one keeps its own. When money moves at another rate, the difference is recorded as an exchange gain or loss.', { currency: own })}
      </p>

      <Presence>{editing && (
        <FormDialog title={current ? t('Edit {name}', { name: current.code }) : t('New Currency')} onSubmit={handleSubmit} onCancel={() => setEditing(null)} pending={save.isPending}>
          {!current && (
            <Field name="code" label={t('Currency')} required>
              <SelectField value={form.code} required autoFocus
                onChange={(e) => setForm({ ...form, code: e.target.value, name: e.target.value ? t(CURRENCIES[e.target.value]) : '' })}>
                <option value="">{t('Select currency…')}</option>
                {choices.map((code) => <option key={code} value={code}>{code} · {t(CURRENCIES[code])}</option>)}
              </SelectField>
            </Field>
          )}
          <Field name="name" label={t('Name')} required>
            <Input value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field name="exchange_rate" label={t('Exchange rate')} required hint={t('The value of 1 {currency} in {company}', { currency: form.code || '…', company: own })}>
            <Input type="number" min="0.000001" step="0.000001" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} required />
          </Field>
        </FormDialog>
      )}</Presence>

      <LocalTable
        rows={currencies} failed={isError} placeholder={t('Code or name')}
        empty={t('No other currencies. A company that only deals in its own does not need any.')}
        columns={[
          { label: t('Currency'), value: (c) => c.code, cell: (c) => <span className="font-medium">{c.code}</span> },
          { label: t('Name'), value: (c) => c.name, card: 'subtitle', cell: (c) => c.name },
          { label: t('Exchange rate'), value: (c) => Number(c.exchange_rate), end: true, cell: (c) => <bdi>{formatRate(c.code, c.exchange_rate, own)}</bdi> },
          { label: t('Last changed'), value: (c) => c.updated_at, cell: (c) => formatDate(c.updated_at) },
        ]}
        actions={(c) => (canEdit ? [
          { icon: 'edit', label: t('Edit'), onSelect: () => open(c) },
          { icon: 'delete', label: t('Delete'), danger: true, pending: remove.isPending, onSelect: () => handleDelete(c) },
        ] : [])}
      />
    </div>
  );
}
