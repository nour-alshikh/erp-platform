'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { PartyType, VoucherMethod, VoucherType } from '@/lib/api/vouchers';
import type { Account } from '@/lib/types/accounting';
import { useAccounts } from '@/lib/hooks/useAccounting';
import { useCreateVoucher, useOpenDocuments, useParties } from '@/lib/hooks/useVouchers';
import { useCompany } from '@/lib/hooks/useSettings';
import { formatCents, toCents } from '@/lib/utils/money';
import { msg, t } from '@/lib/i18n';
import { Field, FormPanel, SelectField, apiError, today } from '@/components/forms';
import { useRateOf } from '@/lib/hooks/useCurrencies';
import { CurrencyField, MoneyInput, RateField } from '@/components/CurrencyFields';
import { BranchField } from '@/components/BranchField';
import { DateField } from '@/components/ui/date-field';
import { Input } from '@/components/ui/input';
import { AllocationTable, allocatedTotal, toAllocations, type AmountInputs } from './AllocationTable';
import { methodLabel, voucherLabel } from './labels';

export type Kind = PartyType | 'other';

export const kinds: Record<VoucherType, { value: Kind; label: string; hint: string }[]> = {
  receipt: [
    { value: 'customer', label: msg('Customer'), hint: msg('Payment for invoices, or money in advance') },
    { value: 'other', label: msg('Other (capital, loan, other income)'), hint: msg('Choose the account the money came from') },
  ],
  payment: [
    { value: 'vendor', label: msg('Vendor'), hint: msg('Payment for bills, or money in advance') },
    { value: 'other', label: msg('Expense or other (rent, electricity, transport)'), hint: msg('Choose the expense account') },
    { value: 'employee', label: msg('Employee advance'), hint: msg('Recorded as money the employee owes the company') },
  ],
};

/** Updated by the system from other documents, so the API refuses them here. */
const CONTROL_CODES = ['1020', '1030', '1040', '1050', '2010', '2020'];

/** Accounts a voucher without a party can use. Those that group other accounts (Assets, Expenses...) are only headings. */
export function counterAccountsOf(accounts: Account[]): Account[] {
  const active = accounts.filter((a) => a.is_active);
  const headings = new Set(active.map((a) => a.parent_id));
  return active.filter((a) => !headings.has(a.id) && !CONTROL_CODES.includes(a.code));
}

