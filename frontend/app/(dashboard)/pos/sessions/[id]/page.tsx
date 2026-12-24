'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { usePosSessionReport } from '@/lib/hooks/usePOS';
import { useCompany } from '@/lib/hooks/useSettings';
import { formatCents } from '@/lib/utils/money';
import { AmountRow, PaperHeader } from '@/components/layout/PaperHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const minus = (amount: number) => (amount ? `−${formatCents(amount)}` : formatCents(0));

export default function SessionReportPage() {
  const { id } = useParams<{ id: string }>();
  const { data: report, isLoading } = usePosSessionReport(Number(id));
  const { data: company } = useCompany();

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!report) return <p className="text-destructive">This session does not exist, or it belongs to another cashier.</p>;

  const { session, sales, payments, voids, returns } = report;
  const isOpen = session.status === 'open';

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link href="/pos/sessions" className="text-sm text-muted-foreground hover:underline">Back to sessions</Link>
        <Button variant="outline" onClick={() => window.print()}>Print</Button>
      </div>

      <div className="border rounded-xl p-6 space-y-6 text-sm">
        <PaperHeader company={company} title="Shift Report (Z) · تقرير الوردية">
          <p>Session #{session.id} · {session.warehouse?.name}</p>
          {isOpen && <Badge variant="secondary">Still open — not final</Badge>}
        </PaperHeader>

        <div>
          <AmountRow label="Opened" value={`${session.opened_at} · ${session.opened_by?.name ?? '—'}`} />
          {session.closed_at && <AmountRow label="Closed" value={`${session.closed_at} · ${session.closed_by?.name ?? '—'}`} />}
        </div>

        <Section title={`Sales (${sales.count})`}>
          <AmountRow label="Before discount" value={formatCents(sales.subtotal)} />
          <AmountRow label="Discounts" value={minus(sales.discount)} />
          <AmountRow label="VAT" value={formatCents(sales.tax)} />
          <AmountRow label="Total sales" value={formatCents(sales.total)} bold />
          <AmountRow label="Paid in cash" value={formatCents(payments.cash)} />
          <AmountRow label="Paid by card" value={formatCents(payments.card)} />
        </Section>

        <Section title="Voids and returns">
          <AmountRow label={`Voided sales (${voids.count}) — not in the total above`} value={formatCents(voids.total)} />
          <AmountRow label={`Returns (${returns.count}), VAT included`} value={formatCents(returns.total)} />
          {returns.count > 0 && <AmountRow label="Refunded in cash / by card" value={`${formatCents(returns.cash)} / ${formatCents(returns.card)}`} />}
          <AmountRow label="Sales after returns" value={formatCents(sales.total - returns.total)} bold />
        </Section>

        <Section title="Cash drawer">
          <AmountRow label="Opening float" value={formatCents(session.opening_float)} />
          <AmountRow label="Cash sales" value={formatCents(payments.cash)} />
          <AmountRow label="Cash refunds" value={minus(returns.cash)} />
          <AmountRow label="Expected cash" value={formatCents(session.expected_cash)} bold />
          {session.actual_cash != null && <AmountRow label="Counted cash" value={formatCents(session.actual_cash)} />}
          {session.variance != null && (
            <AmountRow bold value={formatCents(Math.abs(session.variance))}
              label={session.variance === 0 ? 'Difference' : session.variance < 0 ? 'Shortage' : 'Overage'} />
          )}
        </Section>

        <div className="grid grid-cols-2 gap-12 pt-12 text-center">
          <p className="border-t pt-2">Cashier</p>
          <p className="border-t pt-2">Manager</p>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="font-semibold border-b pb-1 mb-1">{title}</h2>
      {children}
    </section>
  );
}
