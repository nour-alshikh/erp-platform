'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  usePosSessions, useCurrentSession, useOpenSession, useCloseSession,
  usePosTransactions, useVoidTransaction,
} from '@/lib/hooks/usePOS';
import { PosReturns } from '@/components/returns/PosReturns';
import { useWarehouses } from '@/lib/hooks/useInventory';
import { formatCents, toCents } from '@/lib/utils/money';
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
import { toast } from 'sonner';

export default function PosSessionsPage() {
  const router = useRouter();
  const { data: sessions, isLoading } = usePosSessions();
  const { data: currentSession }      = useCurrentSession();
  const { data: warehouses }          = useWarehouses();
  const openMutation  = useOpenSession();
  const closeMutation = useCloseSession();
  const voidMutation  = useVoidTransaction();
  const { data: sales } = usePosTransactions(currentSession?.id ?? 0);

  function handleVoid(tx: any) {
    const msg = `Void sale ${tx.transaction_number} (${formatCents(tx.total)})?\n\n`
      + 'The items go back to stock and the sale is removed from revenue.';
    if (!confirm(msg)) return;
    voidMutation.mutate(tx.id, {
      onSuccess: () => toast.success('Sale voided'),
      onError: (e: any) => toast.error(e?.response?.data?.message ?? 'Failed to void sale'),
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
        onSuccess: () => { toast.success('Session opened'); setOpenFloat(''); setWarehouseId(''); },
        onError:   (e: any) => toast.error(e?.response?.data?.message ?? 'Failed to open session'),
      },
    );
  }

  function handleClose(e: React.FormEvent) {
    e.preventDefault();
    if (!currentSession) return;
    closeMutation.mutate(
      { id: currentSession.id, data: { actual_cash: toCents(actualCash || '0') } },
      {
        onSuccess: () => { toast.success('Session closed'); router.push(`/pos/sessions/${currentSession.id}`); },
        onError:   (e: any) => toast.error(e?.response?.data?.message ?? 'Failed to close session'),
      },
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">POS Sessions</h1>
        {currentSession && (
          <Link href="/pos/terminal" className={buttonVariants({ size: 'sm' })}>
            Open Terminal
          </Link>
        )}
      </div>

      {/* Current session banner */}
      {currentSession ? (
        <div className="border rounded-xl p-6 bg-muted/30 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-semibold text-lg">Active Session</p>
              <p className="text-sm text-muted-foreground">
                Warehouse: {currentSession.warehouse?.name} · Opened {currentSession.opened_at}
              </p>
            </div>
            <Badge variant="default">Open</Badge>
          </div>
          <div className="grid grid-cols-3 gap-4 text-sm">
            <div>
              <span className="text-muted-foreground block">Opening Float</span>
              <span className="font-semibold">{formatCents(currentSession.opening_float)}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Expected Cash</span>
              <span className="font-semibold">{formatCents(currentSession.expected_cash)}</span>
            </div>
          </div>

          {!showCloseForm ? (
            <div className="flex gap-2">
              <Button variant="destructive" size="sm" onClick={() => setShowCloseForm(true)}>
                Close Session
              </Button>
              <Link href={`/pos/sessions/${currentSession.id}`} className={buttonVariants({ size: 'sm', variant: 'outline' })}>Report so far</Link>
            </div>
          ) : (
            <form onSubmit={handleClose} className="flex items-end gap-3 mt-2">
              <div>
                <label className="text-sm font-medium mb-1 block">Actual Cash Count</label>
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
                {closeMutation.isPending ? 'Closing…' : 'Confirm Close'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setShowCloseForm(false)}>
                Cancel
              </Button>
            </form>
          )}
        </div>
      ) : (
        <div className="border rounded-xl p-6 space-y-4">
          <p className="font-semibold">Open New Session</p>
          <form onSubmit={handleOpen} className="flex items-end gap-3">
            <div>
              <label className="text-sm font-medium mb-1 block">Warehouse</label>
              <select
                className="border rounded-md px-3 py-2 text-sm bg-background"
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                required
              >
                <option value="">Select warehouse…</option>
                {warehouses?.map((w: any) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Opening Float (cash in drawer)</label>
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
              {openMutation.isPending ? 'Opening…' : 'Open Session'}
            </Button>
          </form>
        </div>
      )}

      {/* Sales in the open session */}
      {currentSession && (
        <div>
          <h2 className="text-lg font-semibold mb-3">Sales in this session</h2>
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Receipt #</TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Items</TableHead>
                  <TableHead>Paid by</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sales?.length ? sales.map((tx: any) => (
                  <TableRow key={tx.id} className={tx.status === 'voided' ? 'opacity-60' : ''}>
                    <TableCell className="font-mono text-xs">{tx.transaction_number}</TableCell>
                    <TableCell className="text-sm">{String(tx.date).slice(11, 16)}</TableCell>
                    <TableCell className="text-sm">
                      {tx.lines?.map((l: any) => `${l.qty}× ${l.product?.name}`).join(', ')}
                    </TableCell>
                    <TableCell className="text-sm">{tx.payments?.map((p: any) => p.method).join(' + ')}</TableCell>
                    <TableCell className="text-right font-medium">{formatCents(tx.total)}</TableCell>
                    <TableCell>
                      <Badge variant={tx.status === 'voided' ? 'destructive' : 'default'}>{tx.status}</Badge>
                      {tx.returned_total > 0 && <Badge variant="outline" className="ml-1">returned {formatCents(tx.returned_total)}</Badge>}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link href={`/pos/receipts/${tx.id}`} className={buttonVariants({ size: 'sm', variant: 'ghost' })}>Receipt</Link>
                      {tx.status !== 'voided' && !tx.returned_total && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => handleVoid(tx)}
                          disabled={voidMutation.isPending}
                        >
                          Void
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                )) : (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-6">
                      No sales yet in this session.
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
      <div>
        <h2 className="text-lg font-semibold mb-3">Session History</h2>
        {isLoading ? (
          <p className="text-muted-foreground">Loading…</p>
        ) : (
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Warehouse</TableHead>
                  <TableHead>Opened</TableHead>
                  <TableHead>Closed</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Expected Cash</TableHead>
                  <TableHead className="text-right">Actual Cash</TableHead>
                  <TableHead className="text-right">Variance</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions?.data?.length || sessions?.length ? (
                  (sessions?.data ?? sessions).map((s: any) => (
                    <TableRow key={s.id}>
                      <TableCell>{s.id}</TableCell>
                      <TableCell>{s.warehouse?.name ?? '—'}</TableCell>
                      <TableCell className="text-sm">{s.opened_at}</TableCell>
                      <TableCell className="text-sm">{s.closed_at ?? '—'}</TableCell>
                      <TableCell>
                        <Badge variant={s.status === 'open' ? 'default' : 'secondary'}>
                          {s.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">{formatCents(s.expected_cash)}</TableCell>
                      <TableCell className="text-right">
                        {s.actual_cash != null ? formatCents(s.actual_cash) : '—'}
                      </TableCell>
                      <TableCell className={`text-right font-medium ${s.variance < 0 ? 'text-destructive' : ''}`}>
                        {s.variance != null
                          ? (s.variance > 0 ? '+' : s.variance < 0 ? '-' : '') + formatCents(Math.abs(s.variance))
                          : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Link href={`/pos/sessions/${s.id}`} className={buttonVariants({ size: 'sm', variant: 'ghost' })}>Report</Link>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                      No sessions found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
