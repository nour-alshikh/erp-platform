'use client';

import { FormDialog } from '@/components/ui/dialog';
import { useState } from 'react';
import { toast } from 'sonner';
import { LEAD_SOURCES, type Lead, type Named, type Opportunity } from '@/lib/api/crm';
import { useAuth } from '@/lib/hooks/useAuth';
import { useCrmUsers, useLeadOptions, useSaveLead, useSaveOpportunity } from '@/lib/hooks/useCrm';
import { useCustomerOptions } from '@/lib/hooks/useSales';
import { t, term } from '@/lib/i18n';
import { toCents } from '@/lib/utils/money';
import { Field, SelectField, apiError } from '@/components/forms';
import { DateField } from '@/components/ui/date-field';
import { MoneyInput } from '@/components/CurrencyFields';
import { Input } from '@/components/ui/input';

/** Who takes care of it. Someone who left the company stays shown on what they had. */
export function AssigneeField({ value, onChange, current }: { value: string; onChange: (value: string) => void; current?: Named | null }) {
  const { data: users = [] } = useCrmUsers();
  const all = current && !users.some((u) => u.id === current.id) ? [current, ...users] : users;

  return (
    <Field name="assigned_to" label={t('Responsible')} hint={t('Follow-ups are reminded to this person')}>
      <SelectField value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('Nobody yet')}</option>
        {all.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
      </SelectField>
    </Field>
  );
}

/** The user themselves for something new. */
export function useAssignee(record?: { assigned_to: Named | null }) {
  const { user } = useAuth();
  return useState(String((record ? record.assigned_to?.id : user?.id) ?? ''));
}

export function LeadForm({ lead, onClose, onSaved }: { lead?: Lead; onClose: () => void; onSaved?: (lead: Lead) => void }) {
  const save = useSaveLead();
  const [value, setValue] = useState({
    name: lead?.name ?? '', company_name: lead?.company_name ?? '', phone: lead?.phone ?? '',
    email: lead?.email ?? '', source: lead?.source ?? '', notes: lead?.notes ?? '',
  });
  const [assignee, setAssignee] = useAssignee(lead);
  const input = (name: keyof typeof value) => ({
    value: value[name], onChange: (e: { target: { value: string } }) => setValue({ ...value, [name]: e.target.value }),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    save.mutate({
      id: lead?.id,
      data: {
        name: value.name, company_name: value.company_name || null, phone: value.phone || null, email: value.email || null,
        source: value.source || null, notes: value.notes || null, assigned_to: Number(assignee) || null,
      },
    }, {
      onSuccess: (saved) => { toast.success(t('{name} saved', { name: saved.name })); onSaved?.(saved); onClose(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <FormDialog title={lead ? t('Edit {name}', { name: lead.name }) : t('New Lead')} onSubmit={handleSubmit} onCancel={onClose} pending={save.isPending}>
      <Field name="name" label={t('Name')} required><Input {...input('name')} maxLength={255} required /></Field>
      <Field name="company_name" label={t('Company')} hint={t('Leave it empty for a person')}><Input {...input('company_name')} maxLength={255} /></Field>
      <Field name="phone" label={t('Phone')}><Input type="tel" dir="ltr" {...input('phone')} maxLength={50} /></Field>
      <Field name="email" label={t('Email')}><Input type="email" dir="ltr" {...input('email')} /></Field>
      <Field name="source" label={t('How they found us')}>
        <SelectField {...input('source')}>
          <option value="">{t('Not known')}</option>
          {LEAD_SOURCES.map((s) => <option key={s} value={s}>{sourceName(s)}</option>)}
        </SelectField>
      </Field>
      <AssigneeField value={assignee} onChange={setAssignee} current={lead?.assigned_to} />
      <Field name="notes" label={t('Notes')} className="sm:col-span-2"><Input {...input('notes')} maxLength={2000} placeholder={t('What they asked about…')} /></Field>
    </FormDialog>
  );
}

/** "phone" is also the name of a field, where it means the number. */
export const sourceName = (source: string | null) => (source === 'phone' ? t('Phone call') : term(source));

/** `lead`: the new opportunity is for this one. Otherwise the user chooses a customer or a lead. */
export function OpportunityForm({ opportunity, lead, onClose, onSaved }: {
  opportunity?: Opportunity;
  lead?: Lead;
  onClose: () => void;
  onSaved?: (opportunity: Opportunity) => void;
}) {
  const save = useSaveOpportunity();
  const [party, setParty] = useState('');
  const [title, setTitle] = useState(opportunity?.title ?? '');
  const [amount, setAmount] = useState(opportunity ? String(opportunity.amount / 100) : '');
  const [expected, setExpected] = useState(opportunity?.expected_on ?? '');
  const [notes, setNotes] = useState(opportunity?.notes ?? '');
  const [assignee, setAssignee] = useAssignee(opportunity);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const [kind, id] = lead ? ['lead', lead.id] : party.split(':');
    save.mutate({
      id: opportunity?.id,
      data: {
        title, amount: amount ? toCents(amount) : 0, expected_on: expected || null, notes: notes || null, assigned_to: Number(assignee) || null,
        ...(opportunity ? {} : kind === 'lead' ? { lead_id: Number(id) } : { customer_id: Number(id) }),
      },
    }, {
      onSuccess: (saved) => { toast.success(t('{name} saved', { name: saved.title })); onSaved?.(saved); onClose(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <FormDialog title={opportunity ? t('Edit {name}', { name: opportunity.title }) : t('New Opportunity')} onSubmit={handleSubmit} onCancel={onClose} pending={save.isPending}>
      <Field name="title" label={t('What they want')} required><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={255} required placeholder={t('10 laptops for the new office')} /></Field>
      {!opportunity && !lead && <PartyField value={party} onChange={setParty} />}
      <Field name="amount" label={t('Expected value')} hint={t('Your estimate before VAT, in the currency of the company')}>
        <MoneyInput min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field name="expected_on" label={t('Expected to close on')}><DateField value={expected} onChange={(e) => setExpected(e.target.value)} /></Field>
      <AssigneeField value={assignee} onChange={setAssignee} current={opportunity?.assigned_to} />
      <Field name="notes" label={t('Notes')} className="sm:col-span-2"><Input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} /></Field>
    </FormDialog>
  );
}

function PartyField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { data: customers } = useCustomerOptions() as { data?: Named[] };
  const { data: leads } = useLeadOptions();
  // One that became a customer is among the customers.
  const open = leads?.filter((l) => l.status !== 'converted');

  return (
    <Field name={value.startsWith('lead') ? 'lead_id' : 'customer_id'} label={t('Customer or lead')} required>
      <SelectField value={value} onChange={(e) => onChange(e.target.value)} required>
        <option value="">{t('Choose…')}</option>
        {!!open?.length && (
          <optgroup label={t('Leads')}>
            {open.map((l) => <option key={l.id} value={`lead:${l.id}`}>{l.company_name ? `${l.company_name} · ${l.name}` : l.name}</option>)}
          </optgroup>
        )}
        {!!customers?.length && (
          <optgroup label={t('Customers')}>
            {customers.map((c) => <option key={c.id} value={`customer:${c.id}`}>{c.name}</option>)}
          </optgroup>
        )}
      </SelectField>
    </Field>
  );
}
