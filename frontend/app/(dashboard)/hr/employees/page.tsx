'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEmployees, useDeleteEmployee, useDepartments, usePositions } from '@/lib/hooks/useHR';
import { hrApi, type EmployeePayload } from '@/lib/api/hr';
import { formatCents, toCents } from '@/lib/utils/money';
import { confirm } from '@/components/ui/confirm';
import { t } from '@/lib/i18n';
import { Button, buttonVariants } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { StatusBadge } from '@/components/ui/status-badge';
import { DateField } from '@/components/ui/date-field';
import { Input } from '@/components/ui/input';
import { Field, SelectField, apiError } from '@/components/forms';
import { toast } from 'sonner';
import { BranchField } from '@/components/BranchField';
import { useBranches } from '@/lib/hooks/useBranches';
import { FilterSelect } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import { Icon } from '@/components/ui/icon';
import { DataTable } from '@/components/DataTable';
import { usePermissions } from '@/lib/hooks/usePermissions';

interface EmployeeForm {
  name: string;
  national_id: string;
  department_id: string;
  position_id: string;
  branch_id: string;
  hire_date: string;
  base_salary: string;
  status: 'active' | 'inactive' | 'terminated';
}

const emptyForm: EmployeeForm = {
  name: '', national_id: '', department_id: '', position_id: '', branch_id: '', hire_date: '', base_salary: '', status: 'active',
};

