'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { OPEN_STAGES, type Stage } from '@/lib/api/crm';
import { useConvertLead, useOpportunity, useRemoveOpportunity, useStage } from '@/lib/hooks/useCrm';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatCents } from '@/lib/utils/money';
import { OpportunityForm } from '@/components/crm/CrmForms';
import { FollowUpHistory } from '@/components/crm/FollowUps';
import { StageBadge } from '@/components/crm/OpportunityTable';
import { Field, FormPanel, apiError } from '@/components/forms';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/ui/icon';

export default function OpportunityPage() {
  const id = Number(useParams<{ id: string }>().id);
  const { data: opportunity, isLoading } = useOpportunity(id);
  const { hasPermission } = usePermissions();
  const router = useRouter();
  const stage = useStage();
  const convert = useConvertLead();
  const remove = useRemoveOpportunity();
  const [form, setForm] = useState<'edit' | 'lost' | null>(null);

  if (isLoading) return <p className="text-muted-foreground">{t('Loading…')}</p>;
  if (!opportunity) return <p className="text-destructive">{t('Opportunity not found.')}</p>;

  const o = opportunity;
  const open = o.stage !== 'won' && o.stage !== 'lost';
  const canEdit = hasPermission('edit-sales');
  const ordered = !!o.quotations?.some((q) => q.order_id);
  const onError = (err: unknown) => { toast.error(apiError(err)); };
  const move = (to: Stage) => stage.mutate({ id, stage: to }, { onSuccess: () => { toast.success(t('Moved to: {stage}', { stage: term(to) })); }, onError });

  /** A quotation is for a customer, so a lead becomes one first. */
  async function quote() {
    let customer = o.customer?.id;
    if (!customer && o.lead) {
      if (!confirm(t('{name} will be added to the customers first. If they are already there, open the lead and choose them. Continue?', { name: o.party }))) return;
      try {
        customer = (await convert.mutateAsync({ id: o.lead.id })).customer?.id;
      } catch (err) {
        onError(err);
        return;
      }
    }
    router.push(`/sales/quotations/new?customer_id=${customer}&opportunity_id=${id}`);
  }

  function handleRemove() {
    if (!confirm(t('Delete {name}?', { name: o.title }))) return;
    remove.mutate(id, { onSuccess: () => router.push('/crm/opportunities'), onError });
  }

  const details: [string, React.ReactNode][] = [
    [t('Customer'), o.customer && <Link href={`/sales/customers?search=${encodeURIComponent(o.customer.name)}`} className="font-medium text-brand underline-offset-4 hover:underline"><bdi>{o.customer.name}</bdi></Link>],
    [t('Lead'), o.lead && <Link href={`/crm/leads/${o.lead.id}`} className="font-medium text-brand underline-offset-4 hover:underline"><bdi>{o.lead.name}</bdi></Link>],
    [t('Expected value'), formatCents(o.amount)],
    [t('Expected to close on'), o.expected_on && formatDate(o.expected_on)],
    [t('Closed on'), o.closed_on && formatDate(o.closed_on)],
    [t('Why it was lost'), o.lost_reason && <bdi>{o.lost_reason}</bdi>],
    [t('Responsible'), o.assigned_to && <bdi>{o.assigned_to.name}</bdi>],
    [t('Notes'), o.notes && <bdi>{o.notes}</bdi>],
  ];

  return (
    <div className="max-w-4xl space-y-6">
      <Link href="/crm/opportunities" className="text-sm text-muted-foreground hover:underline">{t('Back to opportunities')}</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold"><bdi>{o.title}</bdi></h1>
          <StageBadge stage={o.stage} />
        </div>
        {!form && (
          <div className="flex flex-wrap gap-2">
            {hasPermission('delete-sales') && !o.quotations?.length && (
              <Button variant="danger" pending={remove.isPending} onClick={handleRemove}><Icon name="delete" />{t('Delete')}</Button>
            )}
            {canEdit && <Button variant="outline" onClick={() => setForm('edit')}><Icon name="edit" />{t('Edit')}</Button>}
            {open && hasPermission('create-sales') && (!!o.customer || canEdit) && <Button pending={convert.isPending} onClick={quote}><Icon name="request_quote" />{t('Make a quotation')}</Button>}
          </div>
        )}
      </div>

      {form === 'edit' && <OpportunityForm opportunity={o} onClose={() => setForm(null)} />}
      {form === 'lost' && <LostForm id={id} onClose={() => setForm(null)} />}

      {canEdit && !form && !ordered && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('Stage')}>
          {open ? (
            <>
              {OPEN_STAGES.map((s) => (
                <Button key={s} size="sm" variant="outline" aria-pressed={s === o.stage} disabled={s === o.stage} pending={stage.isPending} onClick={() => move(s)}><Icon name={s === o.stage ? 'check_circle' : 'radio_button_unchecked'} />{term(s)}</Button>
              ))}
              <span className="mx-1 h-6 border-s" />
              <Button size="sm" variant="outline" className="border-success text-success" pending={stage.isPending} onClick={() => move('won')}><Icon name="emoji_events" />{t('We won it')}</Button>
              <Button size="sm" variant="danger" className="border-destructive" onClick={() => setForm('lost')}><Icon name="sentiment_dissatisfied" />{t('We lost it')}</Button>
            </>
          ) : (
            <Button size="sm" variant="outline" pending={stage.isPending} onClick={() => move('negotiation')}><Icon name="replay" />{t('Open it again')}</Button>
          )}
        </div>
      )}

      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 border rounded-xl p-4 text-sm bg-card">
        {details.filter(([, value]) => value).map(([label, value]) => (
          <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>
        ))}
      </dl>

      {!!o.quotations?.length && (
        <section className="space-y-3">
          <h2 className="font-semibold">{t('Quotations')}</h2>
          <ul className="divide-y rounded-lg border text-sm">
            {o.quotations.map((q) => (
              <li key={q.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <span className="flex flex-wrap items-center gap-3">
                  <Link href={`/sales/quotations?search=${q.id}`} className="font-medium text-brand underline-offset-4 hover:underline">{t('Quotation {number}', { number: q.id })}</Link>
                  <span className="text-muted-foreground">{formatDate(q.date)}</span>
                  <Badge variant={q.order_id ? 'default' : 'secondary'}>{q.order_id ? t('Became an order') : term(q.status)}</Badge>
                </span>
                <span className="font-medium">{formatCents(q.total, q.currency)}</span>
              </li>
            ))}
          </ul>
          {open && <p className="text-sm text-muted-foreground">{t('When a quotation becomes a sales order, the opportunity is won by itself.')}</p>}
        </section>
      )}

      <FollowUpHistory followUps={o.follow_ups ?? []} subject={{ opportunity_id: id }} canPlan={o.stage !== 'lost'} />
    </div>
  );
}

function LostForm({ id, onClose }: { id: number; onClose: () => void }) {
  const stage = useStage();
  const [reason, setReason] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    stage.mutate({ id, stage: 'lost', lost_reason: reason }, { onSuccess: onClose, onError: (err) => { toast.error(apiError(err)); } });
  }

  return (
    <FormPanel title={t('We lost it')} onSubmit={handleSubmit} onCancel={onClose} pending={stage.isPending}>
      <Field name="lost_reason" label={t('Why it was lost')} required className="sm:col-span-2" hint={t('Planned follow-ups will be deleted')}>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} required autoFocus placeholder={t('The price, a competitor, they changed their mind…')} />
      </Field>
    </FormPanel>
  );
}
