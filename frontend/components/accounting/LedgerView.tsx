'use client';

import { useState } from 'react';
import type { Account } from '@/lib/types/accounting';
import { useAccounts } from '@/lib/hooks/useAccounting';
import { useLedger } from '@/lib/hooks/useVouchers';
import { formatCents } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { NativeSelect } from '@/components/forms';
import { StatementView, thisYear } from './StatementView';

/** Same as the trial balance: credit balances are marked Cr. */
const formatBalance = (cents: number) => `${formatCents(Math.abs(cents))}${cents < 0 ? ' Cr' : ''}`;

export function LedgerView({ initialAccountId }: { initialAccountId: string }) {
  const { data: accounts } = useAccounts() as { data?: Account[] };
  const [accountId, setAccountId] = useState(initialAccountId);
  const [period, setPeriod] = useState(thisYear);
  const { data, isLoading, isError } = useLedger(Number(accountId), period);

  return (
    <StatementView
      title={t('Ledger')}
      exportName="ledger"
      exportFilters={{ account_id: accountId }}
      subtitle={data?.account && `${data.account.code} · ${data.account.name}`}
      note={t('Every posted entry on one account. Balances marked Cr are credit balances.')}
      period={period}
      onPeriodChange={setPeriod}
      data={data}
      loading={isLoading}
      error={isError}
      formatBalance={formatBalance}
      filters={(
        <label className="text-sm font-medium space-y-1">
          <span className="block">{t('Account')}</span>
          <NativeSelect className="w-64" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">{t('Select account…')}</option>
            {accounts?.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
          </NativeSelect>
        </label>
      )}
    />
  );
}
