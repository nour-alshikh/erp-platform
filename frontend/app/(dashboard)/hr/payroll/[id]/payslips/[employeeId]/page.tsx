'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { usePayslip } from '@/lib/hooks/useHR';
import { monthName } from '@/lib/utils/dates';
import { formatCents } from '@/lib/utils/money';
import { AmountRow, PaperHeader } from '@/components/layout/PaperHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function PayslipPage() {
  const { id, employeeId } = useParams<{ id: string; employeeId: string }>();
  const { data: slip, isLoading } = usePayslip(Number(id), Number(employeeId));

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!slip) return <p className="text-destructive">Payslip not found.</p>;

  const { employee, company } = slip;
  const details = [['Employee', employee.name], ['ID', employee.national_id], ['Department', employee.department], ['Position', employee.position]];

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link href={`/hr/payroll?run=${id}`} className="text-sm text-muted-foreground hover:underline">Back to payroll</Link>
        <Button variant="outline" onClick={() => window.print()}>Print or save as PDF</Button>
      </div>

      <div className="border rounded-xl p-6 space-y-6">
        <PaperHeader company={company} title="Payslip · قسيمة راتب">
          <p>{monthName(slip)}</p>
          {slip.status === 'draft' && <Badge variant="secondary">Draft — not paid yet</Badge>}
        </PaperHeader>

        <dl className="grid grid-cols-2 gap-4 text-sm">
          {details.filter(([, value]) => value).map(([label, value]) => (
            <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>
          ))}
        </dl>

        <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-8 text-sm">
          {([['Earnings', 'earning', slip.earnings], ['Deductions', 'deduction', slip.deductions]] as const).map(([title, type, total]) => (
            <section key={type}>
              <h2 className="font-semibold border-b pb-1">{title}</h2>
              {slip.items.filter((i) => i.type === type && i.amount > 0).map((i) => (
                <AmountRow key={i.id} label={i.description} value={formatCents(i.amount)} />
              ))}
              <AmountRow label={`Total ${title.toLowerCase()}`} value={formatCents(total)} bold />
            </section>
          ))}
        </div>

        <div className="border rounded-lg p-4 flex justify-between text-xl font-bold">
          <span>Net salary</span><span>{formatCents(slip.net, company.currency)}</span>
        </div>
        {slip.paid_from && <p className="text-sm text-muted-foreground">Paid from {slip.paid_from === 'bank' ? 'the bank' : 'cash'}</p>}

        <div className="grid grid-cols-2 gap-12 pt-12 text-sm text-center">
          <p className="border-t pt-2">Approved by</p>
          <p className="border-t pt-2">Received by</p>
        </div>
      </div>
    </div>
  );
}
