"use client";

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { recordInAppNavigation } from '@/lib/in-app-history';

/** Records page changes in this tab so Back buttons know there is a previous page on the site. */
export default function NavHistoryTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname) recordInAppNavigation(pathname);
  }, [pathname]);
  return null;
}
