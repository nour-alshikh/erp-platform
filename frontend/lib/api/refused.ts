type Errors = Record<string, string[]>;
type Listener = (form: HTMLElement, errors: Errors) => void;

const listeners = new Set<Listener>();
/** The form that was sent last: a refusal belongs to it, and not to another form with a field of the same name. */
let sent: HTMLElement | null = null;

export const setSentForm = (form: HTMLElement | null) => { sent = form; };

/** Calls the listener when the API refuses values of a form. */
export function onRefused(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Tells the fields what the API said about them, and goes to the first one. */
export function announceRefused(errors: Errors) {
  const form = sent;
  if (!form?.isConnected) return;
  listeners.forEach((listener) => listener(form, errors));
  setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}
