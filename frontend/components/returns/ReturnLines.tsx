'use client';

import { t } from '@/lib/i18n';
import { formatCents, formatNumber } from '@/lib/utils/money';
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
    <div className="rounded-xl border bg-card overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('Product')}</TableHead>
            <TableHead className="text-end">{t('Quantity')}</TableHead>
            <TableHead className="text-end">{t('Already returned')}</TableHead>
            <TableHead className="w-32">{t('Return now')}</TableHead>
            <TableHead className="text-end">{t('Value incl. VAT')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((line) => {
            const left = line.qty - line.returned;
            return (
              <TableRow key={line.id}>
                <TableCell className="font-medium"><bdi>{line.name}</bdi></TableCell>
                <TableCell className="text-end">{formatNumber(line.qty)}</TableCell>
                <TableCell className="text-end">{line.returned ? formatNumber(line.returned) : '—'}</TableCell>
                <TableCell>
                  <Input
                    type="number" min="0" max={left} step="1" disabled={!left}
                    aria-label={t('Quantity of {name} to return', { name: line.name })}
                    value={value[line.id] ?? ''}
                    placeholder="0"
                    onChange={(e) => onChange({ ...value, [line.id]: e.target.value })}
                  />
                </TableCell>
                <TableCell className="text-end">{formatCents(valueOf(line, Number(value[line.id] || 0)))}</TableCell>
              </TableRow>
            );
          })}
          <TableRow className="bg-muted/30 font-bold">
            <TableCell colSpan={4}>{t('Total')}</TableCell>
            <TableCell className="text-end">{formatCents(total)}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}
