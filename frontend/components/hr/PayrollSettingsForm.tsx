'use client';

import { FormDialog } from '@/components/ui/dialog';
import { t } from '@/lib/i18n';
import { useState } from 'react';
import { toast } from 'sonner';
import type { PayrollSettings } from '@/lib/api/hr';
import { useUpdatePayrollSettings } from '@/lib/hooks/useHR';
import { Field, apiError } from '@/components/forms';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';

export function PayrollSettingsForm({ settings, onClose }: { settings: PayrollSettings; onClose: () => void }) {
  const update = useUpdatePayrollSettings();
  const [insurance, setInsurance] = useState(String(settings.social_insurance_rate));
  const [tax, setTax] = useState(String(settings.payroll_tax_rate));
  const [days, setDays] = useState(String(settings.working_days_per_month));
  const [absences, setAbsences] = useState(settings.deduct_absences);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    update.mutate({
      social_insurance_rate: Number(insurance),
      payroll_tax_rate: Number(tax),
      deduct_absences: absences,
      working_days_per_month: Number(days),
    }, {
      onSuccess: () => { toast.success(t('Payroll settings saved — recalculate open drafts to use them')); onClose(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <FormDialog title={t('Payroll settings')} onSubmit={handleSubmit} onCancel={onClose} pending={update.isPending}>
      <Field name="social_insurance_rate" label={t('Social insurance %')} required hint={t('The employee’s share, taken from the base salary. Goes to 2030.')}>
        <Input type="number" min="0" max="100" step="0.01" value={insurance} onChange={(e) => setInsurance(e.target.value)} required />
      </Field>
      <Field name="payroll_tax_rate" label={t('Payroll tax %')} required hint={t('Taken from the salary after absence, penalties and insurance. Goes to 2040.')}>
        <Input type="number" min="0" max="100" step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} required />
      </Field>
      <Field label={t('Absence')} hint={t('Counts the days marked “absent” in Attendance')}>
        <label className="flex items-center gap-2 h-10 text-sm">
          <Checkbox checked={absences} onChange={(e) => setAbsences(e.target.checked)} /> {t('Deduct absent days from the salary')}
        </label>
      </Field>
      <Field name="working_days_per_month" label={t('Working days per month')} required hint={t('One day’s pay = base salary ÷ this number')}>
        <Input type="number" min="1" max="31" value={days} onChange={(e) => setDays(e.target.value)} required />
      </Field>
    </FormDialog>
  );
}
