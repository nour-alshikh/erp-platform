'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEmployees, useDeleteEmployee, useDepartments, usePositions } from '@/lib/hooks/useHR';
import { hrApi, type EmployeePayload } from '@/lib/api/hr';
import { formatCents, toCents } from '@/lib/utils/money';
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
  hire_date: string;
  base_salary: string;
  status: 'active' | 'inactive' | 'terminated';
}

const emptyForm: EmployeeForm = {
  name: '', national_id: '', department_id: '', position_id: '', hire_date: '', base_salary: '', status: 'active',
};

export default function EmployeesPage() {
  const qc = useQueryClient();
  const { data: employees, isLoading } = useEmployees();
  const { data: departments } = useDepartments();
  const { data: positions } = usePositions();
  const deleteMutation = useDeleteEmployee();

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<EmployeeForm>(emptyForm);

  const save = useMutation({
    mutationFn: (payload: EmployeePayload) =>
      editingId ? hrApi.updateEmployee(editingId, payload) : hrApi.createEmployee(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employees'] });
      toast.success(editingId ? 'Employee updated' : 'Employee added');
      setShowForm(false);
    },
    onError: (e) => toast.error(apiError(e, 'Failed to save employee')),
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
      hire_date:     form.hire_date || null,
      base_salary:   toCents(form.base_salary || '0'),
      status:        form.status,
    });
  }

  function handleDelete(id: number, name: string) {
    if (!confirm(`Delete ${name}?`)) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success('Employee deleted'),
      onError:   () => toast.error('Failed to delete employee'),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-2xl font-bold">Employees</h1>
        <div className="flex gap-2">
          <Link href="/hr/departments" className={buttonVariants({ variant: 'outline' })}>
            Departments &amp; Positions
          </Link>
          <PermissionGate permission="create-hr">
            <Button onClick={openCreate}>+ New Employee</Button>
          </PermissionGate>
        </div>
      </div>

      {showForm && (
        <FormPanel
          title={editingId ? 'Edit Employee' : 'New Employee'}
          onSubmit={handleSubmit}
          onCancel={() => setShowForm(false)}
          submitLabel={editingId ? 'Update' : 'Add Employee'}
          pending={save.isPending}
        >
          <Field label="Full name" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field label="National ID">
            <Input value={form.national_id} onChange={(e) => setForm({ ...form, national_id: e.target.value })} />
          </Field>
          <Field label="Department">
            <NativeSelect
              value={form.department_id}
              onChange={(e) => setForm({ ...form, department_id: e.target.value, position_id: '' })}
            >
              <option value="">— None —</option>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {departments?.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Position" hint={form.department_id ? undefined : 'Choose a department first'}>
            <NativeSelect
              value={form.position_id}
              onChange={(e) => setForm({ ...form, position_id: e.target.value })}
              disabled={!form.department_id}
            >
              <option value="">— None —</option>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {deptPositions.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Hire date">
            <Input type="date" value={form.hire_date} onChange={(e) => setForm({ ...form, hire_date: e.target.value })} />
          </Field>
          <Field label="Monthly base salary" required hint="Used by payroll every month">
            <Input
              type="number" min="0" step="0.01" placeholder="e.g. 7000.00"
              value={form.base_salary}
              onChange={(e) => setForm({ ...form, base_salary: e.target.value })}
              required
            />
          </Field>
          <Field label="Status" hint="Only active employees are included in payroll">
            <NativeSelect
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as EmployeeForm['status'] })}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="terminated">Terminated</option>
            </NativeSelect>
          </Field>
        </FormPanel>
      )}

      {isLoading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Position</TableHead>
                <TableHead>Base Salary</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {employees?.length ? (
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                employees.map((emp: any) => (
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
                        {emp.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right space-x-2 whitespace-nowrap">
                      <Link
                        href={`/hr/employees/${emp.id}`}
                        className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                      >
                        View
                      </Link>
                      <PermissionGate permission="edit-hr">
                        <Button variant="outline" size="sm" onClick={() => openEdit(emp)}>
                          Edit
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
                          Delete
                        </Button>
                      </PermissionGate>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    No employees yet. Click “+ New Employee” to add the first one.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
