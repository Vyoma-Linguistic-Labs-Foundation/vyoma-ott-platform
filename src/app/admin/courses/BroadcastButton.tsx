"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { broadcastNewCourse } from "./actions";
import { showVyomaAlert, showVyomaConfirm } from "@/lib/app-dialog";

function when(iso: string) {
  return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
}

/**
 * Announces a title to learners (bell + push + email to subscribers). If it was already announced,
 * the admin is told when and must confirm again, so nobody gets the same notification twice by mistake.
 */
export default function BroadcastButton({
  courseId,
  courseTitle,
  announcedAt,
  isPrivate = false,
}: {
  courseId: string;
  courseTitle: string;
  announcedAt?: string | null;
  isPrivate?: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function send(force: boolean) {
    setLoading(true);
    const res = await broadcastNewCourse(courseId, force);
    setLoading(false);
    if (res.success) {
      const extra = [
        res.pushRecipients ? `${res.pushRecipients} browser push` : '',
        res.emailQueued ? `${res.emailQueued} subscriber emails` : '',
      ].filter(Boolean).join(', ');
      showVyomaAlert({ title: 'Learners notified', message: `Notification sent to ${res.count} users${extra ? ` (+ ${extra})` : ''}.`, variant: 'success' });
      router.refresh();
      return;
    }
    if (res.alreadySentAt && !force) {
      const again = await showVyomaConfirm({
        title: 'Already announced',
        message: `"${courseTitle}" was announced on ${when(res.alreadySentAt)}. Send the notification again to everyone?`,
        variant: 'warning',
        confirmLabel: 'Send again',
      });
      if (again) await send(true);
      return;
    }
    showVyomaAlert({ title: 'Broadcast failed', message: res.error, variant: 'error' });
  }

  async function handleBroadcast() {
    const confirmed = await showVyomaConfirm({
      title: 'Notify learners',
      message: announcedAt
        ? `"${courseTitle}" was already announced on ${when(announcedAt)}. Send the notification again to ALL users?`
        : `Send a "new content" notification about "${courseTitle}" to ALL users (bell, browser push and subscriber emails)?`,
      variant: 'warning',
      confirmLabel: announcedAt ? 'Send again' : 'Send',
    });
    if (!confirmed) return;
    await send(Boolean(announcedAt));
  }

  return (
    <button
      onClick={handleBroadcast}
      disabled={loading || isPrivate}
      title={
        isPrivate
          ? 'Private courses cannot be broadcast. Set course to Public first.'
          : announcedAt
          ? `Announced ${when(announcedAt)}`
          : 'Not announced yet'
      }
      style={{
        background: 'transparent',
        border: 'none',
        color: isPrivate ? '#64748b' : announcedAt ? '#46d369' : '#f26422',
        cursor: isPrivate ? 'not-allowed' : loading ? 'wait' : 'pointer',
        textDecoration: 'none',
        fontSize: '0.9rem',
        opacity: isPrivate || loading ? 0.5 : 1
      }}
    >
      {loading ? 'Sending...' : isPrivate ? 'Private 🔒' : announcedAt ? 'Announced ✓' : 'Broadcast'}
    </button>
  );
}
