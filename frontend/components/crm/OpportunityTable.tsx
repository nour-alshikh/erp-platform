import Link from 'next/link';
import type { Opportunity } from '@/lib/api/crm';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatCents } from '@/lib/utils/money';
import { LocalTable, type Column } from '@/components/DataTable';
import { StatusBadge } from '@/components/ui/status-badge';

export const opportunityColumns = (): Column<Opportunity>[] => [
  { label: t('Opportunity'), sort: 'title', value: (o) => o.title, cell: (o) => <Link href={`/crm/opportunities/${o.id}`} className="font-medium text-brand underline-offset-4 hover:underline"><bdi>{o.title}</bdi></Link> },
  { label: t('Customer or lead'), value: (o) => o.party, card: 'subtitle', cell: (o) => <bdi>{o.party}</bdi> },
  { label: t('Stage'), sort: 'stage', value: (o) => term(o.stage), card: 'badge', cell: (o) => <StatusBadge status={o.stage} /> },
  { label: t('Expected to close on'), sort: 'expected_on', value: (o) => o.expected_on, cell: (o) => formatDate(o.expected_on) },
  { label: t('Responsible'), sort: 'assignedTo.name', value: (o) => o.assigned_to?.name, cell: (o) => o.assigned_to && <bdi>{o.assigned_to.name}</bdi> },
  { label: t('Expected value'), sort: 'amount', value: (o) => o.amount, end: true, cell: (o) => <span className="font-medium">{formatCents(o.amount)}</span> },
];

/** The opportunities of one lead. `empty` says why there are none. */
export const OpportunityTable = ({ opportunities, empty }: { opportunities?: Opportunity[]; empty: string }) => (
  <LocalTable plain rows={opportunities ?? []} columns={opportunityColumns()} empty={empty}
    actions={(o) => [{ icon: 'visibility', label: t('View'), href: `/crm/opportunities/${o.id}` }]} />
);
