'use client';

import { useState } from 'react';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { Company, CompanyPayload } from '@/lib/api/settings';
import { useCompany, useRemoveLogo, useUpdateCompany, useUploadLogo } from '@/lib/hooks/useSettings';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { apiError } from '@/components/forms';
import { CompanyFields } from '@/components/settings/CompanyFields';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Card, cardStyles } from '@/components/ui/card';
import { PageSkeleton } from '@/components/ui/PageSkeleton';

const MAX_LOGO_KB = 512;

export default function CompanyPage() {
  const { data: company, isLoading } = useCompany();

  if (isLoading) return <PageSkeleton />;
  if (!company) return <p className="text-destructive">{t('Could not load the company settings.')}</p>;

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold">{t('Company Settings')}</h1>
      <LogoPanel company={company} />
      <DetailsForm company={company} />
    </div>
  );
}

function LogoPanel({ company }: { company: Company }) {
  const upload = useUploadLogo();
  const remove = useRemoveLogo();

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same file can be chosen again
    if (!file) return;
    if (file.size > MAX_LOGO_KB * 1024) { toast.error(t('The logo must be {size} KB or smaller', { size: MAX_LOGO_KB })); return; }
    upload.mutate(file, {
      onSuccess: () => toast.success(t('Logo saved')),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  async function handleRemove() {
    if (!(await confirm({ title: t('Remove the logo?'), text: t('Vouchers, receipts and payslips will be printed without it.'), action: t('Remove logo'), icon: 'hide_image', danger: true }))) return;
    remove.mutate(undefined, { onSuccess: () => toast.success(t('Logo removed')), onError: (err) => toast.error(apiError(err)) });
  }

  return (
    <Card title={t('Logo')} className="flex flex-wrap items-center gap-6">
      <div className="h-24 w-24 rounded-lg border bg-white flex items-center justify-center overflow-hidden shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- a data URI, nothing for next/image to optimise */}
        {company.logo ? <img src={company.logo} alt={t('Company logo')} className="max-h-full max-w-full object-contain" />
          : <span className="text-xs text-neutral-500">{t('No logo')}</span>}
      </div>
      <div className="space-y-2">
        <input type="file" accept="image/png,image/jpeg,image/webp" aria-label={t('Upload logo')} className="block text-sm"
          onChange={handleFile} disabled={upload.isPending} />
        <p className="text-xs text-muted-foreground">{t('Printed on vouchers, receipts and payslips. PNG, JPG or WebP, up to {size} KB.', { size: MAX_LOGO_KB })}</p>
        {company.logo && (
          <Button size="sm" variant="danger" pending={remove.isPending} onClick={handleRemove}>
            <Icon name="hide_image" />{t('Remove logo')}
          </Button>
        )}
      </div>
    </Card>
  );
}

function DetailsForm({ company }: { company: Company }) {
  const update = useUpdateCompany();
  const [form, setForm] = useState<CompanyPayload>({
    name: company.name,
    address: company.address ?? '',
    tax_number: company.tax_number ?? '',
    currency: company.currency,
    tax_rate: company.tax_rate,
    fiscal_year_start_month: company.fiscal_year_start_month,
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    update.mutate(form, {
      onSuccess: () => toast.success(t('Company settings saved')),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <form onSubmit={handleSubmit} className={cn(cardStyles, 'grid grid-cols-1 gap-4 p-5 sm:grid-cols-2')}>
      <CompanyFields form={form} onChange={setForm} />
      <div className="sm:col-span-2">
        <Button type="submit" loading={update.isPending}><Icon name="save" />{update.isPending ? t('Saving…') : t('Save')}</Button>
      </div>
    </form>
  );
}
