'use client';

import { formatCents } from '@/lib/utils/money';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export interface ReturnableLine {
  id: number;
  name: string;
  qty: number;
  returned: number;
  /** Price of the whole line in cents, before VAT. */
  total: number;
  /** VAT of the whole line in cents. */
  tax: number;
}

/** Quantities typed per line id. */
export type QtyInputs = Record<number, string>;

/** The value of the units returned now. The API rounds the same way, so parts always add up to the line. */
const share = (amount: number, line: ReturnableLine, qty: number) =>
  Math.floor((amount * (line.returned + qty)) / line.qty) - Math.floor((amount * line.returned) / line.qty);
const valueOf = (line: ReturnableLine, qty: number) => share(line.total, line, qty) + share(line.tax, line, qty);

export const chosenLines = (inputs: QtyInputs) =>
  Object.entries(inputs).map(([id, qty]) => ({ id: Number(id), qty: Number(qty) })).filter((l) => l.qty > 0);

/** Choose how many of each sold or received line come back. */
export function ReturnLines({ lines, value, onChange }: {
  lines: ReturnableLine[];
  value: QtyInputs;
  onChange: (value: QtyInputs) => void;
}) {
  const total = lines.reduce((sum, l) => sum + valueOf(l, Number(value[l.id] || 0)), 0);

  return (
    <div className="border rounded-lg overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Product</TableHead>
            <TableHead className="text-right">Quantity</TableHead>
            <TableHead className="text-right">Already returned</TableHead>
            <TableHead className="w-32">Return now</TableHead>
            <TableHead className="text-right">Value incl. VAT</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((line) => {
            const left = line.qty - line.returned;
            return (
              <TableRow key={line.id}>
                <TableCell className="font-medium">{line.name}</TableCell>
                <TableCell className="text-right">{line.qty}</TableCell>
                <TableCell className="text-right">{line.returned || '—'}</TableCell>
                <TableCell>
                  <Input
                    type="number" min="0" max={left} step="1" disabled={!left}
                    aria-label={`Quantity of ${line.name} to return`}
                    value={value[line.id] ?? ''}
                    placeholder="0"
                    onChange={(e) => onChange({ ...value, [line.id]: e.target.value })}
                  />
                </TableCell>
                <TableCell className="text-right">{formatCents(valueOf(line, Number(value[line.id] || 0)))}</TableCell>
              </TableRow>
            );
          })}
          <TableRow className="bg-muted/30 font-bold">
            <TableCell colSpan={4}>Total</TableCell>
            <TableCell className="text-right">{formatCents(total)}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}
