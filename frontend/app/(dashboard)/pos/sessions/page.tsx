'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  usePosSessions, useCurrentSession, useOpenSession, useCloseSession,
  usePosTransactions, useVoidTransaction,
} from '@/lib/hooks/usePOS';
import { isolate, t, term } from '@/lib/i18n';
import { formatDateTime, formatTime } from '@/lib/utils/dates';
import { PosReturns } from '@/components/returns/PosReturns';
import { useWarehouses } from '@/lib/hooks/useInventory';
import { formatCents, toCents, formatNumber } from '@/lib/utils/money';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/status-badge';
import { Field, SelectField, apiError } from '@/components/forms';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import { FilterSelect } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import { PageTabs } from '@/components/ui/tabs';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { DataTable } from '@/components/DataTable';
import { LocalTable } from '@/components/DataTable';

export default function PosSessionsPage() {
  const router = useRouter();
  const list = useListState('status', 'date_from', 'date_to');
  const sessions = usePosSessions(list.filters);
  const { data: currentSession, isLoading: checking } = useCurrentSession();
  const { data: warehouses }          = useWarehouses();
  const openMutation  = useOpenSession();
  const closeMutation = useCloseSession();
  const voidMutation  = useVoidTransaction();
  const { data: sales } = usePosTransactions(currentSession?.id ?? 0);

  async function handleVoid(tx: any) {
    if (!(await confirm({ title: t('Void sale {transactionNumber} ({total})?', { transactionNumber: tx.transaction_number, total: formatCents(tx.total) }), text: t('The items go back to stock and the sale is removed from revenue.'), action: t('Void sale'), icon: 'block', danger: true }))) return;
    voidMutation.mutate(tx.id, {
      onSuccess: () => toast.success(t('Sale voided')),
      onError: (e: any) => toast.error(apiError(e, t('Failed to void sale'))),
    });
  }

  const [openFloat, setOpenFloat]       = useState('');
  const [warehouseId, setWarehouseId]   = useState('');
  const [actualCash, setActualCash]     = useState('');
  const [showCloseForm, setShowCloseForm] = useState(false);

  function handleOpen(e: React.FormEvent) {
    e.preventDefault();
    openMutation.mutate(
      { opening_float: toCents(openFloat || '0'), warehouse_id: Number(warehouseId) },
      {
        onSuccess: () => { toast.success(t('Session opened')); setOpenFloat(''); setWarehouseId(''); },
        onError:   (e: any) => toast.error(apiError(e, t('Failed to open session'))),
      },
    );
  }

  function handleClose(e: React.FormEvent) {
    e.preventDefault();
    if (!currentSession) return;
    closeMutation.mutate(
      { id: currentSession.id, data: { actual_cash: toCents(actualCash || '0') } },
      {
        onSuccess: () => { toast.success(t('Session closed')); router.push(`/pos/sessions/${currentSession.id}`); },
        onError:   (e: any) => toast.error(apiError(e, t('Failed to close session'))),
      },
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('POS Sessions')}</h1>
        {currentSession && (
          <Link href="/pos/terminal" className={buttonVariants()}>
            <Icon name="point_of_sale" />{t('Open Terminal')}
          </Link>
        )}
      </div>

      {/* Current session banner */}
      {currentSession ? (
        <Card title={t('Active Session')} action={<StatusBadge status="open" />} className="space-y-4">
          <DetailList columns={4} items={[
            [t('Warehouse'), currentSession.warehouse?.name ?? '—'],
            [t('Opened'), formatDateTime(currentSession.opened_at)],
            [t('Opening Float'), formatCents(currentSession.opening_float)],
            [t('Expected Cash'), formatCents(currentSession.expected_cash)],
          ]} />

          <div className="flex gap-2">
            <Button variant="destructive" size="sm" onClick={() => setShowCloseForm(true)}>
              <Icon name="lock" />{t('Close Session')}
            </Button>
            <Link href={`/pos/sessions/${currentSession.id}`} className={buttonVariants({ size: 'sm', variant: 'outline' })}><Icon name="bar_chart" />{t('Report so far')}</Link>
          </div>
          <Presence>{showCloseForm && (
            <FormDialog title={t('Close Session')} onSubmit={handleClose} onCancel={() => setShowCloseForm(false)}
              danger submitLabel={t('Close Session')} submitIcon="lock" pending={closeMutation.isPending}>
              <Field name="actual_cash" label={t('Actual Cash Count')} required className="sm:col-span-2"
                hint={t('Count the money in the drawer. The difference from the expected cash is recorded.')}>
                <Input type="number" min="0" step="0.01" value={actualCash} onChange={(e) => setActualCash(e.target.value)} placeholder="e.g. 1250.50" required />
              </Field>
            </FormDialog>
          )}</Presence>
        </Card>
      ) : (
        <Card title={t('Open New Session')}>
          <form onSubmit={handleOpen} className="flex flex-wrap items-end gap-3">
            <Field name="warehouse_id" label={t('Warehouse')} required>
              <SelectField
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                required
              >
                <option value="">{t('Select warehouse…')}</option>
                {warehouses?.map((w: any) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </SelectField>
            </Field>
            <Field name="opening_float" label={t('Opening Float (cash in drawer)')} required>
              <Input
                type="number"
                min="0"
                value={openFloat}
                onChange={(e) => setOpenFloat(e.target.value)}
                placeholder="e.g. 200.00"
                step="0.01"
                className="w-40"
                required
              />
            </Field>
            <Button type="submit" loading={openMutation.isPending}>
              <Icon name="lock_open" />{openMutation.isPending ? t('Opening…') : t('Open Session')}
            </Button>
          </form>
        </Card>
      )}

      {!checking && (
        <PageTabs label={t('POS Sessions')} tabs={[
          currentSession && {
            name: 'sales', label: t('Sales'), icon: 'receipt_long', count: sales?.length,
            content: (
              <LocalTable
                plain rows={sales} empty={t('No sales yet in this session.')} rowClassName={(tx) => (tx.status === 'voided' ? 'opacity-60' : undefined)}
                columns={[
                  { label: t('Receipt #'), value: (tx: any) => tx.transaction_number, cell: (tx) => <span className="font-medium">{tx.transaction_number}</span> },
                  { label: t('Time'), value: (tx) => tx.date, cell: (tx) => formatTime(tx.date) },
                  { label: t('Items'), card: 'wide', className: 'max-w-80 truncate', cell: (tx) => tx.lines?.map((l: any) => `${formatNumber(l.qty)}× ${isolate(l.product?.name)}`).join(t(', ')) },
                  { label: t('Method'), cell: (tx) => tx.payments?.map((p: any) => term(p.method)).join(' + ') },
                  {
                    label: t('Total'), value: (tx) => tx.total, end: true, cell: (tx) => (
                      <>
                        <span className="font-medium">{formatCents(tx.total)}</span>
                        {tx.returned_total > 0 && <span className="block text-xs text-muted-foreground">{t('returned {returnedTotal}', { returnedTotal: formatCents(tx.returned_total) })}</span>}
                      </>
                    ),
                  },
                  { label: t('Status'), value: (tx) => tx.status, card: 'badge', cell: (tx) => <StatusBadge status={tx.status} /> },
                ]}
                actions={(tx) => [
                  { icon: 'receipt_long', label: t('Receipt'), href: `/pos/receipts/${tx.id}` },
                  tx.status !== 'voided' && !tx.returned_total && { icon: 'block', label: t('Void'), danger: true, pending: voidMutation.isPending, onSelect: () => handleVoid(tx) },
                ]}
              />
            ),
          },
          currentSession && { name: 'returns', label: t('Returns'), icon: 'assignment_return', content: <PosReturns sessionId={currentSession.id} /> },
          {
            name: 'history', label: t('Session History'), icon: 'history',
            content: (
              <DataTable
                list={list} query={sessions} dates exportName="pos-sessions" placeholder={t('Cashier or warehouse')}
                empty={t('No sessions found.')}
                filters={<FilterSelect list={list} name="status" all={t('All statuses')} values={['open', 'closed']} />}
                columns={[
                  { label: '#', sort: 'id', cell: (s) => <Link href={`/pos/sessions/${s.id}`} className="font-medium text-brand underline-offset-4 hover:underline">{s.id}</Link> },
                  { label: t('Warehouse'), sort: 'warehouse.name', card: 'title', cell: (s) => s.warehouse?.name },
                  { label: t('Opened'), sort: 'opened_at', cell: (s) => formatDateTime(s.opened_at) },
                  { label: t('Closed at'), sort: 'closed_at', cell: (s) => formatDateTime(s.closed_at) },
                  { label: t('Status'), sort: 'status', card: 'badge', cell: (s) => <StatusBadge status={s.status} /> },
                  { label: t('Expected Cash'), sort: 'expected_cash', end: true, cell: (s) => formatCents(s.expected_cash) },
                  { label: t('Actual Cash'), sort: 'actual_cash', end: true, cell: (s) => (s.actual_cash != null ? formatCents(s.actual_cash) : null) },
                  {
                    label: t('Variance'), sort: 'variance', end: true, cell: (s) => s.variance != null && (
                      <span className={`font-medium ${s.variance < 0 ? 'text-destructive' : ''}`}>
                        {(s.variance > 0 ? '+' : s.variance < 0 ? '-' : '') + formatCents(Math.abs(s.variance))}
                      </span>
                    ),
                  },
                ]}
                actions={(s) => [{ icon: 'bar_chart', label: t('Report'), href: `/pos/sessions/${s.id}` }]}
              />
            ),
          },
        ]} />
      )}
    </div>
  );
}
