'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { FixedAsset } from '@/lib/api/assets';
import { useAccounts } from '@/lib/hooks/useAccounting';
import { useAsset, useCancelAsset, useDisposeAsset, useUndoDisposal, useUpdateAsset } from '@/lib/hooks/useAssets';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { useCompany } from '@/lib/hooks/useSettings';
import type { Account } from '@/lib/types/accounting';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatCents, formatNumber, toCents } from '@/lib/utils/money';
import { DescriptionFields, LifeFields, categoryLabel, inputsOf, toDetails, yearsOf } from '@/components/assets/AssetFields';
import { monthOf } from '@/components/assets/DepreciationDue';
import { Field, SelectField, apiError, today } from '@/components/forms';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { MoneyInput } from '@/components/CurrencyFields';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageTabs } from '@/components/ui/tabs';
import { Choice } from '@/components/ui/choice';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { StatCard } from '@/components/ui/stat-card';
import { DetailList } from '@/components/ui/detail-list';
import { Notice } from '@/components/ui/notice';
import { DetailsSkeleton, PageSkeleton, StatsSkeleton, TabsSkeleton } from '@/components/ui/skeletons';

export default function AssetPage() {
  const { id } = useParams<{ id: string }>();
  const { data: asset, isLoading } = useAsset(Number(id));
  const { hasPermission } = usePermissions();
  const cancel = useCancelAsset();
  const undo = useUndoDisposal();
  const [form, setForm] = useState<'edit' | 'dispose' | null>(null);

  if (isLoading) return (
    <PageSkeleton back badge actions={['w-20', 'w-32']} className="max-w-4xl">
      <StatsSkeleton count={3} className="sm:grid-cols-3" />
      <TabsSkeleton count={2}><Card><DetailsSkeleton count={8} /></Card></TabsSkeleton>
    </PageSkeleton>
  );
  if (!asset) return <p className="text-destructive">{t('Asset not found.')}</p>;

  const canEdit = hasPermission('manage-journals');
  const gone = asset.status === 'sold' || asset.status === 'scrapped';
  const done = (message: string) => ({ onSuccess: () => { toast.success(message); }, onError: (err: unknown) => { toast.error(apiError(err)); } });

  async function handleCancel(a: FixedAsset) {
    if (!(await confirm({ title: t('Cancel {number}?', { number: a.number }), text: t('Only for an asset entered by mistake: its purchase will be reversed.'), action: t('Cancel the asset'), icon: 'block', danger: true }))) return;
    cancel.mutate(a.id, done(t('{number} cancelled', { number: a.number })));
  }

  async function handleUndo(a: FixedAsset) {
    if (!(await confirm({ title: t('Put {number} back in use?', { number: a.number }), text: t('A reversing entry will be posted.'), action: t('Use it again'), icon: 'undo' }))) return;
    undo.mutate(a.id, done(t('{number} is in use again', { number: a.number })));
  }

  const details: [string, string | null | undefined][] = [
    [t('Category'), t(categoryLabel[asset.category])],
    [t('Purchase date'), formatDate(asset.purchase_date)],
    [t('Vendor bill'), asset.bill && `${asset.bill.number} · ${asset.bill.vendor ?? ''}`],
    [t('In the books from'), asset.source === 'owned' ? formatDate(asset.recorded_on) : null],
    [t('VAT'), asset.tax ? formatCents(asset.tax) : null],
    [asset.source === 'owned' ? t('Years left to use it') : t('Years of use'), asset.life_months ? formatNumber(yearsOf(asset.life_months)) : t('Does not lose value')],
    [t('Monthly depreciation'), asset.life_months ? formatCents(asset.monthly_depreciation) : null],
    [t('First month of depreciation'), asset.depreciation_from && monthOf(asset.depreciation_from)],
    [t('Value at the end'), asset.life_months ? formatCents(asset.salvage_value) : null],
    [t('Serial number'), asset.serial_number],
    [t('Branch'), asset.branch?.name],
    [t('Notes'), asset.notes],
  ];

  return (
    <div className="max-w-4xl space-y-6">
      <Link href="/assets/fixed-assets" className="text-sm text-muted-foreground hover:underline">{t('Back to fixed assets')}</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">{asset.number} · <bdi>{asset.name}</bdi></h1>
          <StatusBadge status={asset.status} />
        </div>
        {canEdit && asset.status === 'active' && (
          <div className="flex flex-wrap gap-2">
            {!asset.has_depreciated && <Button variant="danger" pending={cancel.isPending} onClick={() => handleCancel(asset)}><Icon name="block" />{t('Entered by mistake')}</Button>}
            <Button variant="outline" onClick={() => setForm('edit')}><Icon name="edit" />{t('Edit')}</Button>
            <Button onClick={() => setForm('dispose')}><Icon name="sell" />{t('Sell or scrap')}</Button>
          </div>
        )}
        {canEdit && gone && <Button variant="outline" pending={undo.isPending} onClick={() => handleUndo(asset)}><Icon name="undo" />{t('Undo')}</Button>}
      </div>

      <Presence>{form === 'edit' && <EditForm asset={asset} onClose={() => setForm(null)} />}</Presence>
      <Presence>{form === 'dispose' && <DisposeForm asset={asset} onClose={() => setForm(null)} />}</Presence>

      {gone && (
        <Notice>
          <p className="font-medium">
            {asset.status === 'sold'
              ? t('Sold on {date} for {price}', { date: formatDate(asset.disposed_on), price: formatCents(asset.sale_price ?? 0) })
              : t('Scrapped on {date}', { date: formatDate(asset.disposed_on) })}
          </p>
          <p>{t('It was still worth {amount}.', { amount: formatCents(asset.cost - asset.accumulated_depreciation) })}{' '}
            {!!asset.disposal_gain && ((asset.disposal_gain ?? 0) > 0
              ? t('Gain: {amount}', { amount: formatCents(asset.disposal_gain) })
              : t('Loss: {amount}', { amount: formatCents(-asset.disposal_gain) }))}
          </p>
        </Notice>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={t('Cost')} value={formatCents(asset.cost)} icon="payments" tone="blue" />
        <StatCard label={t('Depreciated until now')} value={formatCents(asset.accumulated_depreciation)} icon="trending_down" tone="orange" />
        <StatCard label={t('Book value')} value={formatCents(asset.book_value)} icon="balance" tone="indigo" />
      </div>

      <PageTabs label={asset.name} tabs={[
        {
          name: 'details', label: t('Details'), icon: 'info',
          content: (
            <div className="space-y-6">
              <Card><DetailList items={details} /></Card>
              <div className="flex flex-wrap gap-4 text-sm">
                {([[asset.journal_entry_id, t('Purchase entry')], [asset.disposal_entry_id, t('Sale or scrap entry')], [asset.cancel_journal_entry_id, t('Reversing entry')]] as const).map(([entry, label]) =>
                  entry && <Link key={entry} className="font-medium text-brand underline-offset-4 hover:underline" href={`/accounting/journal-entries/${entry}`}>{label}</Link>)}
              </div>
            </div>
          ),
        },
        (!!asset.depreciation?.length || asset.opening_depreciation > 0) && {
          name: 'depreciation', label: t('Depreciation'), icon: 'trending_down', count: asset.depreciation?.length,
          content: (
            <div className="rounded-xl border bg-card overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow><TableHead>{t('Month')}</TableHead><TableHead className="text-end">{t('Amount')}</TableHead><TableHead /></TableRow>
                </TableHeader>
                <TableBody>
                  {!!asset.disposal_depreciation && (
                    <TableRow>
                      <TableCell>{t('Adjusted when it was sold or scrapped')}</TableCell>
                      <TableCell className="text-end">{formatCents(asset.disposal_depreciation)}</TableCell>
                      <TableCell />
                    </TableRow>
                  )}
                  {asset.depreciation?.map((line) => (
                    <TableRow key={line.id}>
                      <TableCell>{monthOf(line.month)}</TableCell>
                      <TableCell className="text-end">{formatCents(line.amount)}</TableCell>
                      <TableCell className="text-end">
                        {line.journal_entry_id && <Link className="font-medium text-brand underline-offset-4 hover:underline" href={`/accounting/journal-entries/${line.journal_entry_id}`}>{t('Journal entry')}</Link>}
                      </TableCell>
                    </TableRow>
                  ))}
                  {asset.opening_depreciation > 0 && (
                    <TableRow>
                      <TableCell>{t('Before it was entered here')}</TableCell>
                      <TableCell className="text-end">{formatCents(asset.opening_depreciation)}</TableCell>
                      <TableCell />
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          ),
        },
      ]} />
    </div>
  );
}

function EditForm({ asset, onClose }: { asset: FixedAsset; onClose: () => void }) {
  const update = useUpdateAsset();
  const [value, setValue] = useState(() => inputsOf(asset));

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const { life_months, salvage_value, depreciation_from, ...details } = toDetails(value);
    // The life shown in years may be rounded, so what cannot change is sent as it was.
    const life = asset.has_depreciated
      ? { life_months: asset.life_months ?? undefined, salvage_value: asset.salvage_value, depreciation_from: asset.depreciation_from ?? undefined }
      : { life_months, salvage_value, depreciation_from };
    update.mutate({ id: asset.id, ...details, ...life }, {
      onSuccess: () => { toast.success(t('{number} saved', { number: asset.number })); onClose(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <FormDialog title={t('Edit {name}', { name: asset.number })} onSubmit={handleSubmit} onCancel={onClose} pending={update.isPending}>
      <DescriptionFields value={value} onChange={setValue} />
      {asset.has_depreciated
        ? <p className="sm:col-span-2 text-sm text-muted-foreground">{t('Depreciation has started, so the years of use and the value at the end cannot change.')}</p>
        : <LifeFields value={value} onChange={setValue} worth={asset.cost - asset.opening_depreciation} owned={asset.source === 'owned'} />}
    </FormDialog>
  );
}

function DisposeForm({ asset, onClose }: { asset: FixedAsset; onClose: () => void }) {
  const dispose = useDisposeAsset();
  const { data: company } = useCompany();
  const { data } = useAccounts();
  const [type, setType] = useState<'sold' | 'scrapped'>('sold');
  const [date, setDate] = useState(today());
  const [price, setPrice] = useState('');
  const [typedTax, setTax] = useState<string | null>(null);
  const [chosenCash, setCash] = useState('');

  const cashAccounts = ((data ?? []) as Account[]).filter((a) => a.is_active && a.is_cash);
  const cashId = chosenCash || String(cashAccounts[0]?.id ?? '');
  const tax = typedTax ?? String(company?.tax_rate ?? 0);
  const cents = price ? toCents(price) : 0;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    dispose.mutate({ id: asset.id, type, date, ...(type === 'sold' ? { price: cents, tax_rate: Number(tax || 0), cash_account_id: Number(cashId) } : {}) }, {
      onSuccess: () => { toast.success(type === 'sold' ? t('{number} sold', { number: asset.number }) : t('{number} scrapped', { number: asset.number })); onClose(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <FormDialog title={t('Sell or scrap {number}', { number: asset.number })} onSubmit={handleSubmit} onCancel={onClose} pending={dispose.isPending}>
      <Field name="type" label={t('What happened')} required className="sm:col-span-2" hint={type === 'sold' ? t('The difference between the price and its value is a gain or a loss') : t('Whatever is left of its value is a loss')}>
        <Choice value={type} onChange={setType} options={[{ value: 'sold', label: t('It was sold'), icon: 'sell' }, { value: 'scrapped', label: t('Scrapped, lost or given away'), icon: 'delete' }]} />
      </Field>
      <Field name="date" label={t('Date')} required hint={t('Its depreciation ends with the month before')}>
        <DateField min={asset.recorded_on} max={today()} value={date} onChange={(e) => setDate(e.target.value)} required />
      </Field>
      {type === 'sold' && (
        <>
          <Field name="price" label={t('Price before VAT')} required>
            <MoneyInput min="0.01" value={price} onChange={(e) => setPrice(e.target.value)} required />
          </Field>
          <Field name="tax_rate" label={t('VAT %')} hint={cents && Number(tax) ? t('Total with VAT: {total}', { total: formatCents(cents + Math.round((cents * Number(tax)) / 100)) }) : undefined}>
            <Input type="number" min="0" max="100" step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} />
          </Field>
          <Field name="cash_account_id" label={t('Money goes into')} required>
            <SelectField value={cashId} onChange={(e) => setCash(e.target.value)} required>
              {cashAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
            </SelectField>
          </Field>
        </>
      )}
    </FormDialog>
  );
}
