'use client';

import { useState } from 'react';
import { usePayrolls, usePayroll, useRunPayroll, useApprovePayroll } from '@/lib/hooks/useHR';
import { formatCents } from '@/lib/utils/money';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Field, NativeSelect, apiError } from '@/components/forms';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function PayrollPage() {
  const now = new Date();
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [year, setYear]   = useState(String(now.getFullYear()));
  const [selected, setSelected] = useState<number | null>(null);

  const { data: runs, isLoading } = usePayrolls();
  const { data: run } = usePayroll(selected ?? 0);
  const runPayroll = useRunPayroll();
  const approve    = useApprovePayroll();

  const items: any[] = run?.items ?? run?.payroll_items ?? [];
  const net = items.reduce((sum, i) => sum + (i.type === 'deduction' ? -i.amount : i.amount), 0);

  function handleRun(e: React.FormEvent) {
    e.preventDefault();
    runPayroll.mutate({ month: Number(month), year: Number(year) }, {
      onSuccess: (created: any) => {
        toast.success('Payroll calculated — review it, then approve');
        setSelected(created?.id ?? null);
      },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  function handleApprove() {
    if (!run) return;
    if (!confirm(`Approve payroll for ${MONTHS[run.month - 1]} ${run.year}?\n\nThis records ${formatCents(net)} as salaries paid from Cash and cannot be undone.`)) return;
    approve.mutate(run.id, {
      onSuccess: () => toast.success('Payroll approved and posted to accounting'),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Payroll</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Step 1: calculate the month. Step 2: review each employee’s amount. Step 3: approve — the salaries are then recorded as paid.
        </p>
      </div>

      <form onSubmit={handleRun} className="border rounded-xl p-6 bg-muted/20 flex flex-wrap items-end gap-3">
        <Field label="Month">
          <NativeSelect value={month} onChange={(e) => setMonth(e.target.value)} className="w-40">
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Year">
          <Input type="number" min="2000" className="w-28" value={year} onChange={(e) => setYear(e.target.value)} />
        </Field>
        <Button type="submit" disabled={runPayroll.isPending}>
          {runPayroll.isPending ? 'Calculating…' : 'Run Payroll'}
        </Button>
        <p className="text-xs text-muted-foreground basis-full">
          Includes every employee whose status is “active”, using their monthly base salary. Each month can be run once.
        </p>
      </form>

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <div className="border rounded-lg overflow-hidden h-fit">
          <Table>
            <TableHeader>
              <TableRow><TableHead>Period</TableHead><TableHead>Status</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={2} className="text-muted-foreground">Loading…</TableCell></TableRow>
              ) : runs?.length ? runs.map((r: any) => (
                <TableRow
                  key={r.id}
                  onClick={() => setSelected(r.id)}
                  className={`cursor-pointer ${selected === r.id ? 'bg-muted' : ''}`}
                >
                  <TableCell className="font-medium">{MONTHS[r.month - 1]} {r.year}</TableCell>
                  <TableCell>
                    <Badge variant={r.status === 'approved' ? 'default' : 'secondary'}>{r.status}</Badge>
                  </TableCell>
                </TableRow>
              )) : (
                <TableRow><TableCell colSpan={2} className="text-center text-muted-foreground py-6">No payroll runs yet.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <div>
          {!run ? (
            <p className="text-sm text-muted-foreground">Select a payroll run to see its details.</p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="font-semibold text-lg">
                  {MONTHS[run.month - 1]} {run.year}{' '}
                  <Badge variant={run.status === 'approved' ? 'default' : 'secondary'}>{run.status}</Badge>
                </h2>
                {run.status === 'draft' && (
                  <Button onClick={handleApprove} disabled={approve.isPending}>Approve &amp; Pay</Button>
                )}
              </div>
              <div className="border rounded-lg overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Item</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.length ? items.map((i) => (
                      <TableRow key={i.id}>
                        <TableCell className="font-medium">{i.employee?.name ?? `#${i.employee_id}`}</TableCell>
                        <TableCell className="text-muted-foreground">{i.description}</TableCell>
                        <TableCell className={`text-right ${i.type === 'deduction' ? 'text-destructive' : ''}`}>
                          {i.type === 'deduction' ? '−' : ''}{formatCents(i.amount)}
                        </TableCell>
                      </TableRow>
                    )) : (
                      <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-6">No active employees were found for this run.</TableCell></TableRow>
                    )}
                    <TableRow className="font-semibold bg-muted/40">
                      <TableCell colSpan={2}>Total to pay</TableCell>
                      <TableCell className="text-right">{formatCents(net)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
