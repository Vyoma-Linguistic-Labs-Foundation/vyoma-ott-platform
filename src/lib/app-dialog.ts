export type VyomaDialogVariant = 'success' | 'info' | 'warning' | 'error';
export type VyomaDialogMode = 'alert' | 'confirm';

export interface VyomaAlertOptions {
  title?: string;
  message: string;
  variant?: VyomaDialogVariant;
  confirmLabel?: string;
  compact?: boolean;
}

export interface VyomaConfirmOptions {
  title?: string;
  message: string;
  variant?: VyomaDialogVariant;
  confirmLabel?: string;
  cancelLabel?: string;
  compact?: boolean;
}

export interface InternalDialogEvent {
  id: number;
  mode: VyomaDialogMode;
  title: string;
  message: string;
  variant: VyomaDialogVariant;
  confirmLabel: string;
  cancelLabel: string;
  compact: boolean;
  resolve?: (confirmed: boolean) => void;
}

type DialogListener = (dialog: InternalDialogEvent) => void;

const listeners = new Set<DialogListener>();
let seq = 0;

function stripLeadingEmoji(message: string): string {
  return (message || '').replace(/^[🚨⚠️❌🎉🔗📋❤️📤🔖🗑️✅]+\s*/, '').trim();
}

function inferVariant(message: string): VyomaDialogVariant {
  const lower = message.toLowerCase();
  if (lower.includes('error') || lower.includes('failed') || lower.includes('refused') || lower.includes('declined')) {
    return 'error';
  }
  if (lower.includes('copied') || lower.includes('success') || lower.includes('activated') || lower.includes('saved') || lower.includes('liked')) {
    return 'success';
  }
  if (lower.includes('please') || lower.includes('required') || lower.includes('warning') || lower.includes('notice') || lower.includes('not supported')) {
    return 'warning';
  }
  return 'info';
}

function inferConfirmVariant(message: string): VyomaDialogVariant {
  const lower = message.toLowerCase();
  if (
    lower.includes('delete') ||
    lower.includes('remove') ||
    lower.includes('permanently') ||
    lower.includes('cannot be undone') ||
    lower.includes('irreversible')
  ) {
    return 'error';
  }
  return 'warning';
}

function defaultTitleForVariant(variant: VyomaDialogVariant): string {
  switch (variant) {
    case 'success':
      return 'Success';
    case 'warning':
      return 'Notice';
    case 'error':
      return 'Action Needed';
    default:
      return 'Vyoma OTT';
  }
}

function defaultConfirmTitle(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('delete') || lower.includes('remove')) {
    return 'Confirm Deletion';
  }
  return 'Confirm Action';
}

function defaultConfirmLabel(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('delete') || lower.includes('remove')) {
    return 'Delete';
  }
  return 'Confirm';
}

export function subscribeVyomaDialog(listener: DialogListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Shows a Vyoma dark glassmorphic modal popup matching LogoutConfirmationModal / OfflineClearModal
 * instead of the browser's native window.alert dialog.
 */
export function showVyomaAlert(input: string | VyomaAlertOptions): Promise<void> {
  const opts: VyomaAlertOptions = typeof input === 'string' ? { message: input } : input;
  const cleanMessage = stripLeadingEmoji(opts.message || '');
  const variant = opts.variant || inferVariant(opts.message || '');
  const title = opts.title || defaultTitleForVariant(variant);
  const confirmLabel = opts.confirmLabel || 'OK';

  if (typeof window === 'undefined' || listeners.size === 0) {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(cleanMessage);
    }
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    const event: InternalDialogEvent = {
      id: ++seq,
      mode: 'alert',
      title,
      message: cleanMessage,
      variant,
      confirmLabel,
      cancelLabel: 'Cancel',
      compact: Boolean(opts.compact),
      resolve: () => resolve(),
    };
    listeners.forEach((fn) => fn(event));
  });
}

/**
 * Shows a Vyoma dark glassmorphic confirmation modal instead of the browser's
 * native window.confirm dialog, resolving to true when confirmed and false when cancelled.
 */
export function showVyomaConfirm(input: string | VyomaConfirmOptions): Promise<boolean> {
  const opts: VyomaConfirmOptions = typeof input === 'string' ? { message: input } : input;
  const cleanMessage = stripLeadingEmoji(opts.message || '');
  const variant = opts.variant || inferConfirmVariant(cleanMessage);
  const title = opts.title || defaultConfirmTitle(cleanMessage);
  const confirmLabel = opts.confirmLabel || defaultConfirmLabel(cleanMessage);
  const cancelLabel = opts.cancelLabel || 'Cancel';

  if (typeof window === 'undefined' || listeners.size === 0) {
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      return Promise.resolve(window.confirm(cleanMessage));
    }
    return Promise.resolve(false);
  }

  return new Promise<boolean>((resolve) => {
    const event: InternalDialogEvent = {
      id: ++seq,
      mode: 'confirm',
      title,
      message: cleanMessage,
      variant,
      confirmLabel,
      cancelLabel,
      compact: Boolean(opts.compact),
      resolve,
    };
    listeners.forEach((fn) => fn(event));
  });
}
