import Link from 'next/link';
import type { Opportunity } from '@/lib/api/crm';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatCents } from '@/lib/utils/money';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty } from '@/components/ui/table';

/** `empty` says why there are none. */
export function OpportunityTable({ opportunities, empty }: { opportunities?: Opportunity[]; empty: string }) {
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('Opportunity')}</TableHead>
            <TableHead>{t('Customer or lead')}</TableHead>
            <TableHead>{t('Stage')}</TableHead>
            <TableHead>{t('Expected to close on')}</TableHead>
            <TableHead>{t('Responsible')}</TableHead>
            <TableHead className="text-end">{t('Expected value')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {opportunities?.length ? opportunities.map((o) => (
            <TableRow key={o.id}>
              <TableCell className="font-medium"><Link href={`/crm/opportunities/${o.id}`} className="font-medium text-brand underline-offset-4 hover:underline"><bdi>{o.title}</bdi></Link></TableCell>
              <TableCell><bdi>{o.party}</bdi></TableCell>
              <TableCell><StatusBadge status={o.stage} /></TableCell>
              <TableCell>{formatDate(o.expected_on)}</TableCell>
              <TableCell><bdi>{o.assigned_to?.name ?? '—'}</bdi></TableCell>
              <TableCell className="text-end font-medium">{formatCents(o.amount)}</TableCell>
            </TableRow>
          )) : (
            <TableEmpty colSpan={6}>{empty}</TableEmpty>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
