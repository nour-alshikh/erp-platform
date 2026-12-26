'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useEmployee, useAttendance } from '@/lib/hooks/useHR';
import { formatCents } from '@/lib/utils/money';
import { t, term } from '@/lib/i18n';
import { formatDate, formatTime, today } from '@/lib/utils/dates';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function EmployeeProfilePage() {
  const { id } = useParams<{ id: string }>();
  const [month, setMonth] = useState(() => today().slice(0, 7));

  const { data: employee, isLoading } = useEmployee(Number(id));
  const { data: attendance } = useAttendance(Number(id), month);

  if (isLoading) return <p className="text-muted-foreground">{t('Loading…')}</p>;
  if (!employee)  return <p>{t('Employee not found.')}</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{employee.name}</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>{t('Details')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {[
              [t('National ID'),  employee.national_id ?? '—'],
              [t('Department'),   employee.department?.name ?? '—'],
              [t('Position'),     employee.position?.name ?? '—'],
              ...(employee.branch ? [[t('Branch'), employee.branch.name]] : []),
              [t('Hire Date'),    formatDate(employee.hire_date)],
              [t('Base Salary'),  formatCents(employee.base_salary)],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between">
                <span className="text-muted-foreground">{label}</span>
                <span>{value}</span>
              </div>
            ))}
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t('Status')}</span>
              <Badge variant={employee.status === 'active' ? 'default' : 'secondary'}>
                {term(employee.status)}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t('Attendance')}</CardTitle>
              <Input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-44"
              />
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-1 text-sm max-h-64 overflow-y-auto">
              {attendance?.length ? (
                attendance.map((a: any) => (
                  <div
                    key={a.id}
                    className="flex justify-between items-center py-1 border-b last:border-0"
                  >
                    <span>{formatDate(a.date)}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground text-xs">
                        {formatTime(a.clock_in)} – {formatTime(a.clock_out)}
                      </span>
                      <Badge variant={a.type === 'present' ? 'default' : 'secondary'} className="text-xs">
                        {term(a.type)}
                      </Badge>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-muted-foreground">{t('No records for this month.')}</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
