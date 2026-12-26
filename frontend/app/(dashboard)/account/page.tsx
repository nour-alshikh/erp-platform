'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/hooks/useAuth';
import { useChangePassword } from '@/lib/hooks/useSettings';
import { t } from '@/lib/i18n';
import { Field, apiError } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { PasswordInput } from '@/components/ui/input-extras';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';

const empty = { current_password: '', password: '', password_confirmation: '' };

export default function AccountPage() {
  const { user } = useAuth();
  const change = useChangePassword();
  const [form, setForm] = useState(empty);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.password !== form.password_confirmation) { toast.error(t('The two new passwords are different')); return; }
    change.mutate(form, {
      onSuccess: () => { toast.success(t('Password changed. Other devices were signed out.')); setForm(empty); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  const input = (key: keyof typeof empty, autoComplete: string) => (
    <PasswordInput autoComplete={autoComplete} minLength={key === 'current_password' ? undefined : 8} value={form[key]}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })} required />
  );

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-bold">{t('My Account')}</h1>
      <Card>
        <DetailList columns={2} items={[[t('Name'), user?.name], [t('Email'), user?.email], [t('Roles'), user?.roles.join(t(', ')) || '—']]} />
      </Card>

      <Card title={t('Change password')}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field name="current_password" label={t('Current password')} required>{input('current_password', 'current-password')}</Field>
          <Field name="password" label={t('New password')} required hint={t('At least 8 characters')}>{input('password', 'new-password')}</Field>
          <Field label={t('New password again')} required>{input('password_confirmation', 'new-password')}</Field>
          <Button type="submit" loading={change.isPending}><Icon name="vpn_key" />{change.isPending ? t('Saving…') : t('Change password')}</Button>
        </form>
      </Card>
    </div>
  );
}
