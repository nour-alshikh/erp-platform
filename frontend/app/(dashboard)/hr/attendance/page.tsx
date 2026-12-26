'use client';

import { useState } from 'react';
import { useEmployeeOptions, useAttendance, useClockIn, useClockOut, useManualAttendance } from '@/lib/hooks/useHR';
import { t, term } from '@/lib/i18n';
import { formatDate, formatTime } from '@/lib/utils/dates';
import { Button } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Input } from '@/components/ui/input';
import { Field, FormPanel, SelectField, apiError, today } from '@/components/forms';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow, TableEmpty,
} from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';

export default function AttendancePage() {
  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [month, setMonth] = useState(() => today().slice(0, 7));

  const { data: employees } = useEmployeeOptions();
  const { data: attendance, isLoading } = useAttendance(employeeId ?? 0, month);
  const clockIn  = useClockIn();
  const clockOut = useClockOut();
  const manual   = useManualAttendance();
  const [showManual, setShowManual] = useState(false);
  const [manualForm, setManualForm] = useState({ date: today(), clock_in: '09:00', clock_out: '17:00', type: 'present' });

  function punch(kind: 'in' | 'out') {
    if (!employeeId) return;
    const m = kind === 'in' ? clockIn : clockOut;
    m.mutate(employeeId, {
      onSuccess: () => toast.success(kind === 'in' ? t('Clocked in') : t('Clocked out')),
      onError: (e) => toast.error(apiError(e)),
    });
  }

  function submitManual(e: React.FormEvent) {
    e.preventDefault();
    if (!employeeId) return;
    const timed = manualForm.type === 'present';
    manual.mutate({
      employee_id: employeeId,
      date: manualForm.date,
      type: manualForm.type,
      clock_in:  timed ? manualForm.clock_in || null : null,
      clock_out: timed ? manualForm.clock_out || null : null,
    }, {
      onSuccess: () => { toast.success(t('Attendance recorded')); setShowManual(false); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('Attendance')}</h1>

      <div className="flex gap-3 items-center">
        <SelectField
          className="w-56"
          value={employeeId ?? ''}
          onChange={(e) => setEmployeeId(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">{t('Select employee')}</option>
          {employees?.map((emp: any) => (
            <option key={emp.id} value={emp.id}>{emp.name}</option>
          ))}
        </SelectField>

        <Input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="w-44"
        />

        {employeeId && (
          <div className="flex gap-2 ms-auto flex-wrap">
            <PermissionGate permission="create-hr">
              <Button onClick={() => punch('in')} pending={clockIn.isPending}><Icon name="login" />{t('Clock In')}</Button>
            </PermissionGate>
            <PermissionGate permission="create-hr">
              <Button variant="outline" onClick={() => punch('out')} pending={clockOut.isPending}><Icon name="logout" />{t('Clock Out')}</Button>
            </PermissionGate>
            <PermissionGate permission="manage-employees">
              <Button variant="ghost" onClick={() => setShowManual((v) => !v)}><Icon name="edit_note" />{t('Manual Entry')}</Button>
            </PermissionGate>
          </div>
        )}
      </div>

      {employeeId && showManual && (
        <FormPanel title={t('Manual attendance entry')} onSubmit={submitManual} onCancel={() => setShowManual(false)} pending={manual.isPending}>
          <Field name="date" label={t('Date')} required>
            <Input type="date" value={manualForm.date} onChange={(e) => setManualForm({ ...manualForm, date: e.target.value })} required />
          </Field>
          <Field name="type" label={t('Type')} required>
            <SelectField value={manualForm.type} onChange={(e) => setManualForm({ ...manualForm, type: e.target.value })}>
              <option value="present">{t('Present')}</option>
              <option value="absent">{t('Absent')}</option>
              <option value="leave">{t('On leave')}</option>
            </SelectField>
          </Field>
          {manualForm.type === 'present' && (
            <>
              <Field name="clock_in" label={t('Clock in')}>
                <Input type="time" value={manualForm.clock_in} onChange={(e) => setManualForm({ ...manualForm, clock_in: e.target.value })} />
              </Field>
              <Field name="clock_out" label={t('Clock out')}>
                <Input type="time" value={manualForm.clock_out} onChange={(e) => setManualForm({ ...manualForm, clock_out: e.target.value })} />
              </Field>
            </>
          )}
        </FormPanel>
      )}

      {!employeeId ? (
        <p className="text-muted-foreground text-sm">{t('Select an employee to view attendance.')}</p>
      ) : isLoading ? (
        <TableSkeleton />
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Date')}</TableHead>
                <TableHead>{t('Clock In')}</TableHead>
                <TableHead>{t('Clock Out')}</TableHead>
                <TableHead>{t('Type')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {attendance?.length ? (
                attendance.map((a: any) => (
                  <TableRow key={a.id}>
                    <TableCell>{formatDate(a.date)}</TableCell>
                    <TableCell>{formatTime(a.clock_in)}</TableCell>
                    <TableCell>{formatTime(a.clock_out)}</TableCell>
                    <TableCell>
                      <Badge variant={a.type === 'present' ? 'default' : 'secondary'}>
                        {term(a.type)}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableEmpty colSpan={4}>
                    {t('No records for this period.')}
                  </TableEmpty>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
