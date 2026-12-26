type Dialog = { title: string; text: string; action?: { label: string; onPress: () => void; harmless?: true } };

// Kept apart from the component that draws it: the sound code asks for dialogs, and the buttons use the sound code.
let dialog: Dialog | null = null;
const listeners = new Set<() => void>();
export const showDialog = (next: Dialog | null) => {
  dialog = next;
  listeners.forEach((listener) => listener());
};
export const subscribeDialog = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const currentDialog = () => dialog;

export const notify = (title: string, text: string): void => showDialog({ title, text });
export const confirmDanger = (title: string, text: string, label: string, onPress: () => void): void => showDialog({ title, text, action: { label, onPress } });
/** Like confirmDanger, for something that can do no harm. */
export const confirmAction = (title: string, text: string, label: string, onPress: () => void): void => showDialog({ title, text, action: { label, onPress, harmless: true } });
