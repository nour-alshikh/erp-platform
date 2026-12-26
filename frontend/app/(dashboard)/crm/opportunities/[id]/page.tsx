'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import { OPEN_STAGES, type Stage } from '@/lib/api/crm';
import { useConvertLead, useOpportunity, useRemoveOpportunity, useStage } from '@/lib/hooks/useCrm';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t, term } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { formatDate } from '@/lib/utils/dates';
import { formatCents } from '@/lib/utils/money';
import { OpportunityForm } from '@/components/crm/CrmForms';
import { FollowUpHistory } from '@/components/crm/FollowUps';
import { Field, apiError } from '@/components/forms';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageTabs } from '@/components/ui/tabs';
import { Icon } from '@/components/ui/icon';
import { Card, cardStyles } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { ButtonSkeleton, DetailsSkeleton, PageSkeleton, TabsSkeleton } from '@/components/ui/skeletons';

export default function OpportunityPage() {
  const id = Number(useParams<{ id: string }>().id);
  const { data: opportunity, isLoading } = useOpportunity(id);
  const { hasPermission } = usePermissions();
  const router = useRouter();
  const stage = useStage();
  const convert = useConvertLead();
  const remove = useRemoveOpportunity();
  const [form, setForm] = useState<'edit' | 'lost' | null>(null);

  if (isLoading) return (
    <PageSkeleton back badge actions={['w-20', 'w-40']} className="max-w-4xl">
      <div className="flex flex-wrap gap-2">{['w-28', 'w-28', 'w-28', 'w-32', 'w-28', 'w-28'].map((width, i) => <ButtonSkeleton key={i} className={cn('h-9', width)} />)}</div>
      <TabsSkeleton count={2}><Card><DetailsSkeleton count={5} /></Card></TabsSkeleton>
    </PageSkeleton>
  );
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
      if (!(await confirm({ title: t('Make {name} a customer first?', { name: o.party }), text: t('A quotation is for a customer. If they are already one, open the lead and choose them.'), action: t('Make a customer'), icon: 'how_to_reg' }))) return;
      try {
        customer = (await convert.mutateAsync({ id: o.lead.id })).customer?.id;
      } catch (err) {
        onError(err);
        return;
      }
    }
    router.push(`/sales/quotations/new?customer_id=${customer}&opportunity_id=${id}`);
  }

  async function handleRemove() {
    if (!(await confirm({ title: t('Delete {name}?', { name: o.title }), text: t('This cannot be undone.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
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
          <StatusBadge status={o.stage} />
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPermission('delete-sales') && !o.quotations?.length && (
            <Button variant="danger" pending={remove.isPending} onClick={handleRemove}><Icon name="delete" />{t('Delete')}</Button>
          )}
          {canEdit && <Button variant="outline" onClick={() => setForm('edit')}><Icon name="edit" />{t('Edit')}</Button>}
          {open && hasPermission('create-sales') && (!!o.customer || canEdit) && <Button pending={convert.isPending} onClick={quote}><Icon name="request_quote" />{t('Make a quotation')}</Button>}
        </div>
      </div>

      <Presence>{form === 'edit' && <OpportunityForm opportunity={o} onClose={() => setForm(null)} />}</Presence>
      <Presence>{form === 'lost' && <LostForm id={id} onClose={() => setForm(null)} />}</Presence>

      {canEdit && !ordered && (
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

      <PageTabs label={o.title} tabs={[
        { name: 'details', label: t('Details'), icon: 'info', content: <Card><DetailList items={details} /></Card> },
        {
          name: 'follow-ups', label: t('Follow-ups'), icon: 'event', count: o.follow_ups?.length,
          content: <FollowUpHistory followUps={o.follow_ups ?? []} subject={{ opportunity_id: id }} canPlan={o.stage !== 'lost'} />,
        },
        !!o.quotations?.length && {
          name: 'quotations', label: t('Quotations'), icon: 'request_quote', count: o.quotations.length,
          content: (
            <div className="space-y-3">
              <ul className={cn(cardStyles, 'divide-y text-sm')}>
                {o.quotations.map((q) => (
                  <li key={q.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <span className="flex flex-wrap items-center gap-3">
                      <Link href={`/sales/quotations?search=${q.id}`} className="font-medium text-brand underline-offset-4 hover:underline">{t('Quotation {number}', { number: q.id })}</Link>
                      <span className="text-muted-foreground">{formatDate(q.date)}</span>
                      <StatusBadge status={q.order_id ? 'accepted' : q.status}>{q.order_id ? t('Became an order') : undefined}</StatusBadge>
                    </span>
                    <span className="font-medium">{formatCents(q.total, q.currency)}</span>
                  </li>
                ))}
              </ul>
              {open && <p className="text-sm text-muted-foreground">{t('When a quotation becomes a sales order, the opportunity is won by itself.')}</p>}
            </div>
          ),
        },
      ]} />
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
    <FormDialog title={t('We lost it')} onSubmit={handleSubmit} onCancel={onClose} pending={stage.isPending}>
      <Field name="lost_reason" label={t('Why it was lost')} required className="sm:col-span-2" hint={t('Planned follow-ups will be deleted')}>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} required autoFocus placeholder={t('The price, a competitor, they changed their mind…')} />
      </Field>
    </FormDialog>
  );
}
