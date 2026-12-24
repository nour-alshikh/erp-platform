'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useStatement } from '@/lib/hooks/useVouchers';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { StatementView, thisYear } from './StatementView';

export function PartyStatement({ type }: { type: 'customer' | 'vendor' }) {
  const { id } = useParams<{ id: string }>();
  const { hasPermission } = usePermissions();
  const [period, setPeriod] = useState(thisYear);
  const { data, isLoading, isError } = useStatement(type, Number(id), period);

  return (
    <StatementView
      title={type === 'customer' ? t('Customer Statement') : t('Vendor Statement')}
      subtitle={data?.party?.name}
      exportName={`${type}-statement`}
      exportFilters={{ party_id: id }}
      note={type === 'customer'
        ? t('The balance is what the customer owes you. A negative balance is money they paid in advance.')
        : t('The balance is what you owe the vendor. A negative balance is money you paid in advance.')}
      period={period}
      onPeriodChange={setPeriod}
      data={data}
      loading={isLoading}
      error={isError}
      linkRows={hasPermission('view-accounting')}
    />
  );
}
