'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import type { PayrollAddition, PayrollItem, PayrollRun } from '@/lib/api/hr';
import { useAddPayrollItem, useApprovePayroll, useRecalculatePayroll, useRemovePayrollItem } from '@/lib/hooks/useHR';
import { monthName } from '@/lib/utils/dates';
import { formatCents, toCents } from '@/lib/utils/money';
import { Field, FormPanel, NativeSelect, apiError } from '@/components/forms';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const ADDITIONS: Record<PayrollAddition, string> = {
  bonus: 'Bonus (+)',
  overtime: 'Overtime (+)',
  penalty: 'Penalty (−)',
  advance: 'Advance repayment (−)',
};

const netOf = (items: PayrollItem[]) => items.reduce((sum, i) => sum + (i.type === 'deduction' ? -i.amount : i.amount), 0);

const onError = (err: unknown) => { toast.error(apiError(err)); };

export function PayrollRunDetails({ run }: { run: PayrollRun }) {
  const [adding, setAdding] = useState<{ id: number; name: string } | null>(null);
  const recalculate = useRecalculatePayroll();
  const removeItem = useRemovePayrollItem();
  const isDraft = run.status === 'draft';

  const items = run.items ?? [];
  const employees = Array.from(new Set(items.map((i) => i.employee_id))).map((id) => {
    const own = items.filter((i) => i.employee_id === id);
    return { id, name: own[0].employee?.name ?? `#${id}`, items: own };
  }).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="font-semibold text-lg">
          {monthName(run)} <Badge variant={isDraft ? 'secondary' : 'default'}>{run.status}</Badge>
        </h2>
        {isDraft && (
          <Button variant="outline" disabled={recalculate.isPending}
            onClick={() => recalculate.mutate(run.id, { onSuccess: () => toast.success('Payroll recalculated'), onError })}>
            {recalculate.isPending ? 'Calculating…' : 'Recalculate'}
          </Button>
        )}
      </div>

      {isDraft && adding && <AddItemForm key={adding.id} runId={run.id} employee={adding} onClose={() => setAdding(null)} />}

      <div className="border rounded-lg overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead>Items</TableHead>
              <TableHead className="text-right">Net salary</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {employees.map((employee) => (
              <TableRow key={employee.id} className="align-top">
                <TableCell className="font-medium">{employee.name}</TableCell>
                <TableCell>
                  {employee.items.map((i) => (
                    <div key={i.id} className="flex items-center gap-2 text-sm">
                      <span className="w-40 truncate text-muted-foreground" title={i.description}>{i.description}</span>
                      <span className={`w-20 text-right ${i.type === 'deduction' ? 'text-destructive' : ''}`}>
                        {i.type === 'deduction' ? '−' : ''}{formatCents(i.amount)}
                      </span>
                      {isDraft && !i.is_auto && (
                        <button type="button" aria-label={`Remove ${i.description}`} disabled={removeItem.isPending}
                          className="text-muted-foreground hover:text-destructive text-lg leading-none"
                          onClick={() => removeItem.mutate({ id: run.id, itemId: i.id }, { onError })}>×</button>
                      )}
                    </div>
                  ))}
                </TableCell>
                <TableCell className="text-right font-semibold">{formatCents(netOf(employee.items))}</TableCell>
                <TableCell className="text-right space-x-1">
                  {isDraft && <Button size="sm" variant="outline" onClick={() => setAdding(employee)}>Add / deduct</Button>}
                  <Link href={`/hr/payroll/${run.id}/payslips/${employee.id}`} className={buttonVariants({ size: 'sm', variant: 'ghost' })}>Payslip</Link>
                </TableCell>
              </TableRow>
            ))}
            {!employees.length && (
              <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-6">No active employees were found for this run.</TableCell></TableRow>
            )}
            <TableRow className="font-semibold bg-muted/40">
              <TableCell colSpan={2}>{isDraft ? 'Total to pay' : `Paid from ${run.paid_from === 'bank' ? 'bank' : 'cash'}`}</TableCell>
              <TableCell className="text-right">{formatCents(netOf(items))}</TableCell>
              <TableCell />
            </TableRow>
          </TableBody>
        </Table>
      </div>

      {isDraft && employees.length > 0 && <ApproveForm run={run} net={netOf(items)} />}
    </div>
  );
}

function AddItemForm({ runId, employee, onClose }: { runId: number; employee: { id: number; name: string }; onClose: () => void }) {
  const add = useAddPayrollItem();
  const [category, setCategory] = useState<PayrollAddition>('bonus');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const isAdvance = category === 'advance';

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    add.mutate({ id: runId, data: { employee_id: employee.id, category, amount: toCents(amount), description: description || undefined } }, {
      onSuccess: () => { toast.success(`${employee.name} updated`); onClose(); },
      onError,
    });
  }

  return (
    <FormPanel title={`Add or deduct — ${employee.name}`} onSubmit={handleSubmit} onCancel={onClose} pending={add.isPending}>
      <Field label="Type" required hint={isAdvance ? 'Replaces the calculated repayment. Enter 0 to skip it this month.' : undefined}>
        <NativeSelect value={category} onChange={(e) => setCategory(e.target.value as PayrollAddition)}>
          {(Object.keys(ADDITIONS) as PayrollAddition[]).map((key) => <option key={key} value={key}>{ADDITIONS[key]}</option>)}
        </NativeSelect>
      </Field>
      <Field label="Amount" required>
        <Input type="number" min={isAdvance ? '0' : '0.01'} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
      </Field>
      <Field label="Description" className="sm:col-span-2" hint="Shown on the payslip">
        <Input value={description} maxLength={255} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. 12 overtime hours" />
      </Field>
    </FormPanel>
  );
}

function ApproveForm({ run, net }: { run: PayrollRun; net: number }) {
  const approve = useApprovePayroll();
  const [paidFrom, setPaidFrom] = useState<'cash' | 'bank'>('cash');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!confirm(`Approve payroll for ${monthName(run)}?\n\nThis records ${formatCents(net)} as salaries paid from ${paidFrom} and cannot be undone.`)) return;
    approve.mutate({ id: run.id, paidFrom }, {
      onSuccess: () => toast.success('Payroll approved and posted to accounting'),
      onError,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-end gap-3">
      <Field label="Pay from" className="w-44">
        <NativeSelect value={paidFrom} onChange={(e) => setPaidFrom(e.target.value as 'cash' | 'bank')}>
          <option value="cash">1010 Cash</option>
          <option value="bank">1015 Bank</option>
        </NativeSelect>
      </Field>
      <Button type="submit" disabled={approve.isPending}>Approve &amp; Pay</Button>
    </form>
  );
}
