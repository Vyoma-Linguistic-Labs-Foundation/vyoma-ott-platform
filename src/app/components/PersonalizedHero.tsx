"use client";

import { useEffect, useState } from 'react';
import HeroSlider from './HeroSlider';
import { boostBySearch, readLastSearchQuery } from './lastSearch';

type SliderItems = React.ComponentProps<typeof HeroSlider>['items'];

/** Hero slider with slides matching the visitor's last search moved to the front (client side). */
export default function PersonalizedHero({ items }: { items: SliderItems }) {
  const [ordered, setOrdered] = useState(items);

  useEffect(() => {
    const query = readLastSearchQuery();
    if (!query) return;
    setOrdered(boostBySearch(items, query, (i: any) => `${i.title ?? ''} ${i.category ?? ''}`));
  }, [items]);

  return <HeroSlider items={ordered} />;
}
