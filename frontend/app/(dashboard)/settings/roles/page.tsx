'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { Role } from '@/lib/api/settings';
import { useDeleteRole, usePermissionModules, useRoles, useSaveRole } from '@/lib/hooks/useSettings';
import { t } from '@/lib/i18n';
import { formatNumber } from '@/lib/utils/money';
import { Field, apiError } from '@/components/forms';
import { PermissionTable } from '@/components/settings/PermissionTable';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/ui/icon';
import { LocalTable } from '@/components/DataTable';

export default function RolesPage() {
  const { data: roles, isError } = useRoles();
  const { data: modules } = usePermissionModules();
  const save = useSaveRole();
  const remove = useDeleteRole();
  const [editing, setEditing] = useState<Role | 'new' | null>(null);
  const [name, setName] = useState('');
  const [permissions, setPermissions] = useState<string[]>([]);

  const current = editing === 'new' ? null : editing;

  function open(role: Role | 'new') {
    setEditing(role);
    setName(role === 'new' ? '' : role.name);
    setPermissions(role === 'new' ? [] : role.permissions);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!permissions.length) { toast.error(t('Choose at least one permission')); return; }
    save.mutate({ id: current?.id ?? null, data: { name, permissions } }, {
      onSuccess: () => { toast.success(current ? t('Role updated') : t('Role created')); setEditing(null); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  async function handleDelete(role: Role) {
    if (!(await confirm({ title: t('Delete the role "{name}"?', { name: role.name }), text: t('This cannot be undone.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
    remove.mutate(role.id, {
      onSuccess: () => toast.success(t('Role deleted')),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  const modulesOf = (role: Role) =>
    modules?.filter((m) => [...Object.values(m.actions), ...m.extra.map((e) => e.name)].some((p) => role.permissions.includes(p)))
      .map((m) => m.label).join(t(', '));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{t('Roles')}</h1>
          <p className="text-sm text-muted-foreground">{t('A role is a set of permissions. Give each user one or more roles on the Users page.')}</p>
        </div>
        <Button onClick={() => open('new')}><Icon name="admin_panel_settings" />{t('New Role')}</Button>
      </div>

      <Presence>{editing && modules && (
        <FormDialog wide title={current ? t('Edit {name}', { name: current.name }) : t('New Role')} onSubmit={handleSubmit} onCancel={() => setEditing(null)}
          submitLabel={current ? t('Update') : t('Create Role')} pending={save.isPending}>
          <Field name="name" label={t('Name')} required className="sm:col-span-1">
            <Input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Branch Manager')} required />
          </Field>
          <div className="sm:col-span-2 space-y-2">
            <PermissionTable modules={modules} value={permissions} onChange={setPermissions} />
            <p className="text-xs text-muted-foreground">
              {t('People who sell or buy also need View on Inventory to choose products and warehouses. Changes apply the next time a user opens the system.')}
            </p>
          </div>
        </FormDialog>
      )}</Presence>

      <LocalTable
        rows={roles} failed={isError} placeholder={t('Role')} empty=""
        columns={[
          { label: t('Role'), value: (r) => r.name, cell: (r) => <span className="font-medium">{r.name}</span> },
          { label: t('Modules'), card: 'wide', className: 'whitespace-normal', cell: (r) => (r.is_locked ? t('Everything') : modulesOf(r)) },
          { label: t('Users'), value: (r) => r.users_count, end: true, cell: (r) => formatNumber(r.users_count) },
        ]}
        actions={(r) => (r.is_locked ? [] : [
          { icon: 'edit', label: t('Edit'), onSelect: () => open(r) },
          { icon: 'delete', label: t('Delete'), danger: true, pending: remove.isPending, onSelect: () => handleDelete(r) },
        ])}
      />
    </div>
  );
}
