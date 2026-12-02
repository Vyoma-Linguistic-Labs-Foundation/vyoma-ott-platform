"use client";

import React, { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

interface BackToHomeButtonProps {
  label?: string;
  defaultHref?: string;
  className?: string;
  style?: React.CSSProperties;
}

function cleanLabel(label: string): string {
  return label.replace(/^[←\s]+/, '').trim() || 'Back to Home';
}

function BackToHomeButtonInner({
  label = "Back to Home",
  defaultHref = "/",
  className = "",
  style
}: BackToHomeButtonProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const from = searchParams.get('from');

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();

    // If there is a section anchor to return to
    if (from && typeof window !== 'undefined') {
      sessionStorage.setItem('vyoma_last_section', from);
    }

    // Try browser history back if we have prior navigation history from this site
    if (typeof window !== 'undefined' && window.history.length > 1 && document.referrer.includes(window.location.host)) {
      window.history.back();
    } else {
      const fallbackUrl = from ? `/#${from}` : defaultHref;
      router.push(fallbackUrl);
    }
  };

  const targetUrl = from ? `/#${from}` : defaultHref;
  const displayLabel = cleanLabel(label);

  return (
    <a 
      href={targetUrl}
      onClick={handleClick}
      className={`vyoma-back-btn ${className}`.trim()}
      style={style}
    >
      <ArrowLeft size={15} className="vyoma-back-btn-icon" />
      <span>{displayLabel}</span>
    </a>
  );
}

export default function BackToHomeButton(props: BackToHomeButtonProps) {
  const { label = "Back to Home", defaultHref = "/", className = "", style } = props;
  const displayLabel = cleanLabel(label);
  return (
    <Suspense
      fallback={
        <a href={defaultHref} className={`vyoma-back-btn ${className}`.trim()} style={style}>
          <ArrowLeft size={15} className="vyoma-back-btn-icon" />
          <span>{displayLabel}</span>
        </a>
      }
    >
      <BackToHomeButtonInner {...props} />
    </Suspense>
  );
}
