'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import type { Currency } from '@/lib/api/currencies';
import { useCurrencies, useDeleteCurrency, useSaveCurrency } from '@/lib/hooks/useCurrencies';
import { useCompany } from '@/lib/hooks/useSettings';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatRate } from '@/lib/utils/money';
import { Field, FormPanel, SelectField, apiError } from '@/components/forms';
import { CURRENCIES } from '@/components/settings/CompanyFields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';

const emptyForm = { code: '', name: '', rate: '' };

export default function CurrenciesPage() {
  const { data: currencies, isLoading, isError } = useCurrencies();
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

  function handleDelete(currency: Currency) {
    if (!confirm(t('Delete {name}? Saved documents in it stay as they are.', { name: currency.code }))) return;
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

      {editing && (
        <FormPanel title={current ? t('Edit {name}', { name: current.code }) : t('New Currency')} onSubmit={handleSubmit} onCancel={() => setEditing(null)} pending={save.isPending}>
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
        </FormPanel>
      )}

      {isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : isError ? (
        <p className="text-destructive">{t('Could not load the currencies.')}</p>
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Currency')}</TableHead>
                <TableHead>{t('Name')}</TableHead>
                <TableHead className="text-end">{t('Exchange rate')}</TableHead>
                <TableHead>{t('Last changed')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {currencies?.length ? currencies.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.code}</TableCell>
                  <TableCell>{c.name}</TableCell>
                  <TableCell className="text-end"><bdi>{formatRate(c.code, c.exchange_rate, own)}</bdi></TableCell>
                  <TableCell>{formatDate(c.updated_at)}</TableCell>
                  <TableCell className="text-end space-x-2 whitespace-nowrap">
                    {canEdit && (
                      <>
                        <IconButton icon="edit" label={t('Edit')} onClick={() => open(c)} />
                        <IconButton icon="delete" label={t('Delete')} variant="danger" pending={remove.isPending} onClick={() => handleDelete(c)} />
                      </>
                    )}
                  </TableCell>
                </TableRow>
              )) : (
                <TableEmpty colSpan={5}>{t('No other currencies. A company that only deals in its own does not need any.')}</TableEmpty>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
