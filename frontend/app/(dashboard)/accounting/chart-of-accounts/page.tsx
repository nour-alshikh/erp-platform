'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useState } from 'react';
import Link from 'next/link';
import { useAccounts, useSaveAccount } from '@/lib/hooks/useAccounting';
import type { AccountPayload } from '@/lib/api/accounting';
import { Button, buttonVariants } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Input } from '@/components/ui/input';
import { Field, FormPanel, NativeSelect, apiError } from '@/components/forms';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const TYPE_ORDER = ['asset', 'liability', 'equity', 'income', 'expense'] as const;

/** Accounts the system posts to automatically, looked up by code. */
const SYSTEM_CODES = ['1010', '1015', '1020', '1030', '1040', '1050', '1060', '2010', '2020', '2030', '2040', '2050', '3010', '4010', '4020', '4030', '5010', '5020'];

const typeHelp: Record<string, string> = {
  asset:     'What the business owns (cash, stock, money customers owe you)',
  liability: 'What the business owes (money owed to vendors, loans)',
  equity:    'The owner’s investment and accumulated profit',
  income:    'Money earned (sales, services)',
  expense:   'Money spent to run the business (rent, salaries, utilities)',
};

const emptyForm: AccountPayload = { code: '', name: '', type: 'expense', parent_id: null, is_cash: false, is_active: true };

const typeLabel: Record<string, string> = {
  asset:     'Assets',
  liability: 'Liabilities',
  equity:    'Equity',
  income:    'Income',
  expense:   'Expenses',
};

export default function ChartOfAccountsPage() {
  const { data: accounts, isLoading } = useAccounts();
  const save = useSaveAccount();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing]   = useState<any>(null);
  const [form, setForm]         = useState<AccountPayload>(emptyForm);

  function openCreate() { setEditing(null); setForm(emptyForm); setShowForm(true); }
  function openEdit(a: any) {
    setEditing(a);
    setForm({ code: a.code, name: a.name, type: a.type, parent_id: a.parent_id, is_cash: a.is_cash, is_active: a.is_active });
    setShowForm(true);
  }
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    save.mutate({ id: editing?.id, data: { ...form, parent_id: form.parent_id || null, is_cash: form.type === 'asset' && !!form.is_cash } }, {
      onSuccess: () => { toast.success(editing ? 'Account updated' : 'Account created'); setShowForm(false); },
      onError: (err) => toast.error(apiError(err)),
    });
  }
  const lockedCode = editing && SYSTEM_CODES.includes(editing.code);
  const parentOptions = (accounts ?? []).filter((a: any) => a.type === form.type && a.id !== editing?.id);

  const grouped = TYPE_ORDER.reduce<Record<string, any[]>>((acc, type) => {
    acc[type] = (accounts ?? []).filter((a: any) => a.type === type);
    return acc;
  }, {} as Record<string, any[]>);

  const rows = (type: string): any[] => {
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

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Chart of Accounts</h1>
        <PermissionGate permission="create-accounting">
          <Button onClick={openCreate}>+ New Account</Button>
        </PermissionGate>
      </div>

      {showForm && (
        <FormPanel title={editing ? 'Edit Account' : 'New Account'} onSubmit={handleSubmit}
          onCancel={() => setShowForm(false)} submitLabel={editing ? 'Update' : 'Create'} pending={save.isPending}>
          <Field label="Type" required hint={typeHelp[form.type]}>
            <NativeSelect value={form.type} disabled={!!lockedCode}
              onChange={(e) => setForm({ ...form, type: e.target.value as AccountPayload['type'], parent_id: null })}>
              {TYPE_ORDER.map((t) => <option key={t} value={t}>{typeLabel[t]}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Parent account" hint="Optional — groups this account under another one">
            <NativeSelect value={form.parent_id ?? ''} onChange={(e) => setForm({ ...form, parent_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">— None (top level) —</option>
              {parentOptions.map((a: any) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Code" required hint={lockedCode ? 'System account — the code cannot change because automatic entries use it' : 'A unique number, e.g. 5040. Start with 1 assets, 2 liabilities, 3 equity, 4 income, 5–6 expenses'}>
            <Input value={form.code} disabled={!!lockedCode} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          </Field>
          <Field label="Name" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Electricity Expense" required />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={!!form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
            Active
          </label>
          {form.type === 'asset' && (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" checked={!!form.is_cash} disabled={!!lockedCode} onChange={(e) => setForm({ ...form, is_cash: e.target.checked })} />
              Cash or bank account (can be chosen in receipts and payments)
            </label>
          )}
        </FormPanel>
      )}

      {TYPE_ORDER.map((type) => {
        const items = rows(type);
        if (!items.length) return null;

        return (
          <div key={type}>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-2">
              {typeLabel[type]}
            </h2>
            <div className="border rounded-lg overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-28">Code</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead className="w-24">Status</TableHead>
                    <TableHead className="w-36" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((account: any) => (
                    <TableRow key={account.id}>
                      <TableCell className="font-mono text-sm">{account.code}</TableCell>
                      <TableCell>
                        <span style={{ paddingLeft: `${account.depth * 20}px` }}>
                          {account.depth > 0 && (
                            <span className="text-muted-foreground mr-1">└</span>
                          )}
                          {account.name}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={account.is_active ? 'default' : 'secondary'}>
                          {account.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <Link href={`/accounting/ledger?account_id=${account.id}`} className={buttonVariants({ size: 'sm', variant: 'ghost' })}>Ledger</Link>
                        <PermissionGate permission="edit-accounting">
                          <Button size="sm" variant="ghost" onClick={() => openEdit(account)}>Edit</Button>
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
