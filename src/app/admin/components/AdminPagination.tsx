import React from 'react';
import Link from 'next/link';
import { getPaginationItems } from '@/lib/pagination';

interface AdminPaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  itemLabel?: string;
  buildPageHref?: (page: number) => string;
  onPageChange?: (page: number) => void;
}

const navBtnStyle: React.CSSProperties = {
  padding: '6px 11px',
  borderRadius: '6px',
  background: '#1a1a1a',
  border: '1px solid #333',
  color: '#e5e7eb',
  textDecoration: 'none',
  fontSize: '0.78rem',
  fontWeight: 700,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const pageBtnStyle = (active: boolean): React.CSSProperties => ({
  minWidth: '32px',
  height: '32px',
  padding: '0 8px',
  borderRadius: '6px',
  background: active ? '#f26422' : '#161616',
  border: active ? '1px solid #f26422' : '1px solid #2e2e2e',
  color: '#fff',
  textDecoration: 'none',
  fontSize: '0.78rem',
  fontWeight: active ? 800 : 600,
  cursor: active ? 'default' : 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
});

export default function AdminPagination({
  currentPage,
  totalPages,
  totalItems,
  startIndex,
  endIndex,
  itemLabel = 'records',
  buildPageHref,
  onPageChange,
}: AdminPaginationProps) {
  if (totalPages <= 1) return null;

  const items = getPaginationItems(currentPage, totalPages);

  const renderControl = (
    key: string,
    label: React.ReactNode,
    targetPage: number,
    style: React.CSSProperties,
    ariaLabel?: string
  ) => {
    if (onPageChange) {
      return (
        <button
          key={key}
          type="button"
          onClick={() => onPageChange(targetPage)}
          style={style}
          aria-label={ariaLabel}
        >
          {label}
        </button>
      );
    }
    if (buildPageHref) {
      return (
        <Link key={key} href={buildPageHref(targetPage)} style={style} aria-label={ariaLabel}>
          {label}
        </Link>
      );
    }
    return null;
  };

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px',
        marginTop: '16px',
        padding: '12px 16px',
        background: '#111',
        border: '1px solid #222',
        borderRadius: '10px',
        fontSize: '0.8rem',
      }}
    >
      <span style={{ color: '#9ca3af' }}>
        Page <strong style={{ color: '#fff' }}>{currentPage}</strong> of{' '}
        <strong style={{ color: '#fff' }}>{totalPages}</strong> • Showing{' '}
        {startIndex.toLocaleString('en-IN')}–{endIndex.toLocaleString('en-IN')} of{' '}
        {totalItems.toLocaleString('en-IN')} {itemLabel}
      </span>

      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
        {currentPage > 1 &&
          renderControl('first', '« First', 1, navBtnStyle, 'First page')}
        {currentPage > 1 &&
          renderControl('prev', '← Prev', currentPage - 1, navBtnStyle, 'Previous page')}

        {items.map((item) => {
          if (item.type === 'ellipsis') {
            return (
              <span
                key={item.key}
                style={{ color: '#6b7280', padding: '0 4px', userSelect: 'none' }}
              >
                …
              </span>
            );
          }
          const isCurrent = item.page === currentPage;
          return isCurrent ? (
            <span
              key={`p-${item.page}`}
              aria-current="page"
              style={pageBtnStyle(true)}
            >
              {item.page}
            </span>
          ) : (
            renderControl(
              `p-${item.page}`,
              item.page,
              item.page,
              pageBtnStyle(false),
              `Page ${item.page}`
            )
          );
        })}

        {currentPage < totalPages &&
          renderControl(
            'next',
            'Next →',
            currentPage + 1,
            { ...navBtnStyle, background: '#f26422', borderColor: '#f26422', color: '#fff' },
            'Next page'
          )}
        {currentPage < totalPages &&
          renderControl('last', `Last (${totalPages}) »`, totalPages, navBtnStyle, 'Last page')}
      </div>
    </div>
  );
}
