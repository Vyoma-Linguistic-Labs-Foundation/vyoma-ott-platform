"use client";

import { useEffect } from 'react';
import { isStaleBuildError, reloadForNewBuild } from '@/lib/stale-build';

/**
 * Safety net for tabs left open across a deploy: if a script file or Server Action from the old
 * build is missing, reload once to get the new build instead of showing broken buttons.
 */
export default function StaleBuildReloader() {
  useEffect(() => {
    const onRejection = (e: PromiseRejectionEvent) => { if (isStaleBuildError(e.reason)) reloadForNewBuild(); };
    const onError = (e: ErrorEvent) => { if (isStaleBuildError(e.error ?? e.message)) reloadForNewBuild(); };
    window.addEventListener('unhandledrejection', onRejection);
    window.addEventListener('error', onError);
    return () => {
      window.removeEventListener('unhandledrejection', onRejection);
      window.removeEventListener('error', onError);
    };
  }, []);
  return null;
}
