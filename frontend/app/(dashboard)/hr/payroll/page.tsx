'use client';

import { Presence } from '@/components/ui/presence';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { usePayroll, usePayrolls, usePayrollSettings, useRunPayroll } from '@/lib/hooks/useHR';
import { monthName, monthNames } from '@/lib/utils/dates';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Field, SelectField, apiError } from '@/components/forms';
import { PayrollRunDetails } from '@/components/hr/PayrollRunDetails';
import { PayrollSettingsForm } from '@/components/hr/PayrollSettingsForm';
import { FilterSelect } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/ui/icon';
import { cardStyles } from '@/components/ui/card';
import { DataTable } from '@/components/DataTable';
import { ButtonSkeleton, TableSkeleton, TextSkeleton, Waiting } from '@/components/ui/skeletons';

/** ?run= opens a month: the payslip links back with it. */
export default function PayrollPage() {
  const searchParams = useSearchParams();
  const now = new Date();
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [selected, setSelected] = useState(Number(searchParams.get('run') ?? 0));
  const [showSettings, setShowSettings] = useState(false);

  const list = useListState('status');
  const runs = usePayrolls(list.filters);
  const { data: run, isLoading: opening } = usePayroll(selected);
  const { data: settings } = usePayrollSettings();
  const runPayroll = useRunPayroll();

  function handleRun(e: React.FormEvent) {
    e.preventDefault();
    runPayroll.mutate({ month: Number(month), year: Number(year) }, {
      onSuccess: (created) => {
        toast.success(t('Payroll calculated — review it, then approve'));
        setSelected(created.id);
      },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{t('Payroll')}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t('Step 1: calculate the month. Step 2: review it and add bonuses, overtime or penalties. Step 3: approve — the salaries are then recorded as paid.')}
          </p>
        </div>
        {settings && <Button variant="outline" onClick={() => setShowSettings(!showSettings)}><Icon name="settings" />{t('Settings')}</Button>}
      </div>

      <Presence>{showSettings && settings && <PayrollSettingsForm settings={settings} onClose={() => setShowSettings(false)} />}</Presence>

      <form onSubmit={handleRun} className={cn(cardStyles, 'flex flex-wrap items-end gap-3 p-5')}>
        <Field name="month" label={t('Month')}>
          <SelectField value={month} onChange={(e) => setMonth(e.target.value)} className="w-40">
            {monthNames().map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </SelectField>
        </Field>
        <Field name="year" label={t('Year')}>
          <Input type="number" min="2000" className="w-28" value={year} onChange={(e) => setYear(e.target.value)} />
        </Field>
        <Button type="submit" loading={runPayroll.isPending}><Icon name="calculate" />{runPayroll.isPending ? t('Calculating…') : t('Run Payroll')}</Button>
        <p className="text-xs text-muted-foreground basis-full">
          {t('Includes every employee whose status is “active”. Insurance, tax, absence and advances are calculated for you. Each month can be run once.')}
        </p>
      </form>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[210px_minmax(0,1fr)]">
        <div className="space-y-2">
          <FilterSelect list={list} name="status" all={t('All statuses')} values={['draft', 'approved']} className="w-full" />
          <DataTable
            plain cards={false} list={list} query={runs} empty={t('No payroll runs yet.')} rowClassName={(r) => (selected === r.id ? 'bg-accent' : undefined)}
            columns={[
              { label: t('Period'), sort: 'period', cell: (r) => <button type="button" aria-pressed={selected === r.id} onClick={() => setSelected(r.id)} className="cursor-pointer font-medium text-brand underline-offset-4 hover:underline">{monthName(r)}</button> },
              { label: t('Status'), cell: (r) => <StatusBadge status={r.status} /> },
            ]}
          />
        </div>

        {run ? <PayrollRunDetails key={run.id} run={run} />
          : opening ? (
            <Waiting className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><TextSkeleton line="h-7" className="h-5 w-44" /><ButtonSkeleton className="w-32" /></div>
              <TableSkeleton cols="ttna" foot />
            </Waiting>
          ) : <p className="text-sm text-muted-foreground">{t('Select a payroll run to see its details.')}</p>}
      </div>
    </div>
  );
}
