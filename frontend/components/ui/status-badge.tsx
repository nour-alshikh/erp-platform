import type { ReactNode } from 'react';
import { term } from '@/lib/i18n';
import { Badge, type BadgeVariant } from './badge';
import { Icon, type IconName } from './icon';

/**
 * The look of every status, in one place: the same word has the same colour and icon on every screen.
 *
 * success: finished well. warning: something is still to be done or paid. info: on its way.
 * destructive: late, refused or cancelled. neutral: not started, or over with nothing to say about it.
 */
const looks: Record<string, [BadgeVariant, IconName]> = {
  draft: ['neutral', 'edit_note'],
  inactive: ['neutral', 'block'],
  terminated: ['neutral', 'person_off'],
  closed: ['neutral', 'lock'],
  sold: ['neutral', 'sell'],
  scrapped: ['neutral', 'delete'],
  leave: ['neutral', 'event'],
  updated: ['neutral', 'edit'],

  new: ['info', 'flag'],
  contacted: ['info', 'call'],
  qualified: ['info', 'how_to_reg'],
  proposal: ['info', 'request_quote'],
  negotiation: ['info', 'handshake'],
  planned: ['info', 'event'],
  sent: ['info', 'send'],
  confirmed: ['info', 'task_alt'],
  open: ['info', 'lock_open'],
  created: ['info', 'add'],

  unpaid: ['warning', 'schedule'],
  partial: ['warning', 'pie_chart'],
  partially_received: ['warning', 'pie_chart'],
  pending: ['warning', 'hourglass_empty'],

  paid: ['success', 'check_circle'],
  completed: ['success', 'check_circle'],
  done: ['success', 'check_circle'],
  posted: ['success', 'check_circle'],
  active: ['success', 'check_circle'],
  present: ['success', 'check_circle'],
  approved: ['success', 'thumb_up'],
  accepted: ['success', 'thumb_up'],
  received: ['success', 'inventory'],
  invoiced: ['success', 'receipt_long'],
  converted: ['success', 'how_to_reg'],
  won: ['success', 'emoji_events'],

  overdue: ['destructive', 'error'],
  cancelled: ['destructive', 'cancel'],
  voided: ['destructive', 'cancel'],
  rejected: ['destructive', 'thumb_down'],
  lost: ['destructive', 'sentiment_dissatisfied'],
  absent: ['destructive', 'event_busy'],
  deleted: ['destructive', 'delete'],
};

/** `children` replaces the word, e.g. "Cancelled on 5 Mar 2026"; the colour and the icon stay those of the status. */
export function StatusBadge({ status, children, className }: { status: string; children?: ReactNode; className?: string }) {
  const [variant, icon] = looks[status] ?? ['neutral', 'radio_button_unchecked'];

  return <Badge variant={variant} className={className}><Icon name={icon} />{children ?? term(status)}</Badge>;
}
