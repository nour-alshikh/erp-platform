'use client';

import type { ReactNode } from 'react';
import type { OpeningChoices } from '@/lib/api/opening';
import { formatCents, toCents } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { SelectField } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { IconButton } from '@/components/ui/icon-button';
import { Icon } from '@/components/ui/icon';

export interface DocumentRow { key: number; party: string; number: string; date: string; due: string; amount: string }
export interface StockRow { key: number; product: string; warehouse: string; qty: string; cost: string }

let lastKey = 0;
export const newDocument = (): DocumentRow => ({ key: ++lastKey, party: '', number: '', date: '', due: '', amount: '' });
export const newStock = (warehouse = ''): StockRow => ({ key: ++lastKey, product: '', warehouse, qty: '', cost: '' });

export const cents = (value: string) => toCents(value || '0');
export const stockValue = (row: StockRow) => Number(row.qty || 0) * cents(row.cost);

function Rows({ title, hint, total, headings, addLabel, onAdd, children }: {
  title: string; hint: string; total: number; headings: string[]; addLabel: string; onAdd: () => void; children: ReactNode[];
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{hint}</p>
        </div>
        <p className="font-semibold whitespace-nowrap">{formatCents(total)}</p>
      </div>
      {children.length > 0 && (
        <div className="rounded-xl border bg-card overflow-x-auto">
          <Table>
            <TableHeader><TableRow>{headings.map((h) => <TableHead key={h}>{h}</TableHead>)}<TableHead /></TableRow></TableHeader>
            <TableBody>{children}</TableBody>
          </Table>
        </div>
      )}
      <Button type="button" variant="outline" size="sm" onClick={onAdd}><Icon name="playlist_add" />{addLabel}</Button>
    </section>
  );
}

const RemoveCell = ({ onClick }: { onClick: () => void }) => (
  <TableCell><IconButton icon="delete" label={t('Remove')} variant="danger" onClick={onClick} /></TableCell>
);

/** Unpaid customer invoices or vendor bills from before the opening date. */
export function DocumentRows({ kind, parties, openingDate, rows, onChange }: {
  kind: 'customer' | 'vendor';
  parties: OpeningChoices['customers'];
  openingDate: string;
  rows: DocumentRow[];
  onChange: (rows: DocumentRow[]) => void;
}) {
  const isCustomer = kind === 'customer';
  const set = (key: number, change: Partial<DocumentRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...change } : r)));

  return (
    <Rows
      title={isCustomer ? t('Unpaid customer invoices') : t('Unpaid vendor bills')}
      hint={isCustomer ? t('One line for each old invoice a customer has not fully paid. Enter only what is still unpaid.')
        : t('One line for each old bill you have not fully paid. Enter only what is still unpaid.')}
      total={rows.reduce((sum, r) => sum + cents(r.amount), 0)}
      headings={[t(isCustomer ? 'Customer' : 'Vendor'), t('Number'), t('Date'), t('Due date'), t('Unpaid amount')]}
      addLabel={isCustomer ? t('Add invoice') : t('Add bill')}
      onAdd={() => onChange([...rows, newDocument()])}
    >
      {rows.map((row) => (
        <TableRow key={row.key}>
          <TableCell className="min-w-44">
            <SelectField aria-label={isCustomer ? t('Customer') : t('Vendor')} value={row.party} onChange={(e) => set(row.key, { party: e.target.value })} required>
              <option value="">{isCustomer ? t('Select customer…') : t('Select vendor…')}</option>
              {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </SelectField>
          </TableCell>
          <TableCell className="min-w-32"><Input aria-label={t('Number')} value={row.number} maxLength={50} placeholder={t('Automatic')} onChange={(e) => set(row.key, { number: e.target.value })} /></TableCell>
          <TableCell><DateField aria-label={t('Date')} value={row.date} max={openingDate} onChange={(e) => set(row.key, { date: e.target.value })} required /></TableCell>
          <TableCell><DateField aria-label={t('Due date')} title={t('Empty = use the payment terms')} value={row.due} min={row.date} onChange={(e) => set(row.key, { due: e.target.value })} /></TableCell>
          <TableCell className="min-w-32"><Input type="number" money aria-label={t('Unpaid amount')} min="0.01" step="0.01" value={row.amount} onChange={(e) => set(row.key, { amount: e.target.value })} required /></TableCell>
          <RemoveCell onClick={() => onChange(rows.filter((r) => r.key !== row.key))} />
        </TableRow>
      ))}
    </Rows>
  );
}

export function StockRows({ products, warehouses, rows, onChange }: {
  products: OpeningChoices['products'];
  warehouses: OpeningChoices['warehouses'];
  rows: StockRow[];
  onChange: (rows: StockRow[]) => void;
}) {
  const set = (key: number, change: Partial<StockRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...change } : r)));

  function chooseProduct(key: number, id: string) {
    const product = products.find((p) => String(p.id) === id);
    set(key, { product: id, cost: product ? String(product.cost_price / 100) : '' });
  }

  return (
    <Rows
      title={t('Stock on hand')}
      hint={t('The quantity of each product in each warehouse, and what one unit cost you. Use two lines if the same product was bought at two costs.')}
      total={rows.reduce((sum, r) => sum + stockValue(r), 0)}
      headings={[t('Product'), t('Warehouse'), t('Quantity'), t('Unit cost'), t('Value')]}
      addLabel={t('Add product')}
      onAdd={() => onChange([...rows, newStock(rows.at(-1)?.warehouse ?? String(warehouses[0]?.id ?? ''))])}
    >
      {rows.map((row) => (
        <TableRow key={row.key}>
          <TableCell className="min-w-52">
            <SelectField aria-label={t('Select product')} value={row.product} onChange={(e) => chooseProduct(row.key, e.target.value)} required>
              <option value="">{t('Select product…')}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
            </SelectField>
          </TableCell>
          <TableCell className="min-w-40">
            <SelectField aria-label={t('Select warehouse')} value={row.warehouse} onChange={(e) => set(row.key, { warehouse: e.target.value })} required>
              <option value="">{t('Select warehouse…')}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </SelectField>
          </TableCell>
          <TableCell className="min-w-24"><Input type="number" aria-label={t('Quantity')} min="1" step="1" value={row.qty} onChange={(e) => set(row.key, { qty: e.target.value })} required /></TableCell>
          <TableCell className="min-w-28"><Input type="number" money aria-label={t('Unit cost')} min="0" step="0.01" value={row.cost} onChange={(e) => set(row.key, { cost: e.target.value })} required /></TableCell>
          <TableCell className="text-end">{formatCents(stockValue(row))}</TableCell>
          <RemoveCell onClick={() => onChange(rows.filter((r) => r.key !== row.key))} />
        </TableRow>
      ))}
    </Rows>
  );
}
