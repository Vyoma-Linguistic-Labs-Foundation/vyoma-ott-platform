'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { showVyomaConfirm } from '@/lib/app-dialog';

interface ConfirmDeleteFormProps {
  action: (formData: FormData) => Promise<void> | void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

/**
 * Wraps a server-action delete form so clicking submit prompts with the dark
 * Vyoma confirmation modal before executing the destructive mutation.
 */
export default function ConfirmDeleteForm({
  action,
  title,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  style,
  children,
}: ConfirmDeleteFormProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const fd = new FormData(form);
    const confirmed = await showVyomaConfirm({
      title,
      message,
      variant: 'error',
      confirmLabel,
      cancelLabel,
    });
    if (!confirmed) return;

    setBusy(true);
    try {
      await action(fd);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} style={style}>
      <fieldset disabled={busy} style={{ border: 'none', margin: 0, padding: 0, minInlineSize: 0 }}>
        {children}
      </fieldset>
    </form>
  );
}
