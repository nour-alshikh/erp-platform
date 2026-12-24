'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { VoucherMethod, VoucherType } from '@/lib/api/vouchers';
import { useParties, useVouchers } from '@/lib/hooks/useVouchers';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { formatCents } from '@/lib/utils/money';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/forms';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { methodLabel, voucherLabel } from './labels';

const emptyFilters = { date_from: '', date_to: '', party_id: '', method: '', status: '' };

export function VoucherList({ type }: { type: VoucherType }) {
  const { one, many, path } = voucherLabel[type];
  const partyType = type === 'receipt' ? 'customer' : 'vendor';
  const { hasPermission } = usePermissions();
  const [filters, setFilters] = useState(emptyFilters);
  const [page, setPage] = useState(1);
  const { data: parties } = useParties(partyType);
  const { data, isLoading, isError } = useVouchers({
    ...filters, type, page, party_type: filters.party_id ? partyType : '',
  });

  function setFilter(key: keyof typeof emptyFilters, value: string) {
    setFilters({ ...filters, [key]: value });
    setPage(1);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{many}</h1>
        {hasPermission('manage-journals') && (
          <Link href={`${path}/new`} className={buttonVariants()}>+ New {one}</Link>
        )}
      </div>

      <div className="flex gap-3 flex-wrap">
        <Input type="date" aria-label="From date" className="w-40" value={filters.date_from} onChange={(e) => setFilter('date_from', e.target.value)} />
        <Input type="date" aria-label="To date" className="w-40" value={filters.date_to} onChange={(e) => setFilter('date_to', e.target.value)} />
        <NativeSelect className="w-48" aria-label={partyType} value={filters.party_id} onChange={(e) => setFilter('party_id', e.target.value)}>
          <option value="">All {partyType}s and others</option>
          {parties?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </NativeSelect>
        <NativeSelect className="w-40" aria-label="Method" value={filters.method} onChange={(e) => setFilter('method', e.target.value)}>
          <option value="">All methods</option>
          {(Object.keys(methodLabel) as VoucherMethod[]).map((m) => <option key={m} value={m}>{methodLabel[m]}</option>)}
        </NativeSelect>
        <NativeSelect className="w-40" aria-label="Status" value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
          <option value="">All statuses</option>
          <option value="posted">Posted</option>
          <option value="cancelled">Cancelled</option>
        </NativeSelect>
      </div>

      {isLoading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : isError || !data ? (
        <p className="text-destructive">Could not load the vouchers.</p>
      ) : (
        <>
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Number</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>{type === 'receipt' ? 'Received from' : 'Paid to'}</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.length ? data.data.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell className="font-mono text-sm">
                      <Link href={`/accounting/vouchers/${v.id}`} className="underline underline-offset-4">{v.number}</Link>
                    </TableCell>
                    <TableCell>{v.date}</TableCell>
                    <TableCell className="font-medium">{v.party?.name ?? v.counter_account?.name ?? '—'}</TableCell>
                    <TableCell>{methodLabel[v.method]}</TableCell>
                    <TableCell className="max-w-[200px] truncate text-muted-foreground">{v.notes ?? '—'}</TableCell>
                    <TableCell>
                      <Badge variant={v.status === 'posted' ? 'default' : 'destructive'}>{v.status}</Badge>
                    </TableCell>
                    <TableCell className={`text-right font-medium ${v.status === 'cancelled' ? 'line-through text-muted-foreground' : ''}`}>
                      {formatCents(v.amount)}
                    </TableCell>
                  </TableRow>
                )) : (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-8">No vouchers found.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          {data.meta.last_page > 1 && (
            <div className="flex items-center justify-end gap-3 text-sm">
              <span className="text-muted-foreground">
                Page {data.meta.current_page} of {data.meta.last_page} · {data.meta.total} vouchers
              </span>
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <Button size="sm" variant="outline" disabled={page >= data.meta.last_page} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
