'use client';

import { useState } from 'react';
import {
  useDepartments, useCreateDepartment, useDeleteDepartment,
  usePositions, useCreatePosition, useDeletePosition,
} from '@/lib/hooks/useHR';
import { t } from '@/lib/i18n';
import { formatNumber } from '@/lib/utils/money';
import { Button } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Input } from '@/components/ui/input';
import { NativeSelect, apiError } from '@/components/forms';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function DepartmentsPage() {
  const { data: departments, isLoading } = useDepartments();
  const { data: positions } = usePositions();
  const createDept = useCreateDepartment();
  const deleteDept = useDeleteDepartment();
  const createPos  = useCreatePosition();
  const deletePos  = useDeletePosition();

  const [deptName, setDeptName] = useState('');
  const [posName, setPosName]   = useState('');
  const [posDept, setPosDept]   = useState('');

  function addDepartment(e: React.FormEvent) {
    e.preventDefault();
    createDept.mutate({ name: deptName }, {
      onSuccess: () => { toast.success(t('Department added')); setDeptName(''); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  function addPosition(e: React.FormEvent) {
    e.preventDefault();
    createPos.mutate({ name: posName, department_id: Number(posDept) }, {
      onSuccess: () => { toast.success(t('Position added')); setPosName(''); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  function removeDept(id: number, name: string) {
    if (!confirm(t('Delete department “{name}”?', { name }))) return;
    deleteDept.mutate(id, {
      onSuccess: () => toast.success(t('Department deleted')),
      onError: (err) => toast.error(apiError(err, t('Cannot delete this department'))),
    });
  }

  function removePos(id: number, name: string) {
    if (!confirm(t('Delete position “{name}”?', { name }))) return;
    deletePos.mutate(id, {
      onSuccess: () => toast.success(t('Position deleted')),
      onError: (err) => toast.error(apiError(err, t('Cannot delete this position'))),
    });
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">{t('Departments & Positions')}</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {t('Departments group your employees (e.g. Sales, Warehouse). Positions are job titles inside a department.')}
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Departments */}
        <section className="space-y-3">
          <h2 className="font-semibold">{t('Departments')}</h2>
          <PermissionGate permission="create-hr">
            <form onSubmit={addDepartment} className="flex gap-2">
              <Input
                placeholder={t('New department name')}
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                required
              />
              <Button type="submit" loading={createDept.isPending}><Icon name="add_circle" />{t('Add')}</Button>
            </form>
          </PermissionGate>
          <div className="rounded-xl border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('Name')}</TableHead>
                  <TableHead className="text-end">{t('Employees')}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={3} className="text-muted-foreground">{t('Loading…')}</TableCell></TableRow>
                ) : departments?.length ? departments.map((d: any) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.name}</TableCell>
                    <TableCell className="text-end">{formatNumber(d.employees_count ?? 0)}</TableCell>
                    <TableCell className="text-end">
                      <PermissionGate permission="delete-hr">
                        <IconButton icon="delete" label={t('Delete')} variant="danger" onClick={() => removeDept(d.id, d.name)} />
                      </PermissionGate>
                    </TableCell>
                  </TableRow>
                )) : (
                  <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-6">{t('No departments yet.')}</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </section>

        {/* Positions */}
        <section className="space-y-3">
          <h2 className="font-semibold">{t('Positions')}</h2>
          <PermissionGate permission="create-hr">
            <form onSubmit={addPosition} className="flex gap-2">
              <NativeSelect value={posDept} onChange={(e) => setPosDept(e.target.value)} required className="max-w-[45%]">
                <option value="">{t('Department…')}</option>
                {departments?.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </NativeSelect>
              <Input
                placeholder={t('Job title')}
                value={posName}
                onChange={(e) => setPosName(e.target.value)}
                required
              />
              <Button type="submit" loading={createPos.isPending}><Icon name="add_circle" />{t('Add')}</Button>
            </form>
          </PermissionGate>
          <div className="rounded-xl border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('Title')}</TableHead>
                  <TableHead>{t('Department')}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {positions?.length ? positions.map((p: any) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell>{p.department?.name ?? '—'}</TableCell>
                    <TableCell className="text-end">
                      <PermissionGate permission="delete-hr">
                        <IconButton icon="delete" label={t('Delete')} variant="danger" onClick={() => removePos(p.id, p.name)} />
                      </PermissionGate>
                    </TableCell>
                  </TableRow>
                )) : (
                  <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-6">{t('No positions yet.')}</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </section>
      </div>
    </div>
  );
}
