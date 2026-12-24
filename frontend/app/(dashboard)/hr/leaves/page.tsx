'use client';

import { useState } from 'react';
import {
  useLeaves, useApproveLeave, useRejectLeave, useCreateLeave,
  useLeaveTypes, useCreateLeaveType, useEmployeeOptions,
} from '@/lib/hooks/useHR';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatNumber } from '@/lib/utils/money';
import { Input } from '@/components/ui/input';
import { Field, FormPanel, NativeSelect, apiError, today } from '@/components/forms';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';

const statusVariant: Record<string, 'default' | 'secondary' | 'destructive'> = {
  pending:  'secondary',
  approved: 'default',
  rejected: 'destructive',
};

export default function LeavesPage() {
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
            <Button variant="outline" onClick={() => setShowTypes((v) => !v)}>{t('Leave Types')}</Button>
          </PermissionGate>
          <PermissionGate permission="create-hr">
            <Button onClick={() => setShowForm(true)}>{t('+ Request Leave')}</Button>
          </PermissionGate>
        </div>
      </div>

      {showTypes && (
        <div className="border rounded-xl p-6 bg-muted/20 space-y-4">
          <h2 className="font-semibold">{t('Leave types')}</h2>
          <div className="flex flex-wrap gap-2">
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {leaveTypes?.map((type: any) => (
              <Badge key={type.id} variant="secondary">{t('{name} · {daysAllowedPerYear} days/year', { name: type.name, daysAllowedPerYear: formatNumber(type.days_allowed_per_year) })}</Badge>
            ))}
            {!leaveTypes?.length && <p className="text-sm text-muted-foreground">{t('No leave types yet.')}</p>}
          </div>
          <form onSubmit={submitType} className="flex flex-wrap gap-2 items-end">
            <Field label={t('Name')} required>
              <Input value={typeForm.name} onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })} placeholder={t('e.g. Sick Leave')} required />
            </Field>
            <Field label={t('Days per year')} required>
              <Input type="number" min="0" className="w-28" value={typeForm.days} onChange={(e) => setTypeForm({ ...typeForm, days: e.target.value })} required />
            </Field>
            <Button type="submit" disabled={createType.isPending}>{t('Add Type')}</Button>
          </form>
        </div>
      )}

      {showForm && (
        <FormPanel title={t('New leave request')} onSubmit={submitLeave} onCancel={() => setShowForm(false)} submitLabel={t('Submit Request')} pending={createLeave.isPending}>
          <Field label={t('Employee')} required>
            <NativeSelect value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} required>
              <option value="">{t('Select employee…')}</option>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {employees?.map((emp: any) => <option key={emp.id} value={emp.id}>{emp.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label={t('Leave type')} required>
            <NativeSelect value={form.leave_type_id} onChange={(e) => setForm({ ...form, leave_type_id: e.target.value })} required>
              <option value="">{t('Select type…')}</option>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {leaveTypes?.map((type: any) => <option key={type.id} value={type.id}>{type.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label={t('From')} required>
            <Input type="date" value={form.from_date} onChange={(e) => setForm({ ...form, from_date: e.target.value })} required />
          </Field>
          <Field label={t('To')} required>
            <Input type="date" value={form.to_date} min={form.from_date} onChange={(e) => setForm({ ...form, to_date: e.target.value })} required />
          </Field>
          <Field label={t('Notes')} className="sm:col-span-2">
            <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder={t('Optional reason')} />
          </Field>
        </FormPanel>
      )}

      <ListFilters list={list} dates exportName="leaves" placeholder={t('Employee')}>
        <FilterSelect list={list} name="status" all={t('All statuses')} values={['pending', 'approved', 'rejected']} />
        <FilterSelect list={list} name="leave_type_id" all={t('All leave types')}
          options={(leaveTypes ?? []).map((l: { id: number; name: string }) => ({ value: l.id, label: l.name }))} />
      </ListFilters>

      {leaves.isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Employee')}</TableHead>
                <TableHead>{t('Type')}</TableHead>
                <TableHead>{t('From')}</TableHead>
                <TableHead>{t('To')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead>{t('Notes')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {leaves.data?.data.length ? (
                leaves.data.data.map((leave: any) => (
                  <TableRow key={leave.id}>
                    <TableCell className="font-medium">{leave.employee?.name ?? '—'}</TableCell>
                    <TableCell>{leave.leave_type?.name ?? '—'}</TableCell>
                    <TableCell>{formatDate(leave.from_date)}</TableCell>
                    <TableCell>{formatDate(leave.to_date)}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[leave.status] ?? 'secondary'}>
                        {term(leave.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm max-w-[160px] truncate">
                      {leave.notes ?? '—'}
                    </TableCell>
                    <TableCell>
                      {leave.status === 'pending' && (
                        <div className="flex gap-2">
                          <PermissionGate permission="manage-employees">
                            <Button
                              size="sm"
                              onClick={() => handleApprove(leave.id)}
                              disabled={approveMutation.isPending}
                            >
                              {t('Approve')}
                            </Button>
                          </PermissionGate>
                          <PermissionGate permission="manage-employees">
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => handleReject(leave.id)}
                              disabled={rejectMutation.isPending}
                            >
                              {t('Reject')}
                            </Button>
                          </PermissionGate>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    {list.filtered ? t('Nothing matches the filters.') : t('No leave requests.')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={leaves} />
    </div>
  );
}
