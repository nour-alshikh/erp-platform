'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import type { Role } from '@/lib/api/settings';
import { useDeleteRole, usePermissionModules, useRoles, useSaveRole } from '@/lib/hooks/useSettings';
import { t } from '@/lib/i18n';
import { formatNumber } from '@/lib/utils/money';
import { Field, FormPanel, apiError } from '@/components/forms';
import { PermissionTable } from '@/components/settings/PermissionTable';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';

export default function RolesPage() {
  const { data: roles, isLoading, isError } = useRoles();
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

  function handleDelete(role: Role) {
    if (!confirm(t('Delete the role "{name}"?', { name: role.name }))) return;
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

      {editing && modules && (
        <FormPanel title={current ? t('Edit {name}', { name: current.name }) : t('New Role')} onSubmit={handleSubmit} onCancel={() => setEditing(null)}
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
        </FormPanel>
      )}

      {isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : isError ? (
        <p className="text-destructive">{t('Could not load the roles.')}</p>
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Role')}</TableHead>
                <TableHead>{t('Modules')}</TableHead>
                <TableHead className="text-end">{t('Users')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles?.map((role) => (
                <TableRow key={role.id}>
                  <TableCell className="font-medium">{role.name}</TableCell>
                  <TableCell className="whitespace-normal">{role.is_locked ? t('Everything') : modulesOf(role)}</TableCell>
                  <TableCell className="text-end">{formatNumber(role.users_count)}</TableCell>
                  <TableCell className="text-end space-x-2 whitespace-nowrap">
                    {role.is_locked ? (
                      <span className="text-xs text-muted-foreground">{t('Cannot be changed')}</span>
                    ) : (
                      <>
                        <IconButton icon="edit" label={t('Edit')} onClick={() => open(role)} />
                        <IconButton icon="delete" label={t('Delete')} variant="danger" pending={remove.isPending} onClick={() => handleDelete(role)} />
                      </>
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
