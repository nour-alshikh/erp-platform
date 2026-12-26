'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useState } from 'react';
import { useAccounts, useSaveAccount } from '@/lib/hooks/useAccounting';
import type { AccountPayload } from '@/lib/api/accounting';
import { msg, t, term } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Input } from '@/components/ui/input';
import { Field, FormPanel, SelectField, apiError } from '@/components/forms';
import { toast } from 'sonner';
import { SearchBox, Toolbar, matches } from '@/components/lists';
import { ExportButtons } from '@/components/ExportButtons';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Checkbox } from '@/components/ui/checkbox';

const TYPE_ORDER = ['asset', 'liability', 'equity', 'income', 'expense'] as const;

/** Accounts the system posts to automatically, looked up by code. */
const SYSTEM_CODES = ['1010', '1015', '1020', '1030', '1040', '1050', '1060', '1110', '1120', '2010', '2020', '2030', '2040', '2050', '3010', '4010', '4020', '4030', '4040', '4110', '5010', '5020', '5040', '5110', '5120', '5130'];

const typeHelp: Record<string, string> = {
  asset:     msg('What the business owns (cash, stock, money customers owe you)'),
  liability: msg('What the business owes (money owed to vendors, loans)'),
  equity:    msg('The owner’s investment and accumulated profit'),
  income:    msg('Money earned (sales, services)'),
  expense:   msg('Money spent to run the business (rent, salaries, utilities)'),
};

const emptyForm: AccountPayload = { code: '', name: '', type: 'expense', parent_id: null, is_cash: false, is_active: true };

const typeLabel: Record<string, string> = {
  asset:     msg('Assets'),
  liability: msg('Liabilities'),
  equity:    msg('Equity'),
  income:    msg('Income'),
  expense:   msg('Expenses'),
};

export default function ChartOfAccountsPage() {
  const { data: accounts, isLoading } = useAccounts();
  const save = useSaveAccount();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing]   = useState<any>(null);
  const [form, setForm]         = useState<AccountPayload>(emptyForm);
  const [search, setSearch]     = useState('');

  function openCreate() { setEditing(null); setForm(emptyForm); setShowForm(true); }
  function openEdit(a: any) {
    setEditing(a);
    setForm({ code: a.code, name: a.name, type: a.type, parent_id: a.parent_id, is_cash: a.is_cash, is_active: a.is_active });
    setShowForm(true);
  }
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    save.mutate({ id: editing?.id, data: { ...form, parent_id: form.parent_id || null, is_cash: form.type === 'asset' && !!form.is_cash } }, {
      onSuccess: () => { toast.success(editing ? t('Account updated') : t('Account created')); setShowForm(false); },
      onError: (err) => toast.error(apiError(err)),
    });
  }
  const lockedCode = editing && SYSTEM_CODES.includes(editing.code);
  const parentOptions = (accounts ?? []).filter((a: any) => a.type === form.type && a.id !== editing?.id);

  const grouped = TYPE_ORDER.reduce<Record<string, any[]>>((acc, type) => {
    acc[type] = (accounts ?? []).filter((a: any) => a.type === type);
    return acc;
  }, {} as Record<string, any[]>);

  /** Children under their parent, or a plain list of what the search found. */
  const rows = (type: string): any[] => {
    if (search) return grouped[type].filter((a) => matches(search, a.code, a.name)).map((a) => ({ ...a, depth: 0 }));
    const parents = grouped[type].filter((a: any) => !a.parent_id);
    const result: any[] = [];
    const add = (account: any, depth: number) => {
      result.push({ ...account, depth });
      grouped[type]
        .filter((a: any) => a.parent_id === account.id)
        .forEach((child: any) => add(child, depth + 1));
    };
    parents.forEach((p: any) => add(p, 0));
    return result;
  };

  if (isLoading) return <p className="text-muted-foreground">{t('Loading…')}</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Chart of Accounts')}</h1>
        <PermissionGate permission="create-accounting">
          <Button onClick={openCreate}><Icon name="add_card" />{t('New Account')}</Button>
        </PermissionGate>
      </div>

      {showForm && (
        <FormPanel title={editing ? t('Edit Account') : t('New Account')} onSubmit={handleSubmit}
          onCancel={() => setShowForm(false)} submitLabel={editing ? t('Update') : t('Create')} pending={save.isPending}>
          <Field name="type" label={t('Type')} required hint={t(typeHelp[form.type])}>
            <SelectField value={form.type} disabled={!!lockedCode}
              onChange={(e) => setForm({ ...form, type: e.target.value as AccountPayload['type'], parent_id: null })}>
              {TYPE_ORDER.map((type) => <option key={type} value={type}>{t(typeLabel[type])}</option>)}
            </SelectField>
          </Field>
          <Field name="parent_id" label={t('Parent account')} hint={t('Optional — groups this account under another one')}>
            <SelectField value={form.parent_id ?? ''} onChange={(e) => setForm({ ...form, parent_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">{t('— None (top level) —')}</option>
              {parentOptions.map((a: any) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
            </SelectField>
          </Field>
          <Field name="code" label={t('Code')} required hint={lockedCode ? t('System account — the code cannot change because automatic entries use it') : t('A unique number, e.g. 5050. Start with 1 assets, 2 liabilities, 3 equity, 4 income, 5–6 expenses')}>
            <Input value={form.code} disabled={!!lockedCode} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          </Field>
          <Field name="name" label={t('Name')} required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('e.g. Electricity Expense')} required />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <Checkbox checked={!!form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
            {t('Active')}
          </label>
          {form.type === 'asset' && (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <Checkbox checked={!!form.is_cash} disabled={!!lockedCode} onChange={(e) => setForm({ ...form, is_cash: e.target.checked })} />
              {t('Cash or bank account (can be chosen in receipts and payments)')}
            </label>
          )}
        </FormPanel>
      )}

      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder={t('Code or name')} />
        <ExportButtons className="ms-auto" name="accounts" />
      </Toolbar>

      {TYPE_ORDER.map((type) => {
        const items = rows(type);
        if (!items.length) return null;

        return (
          <div key={type}>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-2">
              {t(typeLabel[type])}
            </h2>
            <div className="rounded-xl border bg-card overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-28">{t('Code')}</TableHead>
                    <TableHead>{t('Name')}</TableHead>
                    <TableHead className="w-24">{t('Status')}</TableHead>
                    <TableHead className="w-36" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((account: any) => (
                    <TableRow key={account.id}>
                      <TableCell className="font-mono text-sm">{account.code}</TableCell>
                      <TableCell>
                        <span style={{ paddingInlineStart: `${account.depth * 20}px` }}>
                          {account.depth > 0 && (
                            <span className="text-muted-foreground me-1">└</span>
                          )}
                          {account.name}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={account.is_active ? 'default' : 'secondary'}>
                          {term(account.is_active ? 'active' : 'inactive')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end whitespace-nowrap">
                        <IconButton icon="menu_book" label={t('Ledger')} href={`/accounting/ledger?account_id=${account.id}`} />
                        <PermissionGate permission="edit-accounting">
                          <IconButton icon="edit" label={t('Edit')} onClick={() => openEdit(account)} />
                        </PermissionGate>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        );
      })}
    </div>
  );
}
