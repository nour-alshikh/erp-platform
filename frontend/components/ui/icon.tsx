import { iconPaths } from './icon-paths';
import { cn } from '@/lib/utils';

export type IconName = keyof typeof iconPaths;

/** How an icon moves while the mouse is on its button (see `data-move` in globals.css). The others grow a little. */
const moves: Partial<Record<IconName, 'turn' | 'spin' | 'spin-back' | 'tilt' | 'forward' | 'back' | 'up' | 'down'>> = {
  add: 'turn', add_circle: 'turn', close: 'turn', settings: 'turn',
  sync: 'spin', calculate: 'tilt', undo: 'spin-back', replay: 'spin-back',
  edit: 'tilt', delete: 'tilt', notifications: 'tilt', auto_fix_high: 'tilt', link: 'tilt',
  arrow_forward: 'forward', chevron_right: 'forward', send: 'forward', login: 'forward', logout: 'forward',
  chevron_left: 'back', backspace: 'back', assignment_return: 'back',
  upload_file: 'up', publish: 'up', outbox: 'up',
  move_to_inbox: 'down', expand_more: 'down', print: 'down', picture_as_pdf: 'down', table_view: 'down', description: 'down',
};

/** Icons that point along the line, turned round in Arabic. */
const directional: IconName[] = ['arrow_forward', 'chevron_right', 'chevron_left', 'send', 'login', 'logout', 'backspace', 'undo', 'assignment_return'];

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      data-slot="icon" data-move={moves[name] ?? 'grow'} viewBox="0 0 24 24" fill="currentColor" aria-hidden
      className={cn(directional.includes(name) && 'rtl:-scale-x-100', className)}
      dangerouslySetInnerHTML={{ __html: iconPaths[name] }}
    />
  );
}
