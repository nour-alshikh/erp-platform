import Link from 'next/link';
import type { Opportunity, Stage } from '@/lib/api/crm';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatCents } from '@/lib/utils/money';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export const StageBadge = ({ stage }: { stage: Stage }) =>
  <Badge variant={stage === 'won' ? 'default' : stage === 'lost' ? 'destructive' : 'secondary'}>{term(stage)}</Badge>;

/** `empty` says why there are none. */
export function OpportunityTable({ opportunities, empty }: { opportunities?: Opportunity[]; empty: string }) {
  return (
    <div className="border rounded-lg overflow-hidden">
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
              <TableCell className="font-medium"><Link href={`/crm/opportunities/${o.id}`} className="underline underline-offset-4"><bdi>{o.title}</bdi></Link></TableCell>
              <TableCell><bdi>{o.party}</bdi></TableCell>
              <TableCell><StageBadge stage={o.stage} /></TableCell>
              <TableCell>{formatDate(o.expected_on)}</TableCell>
              <TableCell><bdi>{o.assigned_to?.name ?? '—'}</bdi></TableCell>
              <TableCell className="text-end font-medium">{formatCents(o.amount)}</TableCell>
            </TableRow>
          )) : (
            <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">{empty}</TableCell></TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
