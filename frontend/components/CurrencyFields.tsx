'use client';

import type { ComponentProps } from 'react';

import { useCurrencies } from '@/lib/hooks/useCurrencies';
import { useCompany } from '@/lib/hooks/useSettings';
import { t } from '@/lib/i18n';
import { formatCents, toCents } from '@/lib/utils/money';
import { Field, SelectField } from '@/components/forms';
import { UnitInput } from '@/components/ui/input-extras';

/** Chooses the currency of a document. Not shown in a company that only uses its own. */
export function CurrencyField({ value, onChange, hint, className }: {
  /** Code, or '' for the company's own currency. */
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  className?: string;
}) {
  const { data: currencies } = useCurrencies();
  const { data: company } = useCompany();
  if (!currencies?.length) return null;

  return (
    <Field name="currency" label={t('Currency')} hint={hint} className={className}>
      <SelectField value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('{code} (company currency)', { code: company?.currency })}</option>
        {currencies.map((c) => <option key={c.id} value={c.code}>{c.code} · {c.name}</option>)}
      </SelectField>
    </Field>
  );
}

/** The exchange rate of a document in another currency, and what an amount is worth at it. Not shown for the company's own. */
export function RateField({ currency, value, onChange, cents, className }: {
  currency: string | null | undefined;
  value: string;
  onChange: (value: string) => void;
  /** Amount to show in the company's currency. */
  cents?: number;
  className?: string;
}) {
  const { data: company } = useCompany();
  if (!currency) return null;

  return (
    <Field name="exchange_rate" label={t('Exchange rate')} required className={className}
      hint={cents && Number(value) > 0
        ? t('Worth {amount}', { amount: formatCents(toBase(cents, value), company?.currency) })
        : t('The value of 1 {currency} in {company}', { currency, company: company?.currency })}>
      <UnitInput unit={company?.currency} min="0.000001" step="0.000001" value={value} onChange={(e) => onChange(e.target.value)} required />
    </Field>
  );
}

/** An amount of money, with its currency at the end. Without one it is in the currency of the company. */
export function MoneyInput({ currency, ...props }: Omit<ComponentProps<typeof UnitInput>, 'unit' | 'ref'> & { currency?: string | null }) {
  const { data: company } = useCompany();
  return <UnitInput money unit={currency || company?.currency} step="0.01" placeholder="0.00" {...props} />;
}

/** Rounded the way the API does. */
export const toBase = (cents: number, rate: string | number) => Math.round(cents * Number(rate));

/** A typed price in another currency: from what the first is worth to what the second is worth. */
export function convertPrice(price: string, fromRate: string, toRate: string): string {
  if (!price || !(Number(fromRate) > 0) || !(Number(toRate) > 0) || fromRate === toRate) return price;
  return String(Math.round((toCents(price) * Number(fromRate)) / Number(toRate)) / 100);
}

/** An amount in the currency of its document, with its value in the company's underneath when that is another one. */
export function DocumentAmount({ cents, currency, base }: { cents: number; currency: string | null; base: number }) {
  const { data: company } = useCompany();

  return (
    <>
      {formatCents(cents, currency)}
      {currency && <span className="block text-xs font-normal text-muted-foreground">{formatCents(base, company?.currency)}</span>}
    </>
  );
}
