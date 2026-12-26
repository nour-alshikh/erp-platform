'use client';

import { useState } from 'react';
import {
  useLeaves, useApproveLeave, useRejectLeave, useCreateLeave,
  useLeaveTypes, useCreateLeaveType, useEmployeeOptions,
} from '@/lib/hooks/useHR';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatNumber } from '@/lib/utils/money';
import { Input } from '@/components/ui/input';
import { Field, FormPanel, SelectField, apiError, today } from '@/components/forms';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { toast } from 'sonner';
import { FilterSelect } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/DataTable';
import { usePermissions } from '@/lib/hooks/usePermissions';

export default function LeavesPage() {
  const { hasPermission } = usePermissions();
  const list = useListState('status', 'leave_type_id', 'date_from', 'date_to');
  const leaves = useLeaves(list.filters);
  const approveMutation = useApproveLeave();
  const rejectMutation  = useRejectLeave();
  const createLeave     = useCreateLeave();
  const createType      = useCreateLeaveType();
  const { data: employees }  = useEmployeeOptions();
  const { data: leaveTypes } = useLeaveTypes();

  const [showForm, setShowForm]   = useState(false);
  const [showTypes, setShowTypes] = useState(false);
  const [form, setForm] = useState({ employee_id: '', leave_type_id: '', from_date: today(), to_date: today(), notes: '' });
  const [typeForm, setTypeForm] = useState({ name: '', days: '21' });

  function submitLeave(e: React.FormEvent) {
    e.preventDefault();
    createLeave.mutate({
      employee_id: Number(form.employee_id),
      leave_type_id: Number(form.leave_type_id),
      from_date: form.from_date,
      to_date: form.to_date,
      notes: form.notes || undefined,
    }, {
      onSuccess: () => { toast.success(t('Leave request submitted')); setShowForm(false); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  function submitType(e: React.FormEvent) {
    e.preventDefault();
    createType.mutate({ name: typeForm.name, days_allowed_per_year: Number(typeForm.days) }, {
      onSuccess: () => { toast.success(t('Leave type added')); setTypeForm({ name: '', days: '21' }); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  function handleApprove(id: number) {
    approveMutation.mutate(id, {
      onSuccess: () => toast.success(t('Leave approved')),
      onError:   () => toast.error(t('Failed to approve')),
    });
  }

  function handleReject(id: number) {
    if (!confirm(t('Reject this leave request?'))) return;
    rejectMutation.mutate(id, {
      onSuccess: () => toast.success(t('Leave rejected')),
      onError:   () => toast.error(t('Failed to reject')),
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-2xl font-bold">{t('Leave Requests')}</h1>
        <div className="flex gap-2">
          <PermissionGate permission="manage-employees">
            <Button variant="outline" onClick={() => setShowTypes((v) => !v)}><Icon name="category" />{t('Leave Types')}</Button>
          </PermissionGate>
          <PermissionGate permission="create-hr">
            <Button onClick={() => setShowForm(true)}><Icon name="event" />{t('Request Leave')}</Button>
          </PermissionGate>
        </div>
      </div>

      {showTypes && (
        <Card title={t('Leave types')} className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {leaveTypes?.map((type: any) => (
              <Badge key={type.id} variant="outline">{t('{name} · {daysAllowedPerYear} days/year', { name: type.name, daysAllowedPerYear: formatNumber(type.days_allowed_per_year) })}</Badge>
            ))}
            {!leaveTypes?.length && <p className="text-sm text-muted-foreground">{t('No leave types yet.')}</p>}
          </div>
          <form onSubmit={submitType} className="flex flex-wrap gap-2 items-end">
            <Field name="name" label={t('Name')} required>
              <Input value={typeForm.name} onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })} placeholder={t('e.g. Sick Leave')} required />
            </Field>
            <Field name="days_allowed_per_year" label={t('Days per year')} required>
              <Input type="number" min="0" className="w-28" value={typeForm.days} onChange={(e) => setTypeForm({ ...typeForm, days: e.target.value })} required />
            </Field>
            <Button type="submit" loading={createType.isPending}><Icon name="add_circle" />{t('Add Type')}</Button>
          </form>
        </Card>
      )}

      {showForm && (
        <FormPanel title={t('New leave request')} onSubmit={submitLeave} onCancel={() => setShowForm(false)} submitLabel={t('Submit Request')} pending={createLeave.isPending}>
          <Field name="employee_id" label={t('Employee')} required>
            <SelectField value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} required>
              <option value="">{t('Select employee…')}</option>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {employees?.map((emp: any) => <option key={emp.id} value={emp.id}>{emp.name}</option>)}
            </SelectField>
          </Field>
          <Field name="leave_type_id" label={t('Leave type')} required>
            <SelectField value={form.leave_type_id} onChange={(e) => setForm({ ...form, leave_type_id: e.target.value })} required>
              <option value="">{t('Select type…')}</option>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {leaveTypes?.map((type: any) => <option key={type.id} value={type.id}>{type.name}</option>)}
            </SelectField>
          </Field>
          <Field name="from_date" label={t('From')} required>
            <Input type="date" value={form.from_date} onChange={(e) => setForm({ ...form, from_date: e.target.value })} required />
          </Field>
          <Field name="to_date" label={t('To')} required>
            <Input type="date" value={form.to_date} min={form.from_date} onChange={(e) => setForm({ ...form, to_date: e.target.value })} required />
          </Field>
          <Field name="notes" label={t('Notes')} className="sm:col-span-2">
            <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder={t('Optional reason')} />
          </Field>
        </FormPanel>
      )}

      <DataTable
        list={list} query={leaves} dates exportName="leaves" placeholder={t('Employee')}
        empty={t('No leave requests.')}
        filters={<>
          <FilterSelect list={list} name="status" all={t('All statuses')} values={['pending', 'approved', 'rejected']} />
          <FilterSelect list={list} name="leave_type_id" all={t('All leave types')}
            options={(leaveTypes ?? []).map((l: { id: number; name: string }) => ({ value: l.id, label: l.name }))} />
        </>}
        columns={[
          { label: t('Employee'), sort: 'employee.name', cell: (l) => l.employee && <span className="font-medium">{l.employee.name}</span> },
          { label: t('Type'), sort: 'leaveType.name', card: 'subtitle', cell: (l) => l.leave_type?.name },
          { label: t('From'), sort: 'from_date', cell: (l) => formatDate(l.from_date) },
          { label: t('To'), sort: 'to_date', cell: (l) => formatDate(l.to_date) },
          { label: t('Status'), sort: 'status', card: 'badge', cell: (l) => <StatusBadge status={l.status} /> },
          { label: t('Notes'), card: 'wide', className: 'max-w-40 truncate text-muted-foreground', cell: (l) => l.notes },
        ]}
        actions={(l) => (l.status === 'pending' && hasPermission('manage-employees') ? [
          { icon: 'check_circle', label: t('Approve'), pending: approveMutation.isPending, onSelect: () => handleApprove(l.id) },
          { icon: 'block', label: t('Reject'), danger: true, pending: rejectMutation.isPending, onSelect: () => handleReject(l.id) },
        ] : [])}
      />
    </div>
  );
}