export function VoucherForm({ type }: { type: VoucherType }) {
  const router = useRouter();
  const { add, path } = voucherLabel[type];
  const create = useCreateVoucher();
  const { data: accounts } = useAccounts() as { data?: Account[] };
  const { data: company } = useCompany();

  const [kind, setKind] = useState<Kind>(kinds[type][0].value);
  const [partyId, setPartyId] = useState('');
  const [counterId, setCounterId] = useState('');
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<VoucherMethod>('cash');
  const [chosenCashId, setChosenCashId] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [branchId, setBranchId] = useState('');
  const [amounts, setAmounts] = useState<AmountInputs>({});
  const [currency, setCurrency] = useState('');
  const [typedRate, setRate] = useState<string | null>(null);
  const rateOf = useRateOf();
  const rate = typedRate ?? rateOf(currency);

  const partyType = kind === 'other' ? null : kind;
  const { data: parties } = useParties(partyType);
  const { data: unpaid } = useOpenDocuments(partyType, Number(partyId));
  const documents = unpaid?.filter((d) => (d.currency ?? '') === currency);
  const otherCurrencies = Array.from(new Set(unpaid?.map((d) => d.currency ?? '').filter((c) => c !== currency)));

  const active = (accounts ?? []).filter((a) => a.is_active);
  const cashAccounts = active.filter((a) => a.is_cash);
  const usualCash = cashAccounts.find((a) => a.code === (method === 'cash' ? '1010' : '1015'));
  const cashId = chosenCashId || String(usualCash?.id ?? '');
  const counterAccounts = counterAccountsOf(accounts ?? []).filter((a) => String(a.id) !== cashId);

  const total = toCents(amount || '0');
  const applied = allocatedTotal(amounts);
  const settles = kind === 'customer' || kind === 'vendor';

  function changeKind(value: Kind) {
    setKind(value); setPartyId(''); setCounterId(''); setAmounts({});
    if (value === 'employee') changeCurrency('');
  }

  function changeCurrency(code: string) {
    setCurrency(code); setRate(null); setAmounts({});
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (applied > total) {
      toast.error(t('The amounts applied are more than the voucher amount'));
      return;
    }
    create.mutate({
      type, date, amount: total, method,
      ...(currency ? { currency, exchange_rate: Number(rate) } : {}),
      cash_account_id: Number(cashId),
      reference: reference || undefined,
      notes: notes || undefined,
      branch_id: branchId ? Number(branchId) : undefined,
      ...(partyType
        ? { party_type: partyType, party_id: Number(partyId), allocations: settles ? toAllocations(amounts) : [] }
        : { counter_account_id: Number(counterId) }),
    }, {
      onSuccess: (voucher) => {
        toast.success(t('{number} saved', { number: voucher.number }));
        router.push(`/accounting/vouchers/${voucher.id}`);
      },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold">{t(add)}</h1>
      <FormPanel title={t('Voucher details')} onSubmit={handleSubmit} onCancel={() => router.push(path)}
        submitLabel={t('Save voucher')} pending={create.isPending}>
        <Field name="party_type" label={type === 'receipt' ? t('Received from') : t('Paid to')} required hint={t(kinds[type].find((k) => k.value === kind)!.hint)}>
          <SelectField value={kind} onChange={(e) => changeKind(e.target.value as Kind)}>
            {kinds[type].map((k) => <option key={k.value} value={k.value}>{t(k.label)}</option>)}
          </SelectField>
        </Field>

        {partyType ? (
          <Field name="party_id" label={t('Name')} required>
            <SelectField value={partyId} onChange={(e) => { setPartyId(e.target.value); setAmounts({}); }} required>
              <option value="">{partyType === 'customer' ? t('Select customer…') : partyType === 'vendor' ? t('Select vendor…') : t('Select employee…')}</option>
              {parties?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </SelectField>
          </Field>
        ) : (
          <Field name="counter_account_id" label={t('Account')} required hint={t('Add missing accounts in Chart of Accounts')}>
            <SelectField value={counterId} onChange={(e) => setCounterId(e.target.value)} required>
              <option value="">{t('Select account…')}</option>
              {counterAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
            </SelectField>
          </Field>
        )}

        <Field name="amount" label={t('Amount')} required>
          <MoneyInput currency={currency} min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
        {kind !== 'employee' && <CurrencyField value={currency} onChange={changeCurrency} />}
        <RateField currency={currency} value={rate} onChange={setRate} cents={total} />
        <Field name="date" label={t('Date')} required>
          <DateField value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field name="method" label={t('Method')} required>
          <SelectField value={method} onChange={(e) => { setMethod(e.target.value as VoucherMethod); setChosenCashId(''); }}>
            {(Object.keys(methodLabel) as VoucherMethod[]).map((m) => <option key={m} value={m}>{t(methodLabel[m])}</option>)}
          </SelectField>
        </Field>
        <Field name="cash_account_id" label={type === 'receipt' ? t('Money goes into') : t('Money comes from')} required>
          <SelectField value={cashId} onChange={(e) => setChosenCashId(e.target.value)} required>
            <option value="">{t('Select account…')}</option>
            {cashAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
          </SelectField>
        </Field>
        <Field name="reference" label={t('Reference')} hint={t('Cheque or transfer number')}>
          <Input value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <Field name="notes" label={t('Notes')}>
          <Input value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} placeholder={type === 'receipt' ? t('e.g. Down payment') : t('e.g. Shop rent for January')} />
        </Field>

        <BranchField value={branchId} onChange={setBranchId} hint={t('For an expense or income of one branch')} />

        {settles && partyId && documents && (
          <div className="sm:col-span-2 space-y-2">
            <h3 className="text-sm font-medium">{kind === 'customer' ? t('Unpaid invoices') : t('Unpaid bills')}</h3>
            {otherCurrencies.length > 0 && (
              <p className="text-sm text-muted-foreground">
                {t('There are also unpaid documents in {currencies}. Change the currency of the voucher to pay them.', { currencies: otherCurrencies.map((c) => c || company?.currency).join(' · ') })}
              </p>
            )}
            {documents.length ? (
              <AllocationTable documents={documents} available={total} value={amounts} onChange={setAmounts} />
            ) : otherCurrencies.length > 0 ? null : (
              <p className="text-sm text-muted-foreground">{kind === 'customer' ? t('This customer has no unpaid invoices.') : t('This vendor has no unpaid bills.')}</p>
            )}
            {total > applied && (
              <p className="text-sm text-muted-foreground">
                {t('{total} is not applied and will be kept as an advance. You can apply it later from the voucher.', { total: formatCents(total - applied, currency) })}
              </p>
            )}
            {applied > total && (
              <p className="text-sm text-destructive">
                {t('The amounts applied are {applied} more than the voucher amount.', { applied: formatCents(applied - total, currency) })}
              </p>
            )}
          </div>
        )}
      </FormPanel>
    </div>
  );
}
