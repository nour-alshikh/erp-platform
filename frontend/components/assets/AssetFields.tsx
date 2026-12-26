'use client';

import type { AssetCategory, AssetDetails, FixedAsset } from '@/lib/api/assets';
import { msg, t } from '@/lib/i18n';
import { formatCents, toCents } from '@/lib/utils/money';
import { BranchField } from '@/components/BranchField';
import { Field, SelectField } from '@/components/forms';
import { DateField } from '@/components/ui/date-field';
import { MoneyInput } from '@/components/CurrencyFields';
import { Input } from '@/components/ui/input';

export const categoryLabel: Record<AssetCategory, string> = {
  land: msg('Land'),
  building: msg('Building'),
  vehicle: msg('Vehicle'),
  machinery: msg('Machinery'),
  computer: msg('Computers and devices'),
  furniture: msg('Furniture'),
  other: msg('Other'),
};

/** As typed: money and years are text. */
export interface AssetInputs {
  name: string;
  category: AssetCategory;
  serial: string;
  notes: string;
  branchId: string;
  years: string;
  salvage: string;
  /** 2026-03 */
  from: string;
}

export const emptyAsset: AssetInputs = { name: '', category: 'vehicle', serial: '', notes: '', branchId: '', years: '', salvage: '', from: '' };

export const inputsOf = (asset: FixedAsset): AssetInputs => ({
  name: asset.name,
  category: asset.category,
  serial: asset.serial_number ?? '',
  notes: asset.notes ?? '',
  branchId: String(asset.branch?.id ?? ''),
  years: asset.life_months ? String(yearsOf(asset.life_months)) : '',
  salvage: asset.salvage_value ? String(asset.salvage_value / 100) : '',
  from: asset.depreciation_from?.slice(0, 7) ?? '',
});

const cents = (value: string) => (value ? toCents(value) : 0);
const monthsOf = (v: AssetInputs) => (v.category === 'land' ? 0 : Math.round(Number(v.years || 0) * 12));

export function toDetails(v: AssetInputs): AssetDetails {
  const months = monthsOf(v);
  return {
    name: v.name,
    category: v.category,
    serial_number: v.serial || undefined,
    notes: v.notes || undefined,
    branch_id: v.branchId ? Number(v.branchId) : undefined,
    ...(months ? { life_months: months, salvage_value: cents(v.salvage), depreciation_from: v.from ? `${v.from}-01` : undefined } : {}),
  };
}

export const yearsOf = (months: number) => Math.round((months / 12) * 100) / 100;

/** What the asset is. */
export function DescriptionFields({ value, onChange }: { value: AssetInputs; onChange: (value: AssetInputs) => void }) {
  const set = (changes: Partial<AssetInputs>) => onChange({ ...value, ...changes });

  return (
    <>
      <Field name="name" label={t('Name')} required>
        <Input value={value.name} maxLength={255} onChange={(e) => set({ name: e.target.value })} placeholder={t('e.g. Delivery van')} required autoFocus />
      </Field>
      <Field name="category" label={t('Category')} required>
        <SelectField value={value.category} onChange={(e) => set({ category: e.target.value as AssetCategory })}>
          {(Object.keys(categoryLabel) as AssetCategory[]).map((c) => <option key={c} value={c}>{t(categoryLabel[c])}</option>)}
        </SelectField>
      </Field>
      <Field name="serial_number" label={t('Serial number')} hint={t('Plate, chassis or device number')}>
        <Input value={value.serial} maxLength={100} onChange={(e) => set({ serial: e.target.value })} />
      </Field>
      <BranchField value={value.branchId} onChange={(branchId) => set({ branchId })} hint={t('Carries its depreciation')} />
      <Field name="notes" label={t('Notes')}>
        <Input value={value.notes} maxLength={1000} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
    </>
  );
}

/** How the asset loses value. */
export function LifeFields({ value, onChange, worth, owned }: {
  value: AssetInputs;
  onChange: (value: AssetInputs) => void;
  /** Cost less what was already taken, in cents. */
  worth: number;
  /** It was used before it was entered, so only the rest of its life counts. */
  owned?: boolean;
}) {
  const set = (changes: Partial<AssetInputs>) => onChange({ ...value, ...changes });

  if (value.category === 'land') {
    return <p className="sm:col-span-2 text-sm text-muted-foreground">{t('Land does not lose value, so it has no depreciation.')}</p>;
  }
  const months = monthsOf(value);
  const monthly = months ? Math.floor((worth - cents(value.salvage)) / months) : 0;

  return (
    <>
      <Field name="life_months" label={owned ? t('Years left to use it') : t('Years of use')} hint={monthly > 0 ? t('Depreciation of {amount} a month', { amount: formatCents(monthly) }) : t('Leave empty for something that does not lose value')}>
        <Input type="number" min="0.08" max="100" step="0.01" value={value.years} onChange={(e) => set({ years: e.target.value })} />
      </Field>
      {months > 0 && (
        <>
          <Field name="salvage_value" label={t('Value at the end')} hint={t('What you expect to sell it for after that. Usually 0.')}>
            <MoneyInput min="0" value={value.salvage} onChange={(e) => set({ salvage: e.target.value })} />
          </Field>
          <Field name="depreciation_from" label={t('First month of depreciation')} hint={t('Leave empty to start from the month of the date above')}>
            <DateField month value={value.from} onChange={(e) => set({ from: e.target.value })} />
          </Field>
        </>
      )}
    </>
  );
}
