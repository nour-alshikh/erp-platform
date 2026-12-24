'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { ReturnModule } from '@/lib/api/returns';
import { useReturns } from '@/lib/hooks/useReturns';
import { formatCents } from '@/lib/utils/money';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { returnLabel } from './labels';

export function ReturnList({ module }: { module: ReturnModule }) {
  const label = returnLabel[module];
  const [page, setPage] = useState(1);
  const { data, isLoading, isError } = useReturns(module, page);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{label.title}</h1>
      {isLoading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : isError || !data ? (
        <p className="text-destructive">Could not load the returns.</p>
      ) : (
        <>
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Number</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>{label.party}</TableHead>
                  <TableHead>{label.document}</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Credit left</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.length ? data.data.map((n) => (
                  <TableRow key={n.id}>
                    <TableCell className="font-mono text-sm">
                      <Link href={`${label.path}/${n.id}`} className="underline underline-offset-4">{n.number}</Link>
                    </TableCell>
                    <TableCell>{n.date}</TableCell>
                    <TableCell className="font-medium">{n.party?.name ?? '—'}</TableCell>
                    <TableCell className="font-mono text-sm">{n.document_number ?? '—'}</TableCell>
                    <TableCell className="text-right">{formatCents(n.total)}</TableCell>
                    <TableCell className="text-right font-medium">{n.remaining ? formatCents(n.remaining) : '—'}</TableCell>
                  </TableRow>
                )) : (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-8">{label.empty}</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          {data.meta.last_page > 1 && (
            <div className="flex items-center justify-end gap-3 text-sm">
              <span className="text-muted-foreground">Page {data.meta.current_page} of {data.meta.last_page}</span>
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <Button size="sm" variant="outline" disabled={page >= data.meta.last_page} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
