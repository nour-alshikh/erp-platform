'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import type { CompanyPayload, CompanySummary } from '@/lib/api/settings';
import { useAuth } from '@/lib/hooks/useAuth';
import { useCompanies, useCreateCompany, useSetCompanyStatus } from '@/lib/hooks/useSettings';
import { t } from '@/lib/i18n';
import { FormPanel, apiError } from '@/components/forms';
import { CompanyFields } from '@/components/settings/CompanyFields';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';

const emptyForm: CompanyPayload = { name: '', address: '', tax_number: '', currency: 'EGP', tax_rate: 0, fiscal_year_start_month: 1 };

export default function CompaniesPage() {
  const { refresh, switchCompany } = useAuth();
  const { data: companies, isLoading, isError } = useCompanies();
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

  function handleStatus(company: CompanySummary) {
    if (company.is_active && !confirm(t('Close {name}? Nobody can open it, and whoever is working in it is signed out. Its data is kept, and you can open it again.', { name: company.name }))) return;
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

      {form && (
        <FormPanel title={t('New Company')} onSubmit={handleSubmit} onCancel={() => setForm(null)} submitLabel={t('Add Company')} pending={create.isPending}>
          <CompanyFields form={form} onChange={setForm} />
          <p className="sm:col-span-2 text-xs text-muted-foreground">{t('It starts with the basic accounts and no other data. You become its Super Admin, and add the other users from inside it.')}</p>
        </FormPanel>
      )}

      {isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : isError ? (
        <p className="text-destructive">{t('Could not load the companies.')}</p>
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Name')}</TableHead>
                <TableHead>{t('Currency')}</TableHead>
                <TableHead className="text-end">{t('Users')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {companies?.map((company) => (
                <TableRow key={company.id}>
                  <TableCell className="font-medium">
                    {company.name}{company.is_current && <span className="text-muted-foreground font-normal"> {t('(working here now)')}</span>}
                  </TableCell>
                  <TableCell>{company.currency}</TableCell>
                  <TableCell className="text-end">{company.users_count}</TableCell>
                  <TableCell><Badge variant={company.is_active ? 'default' : 'secondary'}>{company.is_active ? t('Active') : t('Closed')}</Badge></TableCell>
                  <TableCell className="text-end space-x-2 whitespace-nowrap">
                    {!company.is_current && company.is_active && (
                      <IconButton icon="business" label={t('Open company')} onClick={() => switchCompany(company.id).catch((err) => toast.error(apiError(err)))} />
                    )}
                    {!company.is_current && (
                      <IconButton icon={company.is_active ? 'lock' : 'lock_open'} label={company.is_active ? t('Close company') : t('Open company again')} variant={company.is_active ? 'danger' : 'ghost'} pending={setStatus.isPending} onClick={() => handleStatus(company)} />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
