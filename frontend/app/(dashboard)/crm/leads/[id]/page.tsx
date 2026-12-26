'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { Lead, LeadStatus, Named } from '@/lib/api/crm';
import { useConvertLead, useLead, useLeadStatus, useRemoveLead } from '@/lib/hooks/useCrm';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { useCustomerOptions } from '@/lib/hooks/useSales';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { LeadForm, OpportunityForm, sourceName } from '@/components/crm/CrmForms';
import { FollowUpHistory } from '@/components/crm/FollowUps';
import { OpportunityTable } from '@/components/crm/OpportunityTable';
import { Field, SelectField, apiError } from '@/components/forms';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { PageTabs } from '@/components/ui/tabs';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { DetailsSkeleton, PageSkeleton, TabsSkeleton } from '@/components/ui/skeletons';

export default function LeadPage() {
  const id = Number(useParams<{ id: string }>().id);
  const { data: lead, isLoading } = useLead(id);
  const { hasPermission } = usePermissions();
  const router = useRouter();
  const status = useLeadStatus();
  const remove = useRemoveLead();
  const [form, setForm] = useState<'edit' | 'convert' | 'opportunity' | null>(null);

  if (isLoading) return (
    <PageSkeleton back badge actions={['w-32', 'w-20', 'w-40']} className="max-w-4xl">
      <TabsSkeleton count={3}><Card><DetailsSkeleton count={7} /></Card></TabsSkeleton>
    </PageSkeleton>
  );
  if (!lead) return <p className="text-destructive">{t('Lead not found.')}</p>;

  const canEdit = hasPermission('edit-sales');
  const open = lead.status === 'new' || lead.status === 'contacted';
  const onError = (err: unknown) => { toast.error(apiError(err)); };
  const close = () => setForm(null);

  async function setStatus(to: LeadStatus) {
    if (to === 'lost' && !(await confirm({ title: t('Mark {name} as lost?', { name: lead!.name }), text: t('Planned follow-ups will be deleted.'), action: t('Not interested'), icon: 'thumb_down', danger: true }))) return;
    status.mutate({ id, status: to }, { onError });
  }

  async function handleRemove() {
    if (!(await confirm({ title: t('Delete {name}?', { name: lead!.name }), text: t('This cannot be undone.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
    remove.mutate(id, { onSuccess: () => router.push('/crm/leads'), onError });
  }

  const details: [string, React.ReactNode][] = [
    [t('Company'), lead.company_name],
    [t('Phone'), lead.phone && <a href={`tel:${lead.phone}`} className="hover:underline"><bdi dir="ltr">{lead.phone}</bdi></a>],
    [t('Email'), lead.email && <a href={`mailto:${lead.email}`} className="hover:underline break-all"><bdi dir="ltr">{lead.email}</bdi></a>],
    [t('How they found us'), lead.source && sourceName(lead.source)],
    [t('Responsible'), lead.assigned_to && <bdi>{lead.assigned_to.name}</bdi>],
    [t('Added on'), formatDate(lead.created_on)],
    [t('Customer'), lead.customer && <Link href={`/sales/customers?search=${encodeURIComponent(lead.customer.name)}`} className="font-medium text-brand underline-offset-4 hover:underline"><bdi>{lead.customer.name}</bdi></Link>],
    [t('Notes'), lead.notes && <bdi>{lead.notes}</bdi>],
  ];

  return (
    <div className="max-w-4xl space-y-6">
      <Link href="/crm/leads" className="text-sm text-muted-foreground hover:underline">{t('Back to leads')}</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold"><bdi>{lead.name}</bdi></h1>
          <StatusBadge status={lead.status} />
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPermission('delete-sales') && lead.status !== 'converted' && !lead.opportunities?.length && (
            <Button variant="danger" pending={remove.isPending} onClick={handleRemove}><Icon name="delete" />{t('Delete')}</Button>
          )}
          {canEdit && open && <Button variant="ghost" pending={status.isPending} onClick={() => setStatus('lost')}><Icon name="thumb_down" />{t('Not interested')}</Button>}
          {canEdit && lead.status === 'lost' && <Button variant="outline" pending={status.isPending} onClick={() => setStatus('contacted')}><Icon name="thumb_up" />{t('Interested again')}</Button>}
          {canEdit && <Button variant="outline" onClick={() => setForm('edit')}><Icon name="edit" />{t('Edit')}</Button>}
          {canEdit && open && <Button onClick={() => setForm('convert')}><Icon name="how_to_reg" />{t('Make a customer')}</Button>}
        </div>
      </div>

      <Presence>{form === 'edit' && <LeadForm lead={lead} onClose={close} />}</Presence>
      <Presence>{form === 'convert' && <ConvertForm lead={lead} onClose={close} />}</Presence>

      <PageTabs label={lead.name} tabs={[
        { name: 'details', label: t('Details'), icon: 'info', content: <Card><DetailList items={details} /></Card> },
        {
          name: 'follow-ups', label: t('Follow-ups'), icon: 'event', count: lead.follow_ups?.length,
          content: <FollowUpHistory followUps={lead.follow_ups ?? []} subject={{ lead_id: id }} canPlan={lead.status !== 'lost'} />,
        },
        {
          name: 'opportunities', label: t('Opportunities'), icon: 'handshake', count: lead.opportunities?.length,
          content: (
            <div className="space-y-3">
              {hasPermission('create-sales') && lead.status !== 'lost' && (
                <div className="flex justify-end"><Button size="sm" variant="secondary" onClick={() => setForm('opportunity')}><Icon name="add_circle" />{t('New Opportunity')}</Button></div>
              )}
              <OpportunityTable opportunities={lead.opportunities} empty={t('No opportunities yet. Add one when you know what they want to buy.')} />
            </div>
          ),
        },
      ]} />
      <Presence>{form === 'opportunity' && <OpportunityForm lead={lead} onClose={close} />}</Presence>
    </div>
  );
}

function ConvertForm({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const convert = useConvertLead();
  const { data: customers } = useCustomerOptions() as { data?: Named[] };
  const [customer, setCustomer] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    convert.mutate({ id: lead.id, customer_id: Number(customer) || undefined }, {
      onSuccess: (saved) => { toast.success(t('{name} is a customer now', { name: saved.customer?.name })); onClose(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <FormDialog title={t('Make a customer')} onSubmit={handleSubmit} onCancel={onClose} pending={convert.isPending}>
      <Field name="customer_id" label={t('Customer')} className="sm:col-span-2" hint={t('Their opportunities will belong to this customer. It cannot be undone.')}>
        <SelectField value={customer} onChange={(e) => setCustomer(e.target.value)}>
          <option value="">{t('Add {name} as a new customer', { name: lead.company_name ?? lead.name })}</option>
          {customers?.map((c) => <option key={c.id} value={c.id}>{t('Already a customer: {name}', { name: c.name })}</option>)}
        </SelectField>
      </Field>
    </FormDialog>
  );
}
