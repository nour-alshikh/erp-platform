'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { AssetSource } from '@/lib/api/assets';
import { useAccounts } from '@/lib/hooks/useAccounting';
import { useCreateAsset } from '@/lib/hooks/useAssets';
import { useCompany } from '@/lib/hooks/useSettings';
import { useParties } from '@/lib/hooks/useVouchers';
import type { Account } from '@/lib/types/accounting';
import { msg, t } from '@/lib/i18n';
import { formatCents, toCents } from '@/lib/utils/money';
import { DescriptionFields, LifeFields, emptyAsset, toDetails } from '@/components/assets/AssetFields';
import { Field, FormPanel, SelectField, apiError, today } from '@/components/forms';
import { DateField } from '@/components/ui/date-field';
import { Input } from '@/components/ui/input';

const sources: Record<AssetSource, { label: string; hint: string }> = {
  cash:   { label: msg('Paid from cash or bank'),  hint: msg('The money leaves the account you choose') },
  vendor: { label: msg('Bought on credit'),        hint: msg('Makes a vendor bill that you pay later') },
  owned:  { label: msg('The company already had it'), hint: msg('For assets from before you used the system. No money moves.') },
};

/** Accounts that other screens keep, so the value of an asset cannot be in them. */
const NOT_HOLDING = ['1020', '1030', '1040', '1050', '1110', '1120', '2010', '2020'];

export default function NewAssetPage() {
  const router = useRouter();
  const create = useCreateAsset();
  const { data: company } = useCompany();
  const { data } = useAccounts();
  const [asset, setAsset] = useState(emptyAsset);
  const [source, setSource] = useState<AssetSource>('cash');
  const [date, setDate] = useState(today());
  const [cost, setCost] = useState('');
  const [typedTax, setTax] = useState<string | null>(null);
  const [chosenCash, setCash] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [recordedOn, setRecordedOn] = useState(today());
  const [taken, setTaken] = useState('');
  const [holderId, setHolderId] = useState('');
  const { data: vendors } = useParties(source === 'vendor' ? 'vendor' : null);

  const accounts = ((data ?? []) as Account[]).filter((a) => a.is_active);
  const cashAccounts = accounts.filter((a) => a.is_cash);
  const cashId = chosenCash || String(cashAccounts.find((a) => a.code === '1015')?.id ?? '');
  const headings = new Set(accounts.map((a) => a.parent_id));
  const holders = accounts.filter((a) => !headings.has(a.id) && ['asset', 'equity', 'liability'].includes(a.type) && !NOT_HOLDING.includes(a.code));
  const tax = typedTax ?? String(company?.tax_rate ?? 0);
  const owned = source === 'owned';
  const costCents = cost ? toCents(cost) : 0;
  const takenCents = owned && taken ? toCents(taken) : 0;
  const total = costCents + Math.round((costCents * Number(tax || 0)) / 100);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    create.mutate({
      ...toDetails(asset),
      source,
      purchase_date: date,
      cost: costCents,
      ...(owned
        ? { recorded_on: recordedOn, opening_depreciation: takenCents, counter_account_id: holderId ? Number(holderId) : undefined }
        : { tax_rate: Number(tax || 0) }),
      ...(source === 'cash' ? { cash_account_id: Number(cashId) } : {}),
      ...(source === 'vendor' ? { vendor_id: Number(vendorId) } : {}),
    }, {
      onSuccess: (saved) => { toast.success(t('{number} saved', { number: saved.number })); router.push(`/assets/fixed-assets/${saved.id}`); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold">{t('New Fixed Asset')}</h1>
      <FormPanel title={t('Something the company will use for more than a year')} onSubmit={handleSubmit} onCancel={() => router.push('/assets/fixed-assets')}
        submitLabel={t('Save asset')} pending={create.isPending}>
        <DescriptionFields value={asset} onChange={setAsset} />

        <h3 className="sm:col-span-2 font-medium border-t pt-4">{t('Purchase details')}</h3>
        <Field name="source" label={t('How it was bought')} required hint={t(sources[source].hint)}>
          <SelectField value={source} onChange={(e) => setSource(e.target.value as AssetSource)}>
            {(Object.keys(sources) as AssetSource[]).map((s) => <option key={s} value={s}>{t(sources[s].label)}</option>)}
          </SelectField>
        </Field>
        <Field name="purchase_date" label={t('Purchase date')} required>
          <DateField max={today()} value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        {source === 'cash' && (
          <Field name="cash_account_id" label={t('Money comes from')} required>
            <SelectField value={cashId} onChange={(e) => setCash(e.target.value)} required>
              <option value="">{t('Select account…')}</option>
              {cashAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
            </SelectField>
          </Field>
        )}
        {source === 'vendor' && (
          <Field name="vendor_id" label={t('Vendor')} required>
            <SelectField value={vendorId} onChange={(e) => setVendorId(e.target.value)} required>
              <option value="">{t('Select vendor…')}</option>
              {vendors?.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </SelectField>
          </Field>
        )}
        <Field name="cost" label={owned ? t('Original cost') : t('Cost before VAT')} required hint={owned ? undefined : t('With delivery and installation')}>
          <Input type="number" min="0.01" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} required />
        </Field>
        {!owned && (
          <Field name="tax_rate" label={t('VAT %')} hint={costCents && Number(tax) ? t('Total with VAT: {total}', { total: formatCents(total) }) : undefined}>
            <Input type="number" min="0" max="100" step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} />
          </Field>
        )}
        {owned && (
          <>
            <Field name="opening_depreciation" label={t('Depreciation already taken')} hint={t('Its value today: {amount}', { amount: formatCents(costCents - takenCents) })}>
              <Input type="number" min="0" step="0.01" value={taken} placeholder="0.00" onChange={(e) => setTaken(e.target.value)} />
            </Field>
            <Field name="recorded_on" label={t('In the books from')} required hint={t('The day you started using the system, or today')}>
              <DateField min={date} max={today()} value={recordedOn} onChange={(e) => setRecordedOn(e.target.value)} required />
            </Field>
            <Field name="counter_account_id" label={t('Where its value is in the books now')} hint={t('Choose another account only if you had recorded the asset there')}>
              <SelectField value={holderId} onChange={(e) => setHolderId(e.target.value)}>
                <option value="">{t('Not in the books yet')}</option>
                {holders.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
              </SelectField>
            </Field>
          </>
        )}

        <h3 className="sm:col-span-2 font-medium border-t pt-4">{t('Depreciation')}</h3>
        <LifeFields value={asset} onChange={setAsset} worth={costCents - takenCents} owned={owned} />
      </FormPanel>
    </div>
  );
}