export default function EmployeesPage() {
  const { hasPermission } = usePermissions();
  const qc = useQueryClient();
  const list = useListState('status', 'department_id', 'branch_id');
  const employees = useEmployees(list.filters);
  const { data: departments } = useDepartments();
  const { data: positions } = usePositions();
  const { data: branches } = useBranches();
  const deleteMutation = useDeleteEmployee();

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<EmployeeForm>(emptyForm);

  const save = useMutation({
    mutationFn: (payload: EmployeePayload) =>
      editingId ? hrApi.updateEmployee(editingId, payload) : hrApi.createEmployee(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employees'] });
      toast.success(editingId ? t('Employee updated') : t('Employee added'));
      setShowForm(false);
    },
    onError: (e) => toast.error(apiError(e, t('Failed to save employee'))),
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const deptPositions = (positions ?? []).filter((p: any) => String(p.department_id) === form.department_id);

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function openEdit(emp: any) {
    setEditingId(emp.id);
    setForm({
      name:          emp.name,
      national_id:   emp.national_id ?? '',
      department_id: emp.department?.id ? String(emp.department.id) : '',
      position_id:   emp.position?.id ? String(emp.position.id) : '',
      branch_id:     emp.branch?.id ? String(emp.branch.id) : '',
      hire_date:     emp.hire_date ?? '',
      base_salary:   String((emp.base_salary ?? 0) / 100),
      status:        emp.status ?? 'active',
    });
    setShowForm(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    save.mutate({
      name:          form.name,
      national_id:   form.national_id || null,
      department_id: form.department_id ? Number(form.department_id) : null,
      position_id:   form.position_id ? Number(form.position_id) : null,
      branch_id:     form.branch_id ? Number(form.branch_id) : null,
      hire_date:     form.hire_date || null,
      base_salary:   toCents(form.base_salary || '0'),
      status:        form.status,
    });
  }

  async function handleDelete(id: number, name: string) {
    if (!(await confirm({ title: t('Delete {name}?', { name }), text: t('This cannot be undone.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success(t('Employee deleted')),
      onError:   () => toast.error(t('Failed to delete employee')),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-2xl font-bold">{t('Employees')}</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/hr/departments" className={buttonVariants({ variant: 'outline' })}>
            <Icon name="account_tree" />{t('Departments & Positions')}
          </Link>
          <PermissionGate permission="create-hr">
            <Button onClick={openCreate}><Icon name="person_add" />{t('New Employee')}</Button>
          </PermissionGate>
        </div>
      </div>

      <Presence>{showForm && (
        <FormDialog
          title={editingId ? t('Edit Employee') : t('New Employee')}
          onSubmit={handleSubmit}
          onCancel={() => setShowForm(false)}
          submitLabel={editingId ? t('Update') : t('Add Employee')}
          pending={save.isPending}
        >
          <Field name="name" label={t('Full name')} required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field name="national_id" label={t('National ID')}>
            <Input value={form.national_id} onChange={(e) => setForm({ ...form, national_id: e.target.value })} />
          </Field>
          <Field name="department_id" label={t('Department')}>
            <SelectField
              value={form.department_id}
              onChange={(e) => setForm({ ...form, department_id: e.target.value, position_id: '' })}
            >
              <option value="">{t('— None —')}</option>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {departments?.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </SelectField>
          </Field>
          <Field name="position_id" label={t('Position')} hint={form.department_id ? undefined : t('Choose a department first')}>
            <SelectField
              value={form.position_id}
              onChange={(e) => setForm({ ...form, position_id: e.target.value })}
              disabled={!form.department_id}
            >
              <option value="">{t('— None —')}</option>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {deptPositions.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </SelectField>
          </Field>
          <BranchField value={form.branch_id} onChange={(branch_id) => setForm({ ...form, branch_id })} hint={t('The salary is recorded for this branch')} />
          <Field name="hire_date" label={t('Hire date')}>
            <DateField value={form.hire_date} onChange={(e) => setForm({ ...form, hire_date: e.target.value })} />
          </Field>
          <Field name="base_salary" label={t('Monthly base salary')} required hint={t('Used by payroll every month')}>
            <Input
              type="number" min="0" step="0.01" placeholder="e.g. 7000.00"
              value={form.base_salary}
              onChange={(e) => setForm({ ...form, base_salary: e.target.value })}
              required
            />
          </Field>
          <Field name="status" label={t('Status')} hint={t('Only active employees are included in payroll')}>
            <SelectField
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as EmployeeForm['status'] })}
            >
              <option value="active">{t('Active')}</option>
              <option value="inactive">{t('Inactive')}</option>
              <option value="terminated">{t('Terminated')}</option>
            </SelectField>
          </Field>
        </FormDialog>
      )}</Presence>

      <DataTable
        list={list} query={employees} exportName="employees" placeholder={t('Name or national ID')}
        empty={t('No employees yet. Click “+ New Employee” to add the first one.')}
        filters={<>
          <FilterSelect list={list} name="status" all={t('All statuses')} values={['active', 'inactive', 'terminated']} />
          <FilterSelect list={list} name="department_id" all={t('All departments')}
            options={(departments ?? []).map((d: { id: number; name: string }) => ({ value: d.id, label: d.name }))} />
          {!!branches?.length && (
            <FilterSelect list={list} name="branch_id" all={t('All branches')} options={branches.map((b) => ({ value: b.id, label: b.name }))} />
          )}
        </>}
        columns={[
          { label: t('Name'), sort: 'name', cell: (emp) => <Link href={`/hr/employees/${emp.id}`} className="font-medium text-brand underline-offset-4 hover:underline">{emp.name}</Link> },
          { label: t('Department'), sort: 'department.name', cell: (emp) => emp.department?.name },
          { label: t('Position'), sort: 'position.name', card: 'subtitle', cell: (emp) => emp.position?.name },
          { label: t('Base Salary'), sort: 'base_salary', end: true, cell: (emp) => formatCents(emp.base_salary) },
          { label: t('Status'), sort: 'status', card: 'badge', cell: (emp) => <StatusBadge status={emp.status} /> },
        ]}
        actions={(emp) => [
          hasPermission('edit-hr') && { icon: 'edit', label: t('Edit'), onSelect: () => openEdit(emp) },
          { icon: 'visibility', label: t('View'), href: `/hr/employees/${emp.id}` },
          hasPermission('delete-hr') && { icon: 'delete', label: t('Delete'), danger: true, pending: deleteMutation.isPending, onSelect: () => handleDelete(emp.id, emp.name) },
        ]}
      />
    </div>
  );
}
