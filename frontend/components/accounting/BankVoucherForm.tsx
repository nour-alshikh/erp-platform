'use client';

import { FormDialog } from '@/components/ui/dialog';
import { useState } from 'react';
import { toast } from 'sonner';
import type { BankLine } from '@/lib/api/bank';
import type { Account } from '@/lib/types/accounting';
import { useAccounts } from '@/lib/hooks/useAccounting';
import { useCreateBankVoucher } from '@/lib/hooks/useBank';
import { useParties } from '@/lib/hooks/useVouchers';
import { t } from '@/lib/i18n';
import { Field, SelectField, apiError } from '@/components/forms';
import { Input } from '@/components/ui/input';
import { counterAccountsOf, kinds, type Kind } from './VoucherForm';

/** Makes the voucher of a line that only the bank knows about: a charge, interest, or a transfer from a customer. */
export function BankVoucherForm({ statementId, line, onDone, onCancel }: {
  statementId: number;
  line: BankLine;
  onDone: () => void;
  onCancel: () => void;
}) {
  const type = line.amount > 0 ? 'receipt' : 'payment';
  const create = useCreateBankVoucher();
  const { data: accounts } = useAccounts() as { data?: Account[] };
  const [kind, setKind] = useState<Kind>('other');
  const [chosen, setChosen] = useState('');
  const [notes, setNotes] = useState(line.description ?? '');

  const partyType = kind === 'other' ? null : kind;
  const { data: parties } = useParties(partyType);
  const choices = partyType
    ? (parties ?? []).map((p) => ({ id: p.id, label: p.name }))
    : counterAccountsOf(accounts ?? []).map((a) => ({ id: a.id, label: `${a.code} · ${a.name}` }));

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    create.mutate({
      id: statementId,
      line_id: line.id,
      notes: notes || undefined,
      ...(partyType ? { party_type: partyType, party_id: Number(chosen) } : { counter_account_id: Number(chosen) }),
    }, {
      onSuccess: (voucher) => { toast.success(t('{number} saved', { number: voucher.number })); onDone(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <FormDialog title={type === 'receipt' ? t('New Receipt Voucher') : t('New Payment Voucher')} onSubmit={handleSubmit} onCancel={onCancel}
      submitLabel={t('Save and match')} pending={create.isPending}>
      <Field name="party_type" label={type === 'receipt' ? t('Received from') : t('Paid to')} required
        hint={kind === 'customer' || kind === 'vendor' ? t('Saved as an advance. Open the voucher afterwards to apply it to invoices or bills.') : undefined}>
        <SelectField value={kind} onChange={(e) => { setKind(e.target.value as Kind); setChosen(''); }}>
          {kinds[type].map((k) => <option key={k.value} value={k.value}>{t(k.label)}</option>)}
        </SelectField>
      </Field>
      <Field name={partyType ? 'party_id' : 'counter_account_id'} label={partyType ? t('Name') : t('Account')} required>
        <SelectField value={chosen} onChange={(e) => setChosen(e.target.value)} required>
          <option value="">{t('Choose…')}</option>
          {choices.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </SelectField>
      </Field>
      <Field name="notes" label={t('Notes')} className="sm:col-span-2">
        <Input value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </FormDialog>
  );
}
