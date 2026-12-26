'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { usePosSessionReport } from '@/lib/hooks/usePOS';
import { useCompany } from '@/lib/hooks/useSettings';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { formatDateTime } from '@/lib/utils/dates';
import { AmountRow, PaperHeader } from '@/components/layout/PaperHeader';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { AmountsSkeleton, PageSkeleton, PaperSkeleton } from '@/components/ui/skeletons';

const minus = (amount: number) => (amount ? `−${formatCents(amount)}` : formatCents(0));

export default function SessionReportPage() {
  const { id } = useParams<{ id: string }>();
  const { data: report, isLoading } = usePosSessionReport(Number(id));
  const { data: company } = useCompany();

  if (isLoading) return (
    <PageSkeleton back title={null} actions={['w-24']} className="max-w-2xl">
      <PaperSkeleton signed>
        <AmountsSkeleton rows={2} />
        <AmountsSkeleton rows={6} title />
        <AmountsSkeleton rows={3} title />
        <AmountsSkeleton rows={5} title />
      </PaperSkeleton>
    </PageSkeleton>
  );
  if (!report) return <p className="text-destructive">{t('This session does not exist, or it belongs to another cashier.')}</p>;

  const { session, sales, payments, voids, returns } = report;
  const isOpen = session.status === 'open';

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link href="/pos/sessions" className="text-sm text-muted-foreground hover:underline">{t('Back to sessions')}</Link>
        <Button variant="outline" onClick={() => window.print()}><Icon name="print" />{t('Print')}</Button>
      </div>

      <Card className="space-y-6 p-6 text-sm">
        <PaperHeader company={company} title={t('Shift Report (Z) · تقرير الوردية')}>
          <p>{t('Session #{id} · {name}', { id: session.id, name: session.warehouse?.name })}</p>
          {isOpen && <StatusBadge status="open">{t('Still open — not final')}</StatusBadge>}
        </PaperHeader>

        <div>
          <AmountRow label={t('Opened')} value={`${formatDateTime(session.opened_at)} · ${session.opened_by?.name ?? '—'}`} />
          {session.closed_at && <AmountRow label={t('Closed at')} value={`${formatDateTime(session.closed_at)} · ${session.closed_by?.name ?? '—'}`} />}
        </div>

        <Section title={t('Sales ({count})', { count: formatNumber(sales.count) })}>
          <AmountRow label={t('Before discount')} value={formatCents(sales.subtotal)} />
          <AmountRow label={t('Discounts')} value={minus(sales.discount)} />
          <AmountRow label={t('VAT')} value={formatCents(sales.tax)} />
          <AmountRow label={t('Total sales')} value={formatCents(sales.total)} bold />
          <AmountRow label={t('Paid in cash')} value={formatCents(payments.cash)} />
          <AmountRow label={t('Paid by card')} value={formatCents(payments.card)} />
        </Section>

        <Section title={t('Voids and returns')}>
          <AmountRow label={t('Voided sales ({count}) — not in the total above', { count: formatNumber(voids.count) })} value={formatCents(voids.total)} />
          <AmountRow label={t('Returns ({count}), VAT included', { count: formatNumber(returns.count) })} value={formatCents(returns.total)} />
          {returns.count > 0 && <AmountRow label={t('Refunded in cash / by card')} value={`${formatCents(returns.cash)} / ${formatCents(returns.card)}`} />}
          <AmountRow label={t('Sales after returns')} value={formatCents(sales.total - returns.total)} bold />
        </Section>

        <Section title={t('Cash drawer')}>
          <AmountRow label={t('Opening float')} value={formatCents(session.opening_float)} />
          <AmountRow label={t('Cash sales')} value={formatCents(payments.cash)} />
          <AmountRow label={t('Cash refunds')} value={minus(returns.cash)} />
          <AmountRow label={t('Expected cash')} value={formatCents(session.expected_cash)} bold />
          {session.actual_cash != null && <AmountRow label={t('Counted cash')} value={formatCents(session.actual_cash)} />}
          {session.variance != null && (
            <AmountRow bold value={formatCents(Math.abs(session.variance))}
              label={session.variance === 0 ? t('Difference') : session.variance < 0 ? t('Shortage') : t('Overage')} />
          )}
        </Section>

        <div className="grid grid-cols-2 gap-12 pt-12 text-center">
          <p className="border-t pt-2">{t('Cashier')}</p>
          <p className="border-t pt-2">{t('Manager')}</p>
        </div>
      </Card>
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
