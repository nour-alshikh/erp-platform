'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { PayrollAddition, PayrollItem, PayrollRun } from '@/lib/api/hr';
import { useAddPayrollItem, useApprovePayroll, useCancelPayroll, useRecalculatePayroll, useRemovePayrollItem } from '@/lib/hooks/useHR';
import { monthName } from '@/lib/utils/dates';
import { formatCents, toCents } from '@/lib/utils/money';
import { msg, t } from '@/lib/i18n';
import { payrollItemLabel } from '@/components/hr/labels';
import { Field, SelectField, apiError, RemoveButton } from '@/components/forms';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/CurrencyFields';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Choice } from '@/components/ui/choice';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';

const ADDITIONS: Record<PayrollAddition, string> = {
  bonus: msg('Bonus (+)'),
  overtime: msg('Overtime (+)'),
  penalty: msg('Penalty (−)'),
  advance: msg('Advance repayment (−)'),
};

const netOf = (items: PayrollItem[]) => items.reduce((sum, i) => sum + (i.type === 'deduction' ? -i.amount : i.amount), 0);

const onError = (err: unknown) => { toast.error(apiError(err)); };

export function PayrollRunDetails({ run }: { run: PayrollRun }) {
  const [adding, setAdding] = useState<{ id: number; name: string } | null>(null);
  const recalculate = useRecalculatePayroll();
  const removeItem = useRemovePayrollItem();
  const cancel = useCancelPayroll();
  const isDraft = run.status === 'draft';

  const items = run.items ?? [];
  const employees = Array.from(new Set(items.map((i) => i.employee_id))).map((id) => {
    const own = items.filter((i) => i.employee_id === id);
    return { id, name: own[0].employee?.name ?? `#${id}`, items: own };
  }).sort((a, b) => a.name.localeCompare(b.name));

  async function handleCancel() {
    if (!(await confirm({ title: t('Cancel the approval of {month}?', { month: monthName(run) }), text: t('A reversing entry is posted, the money counts as not paid, and advances taken from the salaries are owed again. The payroll becomes a draft that you can correct and approve again.'), action: t('Cancel approval'), icon: 'block', danger: true }))) return;
    cancel.mutate(run.id, { onSuccess: () => toast.success(t('The payroll is a draft again')), onError });
  }

  async function handleRemove(item: PayrollItem) {
    if (!(await confirm({ title: t('Remove {name}?', { name: payrollItemLabel(item) }), text: formatCents(item.amount), action: t('Remove'), icon: 'delete', danger: true }))) return;
    removeItem.mutate({ id: run.id, itemId: item.id }, { onError });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="font-semibold text-lg">
          {monthName(run)} <StatusBadge status={run.status} />
        </h2>
        {!isDraft && (
          <Button variant="danger" pending={cancel.isPending} onClick={handleCancel}><Icon name="block" />{t('Cancel approval')}</Button>
        )}
        {isDraft && (
          <Button variant="outline" pending={recalculate.isPending} onClick={() => recalculate.mutate(run.id, { onSuccess: () => toast.success(t('Payroll recalculated')), onError })}>
            <Icon name="calculate" />{recalculate.isPending ? t('Calculating…') : t('Recalculate')}
          </Button>
        )}
      </div>

      <Presence>{isDraft && adding && <AddItemForm key={adding.id} runId={run.id} employee={adding} onClose={() => setAdding(null)} />}</Presence>

      <div className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('Employee')}</TableHead>
              <TableHead>{t('Items')}</TableHead>
              <TableHead className="text-end">{t('Net salary')}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {employees.map((employee) => (
              <TableRow key={employee.id} className="align-top">
                <TableCell className="font-medium">{employee.name}</TableCell>
                <TableCell>
                  {employee.items.map((i) => (
                    <div key={i.id} className="flex items-center gap-2 text-sm">
                      <span className="w-40 truncate text-muted-foreground" title={payrollItemLabel(i)}>{payrollItemLabel(i)}</span>
                      <span className={`w-20 text-end ${i.type === 'deduction' ? 'text-destructive' : ''}`}>
                        {i.type === 'deduction' ? '−' : ''}{formatCents(i.amount)}
                      </span>
                      {isDraft && !i.is_auto && (
                        <RemoveButton label={t('Remove {name}', { name: payrollItemLabel(i) })} disabled={removeItem.isPending}
                          onClick={() => handleRemove(i)} />
                      )}
                    </div>
                  ))}
                </TableCell>
                <TableCell className="text-end font-semibold">{formatCents(netOf(employee.items))}</TableCell>
                <TableCell className="text-end space-x-1">
                  {isDraft && <IconButton icon="calculate" label={t('Add / deduct')} onClick={() => setAdding(employee)} />}
                  <IconButton icon="receipt_long" label={t('Payslip')} href={`/hr/payroll/${run.id}/payslips/${employee.id}`} />
                </TableCell>
              </TableRow>
            ))}
            {!employees.length && (
              <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-6">{t('No active employees were found for this run.')}</TableCell></TableRow>
            )}
            <TableRow className="font-semibold bg-muted/40">
              <TableCell colSpan={2}>{isDraft ? t('Total to pay') : run.paid_from === 'bank' ? t('Paid from the bank') : t('Paid from cash')}</TableCell>
              <TableCell className="text-end">{formatCents(netOf(items))}</TableCell>
              <TableCell />
            </TableRow>
          </TableBody>
        </Table>
      </div>

      {isDraft && employees.length > 0 && <ApproveForm run={run} net={netOf(items)} />}
    </div>
  );
}

