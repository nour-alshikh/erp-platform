'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useStatement } from '@/lib/hooks/useVouchers';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { StatementView, thisYear } from './StatementView';

export function PartyStatement({ type }: { type: 'customer' | 'vendor' }) {
  const { id } = useParams<{ id: string }>();
  const { hasPermission } = usePermissions();
  const [period, setPeriod] = useState(thisYear);
  const { data, isLoading, isError } = useStatement(type, Number(id), period);

  return (
    <StatementView
      title={type === 'customer' ? 'Customer Statement' : 'Vendor Statement'}
      subtitle={data?.party?.name}
      note={type === 'customer'
        ? 'The balance is what the customer owes you. A negative balance is money they paid in advance.'
        : 'The balance is what you owe the vendor. A negative balance is money you paid in advance.'}
      period={period}
      onPeriodChange={setPeriod}
      data={data}
      loading={isLoading}
      error={isError}
      linkRows={hasPermission('view-accounting')}
    />
  );
}
