'use client';

import { useBranches } from '@/lib/hooks/useBranches';
import { t } from '@/lib/i18n';
import { Field, NativeSelect } from '@/components/forms';

/** Chooses a branch. Not shown in a company that has none. */
export function BranchField({ value, onChange, hint, className }: {
  /** Branch id, or '' for the whole company. */
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  className?: string;
}) {
  const { data: branches } = useBranches();
  if (!branches?.length) return null;

  return (
    <Field label={t('Branch')} hint={hint} className={className}>
      <NativeSelect value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('— Whole company —')}</option>
        {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </NativeSelect>
    </Field>
  );
}
