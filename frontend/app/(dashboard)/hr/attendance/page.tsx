'use client';

import { useState } from 'react';
import { useEmployees, useAttendance, useClockIn, useClockOut, useManualAttendance } from '@/lib/hooks/useHR';
import { Button } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Input } from '@/components/ui/input';
import { Field, FormPanel, NativeSelect, apiError, today } from '@/components/forms';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export default function AttendancePage() {
  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const { data: employees } = useEmployees();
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
      onSuccess: () => toast.success(kind === 'in' ? 'Clocked in' : 'Clocked out'),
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
      onSuccess: () => { toast.success('Attendance recorded'); setShowManual(false); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Attendance</h1>

      <div className="flex gap-3 items-center">
        <NativeSelect
          className="w-56"
          defaultValue=""
          onChange={(e) => setEmployeeId(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">Select employee</option>
          {employees?.map((emp: any) => (
            <option key={emp.id} value={emp.id}>{emp.name}</option>
          ))}
        </NativeSelect>

        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="border rounded px-3 py-2 text-sm"
        />

        {employeeId && (
          <div className="flex gap-2 ms-auto flex-wrap">
            <PermissionGate permission="create-hr">
              <Button onClick={() => punch('in')} disabled={clockIn.isPending}>Clock In</Button>
            </PermissionGate>
            <PermissionGate permission="create-hr">
              <Button variant="outline" onClick={() => punch('out')} disabled={clockOut.isPending}>Clock Out</Button>
            </PermissionGate>
            <PermissionGate permission="manage-employees">
              <Button variant="ghost" onClick={() => setShowManual((v) => !v)}>+ Manual Entry</Button>
            </PermissionGate>
          </div>
        )}
      </div>

      {employeeId && showManual && (
        <FormPanel title="Manual attendance entry" onSubmit={submitManual} onCancel={() => setShowManual(false)} pending={manual.isPending}>
          <Field label="Date" required>
            <Input type="date" value={manualForm.date} onChange={(e) => setManualForm({ ...manualForm, date: e.target.value })} required />
          </Field>
          <Field label="Type" required>
            <NativeSelect value={manualForm.type} onChange={(e) => setManualForm({ ...manualForm, type: e.target.value })}>
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="leave">On leave</option>
            </NativeSelect>
          </Field>
          {manualForm.type === 'present' && (
            <>
              <Field label="Clock in">
                <Input type="time" value={manualForm.clock_in} onChange={(e) => setManualForm({ ...manualForm, clock_in: e.target.value })} />
              </Field>
              <Field label="Clock out">
                <Input type="time" value={manualForm.clock_out} onChange={(e) => setManualForm({ ...manualForm, clock_out: e.target.value })} />
              </Field>
            </>
          )}
        </FormPanel>
      )}

      {!employeeId ? (
        <p className="text-muted-foreground text-sm">Select an employee to view attendance.</p>
      ) : isLoading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Clock In</TableHead>
                <TableHead>Clock Out</TableHead>
                <TableHead>Type</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {attendance?.length ? (
                attendance.map((a: any) => (
                  <TableRow key={a.id}>
                    <TableCell>{a.date}</TableCell>
                    <TableCell>{a.clock_in ?? '—'}</TableCell>
                    <TableCell>{a.clock_out ?? '—'}</TableCell>
                    <TableCell>
                      <Badge variant={a.type === 'present' ? 'default' : 'secondary'}>
                        {a.type}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                    No records for this period.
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
