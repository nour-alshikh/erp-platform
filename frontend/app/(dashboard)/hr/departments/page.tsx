'use client';

import { useState } from 'react';
import {
  useDepartments, useCreateDepartment, useDeleteDepartment,
  usePositions, useCreatePosition, useDeletePosition,
} from '@/lib/hooks/useHR';
import { confirm } from '@/components/ui/confirm';
import { t } from '@/lib/i18n';
import { formatNumber } from '@/lib/utils/money';
import { Button } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Input } from '@/components/ui/input';
import { SelectField, apiError } from '@/components/forms';
import { toast } from 'sonner';
import { PageTabs } from '@/components/ui/tabs';
import { Icon } from '@/components/ui/icon';
import { LocalTable } from '@/components/DataTable';
import { usePermissions } from '@/lib/hooks/usePermissions';

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function DepartmentsPage() {
  const { hasPermission } = usePermissions();
  const { data: departments } = useDepartments();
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

  async function removeDept(id: number, name: string) {
    if (!(await confirm({ title: t('Delete department “{name}”?', { name }), text: t('This cannot be undone.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
    deleteDept.mutate(id, {
      onSuccess: () => toast.success(t('Department deleted')),
      onError: (err) => toast.error(apiError(err, t('Cannot delete this department'))),
    });
  }

  async function removePos(id: number, name: string) {
    if (!(await confirm({ title: t('Delete position “{name}”?', { name }), text: t('This cannot be undone.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
    deletePos.mutate(id, {
      onSuccess: () => toast.success(t('Position deleted')),
      onError: (err) => toast.error(apiError(err, t('Cannot delete this position'))),
    });
  }

  return (
    <div className="max-w-4xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t('Departments & Positions')}</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {t('Departments group your employees (e.g. Sales, Warehouse). Positions are job titles inside a department.')}
        </p>
      </div>

      <PageTabs label={t('Departments & Positions')} tabs={[
        {
          name: 'departments', label: t('Departments'), icon: 'account_tree', count: departments?.length,
          content: (
            <div className="space-y-4">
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
              <LocalTable
                plain rows={departments} empty={t('No departments yet.')}
                columns={[
                  { label: t('Name'), value: (d: any) => d.name, cell: (d) => <span className="font-medium">{d.name}</span> },
                  { label: t('Employees'), value: (d) => d.employees_count, end: true, cell: (d) => formatNumber(d.employees_count ?? 0) },
                ]}
                actions={(d) => [hasPermission('delete-hr') && { icon: 'delete', label: t('Delete'), danger: true, pending: deleteDept.isPending, onSelect: () => removeDept(d.id, d.name) }]}
              />
            </div>
          ),
        },
        {
          name: 'positions', label: t('Positions'), icon: 'groups', count: positions?.length,
          content: (
            <div className="space-y-4">
              <PermissionGate permission="create-hr">
                <form onSubmit={addPosition} className="flex gap-2">
                  <SelectField value={posDept} onChange={(e) => setPosDept(e.target.value)} required className="max-w-[45%]">
                    <option value="">{t('Department…')}</option>
                    {departments?.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </SelectField>
                  <Input
                    placeholder={t('Job title')}
                    value={posName}
                    onChange={(e) => setPosName(e.target.value)}
                    required
                  />
                  <Button type="submit" loading={createPos.isPending}><Icon name="add_circle" />{t('Add')}</Button>
                </form>
              </PermissionGate>
              <LocalTable
                plain rows={positions} empty={t('No positions yet.')}
                columns={[
                  { label: t('Title'), value: (p: any) => p.name, cell: (p) => <span className="font-medium">{p.name}</span> },
                  { label: t('Department'), value: (p) => p.department?.name, card: 'subtitle', cell: (p) => p.department?.name },
                ]}
                actions={(p) => [hasPermission('delete-hr') && { icon: 'delete', label: t('Delete'), danger: true, pending: deletePos.isPending, onSelect: () => removePos(p.id, p.name) }]}
              />
            </div>
          ),
        },
      ]} />
    </div>
  );
}
