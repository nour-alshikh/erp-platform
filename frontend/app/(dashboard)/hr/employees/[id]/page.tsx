'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useEmployee, useAttendance } from '@/lib/hooks/useHR';
import { formatCents } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { formatDate, formatTime, today } from '@/lib/utils/dates';
import { StatusBadge } from '@/components/ui/status-badge';
import { DateField } from '@/components/ui/date-field';
import { Card } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { Skeleton } from '@/components/ui/skeleton';
import { AmountsSkeleton, ButtonSkeleton, DetailsSkeleton, PageSkeleton } from '@/components/ui/skeletons';

export default function EmployeeProfilePage() {
  const { id } = useParams<{ id: string }>();
  const [month, setMonth] = useState(() => today().slice(0, 7));

  const { data: employee, isLoading } = useEmployee(Number(id));
  const { data: attendance } = useAttendance(Number(id), month);

  if (isLoading) return (
    <PageSkeleton>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card title={t('Details')} action={<Skeleton className="h-6 w-16" />}><DetailsSkeleton count={6} columns={2} /></Card>
        <Card title={t('Attendance')} action={<ButtonSkeleton className="w-44" />}><AmountsSkeleton rows={5} /></Card>
      </div>
    </PageSkeleton>
  );
  if (!employee)  return <p>{t('Employee not found.')}</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{employee.name}</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card title={t('Details')} action={<StatusBadge status={employee.status} />}>
          <DetailList columns={2} items={[
            [t('National ID'), employee.national_id ?? '—'],
            [t('Department'), employee.department?.name ?? '—'],
            [t('Position'), employee.position?.name ?? '—'],
            [t('Branch'), employee.branch?.name],
            [t('Hire Date'), formatDate(employee.hire_date)],
            [t('Base Salary'), formatCents(employee.base_salary)],
          ]} />
        </Card>

        <Card title={t('Attendance')} action={<DateField month aria-label={t('Month')} value={month} onChange={(e) => setMonth(e.target.value)} className="w-44" />}>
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
                      <StatusBadge status={a.type} />
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-muted-foreground">{t('No records for this month.')}</p>
              )}
            </div>
        </Card>
      </div>
    </div>
  );
}
