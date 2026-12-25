import { useAuth } from '@/lib/hooks/useAuth';
import { useCrmUsers } from '@/lib/hooks/useCrm';
import type { ListState } from '@/lib/hooks/useList';
import { t } from '@/lib/i18n';
import { FilterSelect } from '@/components/lists';

/** Whose they are, the user first. */
export function AssigneeFilter({ list }: { list: ListState }) {
  const { user } = useAuth();
  const { data: users = [] } = useCrmUsers();
  const others = users.filter((u) => u.id !== user?.id).map((u) => ({ value: u.id, label: u.name }));

  return <FilterSelect list={list} name="assigned_to" all={t('Everyone')} options={[...(user ? [{ value: user.id, label: t('Mine') }] : []), ...others]} />;
}
