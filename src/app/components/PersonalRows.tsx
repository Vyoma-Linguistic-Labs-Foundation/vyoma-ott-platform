"use client";

import { useEffect, useState } from 'react';
import { PlayCircle, PlusCircle, Search as SearchIcon, Sparkles } from 'lucide-react';
import CourseRow from './CourseRow';

type PersonalData = {
  continueWatching: any[];
  watchlist: any[];
  aiRecommended: any[];
  searchQuery: string;
  searchMatches: any[];
};

const placeholder = 'https://placehold.co/300x160';

/**
 * The home page's per-visitor rows, loaded from /api/home/personal after the page is shown.
 * Keeping them out of the server render lets the home page be cached and shared by all visitors.
 */
export default function PersonalRows() {
  const [data, setData] = useState<PersonalData | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/home/personal', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => { if (!cancelled && json) setData(json); })
      .catch(() => { /* rows are optional: the page works without them */ });
    return () => { cancelled = true; };
  }, []);

  if (!data) return null;
  const { continueWatching, watchlist, aiRecommended, searchQuery, searchMatches } = data;

  return (
    <>
      {/* CONTINUE WATCHING */}
      {continueWatching.length > 0 && (
        <div style={{ marginBottom: '25px' }}>
          <CourseRow
            icon={<PlayCircle size={24} />}
            title="Continue Watching"
            viewAllHref="/progress"
            courses={continueWatching.map((c: any) => ({
              id: c.id,
              title: c.title,
              image: c.thumbnailUrl || placeholder,
              match: 'Resuming',
              episodeId: c.activeEpisodeId,
              subTitle: c.activeEpisodeTitle,
              progressPercent: c.progressPercent,
              durationLeftStr: c.durationLeftStr,
              tag: c.accessLevel,
              imageAlt: c.imageAlt,
              trailerUrl: c.trailerUrl,
            }))}
          />
        </div>
      )}

      {/* MY LIST */}
      {watchlist.length > 0 && (
        <div style={{ marginBottom: '25px' }}>
          <CourseRow
            icon={<PlusCircle size={24} />}
            title="My List / Favorites"
            viewAllHref="/watchlist"
            courses={watchlist.map((c: any) => ({
              id: c.id,
              title: c.title,
              image: c.thumbnailUrl || placeholder,
              match: '99% Match',
              tag: c.accessLevel,
              createdAt: c.createdAt,
              showRibbon: c.showRibbon,
              imageAlt: c.imageAlt,
              trailerUrl: c.trailerUrl,
            }))}
          />
        </div>
      )}

      {/* SEARCH-INTENT ROW */}
      {searchQuery && searchMatches.length > 0 && (
        <div style={{ marginBottom: '25px' }}>
          <CourseRow
            icon={<SearchIcon size={24} />}
            title={`Because you searched for "${searchQuery}"`}
            viewAllHref={`/explore?search=${encodeURIComponent(searchQuery)}`}
            courses={searchMatches.map((c: any) => ({
              id: c.id,
              title: c.title,
              image: c.thumbnailUrl || placeholder,
              match: '98% Match',
              tag: c.accessLevel,
              createdAt: c.createdAt,
              showRibbon: c.showRibbon,
              imageAlt: c.imageAlt,
              trailerUrl: c.trailerUrl,
            }))}
          />
        </div>
      )}

      {/* AI PERSONALIZED ROW */}
      {aiRecommended.length > 0 && (
        <div style={{ marginBottom: '25px' }}>
          <CourseRow
            icon={<Sparkles size={24} />}
            title="Inspired by your Interests"
            viewAllHref="/interests"
            courses={aiRecommended.map((c: any) => ({
              id: c.id,
              title: c.title,
              image: c.thumbnailUrl || placeholder,
              match: 'AI Recommended',
              tag: c.accessLevel,
              createdAt: c.createdAt,
              showRibbon: c.showRibbon,
              imageAlt: c.imageAlt,
              trailerUrl: c.trailerUrl,
            }))}
          />
        </div>
      )}
    </>
  );
}