function AddItemForm({ runId, employee, onClose }: { runId: number; employee: { id: number; name: string }; onClose: () => void }) {
  const add = useAddPayrollItem();
  const [category, setCategory] = useState<PayrollAddition>('bonus');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const isAdvance = category === 'advance';

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    add.mutate({ id: runId, data: { employee_id: employee.id, category, amount: toCents(amount), description: description || undefined } }, {
      onSuccess: () => { toast.success(t('{name} updated', { name: employee.name })); onClose(); },
      onError,
    });
  }

  return (
    <FormDialog title={t('Add or deduct — {name}', { name: employee.name })} onSubmit={handleSubmit} onCancel={onClose} pending={add.isPending}>
      <Field name="category" label={t('Type')} required hint={isAdvance ? t('Replaces the calculated repayment. Enter 0 to skip it this month.') : undefined}>
        <SelectField value={category} onChange={(e) => setCategory(e.target.value as PayrollAddition)}>
          {(Object.keys(ADDITIONS) as PayrollAddition[]).map((key) => <option key={key} value={key}>{t(ADDITIONS[key])}</option>)}
        </SelectField>
      </Field>
      <Field name="amount" label={t('Amount')} required>
        <MoneyInput min={isAdvance ? '0' : '0.01'} value={amount} onChange={(e) => setAmount(e.target.value)} required />
      </Field>
      <Field name="description" label={t('Description')} className="sm:col-span-2" hint={t('Shown on the payslip')}>
        <Input value={description} maxLength={255} onChange={(e) => setDescription(e.target.value)} placeholder={t('e.g. 12 overtime hours')} />
      </Field>
    </FormDialog>
  );
}

function ApproveForm({ run, net }: { run: PayrollRun; net: number }) {
  const approve = useApprovePayroll();
  const [paidFrom, setPaidFrom] = useState<'cash' | 'bank'>('cash');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const params = { month: monthName(run), amount: formatCents(net) };
    if (!(await confirm({
      title: t('Approve payroll for {month}?', params),
      text: paidFrom === 'bank' ? t('This records {amount} as salaries paid from the bank.', params) : t('This records {amount} as salaries paid from cash.', params),
      action: t('Approve & Pay'), icon: 'verified',
    }))) return;
    approve.mutate({ id: run.id, paidFrom }, {
      onSuccess: () => toast.success(t('Payroll approved and posted to accounting')),
      onError,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
      <Field name="paid_from" label={t('Pay from')}>
        <Choice value={paidFrom} onChange={setPaidFrom} options={[{ value: 'cash', label: t('1010 Cash'), icon: 'payments' }, { value: 'bank', label: t('1015 Bank'), icon: 'account_balance' }]} />
      </Field>
      <Button type="submit" loading={approve.isPending}><Icon name="verified" />{t('Approve & Pay')}</Button>
    </form>
  );
}
