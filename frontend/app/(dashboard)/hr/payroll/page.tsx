'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { usePayroll, usePayrolls, usePayrollSettings, useRunPayroll } from '@/lib/hooks/useHR';
import { MONTHS, monthName } from '@/lib/utils/dates';
import { Field, NativeSelect, apiError } from '@/components/forms';
import { PayrollRunDetails } from '@/components/hr/PayrollRunDetails';
import { PayrollSettingsForm } from '@/components/hr/PayrollSettingsForm';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

/** ?run= opens a month: the payslip links back with it. */
export default function PayrollPage() {
  const searchParams = useSearchParams();
  const now = new Date();
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [selected, setSelected] = useState(Number(searchParams.get('run') ?? 0));
  const [showSettings, setShowSettings] = useState(false);

  const { data: runs, isLoading } = usePayrolls();
  const { data: run } = usePayroll(selected);
  const { data: settings } = usePayrollSettings();
  const runPayroll = useRunPayroll();

  function handleRun(e: React.FormEvent) {
    e.preventDefault();
    runPayroll.mutate({ month: Number(month), year: Number(year) }, {
      onSuccess: (created) => {
        toast.success('Payroll calculated — review it, then approve');
        setSelected(created.id);
      },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Payroll</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Step 1: calculate the month. Step 2: review it and add bonuses, overtime or penalties. Step 3: approve — the salaries are then recorded as paid.
          </p>
        </div>
        {settings && <Button variant="outline" onClick={() => setShowSettings(!showSettings)}>Settings</Button>}
      </div>

      {showSettings && settings && <PayrollSettingsForm settings={settings} onClose={() => setShowSettings(false)} />}

      <form onSubmit={handleRun} className="border rounded-xl p-6 bg-muted/20 flex flex-wrap items-end gap-3">
        <Field label="Month">
          <NativeSelect value={month} onChange={(e) => setMonth(e.target.value)} className="w-40">
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Year">
          <Input type="number" min="2000" className="w-28" value={year} onChange={(e) => setYear(e.target.value)} />
        </Field>
        <Button type="submit" disabled={runPayroll.isPending}>{runPayroll.isPending ? 'Calculating…' : 'Run Payroll'}</Button>
        <p className="text-xs text-muted-foreground basis-full">
          Includes every employee whose status is “active”. Insurance, tax, absence and advances are calculated for you. Each month can be run once.
        </p>
      </form>

      <div className="grid gap-6 xl:grid-cols-[210px_minmax(0,1fr)]">
        <div className="border rounded-lg overflow-hidden h-fit">
          <Table>
            <TableHeader>
              <TableRow><TableHead>Period</TableHead><TableHead>Status</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <TableRow><TableCell colSpan={2} className="text-muted-foreground">Loading…</TableCell></TableRow>}
              {runs?.map((r) => (
                <TableRow key={r.id} onClick={() => setSelected(r.id)} className={`cursor-pointer ${selected === r.id ? 'bg-muted' : ''}`}>
                  <TableCell className="font-medium">{monthName(r)}</TableCell>
                  <TableCell><Badge variant={r.status === 'draft' ? 'secondary' : 'default'}>{r.status}</Badge></TableCell>
                </TableRow>
              ))}
              {runs?.length === 0 && (
                <TableRow><TableCell colSpan={2} className="text-center text-muted-foreground py-6">No payroll runs yet.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {run ? <PayrollRunDetails key={run.id} run={run} />
          : <p className="text-sm text-muted-foreground">Select a payroll run to see its details.</p>}
      </div>
    </div>
  );
}
