'use client';

import { useState } from 'react';
import {
  useDepartments, useCreateDepartment, useDeleteDepartment,
  usePositions, useCreatePosition, useDeletePosition,
} from '@/lib/hooks/useHR';
import { Button } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Input } from '@/components/ui/input';
import { NativeSelect, apiError } from '@/components/forms';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';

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
      onSuccess: () => { toast.success('Department added'); setDeptName(''); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  function addPosition(e: React.FormEvent) {
    e.preventDefault();
    createPos.mutate({ name: posName, department_id: Number(posDept) }, {
      onSuccess: () => { toast.success('Position added'); setPosName(''); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  function removeDept(id: number, name: string) {
    if (!confirm(`Delete department “${name}”?`)) return;
    deleteDept.mutate(id, {
      onSuccess: () => toast.success('Department deleted'),
      onError: (err) => toast.error(apiError(err, 'Cannot delete this department')),
    });
  }

  function removePos(id: number, name: string) {
    if (!confirm(`Delete position “${name}”?`)) return;
    deletePos.mutate(id, {
      onSuccess: () => toast.success('Position deleted'),
      onError: (err) => toast.error(apiError(err, 'Cannot delete this position')),
    });
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Departments &amp; Positions</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Departments group your employees (e.g. Sales, Warehouse). Positions are job titles inside a department.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Departments */}
        <section className="space-y-3">
          <h2 className="font-semibold">Departments</h2>
          <PermissionGate permission="create-hr">
            <form onSubmit={addDepartment} className="flex gap-2">
              <Input
                placeholder="New department name"
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                required
              />
              <Button type="submit" disabled={createDept.isPending}>Add</Button>
            </form>
          </PermissionGate>
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead className="text-right">Employees</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={3} className="text-muted-foreground">Loading…</TableCell></TableRow>
                ) : departments?.length ? departments.map((d: any) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.name}</TableCell>
                    <TableCell className="text-right">{d.employees_count ?? 0}</TableCell>
                    <TableCell className="text-right">
                      <PermissionGate permission="delete-hr">
                        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive"
                          onClick={() => removeDept(d.id, d.name)}>Delete</Button>
                      </PermissionGate>
                    </TableCell>
                  </TableRow>
                )) : (
                  <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-6">No departments yet.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </section>

        {/* Positions */}
        <section className="space-y-3">
          <h2 className="font-semibold">Positions</h2>
          <PermissionGate permission="create-hr">
            <form onSubmit={addPosition} className="flex gap-2">
              <NativeSelect value={posDept} onChange={(e) => setPosDept(e.target.value)} required className="max-w-[45%]">
                <option value="">Department…</option>
                {departments?.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </NativeSelect>
              <Input
                placeholder="Job title"
                value={posName}
                onChange={(e) => setPosName(e.target.value)}
                required
              />
              <Button type="submit" disabled={createPos.isPending}>Add</Button>
            </form>
          </PermissionGate>
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {positions?.length ? positions.map((p: any) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell>{p.department?.name ?? '—'}</TableCell>
                    <TableCell className="text-right">
                      <PermissionGate permission="delete-hr">
                        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive"
                          onClick={() => removePos(p.id, p.name)}>Delete</Button>
                      </PermissionGate>
                    </TableCell>
                  </TableRow>
                )) : (
                  <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-6">No positions yet.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </section>
      </div>
    </div>
  );
}
