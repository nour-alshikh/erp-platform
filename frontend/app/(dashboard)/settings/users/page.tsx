'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { t } from '@/lib/i18n';
import { SearchBox, Toolbar, matches } from '@/components/lists';
import type { UserPayload } from '@/lib/api/settings';
import type { AuthUser } from '@/lib/types/auth';
import { useAuth } from '@/lib/hooks/useAuth';
import { useAvailableUsers, useDeleteUser, useJoinUser, useRoles, useSaveUser, useUsers } from '@/lib/hooks/useSettings';
import { Field, FormPanel, SelectField, apiError } from '@/components/forms';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Checkbox } from '@/components/ui/checkbox';

const emptyForm: UserPayload = { name: '', email: '', password: '', is_active: true, roles: [] };

export default function UsersPage() {
  const { user: me } = useAuth();
  const { data: users, isLoading, isError } = useUsers();
  const { data: roles } = useRoles();
  const save = useSaveUser();
  const remove = useDeleteUser();
  const { data: available } = useAvailableUsers();
  const join = useJoinUser();
  /** null = closed, 'new' = creating, 'join' = adding someone from another company, otherwise the user being edited */
  const [editing, setEditing] = useState<AuthUser | 'new' | 'join' | null>(null);
  const [joinId, setJoinId] = useState('');
  const [form, setForm] = useState<UserPayload>(emptyForm);
  const [search, setSearch] = useState('');

  const current = editing === 'new' || editing === 'join' ? null : editing;
  const isMe = !!current && current.id === me?.id;

  function open(user: AuthUser | 'new' | 'join') {
    setEditing(user);
    setJoinId('');
    setForm(user === 'new' || user === 'join' ? emptyForm : { name: user.name, email: user.email, password: '', is_active: user.is_active, roles: user.roles });
  }

  function toggleRole(name: string) {
    setForm({ ...form, roles: form.roles.includes(name) ? form.roles.filter((r) => r !== name) : [...form.roles, name] });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.roles.length) { toast.error(t('Choose at least one role')); return; }
    if (editing === 'join') {
      join.mutate({ id: Number(joinId), roles: form.roles }, {
        onSuccess: () => { toast.success(t('User added to this company')); setEditing(null); },
        onError: (err) => toast.error(apiError(err)),
      });
      return;
    }
    save.mutate({ id: current?.id ?? null, data: { ...form, password: form.password || undefined } }, {
      onSuccess: () => { toast.success(current ? t('User updated') : t('User created')); setEditing(null); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  function handleDelete(user: AuthUser) {
    const elsewhere = (user.companies_count ?? 1) > 1;
    if (elsewhere ? !confirm(t('Remove {name} from this company? They keep their access to the others.', { name: user.name }))
      : !confirm(t('Delete {name}? They will be signed out and cannot sign in again. To stop access for a while, edit the user and untick Active.', { name: user.name }))) return;
    remove.mutate(user.id, {
      onSuccess: () => toast.success(elsewhere ? t('User removed from this company') : t('User deleted')),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Users')}</h1>
        <div className="flex flex-wrap justify-end gap-2">
          {!!available?.length && <Button variant="outline" onClick={() => open('join')}><Icon name="how_to_reg" />{t('From another company')}</Button>}
          <Button onClick={() => open('new')}><Icon name="person_add" />{t('New User')}</Button>
        </div>
      </div>

      {editing && (
        <FormPanel title={current ? t('Edit {name}', { name: current.name }) : editing === 'join' ? t('Add a user from another company') : t('New User')} onSubmit={handleSubmit} onCancel={() => setEditing(null)}
          submitLabel={current ? t('Update') : editing === 'join' ? t('Add User') : t('Create User')} pending={save.isPending || join.isPending}>
          {editing === 'join' ? (
            <Field label={t('User')} required className="sm:col-span-2" hint={t('They sign in with the same email and password, and choose the company.')}>
              <SelectField value={joinId} onChange={(e) => setJoinId(e.target.value)} required>
                <option value="">{t('Select user…')}</option>
                {available?.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.email}</option>)}
              </SelectField>
            </Field>
          ) : (<>
          <Field name="name" label={t('Name')} required>
            <Input value={form.name} maxLength={255} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field name="email" label={t('Email')} required hint={t('Used to sign in')}>
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </Field>
          {!isMe && (
            <Field name="password" label={current ? t('New password') : t('Password')} required={!current}
              hint={current ? t('Leave empty to keep the current password. A new one signs the user out.') : t('At least 8 characters. The user can change it from My Account.')}>
              <Input type="password" autoComplete="new-password" minLength={8} value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })} required={!current} />
            </Field>
          )}
          </>)}
          <fieldset className="sm:col-span-2 space-y-2" disabled={isMe}>
            <legend className="text-sm font-medium mb-1">{t('Roles')} <span className="text-destructive">*</span></legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {roles?.map((role) => (
                <label key={role.id} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={form.roles.includes(role.name)} onChange={() => toggleRole(role.name)} />
                  {role.name}
                </label>
              ))}
            </div>
            {editing !== 'join' && (
              <label className="flex items-center gap-2 text-sm pt-2">
                <Checkbox checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
                {t('Active (can sign in)')}
              </label>
            )}
            {(current?.companies_count ?? 1) > 1 && (
              <p className="text-xs text-muted-foreground">{t('This user also works in other companies. The roles are for this company only; the name, email, password and Active are the same in all of them.')}</p>
            )}
            {isMe && <p className="text-xs text-muted-foreground">{t('You cannot change your own roles or deactivate yourself.')}</p>}
          </fieldset>
        </FormPanel>
      )}

      <Toolbar><SearchBox value={search} onChange={setSearch} placeholder={t('Name, email or role')} /></Toolbar>

      {isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : isError ? (
        <p className="text-destructive">{t('Could not load the users.')}</p>
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Name')}</TableHead>
                <TableHead>{t('Email')}</TableHead>
                <TableHead>{t('Roles')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {users?.filter((u) => matches(search, u.name, u.email, ...u.roles)).map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="font-medium">
                    {user.name}{user.id === me?.id && <span className="text-muted-foreground font-normal"> {t('(you)')}</span>}
                  </TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>{user.roles.join(', ') || '—'}</TableCell>
                  <TableCell><Badge variant={user.is_active ? 'default' : 'secondary'}>{user.is_active ? t('Active') : t('Inactive')}</Badge></TableCell>
                  <TableCell className="text-end space-x-2 whitespace-nowrap">
                    <IconButton icon="edit" label={t('Edit')} onClick={() => open(user)} />
                    {user.id !== me?.id && (
                      <IconButton icon="delete" label={(user.companies_count ?? 1) > 1 ? t('Remove') : t('Delete')} variant="danger" pending={remove.isPending} onClick={() => handleDelete(user)} />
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
