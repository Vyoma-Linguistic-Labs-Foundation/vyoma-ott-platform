export type VyomaDialogVariant = 'success' | 'info' | 'warning' | 'error';

export interface VyomaAlertOptions {
  title?: string;
  message: string;
  variant?: VyomaDialogVariant;
  confirmLabel?: string;
  compact?: boolean;
}

interface InternalDialogEvent {
  id: number;
  title: string;
  message: string;
  variant: VyomaDialogVariant;
  confirmLabel: string;
  compact: boolean;
}

type DialogListener = (dialog: InternalDialogEvent) => void;

const listeners = new Set<DialogListener>();
let seq = 0;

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
export function showVyomaAlert(input: string | VyomaAlertOptions) {
  const opts: VyomaAlertOptions = typeof input === 'string' ? { message: input } : input;
  const cleanMessage = (opts.message || '').replace(/^[🚨⚠️❌🎉🔗📋❤️📤🔖]+\s*/, '').trim();
  const variant = opts.variant || inferVariant(opts.message || '');
  const title = opts.title || defaultTitleForVariant(variant);
  const confirmLabel = opts.confirmLabel || 'OK';

  if (typeof window === 'undefined' || listeners.size === 0) {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(cleanMessage);
    }
    return;
  }

  const event: InternalDialogEvent = {
    id: ++seq,
    title,
    message: cleanMessage,
    variant,
    confirmLabel,
    compact: Boolean(opts.compact),
  };
  listeners.forEach((fn) => fn(event));
}
