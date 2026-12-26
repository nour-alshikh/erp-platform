'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { PurchaseReturnPayload, ReturnModule, SalesReturnPayload } from '@/lib/api/returns';
import { useCreateReturn } from '@/lib/hooks/useReturns';
import { t } from '@/lib/i18n';
import { Field, FormPanel, SelectField, apiError, today } from '@/components/forms';
import { DateField } from '@/components/ui/date-field';
import { Input } from '@/components/ui/input';
import { ReturnLines, chosenLines, type QtyInputs, type ReturnableLine } from './ReturnLines';
import { returnLabel } from './labels';
import { Card } from '@/components/ui/card';
import { ButtonSkeleton, FieldSkeleton, PageSkeleton, TableSkeleton, TextSkeleton } from '@/components/ui/skeletons';

/** The page until the document arrives. */
export const ReturnFormSkeleton = ({ warehouse }: { warehouse?: boolean }) => (
  <PageSkeleton className="max-w-4xl" note={<TextSkeleton className="h-3 w-96" />}>
    <Card title={<TextSkeleton line="h-6" />} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {warehouse && <FieldSkeleton />}<FieldSkeleton /><FieldSkeleton />
      <div className="sm:col-span-2"><TableSkeleton cols="tnnin" rows={3} foot /></div>
      <div className="flex gap-2 sm:col-span-2"><ButtonSkeleton className="w-32" /><ButtonSkeleton className="w-24" /></div>
    </Card>
  </PageSkeleton>
);

export function ReturnForm({ module, title, note, lines, minDate, warehouses, initialWarehouseId, backTo, toPayload }: {
  module: ReturnModule;
  title: string;
  note: string;
  lines: ReturnableLine[];
  minDate: string;
  /** Left out when the goods can only leave from one warehouse. */
  warehouses?: { id: number; name: string }[];
  initialWarehouseId?: number | null;
  backTo: string;
  toPayload: (form: { date: string; notes?: string; warehouseId: number; lines: { id: number; qty: number }[] }) =>
    SalesReturnPayload | PurchaseReturnPayload;
}) {
  const router = useRouter();
  const create = useCreateReturn(module);
  const [warehouseId, setWarehouseId] = useState(String(initialWarehouseId ?? ''));
  const [date, setDate] = useState(today());
  const [notes, setNotes] = useState('');
  const [qty, setQty] = useState<QtyInputs>({});

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const chosen = chosenLines(qty);
    if (!chosen.length) {
      toast.error(t('Enter a quantity for at least one product'));
      return;
    }
    create.mutate(toPayload({ date, notes: notes || undefined, warehouseId: Number(warehouseId), lines: chosen }), {
      onSuccess: (saved) => {
        toast.success(t('{number} saved', { number: saved.number }));
        router.push(`${returnLabel[module].path}/${saved.id}`);
      },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-sm text-muted-foreground">{note}</p>
      </div>
      <FormPanel title={t(returnLabel[module].add)} onSubmit={handleSubmit} onCancel={() => router.push(backTo)}
        submitLabel={t('Save return')} pending={create.isPending}>
        {warehouses && (
          <Field name="warehouse_id" label={t('Goods go back to')} required>
            <SelectField value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} required>
              <option value="">{t('Select warehouse…')}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </SelectField>
          </Field>
        )}
        <Field name="date" label={t('Date')} required>
          <DateField min={minDate} value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field name="notes" label={t('Notes')}>
          <Input value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} placeholder={t('e.g. Damaged box')} />
        </Field>
        <div className="sm:col-span-2">
          <ReturnLines lines={lines} value={qty} onChange={setQty} />
        </div>
      </FormPanel>
    </div>
  );
}
