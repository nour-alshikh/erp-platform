'use client';

import { useState, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCurrentSession, useCreateTransaction } from '@/lib/hooks/usePOS';
import { useProductOptions } from '@/lib/hooks/useInventory';
import { formatCents, toCents, formatNumber } from '@/lib/utils/money';
import { percentOf, priceLines } from '@/lib/utils/pricing';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { apiError, RemoveButton } from '@/components/forms';
import { Button, buttonVariants } from '@/components/ui/button';
import { MoneyInput } from '@/components/CurrencyFields';
import { Input } from '@/components/ui/input';
import { SearchInput } from '@/components/ui/input-extras';
import { StatusBadge } from '@/components/ui/status-badge';
import { toast } from 'sonner';
import { Choice } from '@/components/ui/choice';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { IconButton } from '@/components/ui/icon-button';
import { cardButtonStyles, cardStyles } from '@/components/ui/card';
import { ButtonSkeleton, TextSkeleton, Waiting } from '@/components/ui/skeletons';

interface CartLine {
  product_id: number;
  name: string;
  qty: number;
  unit_price: number;
  tax_rate: number;
  discount: string; // money as typed, on the whole line
}

const cents = (v: string) => (v ? toCents(v) : 0);

/** The products until they arrive, each as big as a real one. */
const ProductsSkeleton = () => (
  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
    {Array.from({ length: 12 }, (_, i) => (
      <div key={i} className={cn(cardStyles, 'p-4')}>
        <TextSkeleton line="h-4.5" className={i % 2 ? 'w-3/4' : 'w-full'} /><TextSkeleton line="mt-1 h-4" className="h-2.5 w-1/2" /><TextSkeleton line="mt-2 h-6" className="w-2/3" />
      </div>
    ))}
  </div>
);

