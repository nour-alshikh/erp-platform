'use client';

import { Suspense, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopBar } from '@/components/layout/TopBar';
import { ModuleBar } from '@/components/layout/ModuleBar';
import { SideDrawer } from '@/components/ui/side-drawer';
import { useIsPhone } from '@/lib/hooks/usePreference';
import { t } from '@/lib/i18n';
import { groupOf, useNav } from '@/lib/nav';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const phone = useIsPhone();
  const pathname = usePathname();
  const group = groupOf(useNav(), pathname);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Skeleton className="h-8 w-48" />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="flex h-screen overflow-hidden bg-background print:block print:h-auto print:overflow-visible">
      {/* Desktop sidebar */}
      <div className="hidden md:block shrink-0 print:hidden">
        <Sidebar />
      </div>

      <SideDrawer open={sidebarOpen && phone} onClose={() => setSidebarOpen(false)} label={t('Menu')}>
        <Sidebar onClose={() => setSidebarOpen(false)} />
      </SideDrawer>

      <div className="flex-1 flex flex-col overflow-hidden min-w-0 print:block print:overflow-visible">
        <TopBar onMenu={() => setSidebarOpen(true)} />

        <main data-module={group?.module} className={cn('flex-1 overflow-y-auto p-4 md:p-6 print:overflow-visible print:p-0', group && 'module-wash')}>
          {group && <ModuleBar group={group} pathname={pathname} />}
          {/* For pages that read the query string */}
          <Suspense>{children}</Suspense>
        </main>
      </div>
    </div>
  );
}
