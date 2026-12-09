"use client";

import { useState } from "react";
import { broadcastNewCourse } from "./actions";
import { showVyomaAlert, showVyomaConfirm } from "@/lib/app-dialog";

export default function BroadcastButton({ courseId, courseTitle }: { courseId: string, courseTitle: string }) {
  const [loading, setLoading] = useState(false);

  async function handleBroadcast() {
    const confirmed = await showVyomaConfirm({
      title: 'Broadcast Course Notification',
      message: `Are you sure you want to send a notification to ALL users about "${courseTitle}"?`,
      variant: 'warning',
      confirmLabel: 'Send Broadcast',
    });
    if (!confirmed) return;
    
    setLoading(true);
    const res = await broadcastNewCourse(courseId);
    setLoading(false);

    if (res.error) {
      showVyomaAlert({ title: 'Broadcast Failed', message: res.error, variant: 'error' });
    } else {
      showVyomaAlert({ title: 'Broadcast Sent', message: `Broadcasted notification to ${res.count} users.`, variant: 'success' });
    }
  }

  return (
    <button 
      onClick={handleBroadcast} 
      disabled={loading}
      style={{ 
        background: 'transparent', 
        border: 'none', 
        color: '#f26422', 
        cursor: loading ? 'wait' : 'pointer', 
        textDecoration: 'none', 
        fontSize: '0.9rem',
        opacity: loading ? 0.5 : 1
      }}
    >
      {loading ? 'Sending...' : 'Broadcast'}
    </button>
  );
}
