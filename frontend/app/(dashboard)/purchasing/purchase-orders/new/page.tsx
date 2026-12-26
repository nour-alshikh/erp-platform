'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useVendorOptions } from '@/lib/hooks/usePurchasing';
import { useProductOptions } from '@/lib/hooks/useInventory';
import { useCreatePurchaseOrder } from '@/lib/hooks/usePurchasing';
import { formatCents, toCents } from '@/lib/utils/money';
import { useRateOf } from '@/lib/hooks/useCurrencies';
import { CurrencyField, convertPrice } from '@/components/CurrencyFields';
import { apiError, today } from '@/components/forms';
import { priceLines } from '@/lib/utils/pricing';
import { t } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

interface LineItem {
  product_id: string;
  qty: string;
  unit_cost: string;
  tax_rate: string;
}

const emptyLine = (): LineItem => ({ product_id: '', qty: '', unit_cost: '', tax_rate: '' });
const priced = (l: LineItem) => ({ qty: parseInt(l.qty) || 0, unit_price: l.unit_cost ? toCents(l.unit_cost) : 0, tax_rate: Number(l.tax_rate || 0) });

export default function NewPurchaseOrderPage() {
  const router = useRouter();
  const { data: vendors } = useVendorOptions();
  const { data: products } = useProductOptions();
  const createMutation = useCreatePurchaseOrder();

  const [vendorId, setVendorId] = useState('');
  const [date, setDate]         = useState(today());
  const [notes, setNotes]       = useState('');
  const [currency, setCurrency] = useState('');
  const rateOf = useRateOf();
  const [lines, setLines]       = useState<LineItem[]>([emptyLine()]);

  const totals = useMemo(() => priceLines(lines.map(priced)), [lines]);

  /** Costs already typed keep their value. */
  function changeCurrency(code: string) {
    setLines((prev) => prev.map((l) => ({ ...l, unit_cost: convertPrice(l.unit_cost, rateOf(currency), rateOf(code)) })));
    setCurrency(code);
  }

  function updateLine(index: number, field: keyof LineItem, value: string) {
    setLines((prev) => prev.map((l, i) => {
      if (i !== index) return l;
      const next = { ...l, [field]: value };
      // Pre-fill the unit cost and VAT from the product card when a product is picked.
      if (field === 'product_id') {
        const p = products?.find((x: any) => String(x.id) === value);
        if (p && !l.unit_cost) next.unit_cost = convertPrice(String(p.cost_price / 100), '1', rateOf(currency));
        if (p) next.tax_rate = String(p.effective_tax_rate);
      }
      return next;
    }));
  }

  function addLine() {
    setLines((prev) => [...prev, emptyLine()]);
  }

  function removeLine(index: number) {
    setLines((prev) => prev.filter((_, i) => i !== index));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const validLines = lines.filter((l) => l.product_id && parseInt(l.qty) > 0);
    if (!vendorId || validLines.length === 0) {
      toast.error(t('Select a vendor and add at least one product line.'));
      return;
    }

    createMutation.mutate(
      {
        vendor_id: Number(vendorId),
        date,
        currency: currency || undefined,
        notes: notes || undefined,
        lines: validLines.map((l) => ({
          product_id: Number(l.product_id),
          qty:        parseInt(l.qty),
          unit_cost:  l.unit_cost ? toCents(l.unit_cost) : 0,
          tax_rate:   Number(l.tax_rate || 0),
        })),
      },
      {
        onSuccess: () => {
          toast.success(t('Purchase order created'));
          router.push('/purchasing/purchase-orders');
        },
        onError: (err: any) => toast.error(apiError(err, t('Failed to create purchase order'))),
      },
    );
  }

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-bold mb-6">{t('New Purchase Order')}</h1>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium mb-1 block">{t('Vendor')}</label>
            <select
              className="w-full h-9 rounded-lg border border-input bg-card px-3 text-sm dark:bg-input/30"
              value={vendorId}
              onChange={(e) => setVendorId(e.target.value)}
              required
            >
              <option value="">{t('Select vendor…')}</option>
              {vendors?.map((v: any) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">{t('Date')}</label>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
          <CurrencyField value={currency} onChange={changeCurrency} hint={t('The bill will be in it too')} />
        </div>

        <div>
          <label className="text-sm font-medium mb-1 block">{t('Notes')}</label>
          <Input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('Optional notes…')}
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">{t('Lines')}</span>
            <Button type="button" variant="ghost" size="sm" onClick={addLine}>
              {t('+ Add Line')}
            </Button>
          </div>

          <div className="rounded-xl border bg-card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40">
                <tr>
                  <th className="px-3 py-2 text-start font-medium">{t('Product')}</th>
                  <th className="px-3 py-2 text-start font-medium w-24">{t('Qty')}</th>
                  <th className="px-3 py-2 text-start font-medium w-32">{t('Unit Cost')}</th>
                  <th className="px-3 py-2 text-start font-medium w-24">{t('VAT %')}</th>
                  <th className="px-3 py-2 text-end font-medium w-28">{t('Line Total')}</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {lines.map((line, i) => (
                  <tr key={i} className="border-b last:border-0">
                    <td className="px-3 py-2">
                      <select
                        className="w-full h-9 rounded-lg border border-input bg-card px-3 text-sm dark:bg-input/30"
                        value={line.product_id}
                        onChange={(e) => updateLine(i, 'product_id', e.target.value)}
                      >
                        <option value="">{t('Select product…')}</option>
                        {products?.map((p: any) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        type="number"
                        min="1"
                        value={line.qty}
                        onChange={(e) => updateLine(i, 'qty', e.target.value)}
                        className="w-full"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        type="number"
                        min="0"
                        value={line.unit_cost}
                        onChange={(e) => updateLine(i, 'unit_cost', e.target.value)}
                        className="w-full"
                        step="0.01"
                        placeholder="0.00"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        type="number" min="0" max="100" step="0.01" aria-label={t('VAT %')}
                        value={line.tax_rate}
                        onChange={(e) => updateLine(i, 'tax_rate', e.target.value)}
                        className="w-full"
                      />
                    </td>
                    <td className="px-3 py-2 text-end">
                      {formatCents((parseInt(line.qty) || 0) * (line.unit_cost ? toCents(line.unit_cost) : 0))}
                    </td>
                    <td className="px-3 py-2">
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeLine(i)}
                          className="text-muted-foreground hover:text-destructive text-lg leading-none"
                        >
                          ×
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t bg-muted/20">
                <tr>
                  <td colSpan={4} className="px-3 pt-2 text-end">{t('Before VAT')}</td>
                  <td className="px-3 pt-2 text-end">{formatCents(totals.net)}</td>
                  <td />
                </tr>
                <tr>
                  <td colSpan={4} className="px-3 py-1 text-end">{t('VAT')}</td>
                  <td className="px-3 py-1 text-end">{formatCents(totals.tax)}</td>
                  <td />
                </tr>
                <tr>
                  <td colSpan={4} className="px-3 py-2 text-end font-medium">{t('Total')}</td>
                  <td className="px-3 py-2 text-end font-semibold">{formatCents(totals.total, currency)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div className="flex gap-3">
          <Button type="submit" disabled={createMutation.isPending}>
            {createMutation.isPending ? t('Creating…') : t('Create Purchase Order')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.push('/purchasing/purchase-orders')}
          >
            {t('Cancel')}
          </Button>
        </div>
      </form>
    </div>
  );
}
