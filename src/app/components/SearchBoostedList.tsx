"use client";

import { Children, useEffect, useState } from 'react';
import { boostBySearch, readLastSearchQuery } from './lastSearch';

/**
 * Renders its children, moving the ones whose text matches the visitor's last search to the
 * front. `texts[i]` is the searchable text of the i-th child. Server-rendered order until hydrated.
 */
export default function SearchBoostedList({ texts, children }: { texts: string[]; children: React.ReactNode }) {
  const items = Children.toArray(children);
  const [order, setOrder] = useState<number[] | null>(null);

  useEffect(() => {
    const query = readLastSearchQuery();
    if (!query) return;
    setOrder(boostBySearch(items.map((_, i) => i), query, (i) => texts[i] ?? ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texts.join('\u0000')]);

  return <>{order ? order.map((i) => items[i]) : items}</>;
}
