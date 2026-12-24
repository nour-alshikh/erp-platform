'use client';

import { Fragment, useState } from 'react';
import Link from 'next/link';
import type { ActivityChange, ActivityEntry } from '@/lib/api/settings';
import { useActivity, useUsers } from '@/lib/hooks/useSettings';
import { useListState, type ListState } from '@/lib/hooks/useList';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t, term } from '@/lib/i18n';
import { formatDate, formatDateTime } from '@/lib/utils/dates';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const EVENTS = ['created', 'updated', 'confirmed', 'cancelled', 'deleted'];

const eventVariant: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  created: 'default', confirmed: 'default', cancelled: 'destructive', deleted: 'destructive',
};

/** Record type => where it opens. The others have no page of their own, so their list is searched instead. */
const PAGES: Record<string, (entry: ActivityEntry) => string> = {
  invoice: (e) => `/sales/invoices?search=${encodeURIComponent(e.label)}`,
  quotation: (e) => `/sales/quotations?search=QT-${e.subject_id}`,
  sales_order: (e) => `/sales/orders?search=SO-${e.subject_id}`,
  customer: (e) => `/sales/customers?search=${encodeURIComponent(e.label)}`,
  return_note: (e) => `/${e.label.startsWith('DN') ? 'purchasing' : 'sales'}/returns/${e.subject_id}`,
  purchase_order: (e) => `/purchasing/purchase-orders?search=PO-${e.subject_id}`,
  goods_received_note: (e) => `/purchasing/grn?search=GRN-${e.subject_id}`,
  vendor_bill: (e) => `/purchasing/bills?search=${encodeURIComponent(e.label)}`,
  vendor: (e) => `/purchasing/vendors?search=${encodeURIComponent(e.label)}`,
  voucher: (e) => `/accounting/vouchers/${e.subject_id}`,
  journal_entry: (e) => `/accounting/journal-entries/${e.subject_id}`,
  account: () => '/accounting/chart-of-accounts',
  bank_account: (e) => `/accounting/bank-accounts/${e.subject_id}`,
  bank_statement: (e) => `/accounting/bank-statements/${e.subject_id}`,
  payroll_run: (e) => `/hr/payroll?run=${e.subject_id}`,
  payroll_item: () => '/hr/payroll',
  employee: (e) => `/hr/employees/${e.subject_id}`,
  leave_request: () => '/hr/leaves',
  product: (e) => `/inventory/products/${e.subject_id}`,
  stock_movement: () => '/inventory/stock',
  pos_session: (e) => `/pos/sessions/${e.subject_id}`,
  pos_transaction: (e) => `/pos/receipts/${e.subject_id}`,
  pos_return: () => '/pos/sessions',
  company: () => '/settings/company',
  branch: () => '/settings/branches',
};

/** Fields whose values are API words, not something a person typed. */
const WORDS = ['status', 'type', 'method', 'category', 'paid_from', 'party_type'];

function showValue({ field, money }: ActivityChange, value: ActivityChange['old']) {
  if (value === null || value === '') return '—';
  if (Array.isArray(value)) return value.map((line, i) => <span key={i} className="block">{line}</span>);
  if (typeof value === 'boolean') return value ? t('Yes') : t('No');
  if (money) return formatCents(Number(value));
  if (WORDS.includes(field)) return term(String(value));
  if (/^\d{4}-\d{2}-\d{2}/.test(String(value))) return String(value).length > 10 ? formatDateTime(String(value)) : formatDate(String(value));
  return typeof value === 'number' && field !== 'year' ? formatNumber(value) : String(value);
}

/** Separate, because only those who manage users can list them. */
function UserFilter({ list }: { list: ListState }) {
  const { data: users } = useUsers();

  return <FilterSelect list={list} name="user_id" all={t('All users')} options={(users ?? []).map((u) => ({ value: u.id, label: u.name }))} />;
}

export default function ActivityPage() {
  const { hasPermission } = usePermissions();
  const list = useListState('event', 'subject_type', 'subject_id', 'user_id', 'date_from', 'date_to');
  const activity = useActivity(list.filters);
  const [openId, setOpenId] = useState(0);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t('Activity Log')}</h1>
        <p className="text-sm text-muted-foreground">
          {t('Who created, changed, confirmed, cancelled or deleted a record, and what the values were before and after. Nothing here can be edited.')}
        </p>
      </div>

      <ListFilters list={list} dates exportName="activity" placeholder={t('Number or name')}>
        <FilterSelect list={list} name="event" all={t('All actions')} values={EVENTS} />
        <FilterSelect list={list} name="subject_type" all={t('All records')} values={Object.keys(PAGES)} />
        {hasPermission('manage-users') && <UserFilter list={list} />}
      </ListFilters>

      {activity.isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Time')}</TableHead>
                <TableHead>{t('User')}</TableHead>
                <TableHead>{t('Action')}</TableHead>
                <TableHead>{t('Record')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {activity.data?.data.map((entry) => (
                <Fragment key={entry.id}>
                  <TableRow>
                    <TableCell>{formatDateTime(entry.created_at)}</TableCell>
                    <TableCell>{entry.user?.name ?? t('System')}</TableCell>
                    <TableCell><Badge variant={eventVariant[entry.event] ?? 'secondary'}>{term(entry.event)}</Badge></TableCell>
                    <TableCell className="whitespace-normal">
                      {term(entry.subject_type)}{' '}
                      {entry.event === 'deleted' || !PAGES[entry.subject_type]
                        ? <bdi>{entry.label}</bdi>
                        : <Link href={PAGES[entry.subject_type](entry)} className="underline underline-offset-4"><bdi>{entry.label}</bdi></Link>}
                    </TableCell>
                    <TableCell className="text-end">
                      <Button size="sm" variant="outline" aria-expanded={openId === entry.id} onClick={() => setOpenId(openId === entry.id ? 0 : entry.id)}>
                        {openId === entry.id ? t('Hide') : t('Details')}
                      </Button>
                    </TableCell>
                  </TableRow>
                  {openId === entry.id && (
                    <TableRow>
                      <TableCell colSpan={5} className="bg-muted/30 whitespace-normal">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="text-muted-foreground">
                              <th className="py-1 text-start font-medium">{t('Field')}</th>
                              <th className="py-1 text-start font-medium">{t('Before')}</th>
                              <th className="py-1 text-start font-medium">{t('After')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {entry.changes.map((change) => (
                              <tr key={change.field} className="border-t align-top">
                                <td className="py-1 pe-3">{term(change.field)}</td>
                                <td className="py-1 pe-3 text-muted-foreground"><bdi>{showValue(change, change.old)}</bdi></td>
                                <td className="py-1"><bdi>{showValue(change, change.new)}</bdi></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))}
              {activity.data?.data.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                    {list.filtered ? t('Nothing matches the filters.') : t('Nothing has been recorded yet.')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={activity} />
    </div>
  );
}
