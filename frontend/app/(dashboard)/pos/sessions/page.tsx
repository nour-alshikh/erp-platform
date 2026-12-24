'use client';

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
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { apiError } from '@/components/forms';
import { toast } from 'sonner';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';

export default function PosSessionsPage() {
  const router = useRouter();
  const list = useListState('status', 'date_from', 'date_to');
  const sessions = usePosSessions(list.filters);
  const { data: currentSession }      = useCurrentSession();
  const { data: warehouses }          = useWarehouses();
  const openMutation  = useOpenSession();
  const closeMutation = useCloseSession();
  const voidMutation  = useVoidTransaction();
  const { data: sales } = usePosTransactions(currentSession?.id ?? 0);

  function handleVoid(tx: any) {
    if (!confirm(t('Void sale {transactionNumber} ({total})?\n\nThe items go back to stock and the sale is removed from revenue.', { transactionNumber: tx.transaction_number, total: formatCents(tx.total) }))) return;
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
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('POS Sessions')}</h1>
        {currentSession && (
          <Link href="/pos/terminal" className={buttonVariants({ size: 'sm' })}>
            {t('Open Terminal')}
          </Link>
        )}
      </div>

      {/* Current session banner */}
      {currentSession ? (
        <div className="border rounded-xl p-6 bg-muted/30 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-semibold text-lg">{t('Active Session')}</p>
              <p className="text-sm text-muted-foreground">
                {t('Warehouse: {name} · Opened {openedAt}', { name: currentSession.warehouse?.name, openedAt: formatDateTime(currentSession.opened_at) })}
              </p>
            </div>
            <Badge variant="default">{t('Open')}</Badge>
          </div>
          <div className="grid grid-cols-3 gap-4 text-sm">
            <div>
              <span className="text-muted-foreground block">{t('Opening Float')}</span>
              <span className="font-semibold">{formatCents(currentSession.opening_float)}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">{t('Expected Cash')}</span>
              <span className="font-semibold">{formatCents(currentSession.expected_cash)}</span>
            </div>
          </div>

          {!showCloseForm ? (
            <div className="flex gap-2">
              <Button variant="destructive" size="sm" onClick={() => setShowCloseForm(true)}>
                {t('Close Session')}
              </Button>
              <Link href={`/pos/sessions/${currentSession.id}`} className={buttonVariants({ size: 'sm', variant: 'outline' })}>{t('Report so far')}</Link>
            </div>
          ) : (
            <form onSubmit={handleClose} className="flex items-end gap-3 mt-2">
              <div>
                <label className="text-sm font-medium mb-1 block">{t('Actual Cash Count')}</label>
                <Input
                  type="number"
                  min="0"
                  value={actualCash}
                  onChange={(e) => setActualCash(e.target.value)}
                  placeholder="e.g. 1250.50"
                  step="0.01"
                  className="w-52"
                  required
                />
              </div>
              <Button type="submit" variant="destructive" disabled={closeMutation.isPending}>
                {closeMutation.isPending ? t('Closing…') : t('Confirm Close')}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setShowCloseForm(false)}>
                {t('Cancel')}
              </Button>
            </form>
          )}
        </div>
      ) : (
        <div className="border rounded-xl p-6 space-y-4">
          <p className="font-semibold">{t('Open New Session')}</p>
          <form onSubmit={handleOpen} className="flex items-end gap-3">
            <div>
              <label className="text-sm font-medium mb-1 block">{t('Warehouse')}</label>
              <select
                className="border rounded-md px-3 py-2 text-sm bg-background"
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                required
              >
                <option value="">{t('Select warehouse…')}</option>
                {warehouses?.map((w: any) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">{t('Opening Float (cash in drawer)')}</label>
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
            </div>
            <Button type="submit" disabled={openMutation.isPending}>
              {openMutation.isPending ? t('Opening…') : t('Open Session')}
            </Button>
          </form>
        </div>
      )}

      {/* Sales in the open session */}
      {currentSession && (
        <div>
          <h2 className="text-lg font-semibold mb-3">{t('Sales in this session')}</h2>
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('Receipt #')}</TableHead>
                  <TableHead>{t('Time')}</TableHead>
                  <TableHead>{t('Items')}</TableHead>
                  <TableHead>{t('Method')}</TableHead>
                  <TableHead className="text-end">{t('Total')}</TableHead>
                  <TableHead>{t('Status')}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sales?.length ? sales.map((tx: any) => (
                  <TableRow key={tx.id} className={tx.status === 'voided' ? 'opacity-60' : ''}>
                    <TableCell className="font-mono text-xs">{tx.transaction_number}</TableCell>
                    <TableCell className="text-sm">{formatTime(tx.date)}</TableCell>
                    <TableCell className="text-sm">
                      {tx.lines?.map((l: any) => `${formatNumber(l.qty)}× ${isolate(l.product?.name)}`).join(t(', '))}
                    </TableCell>
                    <TableCell className="text-sm">{tx.payments?.map((p: any) => term(p.method)).join(' + ')}</TableCell>
                    <TableCell className="text-end font-medium">{formatCents(tx.total)}</TableCell>
                    <TableCell>
                      <Badge variant={tx.status === 'voided' ? 'destructive' : 'default'}>{term(tx.status)}</Badge>
                      {tx.returned_total > 0 && <Badge variant="outline" className="ms-1">{t('returned {returnedTotal}', { returnedTotal: formatCents(tx.returned_total) })}</Badge>}
                    </TableCell>
                    <TableCell className="text-end">
                      <Link href={`/pos/receipts/${tx.id}`} className={buttonVariants({ size: 'sm', variant: 'ghost' })}>{t('Receipt')}</Link>
                      {tx.status !== 'voided' && !tx.returned_total && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => handleVoid(tx)}
                          disabled={voidMutation.isPending}
                        >
                          {t('Void')}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                )) : (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-6">
                      {t('No sales yet in this session.')}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {currentSession && <PosReturns sessionId={currentSession.id} />}

      {/* Sessions history */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">{t('Session History')}</h2>
        <ListFilters list={list} dates exportName="pos-sessions" placeholder={t('Cashier or warehouse')}>
          <FilterSelect list={list} name="status" all={t('All statuses')} values={['open', 'closed']} />
        </ListFilters>
        {sessions.isLoading ? (
          <p className="text-muted-foreground">{t('Loading…')}</p>
        ) : (
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>{t('Warehouse')}</TableHead>
                  <TableHead>{t('Opened')}</TableHead>
                  <TableHead>{t('Closed at')}</TableHead>
                  <TableHead>{t('Status')}</TableHead>
                  <TableHead className="text-end">{t('Expected Cash')}</TableHead>
                  <TableHead className="text-end">{t('Actual Cash')}</TableHead>
                  <TableHead className="text-end">{t('Variance')}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.data?.data.length ? (
                sessions.data.data.map((s: any) => (
                    <TableRow key={s.id}>
                      <TableCell>{s.id}</TableCell>
                      <TableCell>{s.warehouse?.name ?? '—'}</TableCell>
                      <TableCell className="text-sm">{formatDateTime(s.opened_at)}</TableCell>
                      <TableCell className="text-sm">{formatDateTime(s.closed_at)}</TableCell>
                      <TableCell>
                        <Badge variant={s.status === 'open' ? 'default' : 'secondary'}>
                          {term(s.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">{formatCents(s.expected_cash)}</TableCell>
                      <TableCell className="text-end">
                        {s.actual_cash != null ? formatCents(s.actual_cash) : '—'}
                      </TableCell>
                      <TableCell className={`text-end font-medium ${s.variance < 0 ? 'text-destructive' : ''}`}>
                        {s.variance != null
                          ? (s.variance > 0 ? '+' : s.variance < 0 ? '-' : '') + formatCents(Math.abs(s.variance))
                          : '—'}
                      </TableCell>
                      <TableCell className="text-end">
                        <Link href={`/pos/sessions/${s.id}`} className={buttonVariants({ size: 'sm', variant: 'ghost' })}>{t('Report')}</Link>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                      {list.filtered ? t('Nothing matches the filters.') : t('No sessions found.')}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
        <ListPager list={list} query={sessions} />
      </div>
    </div>
  );
}
