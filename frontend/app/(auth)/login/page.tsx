'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import type { SessionUser } from '@/lib/types/auth';
import { apiError } from '@/components/forms';
import { t } from '@/lib/i18n';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { Icon } from '@/components/ui/icon';

export default function LoginPage() {
  const { login, switchCompany } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  /** Set after signing in, when there is more than one company to choose from. */
  const [choices, setChoices] = useState<SessionUser | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login({ email, password });
      if (user.companies.length > 1) setChoices(user);
      else router.push('/dashboard');
    } catch (err: any) {
      const message = apiError(err, t('Could not sign in. Try again.'));
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  async function openCompany(id: number) {
    if (id === choices?.company_id) { router.push('/dashboard'); return; }
    setLoading(true);
    await switchCompany(id).catch((err) => { toast.error(apiError(err)); setLoading(false); });
  }

  if (choices) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-sidebar">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle className="text-2xl text-center">{t('Choose a company')}</CardTitle>
            <p className="text-sm text-center text-muted-foreground">{t('You can change it later from the menu.')}</p>
          </CardHeader>
          <CardContent className="space-y-2 max-h-96 overflow-y-auto">
            {choices.companies.map((company) => (
              <Button key={company.id} variant="outline" className="w-full h-auto py-3 justify-between whitespace-normal text-start" pending={loading} autoFocus={company.id === choices.company_id} onClick={() => openCompany(company.id)}>
                <Icon name="business" />
                <span className="me-auto">{company.name}</span>
                {company.id === choices.company_id && <span className="text-xs font-normal text-muted-foreground">{t('Last used')}</span>}
              </Button>
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-sidebar">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-2xl text-center">{t('ERP System')}</CardTitle>
          <p className="text-sm text-center text-muted-foreground">{t('Sign in to your account')}</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-sm font-medium">{t('Email')}</label>
              <Input
                type="email"
                placeholder={t('admin@erp.test')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">{t('Password')}</label>
              <Input
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" loading={loading}>
              <Icon name="login" />{loading ? t('Signing in…') : t('Sign In')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
