'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { CompanyPayload, CompanySummary } from '@/lib/api/settings';
import { useAuth } from '@/lib/hooks/useAuth';
import { useCompanies, useCreateCompany, useSetCompanyStatus } from '@/lib/hooks/useSettings';
import { t } from '@/lib/i18n';
import { apiError } from '@/components/forms';
import { CompanyFields } from '@/components/settings/CompanyFields';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { LocalTable } from '@/components/DataTable';
import { formatNumber } from '@/lib/utils/money';

const emptyForm: CompanyPayload = { name: '', address: '', tax_number: '', currency: 'EGP', tax_rate: 0, fiscal_year_start_month: 1 };

export default function CompaniesPage() {
  const { refresh, switchCompany } = useAuth();
  const { data: companies, isError } = useCompanies();
  const create = useCreateCompany();
  const setStatus = useSetCompanyStatus();
  const [form, setForm] = useState<CompanyPayload | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    create.mutate(form!, {
      onSuccess: () => { toast.success(t('Company added. Open it to start working in it.')); setForm(null); refresh(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  async function handleStatus(company: CompanySummary) {
    if (company.is_active && !(await confirm({ title: t('Close {name}?', { name: company.name }), text: t('Nobody can open it, and whoever is working in it is signed out. Its data is kept, and you can open it again.'), action: t('Close the company'), icon: 'lock', danger: true }))) return;
    setStatus.mutate({ id: company.id, active: !company.is_active }, {
      onSuccess: () => { toast.success(company.is_active ? t('Company closed') : t('Company opened again')); refresh(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Companies')}</h1>
        <Button onClick={() => setForm(emptyForm)}><Icon name="domain_add" />{t('New Company')}</Button>
      </div>
      <p className="text-sm text-muted-foreground max-w-3xl">
        {t('Each company has its own accounts, products, customers, employees and users. For shops of the same company, use branches instead.')}
      </p>

      <Presence>{form && (
        <FormDialog title={t('New Company')} onSubmit={handleSubmit} onCancel={() => setForm(null)} submitLabel={t('Add Company')} pending={create.isPending}>
          <CompanyFields form={form} onChange={setForm} />
          <p className="sm:col-span-2 text-xs text-muted-foreground">{t('It starts with the basic accounts and no other data. You become its Super Admin, and add the other users from inside it.')}</p>
        </FormDialog>
      )}</Presence>

      <LocalTable
        rows={companies} failed={isError} placeholder={t('Name')} empty=""
        columns={[
          {
            label: t('Name'), value: (c) => c.name,
            cell: (c) => <span className="font-medium">{c.name}{c.is_current && <span className="font-normal text-muted-foreground"> {t('(working here now)')}</span>}</span>,
          },
          { label: t('Currency'), value: (c) => c.currency, cell: (c) => c.currency },
          { label: t('Users'), value: (c) => c.users_count, end: true, cell: (c) => formatNumber(c.users_count) },
          { label: t('Status'), card: 'badge', cell: (c) => <StatusBadge status={c.is_active ? 'active' : 'closed'} /> },
        ]}
        actions={(c) => (c.is_current ? [] : [
          c.is_active && { icon: 'business', label: t('Open company'), onSelect: () => { switchCompany(c.id).catch((err) => toast.error(apiError(err))); } },
          c.is_active
            ? { icon: 'lock', label: t('Close company'), danger: true, pending: setStatus.isPending, onSelect: () => handleStatus(c) }
            : { icon: 'lock_open', label: t('Open company again'), pending: setStatus.isPending, onSelect: () => handleStatus(c) },
        ])}
      />
    </div>
  );
}
