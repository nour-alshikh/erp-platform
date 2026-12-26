import { cn } from '@/lib/utils';
import { Icon, type IconName } from '@/components/ui/icon';

/** The icon of a module in its colour. It takes the colour of the `data-module` around it. */
export function ModuleTile({ icon, filled, className }: { icon: IconName; filled?: boolean; className?: string }) {
  return (
    <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-md transition-colors duration-200 ease-in-out [&>svg]:size-4.5',
      filled ? 'bg-module text-card' : 'bg-module/12 text-module', className)}>
      <Icon name={icon} />
    </span>
  );
}
