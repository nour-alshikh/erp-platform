'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEmployees, useDeleteEmployee, useDepartments, usePositions } from '@/lib/hooks/useHR';
import { hrApi, type EmployeePayload } from '@/lib/api/hr';
import { formatCents, toCents } from '@/lib/utils/money';
import { t, term } from '@/lib/i18n';
import { Button, buttonVariants } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Field, FormPanel, NativeSelect, apiError } from '@/components/forms';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';
import { BranchField } from '@/components/BranchField';
import { useBranches } from '@/lib/hooks/useBranches';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';

const statusVariant: Record<string, 'default' | 'secondary' | 'destructive'> = {
  active:     'default',
  inactive:   'secondary',
  terminated: 'destructive',
};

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

  function handleDelete(id: number, name: string) {
    if (!confirm(t('Delete {name}?', { name }))) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success(t('Employee deleted')),
      onError:   () => toast.error(t('Failed to delete employee')),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-2xl font-bold">{t('Employees')}</h1>
        <div className="flex gap-2">
          <Link href="/hr/departments" className={buttonVariants({ variant: 'outline' })}>
            {t('Departments & Positions')}
          </Link>
          <PermissionGate permission="create-hr">
            <Button onClick={openCreate}>{t('+ New Employee')}</Button>
          </PermissionGate>
        </div>
      </div>

      {showForm && (
        <FormPanel
          title={editingId ? t('Edit Employee') : t('New Employee')}
          onSubmit={handleSubmit}
          onCancel={() => setShowForm(false)}
          submitLabel={editingId ? t('Update') : t('Add Employee')}
          pending={save.isPending}
        >
          <Field label={t('Full name')} required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field label={t('National ID')}>
            <Input value={form.national_id} onChange={(e) => setForm({ ...form, national_id: e.target.value })} />
          </Field>
          <Field label={t('Department')}>
            <NativeSelect
              value={form.department_id}
              onChange={(e) => setForm({ ...form, department_id: e.target.value, position_id: '' })}
            >
              <option value="">{t('— None —')}</option>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {departments?.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label={t('Position')} hint={form.department_id ? undefined : t('Choose a department first')}>
            <NativeSelect
              value={form.position_id}
              onChange={(e) => setForm({ ...form, position_id: e.target.value })}
              disabled={!form.department_id}
            >
              <option value="">{t('— None —')}</option>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {deptPositions.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </NativeSelect>
          </Field>
          <BranchField value={form.branch_id} onChange={(branch_id) => setForm({ ...form, branch_id })} hint={t('The salary is recorded for this branch')} />
          <Field label={t('Hire date')}>
            <Input type="date" value={form.hire_date} onChange={(e) => setForm({ ...form, hire_date: e.target.value })} />
          </Field>
          <Field label={t('Monthly base salary')} required hint={t('Used by payroll every month')}>
            <Input
              type="number" min="0" step="0.01" placeholder="e.g. 7000.00"
              value={form.base_salary}
              onChange={(e) => setForm({ ...form, base_salary: e.target.value })}
              required
            />
          </Field>
          <Field label={t('Status')} hint={t('Only active employees are included in payroll')}>
            <NativeSelect
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as EmployeeForm['status'] })}
            >
              <option value="active">{t('Active')}</option>
              <option value="inactive">{t('Inactive')}</option>
              <option value="terminated">{t('Terminated')}</option>
            </NativeSelect>
          </Field>
        </FormPanel>
      )}

      <ListFilters list={list} exportName="employees" placeholder={t('Name or national ID')}>
        <FilterSelect list={list} name="status" all={t('All statuses')} values={['active', 'inactive', 'terminated']} />
        <FilterSelect list={list} name="department_id" all={t('All departments')}
          options={(departments ?? []).map((d: { id: number; name: string }) => ({ value: d.id, label: d.name }))} />
        {!!branches?.length && (
          <FilterSelect list={list} name="branch_id" all={t('All branches')} options={branches.map((b) => ({ value: b.id, label: b.name }))} />
        )}
      </ListFilters>

      {employees.isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Name')}</TableHead>
                <TableHead>{t('Department')}</TableHead>
                <TableHead>{t('Position')}</TableHead>
                <TableHead>{t('Base Salary')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {employees.data?.data.length ? (
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                employees.data.data.map((emp: any) => (
                  <TableRow key={emp.id}>
                    <TableCell className="font-medium">
                      <Link href={`/hr/employees/${emp.id}`} className="hover:underline">
                        {emp.name}
                      </Link>
                    </TableCell>
                    <TableCell>{emp.department?.name ?? '—'}</TableCell>
                    <TableCell>{emp.position?.name ?? '—'}</TableCell>
                    <TableCell>{formatCents(emp.base_salary)}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[emp.status] ?? 'secondary'}>
                        {term(emp.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-end space-x-2 whitespace-nowrap">
                      <Link
                        href={`/hr/employees/${emp.id}`}
                        className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                      >
                        {t('View')}
                      </Link>
                      <PermissionGate permission="edit-hr">
                        <Button variant="outline" size="sm" onClick={() => openEdit(emp)}>
                          {t('Edit')}
                        </Button>
                      </PermissionGate>
                      <PermissionGate permission="delete-hr">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => handleDelete(emp.id, emp.name)}
                          disabled={deleteMutation.isPending}
                        >
                          {t('Delete')}
                        </Button>
                      </PermissionGate>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    {list.filtered ? t('Nothing matches the filters.') : t('No employees yet. Click “+ New Employee” to add the first one.')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={employees} />
    </div>
  );
}
