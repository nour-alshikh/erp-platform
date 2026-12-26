'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { usePayslip } from '@/lib/hooks/useHR';
import { monthName } from '@/lib/utils/dates';
import { formatCents } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { payrollItemLabel } from '@/components/hr/labels';
import { AmountRow, PaperHeader } from '@/components/layout/PaperHeader';
import { PdfButton } from '@/components/PdfButton';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

export default function PayslipPage() {
  const { id, employeeId } = useParams<{ id: string; employeeId: string }>();
  const { data: slip, isLoading } = usePayslip(Number(id), Number(employeeId));

  if (isLoading) return <p className="text-muted-foreground">{t('Loading…')}</p>;
  if (!slip) return <p className="text-destructive">{t('Payslip not found.')}</p>;

  const { employee, company } = slip;
  const details = [
    [t('Employee'), employee.name], [t('National ID'), employee.national_id], [t('Department'), employee.department], [t('Position'), employee.position],
  ];

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link href={`/hr/payroll?run=${id}`} className="text-sm text-muted-foreground hover:underline">{t('Back to payroll')}</Link>
        <div className="flex gap-1">
          <PdfButton document={{ type: 'payslip', source_id: Number(id), employee_id: Number(employeeId) }} />
          <Button variant="outline" onClick={() => window.print()}><Icon name="print" />{t('Print')}</Button>
        </div>
      </div>

      <div className="border rounded-xl p-6 space-y-6 bg-card">
        <PaperHeader company={company} title={t('Payslip · قسيمة راتب')}>
          <p>{monthName(slip)}</p>
          {slip.status === 'draft' && <StatusBadge status="draft">{t('Draft — not paid yet')}</StatusBadge>}
        </PaperHeader>

        <dl className="grid grid-cols-2 gap-4 text-sm">
          {details.filter(([, value]) => value).map(([label, value]) => (
            <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>
          ))}
        </dl>

        <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-8 text-sm">
          {([
            [t('Earnings'), t('Total earnings'), 'earning', slip.earnings],
            [t('Deductions'), t('Total deductions'), 'deduction', slip.deductions],
          ] as const).map(([title, totalLabel, type, total]) => (
            <section key={type}>
              <h2 className="font-semibold border-b pb-1">{title}</h2>
              {slip.items.filter((i) => i.type === type && i.amount > 0).map((i) => (
                <AmountRow key={i.id} label={payrollItemLabel(i)} value={formatCents(i.amount)} />
              ))}
              <AmountRow label={totalLabel} value={formatCents(total)} bold />
            </section>
          ))}
        </div>

        <div className="border rounded-xl p-4 flex justify-between text-xl font-bold bg-card">
          <span>{t('Net salary')}</span><span>{formatCents(slip.net, company.currency)}</span>
        </div>
        {slip.paid_from && <p className="text-sm text-muted-foreground">{slip.paid_from === 'bank' ? t('Paid from the bank') : t('Paid from cash')}</p>}

        <div className="grid grid-cols-2 gap-12 pt-12 text-sm text-center">
          <p className="border-t pt-2">{t('Approved by')}</p>
          <p className="border-t pt-2">{t('Received by')}</p>
        </div>
      </div>
    </div>
  );
}
