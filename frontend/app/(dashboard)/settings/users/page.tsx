'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import type { UserPayload } from '@/lib/api/settings';
import type { AuthUser } from '@/lib/types/auth';
import { useAuth } from '@/lib/hooks/useAuth';
import { useDeleteUser, useRoles, useSaveUser, useUsers } from '@/lib/hooks/useSettings';
import { Field, FormPanel, apiError } from '@/components/forms';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const emptyForm: UserPayload = { name: '', email: '', password: '', is_active: true, roles: [] };

export default function UsersPage() {
  const { user: me } = useAuth();
  const { data: users, isLoading, isError } = useUsers();
  const { data: roles } = useRoles();
  const save = useSaveUser();
  const remove = useDeleteUser();
  /** null = closed, 'new' = creating, otherwise the user being edited */
  const [editing, setEditing] = useState<AuthUser | 'new' | null>(null);
  const [form, setForm] = useState<UserPayload>(emptyForm);

  const current = editing === 'new' ? null : editing;
  const isMe = !!current && current.id === me?.id;

  function open(user: AuthUser | 'new') {
    setEditing(user);
    setForm(user === 'new' ? emptyForm : { name: user.name, email: user.email, password: '', is_active: user.is_active, roles: user.roles });
  }

  function toggleRole(name: string) {
    setForm({ ...form, roles: form.roles.includes(name) ? form.roles.filter((r) => r !== name) : [...form.roles, name] });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.roles.length) { toast.error('Choose at least one role'); return; }
    save.mutate({ id: current?.id ?? null, data: { ...form, password: form.password || undefined } }, {
      onSuccess: () => { toast.success(current ? 'User updated' : 'User created'); setEditing(null); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  function handleDelete(user: AuthUser) {
    if (!confirm(`Delete ${user.name}? They will be signed out and cannot sign in again. To stop access for a while, edit the user and untick Active.`)) return;
    remove.mutate(user.id, {
      onSuccess: () => toast.success('User deleted'),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Users</h1>
        <Button onClick={() => open('new')}>+ New User</Button>
      </div>

      {editing && (
        <FormPanel title={current ? `Edit ${current.name}` : 'New User'} onSubmit={handleSubmit} onCancel={() => setEditing(null)}
          submitLabel={current ? 'Update' : 'Create User'} pending={save.isPending}>
          <Field label="Name" required>
            <Input value={form.name} maxLength={255} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field label="Email" required hint="Used to sign in">
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </Field>
          {!isMe && (
            <Field label={current ? 'New password' : 'Password'} required={!current}
              hint={current ? 'Leave empty to keep the current password. A new one signs the user out.' : 'At least 8 characters. The user can change it from My Account.'}>
              <Input type="password" autoComplete="new-password" minLength={8} value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })} required={!current} />
            </Field>
          )}
          <fieldset className="sm:col-span-2 space-y-2" disabled={isMe}>
            <legend className="text-sm font-medium mb-1">Roles <span className="text-destructive">*</span></legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {roles?.map((role) => (
                <label key={role.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.roles.includes(role.name)} onChange={() => toggleRole(role.name)} />
                  {role.name}
                </label>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm pt-2">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
              Active (can sign in)
            </label>
            {isMe && <p className="text-xs text-muted-foreground">You cannot change your own roles or deactivate yourself.</p>}
          </fieldset>
        </FormPanel>
      )}

      {isLoading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : isError ? (
        <p className="text-destructive">Could not load the users.</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Roles</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {users?.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="font-medium">
                    {user.name}{user.id === me?.id && <span className="text-muted-foreground font-normal"> (you)</span>}
                  </TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>{user.roles.join(', ') || '—'}</TableCell>
                  <TableCell><Badge variant={user.is_active ? 'default' : 'secondary'}>{user.is_active ? 'Active' : 'Inactive'}</Badge></TableCell>
                  <TableCell className="text-right space-x-2 whitespace-nowrap">
                    <Button variant="outline" size="sm" onClick={() => open(user)}>Edit</Button>
                    {user.id !== me?.id && (
                      <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive"
                        disabled={remove.isPending} onClick={() => handleDelete(user)}>Delete</Button>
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
