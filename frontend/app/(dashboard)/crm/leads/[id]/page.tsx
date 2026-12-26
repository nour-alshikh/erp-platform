'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { Lead, LeadStatus, Named } from '@/lib/api/crm';
import { useConvertLead, useLead, useLeadStatus, useRemoveLead } from '@/lib/hooks/useCrm';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { useCustomerOptions } from '@/lib/hooks/useSales';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { LeadForm, OpportunityForm, sourceName } from '@/components/crm/CrmForms';
import { FollowUpHistory } from '@/components/crm/FollowUps';
import { OpportunityTable } from '@/components/crm/OpportunityTable';
import { Field, FormPanel, SelectField, apiError } from '@/components/forms';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

export default function LeadPage() {
  const id = Number(useParams<{ id: string }>().id);
  const { data: lead, isLoading } = useLead(id);
  const { hasPermission } = usePermissions();
  const router = useRouter();
  const status = useLeadStatus();
  const remove = useRemoveLead();
  const [form, setForm] = useState<'edit' | 'convert' | 'opportunity' | null>(null);

  if (isLoading) return <p className="text-muted-foreground">{t('Loading…')}</p>;
  if (!lead) return <p className="text-destructive">{t('Lead not found.')}</p>;

  const canEdit = hasPermission('edit-sales');
  const open = lead.status === 'new' || lead.status === 'contacted';
  const onError = (err: unknown) => { toast.error(apiError(err)); };
  const close = () => setForm(null);

  function setStatus(to: LeadStatus) {
    if (to === 'lost' && !confirm(t('Mark {name} as lost? Planned follow-ups will be deleted.', { name: lead!.name }))) return;
    status.mutate({ id, status: to }, { onError });
  }

  function handleRemove() {
    if (!confirm(t('Delete {name}?', { name: lead!.name }))) return;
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
          <Badge variant={lead.status === 'converted' ? 'default' : lead.status === 'lost' ? 'destructive' : 'secondary'}>{term(lead.status)}</Badge>
        </div>
        {!form && (
          <div className="flex flex-wrap gap-2">
            {hasPermission('delete-sales') && lead.status !== 'converted' && !lead.opportunities?.length && (
              <Button variant="danger" pending={remove.isPending} onClick={handleRemove}><Icon name="delete" />{t('Delete')}</Button>
            )}
            {canEdit && open && <Button variant="ghost" pending={status.isPending} onClick={() => setStatus('lost')}><Icon name="thumb_down" />{t('Not interested')}</Button>}
            {canEdit && lead.status === 'lost' && <Button variant="outline" pending={status.isPending} onClick={() => setStatus('contacted')}><Icon name="thumb_up" />{t('Interested again')}</Button>}
            {canEdit && <Button variant="outline" onClick={() => setForm('edit')}><Icon name="edit" />{t('Edit')}</Button>}
            {canEdit && open && <Button onClick={() => setForm('convert')}><Icon name="how_to_reg" />{t('Make a customer')}</Button>}
          </div>
        )}
      </div>

      {form === 'edit' && <LeadForm lead={lead} onClose={close} />}
      {form === 'convert' && <ConvertForm lead={lead} onClose={close} />}

      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 border rounded-xl p-4 text-sm bg-card">
        {details.filter(([, value]) => value).map(([label, value]) => (
          <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>
        ))}
      </dl>

      <FollowUpHistory followUps={lead.follow_ups ?? []} subject={{ lead_id: id }} canPlan={lead.status !== 'lost'} />

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">{t('Opportunities')}</h2>
          {hasPermission('create-sales') && lead.status !== 'lost' && !form && <Button size="sm" variant="secondary" onClick={() => setForm('opportunity')}><Icon name="add_circle" />{t('New Opportunity')}</Button>}
        </div>
        {form === 'opportunity' && <OpportunityForm lead={lead} onClose={close} />}
        <OpportunityTable opportunities={lead.opportunities} empty={t('No opportunities yet. Add one when you know what they want to buy.')} />
      </section>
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
    <FormPanel title={t('Make a customer')} onSubmit={handleSubmit} onCancel={onClose} pending={convert.isPending}>
      <Field name="customer_id" label={t('Customer')} className="sm:col-span-2" hint={t('Their opportunities will belong to this customer. It cannot be undone.')}>
        <SelectField value={customer} onChange={(e) => setCustomer(e.target.value)}>
          <option value="">{t('Add {name} as a new customer', { name: lead.company_name ?? lead.name })}</option>
          {customers?.map((c) => <option key={c.id} value={c.id}>{t('Already a customer: {name}', { name: c.name })}</option>)}
        </SelectField>
      </Field>
    </FormPanel>
  );
}
