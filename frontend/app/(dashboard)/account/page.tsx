'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/hooks/useAuth';
import { useChangePassword } from '@/lib/hooks/useSettings';
import { Field, apiError } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const empty = { current_password: '', password: '', password_confirmation: '' };

export default function AccountPage() {
  const { user } = useAuth();
  const change = useChangePassword();
  const [form, setForm] = useState(empty);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.password !== form.password_confirmation) { toast.error('The two new passwords are different'); return; }
    change.mutate(form, {
      onSuccess: () => { toast.success('Password changed. Other devices were signed out.'); setForm(empty); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  const input = (key: keyof typeof empty, autoComplete: string) => (
    <Input type="password" autoComplete={autoComplete} minLength={key === 'current_password' ? undefined : 8} value={form[key]}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })} required />
  );

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-bold">My Account</h1>
      <dl className="border rounded-xl p-6 grid grid-cols-2 gap-4 text-sm">
        <div><dt className="text-muted-foreground">Name</dt><dd className="font-medium">{user?.name}</dd></div>
        <div><dt className="text-muted-foreground">Email</dt><dd className="font-medium break-all">{user?.email}</dd></div>
        <div><dt className="text-muted-foreground">Roles</dt><dd className="font-medium">{user?.roles.join(', ') || '—'}</dd></div>
      </dl>

      <form onSubmit={handleSubmit} className="border rounded-xl p-6 bg-muted/20 space-y-4">
        <h2 className="font-semibold">Change password</h2>
        <Field label="Current password" required>{input('current_password', 'current-password')}</Field>
        <Field label="New password" required hint="At least 8 characters">{input('password', 'new-password')}</Field>
        <Field label="New password again" required>{input('password_confirmation', 'new-password')}</Field>
        <Button type="submit" disabled={change.isPending}>{change.isPending ? 'Saving…' : 'Change password'}</Button>
      </form>
    </div>
  );
}