export default function PosTerminalPage() {
  const router   = useRouter();
  const { data: session, isLoading: sessionLoading } = useCurrentSession();
  const { data: products, isLoading: productsLoading } = useProductOptions();
  const createMutation = useCreateTransaction();

  const [search, setSearch]     = useState('');
  /** On a phone, which half of the screen shows. */
  const [side, setSide]         = useState<'products' | 'cart'>('products');
  const [cart, setCart]         = useState<CartLine[]>([]);
  const [saleDiscount, setSaleDiscount] = useState('');
  const [discountType, setDiscountType] = useState<'amount' | 'percent'>('amount');
  const [lastSale, setLastSale] = useState<{ id: number; transaction_number: string } | null>(null);
  const [cashInput, setCashInput] = useState('');
  const [cardInput, setCardInput] = useState('');
  const searchRef               = useRef<HTMLInputElement>(null);

  // Filter products by search
  const filtered = useMemo(() => {
    if (!products) return [];
    const q = search.toLowerCase();
    return q
      ? products.filter(
          (p: any) =>
            p.name.toLowerCase().includes(q) || (p.sku ?? '').toLowerCase().includes(q),
        )
      : products;
  }, [products, search]);

  const lines       = cart.map((l) => ({ ...l, discount: cents(l.discount) }));
  const cartValue   = priceLines(lines).value;
  const discount    = discountType === 'percent' ? percentOf(cartValue, Number(saleDiscount || 0)) : cents(saleDiscount);
  const totals      = priceLines(lines, discount);
  const cartTotal   = totals.total;
  const badDiscount = discount > cartValue || lines.some((l) => l.discount > l.qty * l.unit_price);
  const cashPaid    = cashInput ? toCents(cashInput) : 0;
  const cardPaid    = cardInput ? toCents(cardInput) : 0;
  const totalPaid   = cashPaid + cardPaid;
  const changeDue   = totalPaid - cartTotal;
  const canComplete = cart.length > 0 && !badDiscount && totalPaid >= cartTotal;

  function addToCart(product: any) {
    setCart((prev) => {
      const existing = prev.find((l) => l.product_id === product.id);
      if (existing) {
        return prev.map((l) =>
          l.product_id === product.id ? { ...l, qty: l.qty + 1 } : l,
        );
      }
      return [
        ...prev,
        {
          product_id: product.id,
          name:       product.name,
          qty:        1,
          unit_price: product.selling_price,
          tax_rate:   product.effective_tax_rate,
          discount:   '',
        },
      ];
    });
  }

  function updateQty(productId: number, delta: number) {
    setCart((prev) =>
      prev
        .map((l) => (l.product_id === productId ? { ...l, qty: l.qty + delta } : l))
        .filter((l) => l.qty > 0),
    );
  }

  function setLineDiscount(productId: number, value: string) {
    setCart((prev) => prev.map((l) => (l.product_id === productId ? { ...l, discount: value } : l)));
  }

  function removeFromCart(productId: number) {
    setCart((prev) => prev.filter((l) => l.product_id !== productId));
  }

  function clearCart() {
    setCart([]);
    setSaleDiscount('');
    setCashInput('');
    setCardInput('');
    searchRef.current?.focus();
  }

  function handleComplete() {
    if (!session || !canComplete) return;

    const payments: { method: 'cash' | 'card'; amount: number }[] = [];
    if (cashPaid > 0) payments.push({ method: 'cash', amount: cashPaid });
    if (cardPaid > 0) payments.push({ method: 'card', amount: cardPaid });

    createMutation.mutate(
      {
        pos_session_id: session.id,
        discount: discount || undefined,
        lines: lines.map((l) => ({
          product_id: l.product_id,
          qty:        l.qty,
          unit_price: l.unit_price,
          discount:   l.discount || undefined,
        })),
        payments,
      },
      {
        onSuccess: (tx: any) => {
          toast.success(t('Sale {transactionNumber} completed', { transactionNumber: tx.transaction_number }));
          setLastSale(tx);
          clearCart();
        },
        onError: (e: any) =>
          toast.error(apiError(e, t('Transaction failed'))),
      },
    );
  }

  // Keyboard shortcut: / to focus search
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === '/' && document.activeElement !== searchRef.current) {
      e.preventDefault();
      searchRef.current?.focus();
    }
    // On a button or a link, Enter already does what that button does.
    const onControl = (e.target as HTMLElement).closest('button, a');
    if (e.key === 'Enter' && !onControl && canComplete && !createMutation.isPending) {
      handleComplete();
    }
  };

  if (sessionLoading) {
    return (
      <Waiting className="-m-4 flex min-h-[calc(100dvh-3.5rem)] flex-col md:-m-6 md:h-[calc(100vh-3.5rem)] md:flex-row">
        <div className="border-b p-3 md:hidden"><ButtonSkeleton className="w-full" /></div>
        <div className="flex min-w-0 flex-1 flex-col bg-muted/10 md:border-e">
          <div className="border-b p-4"><ButtonSkeleton className="w-full" /></div>
          <div className="p-4"><ProductsSkeleton /></div>
        </div>
        <div className="flex w-96 flex-col bg-card max-md:hidden">
          <div className="flex justify-between border-b px-4 py-2"><TextSkeleton line="h-6" className="h-3 w-24" /><Skeleton className="h-6 w-20" /></div>
          <div className="mt-auto space-y-4 border-t p-4"><ButtonSkeleton className="w-full" /><TextSkeleton line="h-7" className="h-5 w-full" /><ButtonSkeleton className="w-full" /><ButtonSkeleton className="w-full" /></div>
        </div>
      </Waiting>
    );
  }

  if (!session) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <p className="text-lg text-muted-foreground">{t('No active POS session.')}</p>
        <Button onClick={() => router.push('/pos/sessions')}><Icon name="lock_open" />{t('Open a Session')}</Button>
      </div>
    );
  }

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className="-m-4 flex min-h-[calc(100dvh-3.5rem)] flex-col outline-none md:-m-6 md:h-[calc(100vh-3.5rem)] md:flex-row" onKeyDown={handleKeyDown} tabIndex={-1}>
      <div className="sticky -top-4 z-10 border-b bg-background p-3 md:hidden">
        <Choice label={t('Terminal')} value={side} onChange={setSide} options={[
          { value: 'products', label: t('Products'), icon: 'grid_view' },
          { value: 'cart', label: cart.length ? t('Cart · {total}', { total: formatCents(cartTotal) }) : t('Cart'), icon: 'shopping_cart_checkout' },
        ]} />
      </div>

      {/* Left panel — product browser */}
      <div className={cn('flex min-w-0 flex-1 flex-col bg-muted/10 md:border-e', side === 'cart' && 'max-md:hidden')}>
        {/* Search */}
        <div className="p-4 border-b">
          <SearchInput
            ref={searchRef}
            value={search}
            onClear={() => setSearch('')}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search products… (press / to focus)')}
            autoFocus
          />
        </div>

        {/* Product grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {productsLoading ? (
            <Waiting><ProductsSkeleton /></Waiting>
          ) : filtered.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t('No products match.')}</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {filtered.map((p: any) => (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  className={cn(cardButtonStyles, 'p-4')}
                >
                  <p className="font-semibold text-sm leading-tight line-clamp-2"><bdi>{p.name}</bdi></p>
                  {p.sku && (
                    <p className="text-xs text-muted-foreground mt-1">{p.sku}</p>
                  )}
                  <p className="text-brand font-bold mt-2">{formatCents(p.selling_price)}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right panel — cart + payment */}
      <div className={cn('flex w-full flex-1 flex-col bg-card md:w-96 md:flex-none', side === 'products' && 'max-md:hidden')}>
        {/* Session info strip */}
        <div className="px-4 py-2 border-b bg-muted/30 text-xs text-muted-foreground flex justify-between">
          <span>{session.warehouse?.name}</span>
          <StatusBadge status="open">{t('Session #{id}', { id: session.id })}</StatusBadge>
        </div>

        {lastSale && cart.length === 0 && (
          <div className="px-4 py-3 border-b text-sm flex items-center justify-between gap-2">
            <span className="font-mono text-xs">{lastSale.transaction_number}</span>
            <Link href={`/pos/receipts/${lastSale.id}`} className={buttonVariants({ size: 'sm', variant: 'outline' })}><Icon name="print" />{t('Print receipt')}</Link>
          </div>
        )}

        {/* Cart items */}
        <div className="flex-1 overflow-y-auto">
          {cart.length === 0 ? (
            <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
              {t('Cart is empty — tap a product to add')}
            </div>
          ) : (
            <div className="divide-y">
              {cart.map((line) => (
                <div key={line.product_id} className="flex items-center gap-2 px-4 py-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate"><bdi>{line.name}</bdi></p>
                    <p className="text-xs text-muted-foreground">{t('{unitPrice} each', { unitPrice: formatCents(line.unit_price) })}</p>
                    <Input
                      type="number" money min="0" step="0.01" placeholder={t('Discount')} aria-label={t('Discount on {name}', { name: line.name })}
                      value={line.discount}
                      onChange={(e) => setLineDiscount(line.product_id, e.target.value)}
                      className="mt-1 max-w-28"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <IconButton icon="remove" variant="outline" label={t('One less of {name}', { name: line.name })} onClick={() => updateQty(line.product_id, -1)} />
                    <span className="w-6 text-center text-sm font-semibold">{formatNumber(line.qty)}</span>
                    <IconButton icon="add" variant="outline" label={t('One more of {name}', { name: line.name })} onClick={() => updateQty(line.product_id, 1)} />
                  </div>
                  <span className="w-20 text-end text-sm font-semibold">
                    {formatCents(line.qty * line.unit_price - cents(line.discount))}
                  </span>
                  <RemoveButton label={t('Remove {name}', { name: line.name })} onClick={() => removeFromCart(line.product_id)} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Totals + payment */}
        <div className="border-t p-4 space-y-4">
          <div className="flex items-center gap-2">
            <label htmlFor="sale-discount" className="text-sm flex-1">{t('Discount on the sale')}</label>
            <Input id="sale-discount" type="number" money={discountType === 'amount'} min="0" step="0.01" placeholder="0" value={saleDiscount}
              onChange={(e) => setSaleDiscount(e.target.value)} className="w-20 px-2 text-end" />
            <Choice value={discountType} label={t('Discount type')} onChange={setDiscountType} className="shrink-0"
              options={[{ value: 'amount', label: t('Amount') }, { value: 'percent', label: '%' }]} />
          </div>
          {badDiscount && <p className="text-sm text-destructive">{t('A discount is more than the price.')}</p>}

          {(discount > 0 || totals.tax > 0) && (
            <div className="text-sm text-muted-foreground">
              {discount > 0 && <p className="flex justify-between"><span>{t('Discount')}</span><span>−{formatCents(discount)}</span></p>}
              {totals.tax > 0 && <p className="flex justify-between"><span>{t('VAT')}</span><span>{formatCents(totals.tax)}</span></p>}
            </div>
          )}

          {/* Total */}
          <div className="flex justify-between text-xl font-bold">
            <span>{t('Total')}</span>
            <span>{formatCents(cartTotal)}</span>
          </div>

          {/* Payment inputs */}
          <div className="space-y-2">
            <label className="flex items-center gap-2">
              <span className="text-sm w-12">{t('Cash')}</span>
              <MoneyInput
                min="0"
                value={cashInput}
                onChange={(e) => setCashInput(e.target.value)}
                className="flex-1 [&_input]:text-end"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="text-sm w-12">{t('Card')}</span>
              <MoneyInput
                min="0"
                value={cardInput}
                onChange={(e) => setCardInput(e.target.value)}
                className="flex-1 [&_input]:text-end"
              />
            </label>
          </div>

          {/* Change due */}
          {totalPaid > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">{t('Change Due')}</span>
              <span className={changeDue >= 0 ? 'text-success font-semibold' : 'text-destructive font-semibold'}>
                {changeDue >= 0 ? formatCents(changeDue) : t('Short {amount}', { amount: formatCents(Math.abs(changeDue)) })}
              </span>
            </div>
          )}

          {/* Action buttons */}
          <div className="space-y-2">
            <Button className="w-full h-14 text-lg" disabled={!canComplete} loading={createMutation.isPending} onClick={handleComplete}>
              <Icon name="shopping_cart_checkout" />
              {createMutation.isPending ? t('Processing…') : t('Complete Sale ↵')}
            </Button>
            <Button variant="ghost" className="w-full" onClick={clearCart} disabled={cart.length === 0}>
              <Icon name="remove_shopping_cart" />{t('Clear Cart')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
