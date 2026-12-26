'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import Link from 'next/link';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import { FOLLOW_UP_TYPES, type FollowUp, type FollowUpSubject, type FollowUpType } from '@/lib/api/crm';
import { useAddFollowUp, useFinishFollowUp, useRemoveFollowUp, useUpdateFollowUp } from '@/lib/hooks/useCrm';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t, term } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { formatDate } from '@/lib/utils/dates';
import { Field, SelectField, apiError, today } from '@/components/forms';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AssigneeField, useAssignee } from './CrmForms';
import { Icon, type IconName } from '@/components/ui/icon';
import { Checkbox } from '@/components/ui/checkbox';
import { cardStyles } from '@/components/ui/card';

const typeIcon: Record<FollowUpType, IconName> = { call: 'call', meeting: 'groups', message: 'chat', email: 'mail', other: 'event' };

function TypeField({ value, onChange }: { value: FollowUpType; onChange: (value: FollowUpType) => void }) {
  return (
    <Field name="type" label={t('Type')} required>
      <SelectField value={value} onChange={(e) => onChange(e.target.value as FollowUpType)}>
        {FOLLOW_UP_TYPES.map((type) => <option key={type} value={type}>{term(type)}</option>)}
      </SelectField>
    </Field>
  );
}

/** Plans a follow-up, changes a planned one, or (`past`) writes down one that already happened. */
function FollowUpForm({ followUp, subject, past, onClose }: { followUp?: FollowUp; subject?: FollowUpSubject; past?: boolean; onClose: () => void }) {
  const add = useAddFollowUp();
  const update = useUpdateFollowUp();
  const [type, setType] = useState<FollowUpType>(followUp?.type ?? 'call');
  const [date, setDate] = useState(followUp?.due_on ?? (past ? today() : ''));
  const [text, setText] = useState(followUp?.notes ?? '');
  const [assignee, setAssignee] = useAssignee(followUp);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const options = {
      onSuccess: () => { toast.success(past ? t('Written down') : t('Follow-up planned for {date}', { date: formatDate(date) })); onClose(); },
      onError: (err: unknown) => { toast.error(apiError(err)); },
    };
    const data = { type, due_on: date, notes: text || null, assigned_to: Number(assignee) || null };
    if (followUp) update.mutate({ id: followUp.id, data }, options);
    else if (subject) add.mutate({ ...subject, ...data, ...(past ? { notes: null, result: text || null, is_done: true } : {}) }, options);
  }

  return (
    <FormDialog title={followUp ? t('Edit follow-up') : past ? t('Write down what happened') : t('Plan a follow-up')}
      onSubmit={handleSubmit} onCancel={onClose} pending={add.isPending || update.isPending}>
      <TypeField value={type} onChange={setType} />
      <Field name="due_on" label={t('Date')} required><Input type="date" max={past ? today() : undefined} value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
      <Field name="notes" label={past ? t('What was said') : t('What to do')} required={past} className={past ? 'sm:col-span-2' : undefined}>
        <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} required={past} />
      </Field>
      {!past && <AssigneeField value={assignee} onChange={setAssignee} current={followUp?.assigned_to} />}
    </FormDialog>
  );
}

