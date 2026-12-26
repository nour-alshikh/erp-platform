'use client';

import { useState, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCreateQuotation } from '@/lib/hooks/useSales';
import { useCustomerOptions } from '@/lib/hooks/useSales';
import { useProductOptions } from '@/lib/hooks/useInventory';
import { formatCents, toCents } from '@/lib/utils/money';
import { useRateOf } from '@/lib/hooks/useCurrencies';
import { CurrencyField, convertPrice } from '@/components/CurrencyFields';
import { priceLines } from '@/lib/utils/pricing';
import { t } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiError, today } from '@/components/forms';
import { toast } from 'sonner';

interface LineItem {
  product_id: number;
  name: string;
  qty: number;
  unit_price: string; // money as typed, e.g. "12.50"
  discount: string;
  tax_rate: number;
}

const cents = (v: string) => (v ? toCents(v) : 0);
const priced = (l: LineItem) => ({ qty: l.qty, unit_price: cents(l.unit_price), discount: cents(l.discount), tax_rate: l.tax_rate });
const lineTotal = (l: LineItem) => l.qty * cents(l.unit_price) - cents(l.discount);

export default function NewQuotationPage() {
  const router = useRouter();
  const { data: customers } = useCustomerOptions();
  const { data: products }  = useProductOptions();
  const createMutation      = useCreateQuotation();

  // Opened from an opportunity, whose customer it must be for.
  const params              = useSearchParams();
  const opportunityId       = Number(params.get('opportunity_id')) || undefined;

  const [customerId,  setCustomerId]  = useState(params.get('customer_id') ?? '');
  const [date,        setDate]        = useState(today());
  const [validUntil,  setValidUntil]  = useState('');
  const [notes,       setNotes]       = useState('');
  const [lines,       setLines]       = useState<LineItem[]>([]);
  const [productSel,  setProductSel]  = useState('');
  const [currency,    setCurrency]    = useState('');
  const rateOf = useRateOf();

  const totals = useMemo(() => priceLines(lines.map(priced)), [lines]);

  /** Prices already typed keep their value. */
  function changeCurrency(code: string) {
    const convert = (price: string) => convertPrice(price, rateOf(currency), rateOf(code));
    setLines((prev) => prev.map((l) => ({ ...l, unit_price: convert(l.unit_price), discount: convert(l.discount) })));
    setCurrency(code);
  }

  function addLine() {
    if (!productSel) return;
    const product = products?.find((p: any) => p.id === parseInt(productSel));
    if (!product) return;
    const exists = lines.find((l) => l.product_id === product.id);
    if (exists) {
      setLines((prev) =>
        prev.map((l) => l.product_id === product.id ? { ...l, qty: l.qty + 1 } : l),
      );
    } else {
      setLines((prev) => [
        ...prev,
        { product_id: product.id, name: product.name, qty: 1, unit_price: convertPrice(String(product.selling_price / 100), '1', rateOf(currency)), discount: '', tax_rate: product.effective_tax_rate },
      ]);
    }
    setProductSel('');
  }

  function updateLine(idx: number, field: keyof LineItem, value: number | string) {
    setLines((prev) => prev.map((l, i) => i === idx ? { ...l, [field]: value } : l));
  }

  function removeLine(idx: number) {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!customerId) { toast.error(t('Select a customer')); return; }
    if (lines.length === 0) { toast.error(t('Add at least one line item')); return; }

    createMutation.mutate(
      {
        customer_id: parseInt(customerId),
        opportunity_id: opportunityId,
        date,
        valid_until: validUntil || undefined,
        currency:    currency || undefined,
        notes:       notes || undefined,
        lines: lines.map((l) => ({
          product_id: l.product_id,
          qty:        l.qty,
          unit_price: cents(l.unit_price),
          discount:   cents(l.discount) || undefined,
        })),
      },
      {
        onSuccess: () => { toast.success(t('Quotation created')); router.push(opportunityId ? `/crm/opportunities/${opportunityId}` : '/sales/quotations'); },
        onError: (e: any) => toast.error(apiError(e, t('Failed'))),
      },
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold">{t('New Quotation')}</h1>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Header fields */}
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2 sm:col-span-1">
            <label className="text-sm font-medium mb-1 block">{t('Customer *')}</label>
            <select
              className="h-9 rounded-lg border border-input bg-card px-3 text-sm dark:bg-input/30 w-full"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              disabled={!!opportunityId}
              required
            >
              <option value="">{t('Select customer…')}</option>
              {customers?.map((c: any) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">{t('Date *')}</label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">{t('Valid Until')}</label>
            <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
          </div>
          <CurrencyField value={currency} onChange={changeCurrency} hint={t('The order and the invoice will be in it too')} />
          <div className="col-span-2">
            <label className="text-sm font-medium mb-1 block">{t('Notes')}</label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('Optional notes…')} />
          </div>
        </div>

        {/* Line items */}
        <div className="space-y-3">
          <h2 className="font-semibold">{t('Line Items')}</h2>

          {/* Add product */}
          <div className="flex gap-2">
            <select
              className="h-9 rounded-lg border border-input bg-card px-3 text-sm dark:bg-input/30 flex-1"
              value={productSel}
              onChange={(e) => setProductSel(e.target.value)}
            >
              <option value="">{t('Select product to add…')}</option>
              {products?.map((p: any) => (
                <option key={p.id} value={p.id}>{p.name} — {formatCents(p.selling_price)}</option>
              ))}
            </select>
            <Button type="button" variant="outline" onClick={addLine} disabled={!productSel}>
              {t('Add')}
            </Button>
          </div>

          {/* Lines table */}
          {lines.length > 0 && (
            <div className="rounded-xl border bg-card overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/40">
                  <tr>
                    <th className="text-start px-4 py-2 font-medium">{t('Product')}</th>
                    <th className="text-end px-4 py-2 font-medium w-24">{t('Qty')}</th>
                    <th className="text-end px-4 py-2 font-medium w-32">{t('Unit Price')}</th>
                    <th className="text-end px-4 py-2 font-medium w-28">{t('Discount (amount)')}</th>
                    <th className="text-end px-4 py-2 font-medium w-20">{t('VAT')}</th>
                    <th className="text-end px-4 py-2 font-medium w-28">{t('Line Total')}</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {lines.map((l, i) => (
                    <tr key={i}>
                      <td className="px-4 py-2"><bdi>{l.name}</bdi></td>
                      <td className="px-4 py-2">
                        <Input
                          type="number"
                          min="1"
                          value={l.qty}
                          onChange={(e) => updateLine(i, 'qty', parseInt(e.target.value) || 1)}
                          className="w-20 text-end h-8"
                        />
                      </td>
                      <td className="px-4 py-2">
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={l.unit_price}
                          onChange={(e) => updateLine(i, 'unit_price', e.target.value)}
                          className="w-28 text-end h-8"
                        />
                      </td>
                      <td className="px-4 py-2">
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={l.discount}
                          placeholder="0.00"
                          onChange={(e) => updateLine(i, 'discount', e.target.value)}
                          className="w-24 text-end h-8"
                        />
                      </td>
                      <td className="px-4 py-2 text-end text-muted-foreground">{l.tax_rate}%</td>
                      <td className="px-4 py-2 text-end font-medium">
                        {formatCents(lineTotal(l))}
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeLine(i)}
                          className="text-muted-foreground hover:text-destructive text-lg leading-none"
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-muted/20 border-t">
                  <tr>
                    <td colSpan={5} className="px-4 pt-2 text-end">{t('Before VAT')}</td>
                    <td className="px-4 pt-2 text-end">{formatCents(totals.net)}</td>
                    <td />
                  </tr>
                  <tr>
                    <td colSpan={5} className="px-4 py-1 text-end">{t('VAT')}</td>
                    <td className="px-4 py-1 text-end">{formatCents(totals.tax)}</td>
                    <td />
                  </tr>
                  <tr>
                    <td colSpan={5} className="px-4 py-2 text-end font-semibold">{t('Total')}</td>
                    <td className="px-4 py-2 text-end font-bold">{formatCents(totals.total, currency)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>

        <div className="flex gap-2">
          <Button type="submit" disabled={createMutation.isPending}>
            {createMutation.isPending ? t('Creating…') : t('Create Quotation')}
          </Button>
          <Button type="button" variant="ghost" onClick={() => router.back()}>
            {t('Cancel')}
          </Button>
        </div>
      </form>
    </div>
  );
}