function FinishForm({ followUp, onClose }: { followUp: FollowUp; onClose: () => void }) {
  const finish = useFinishFollowUp();
  const [result, setResult] = useState('');
  const [hasNext, setHasNext] = useState(false);
  const [type, setType] = useState<FollowUpType>(followUp.type);
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    finish.mutate({ id: followUp.id, result: result || null, next: hasNext ? { type, due_on: date, notes: notes || null } : null }, {
      onSuccess: () => { toast.success(hasNext ? t('Done. The next one is on {date}', { date: formatDate(date) }) : t('Follow-up done')); onClose(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <FormDialog title={t('How did it go?')} onSubmit={handleSubmit} onCancel={onClose} pending={finish.isPending}>
      <Field name="result" label={t('Result')} className="sm:col-span-2">
        <Input value={result} onChange={(e) => setResult(e.target.value)} maxLength={2000} placeholder={t('What was said or agreed…')} autoFocus />
      </Field>
      <label className="sm:col-span-2 flex items-center gap-2 text-sm">
        <Checkbox checked={hasNext} onChange={(e) => setHasNext(e.target.checked)} />
        {t('Plan the next follow-up')}
      </label>
      {hasNext && (
        <>
          <TypeField value={type} onChange={setType} />
          <Field name="next.due_on" label={t('Date')} required><Input type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
          <Field name="next.notes" label={t('What to do')} className="sm:col-span-2"><Input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} /></Field>
        </>
      )}
    </FormDialog>
  );
}

/** `about`: also says who it is with, for a list of many leads. */
export function FollowUpItem({ followUp: f, about }: { followUp: FollowUp; about?: boolean }) {
  const { hasPermission } = usePermissions();
  const remove = useRemoveFollowUp();
  const [form, setForm] = useState<'finish' | 'edit' | null>(null);
  const late = !f.done_on && f.due_on < today();
  const phone = f.opportunity ? f.opportunity.phone : f.lead?.phone;

  async function handleRemove() {
    if (!(await confirm({ title: t('Delete this follow-up?'), text: t('This cannot be undone.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
    remove.mutate(f.id, { onError: (err) => toast.error(apiError(err)) });
  }

  return (
    <li className="flex flex-wrap items-start justify-between gap-3 p-4">
      <div className="min-w-0 space-y-1 text-sm">
        <p className="flex flex-wrap items-center gap-2">
          <Badge><Icon name={typeIcon[f.type]} />{term(f.type)}</Badge>
          <span className={late ? 'font-medium text-destructive' : 'font-medium'}>{formatDate(f.done_on ?? f.due_on)}</span>
          {late && <StatusBadge status="overdue" />}
          {f.assigned_to && <span className="text-muted-foreground">· <bdi>{f.assigned_to.name}</bdi></span>}
        </p>
        {about && (
          <p className="font-medium">
            {f.opportunity ? (
              <Link className="font-medium text-brand underline-offset-4 hover:underline" href={`/crm/opportunities/${f.opportunity.id}`}><bdi>{f.opportunity.party}</bdi> · <bdi>{f.opportunity.title}</bdi></Link>
            ) : f.lead && (
              <Link className="font-medium text-brand underline-offset-4 hover:underline" href={`/crm/leads/${f.lead.id}`}><bdi>{f.lead.company_name ? `${f.lead.company_name} · ${f.lead.name}` : f.lead.name}</bdi></Link>
            )}
            {phone && <a className="ms-3 font-normal text-muted-foreground hover:underline" href={`tel:${phone}`}><bdi dir="ltr">{phone}</bdi></a>}
          </p>
        )}
        {f.notes && <p className={f.done_on ? 'text-muted-foreground' : undefined}><bdi>{f.notes}</bdi></p>}
        {f.result && <p><bdi>{f.result}</bdi></p>}
      </div>
      {!f.done_on && (
        <div className="flex gap-1">
          {hasPermission('delete-sales') && <Button size="sm" variant="danger" pending={remove.isPending} onClick={handleRemove}><Icon name="delete" />{t('Delete')}</Button>}
          {hasPermission('edit-sales') && (
            <>
              <Button size="sm" variant="ghost" onClick={() => setForm('edit')}><Icon name="edit" />{t('Edit')}</Button>
              <Button size="sm" variant="outline" onClick={() => setForm('finish')}><Icon name="done_all" />{t('Done')}</Button>
            </>
          )}
        </div>
      )}
      <Presence>{form === 'finish' && <FinishForm followUp={f} onClose={() => setForm(null)} />}</Presence>
      <Presence>{form === 'edit' && <FollowUpForm followUp={f} onClose={() => setForm(null)} />}</Presence>
    </li>
  );
}

/** What was done and what is planned with one lead or opportunity. */
export function FollowUpHistory({ followUps, subject, canPlan }: { followUps: FollowUp[]; subject: FollowUpSubject; canPlan: boolean }) {
  const { hasPermission } = usePermissions();
  const [form, setForm] = useState<'plan' | 'past' | null>(null);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{t('Follow-ups')}</h2>
        {hasPermission('create-sales') && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setForm('past')}><Icon name="history_edu" />{t('Write down what happened')}</Button>
            {canPlan && <Button size="sm" variant="secondary" onClick={() => setForm('plan')}><Icon name="event" />{t('Plan a follow-up')}</Button>}
          </div>
        )}
      </div>
      <Presence>{form && <FollowUpForm key={form} subject={subject} past={form === 'past'} onClose={() => setForm(null)} />}</Presence>
      {followUps.length
        ? <ul className={cn(cardStyles, 'divide-y')}>{followUps.map((f) => <FollowUpItem key={f.id} followUp={f} />)}</ul>
        : <p className={cn(cardStyles, 'p-6 text-center text-sm text-muted-foreground')}>{t('No follow-ups yet. Plan one, and you will be reminded on its day.')}</p>}
    </section>
  );
}
