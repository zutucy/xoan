/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useCallback, useEffect, useState } from 'react';

export function navigate(to: string, options: { replace?: boolean } = {}) {
  if (typeof window === 'undefined') return;
  const targetUrl = new URL(to, window.location.origin);
  const fullPath = `${targetUrl.pathname}${targetUrl.search}`;
  if (fullPath === `${window.location.pathname}${window.location.search}`) {
    return;
  }
  if (options.replace) {
    window.history.replaceState({}, '', fullPath);
  } else {
    window.history.pushState({}, '', fullPath);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'auto' });
}

export function useLocationState() {
  const getLoc = () => ({
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  });

  const [loc, setLoc] = useState(getLoc);

  useEffect(() => {
    const onPop = () => setLoc(getLoc());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const searchParams = new URLSearchParams(loc.search);
  return { pathname: loc.pathname, search: loc.search, searchParams };
}

export function Link({
  to,
  className = '',
  children,
  onClick,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  ariaLabel,
  title,
}: {
  to: string;
  className?: string;
  children: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  onMouseEnter?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  onMouseLeave?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  onFocus?: (e: React.FocusEvent<HTMLAnchorElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLAnchorElement>) => void;
  ariaLabel?: string;
  title?: string;
}) {
  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      if (onClick) onClick(e);
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        return;
      }
      e.preventDefault();
      navigate(to);
    },
    [to, onClick]
  );

  return (
    <a
      href={to}
      onClick={handleClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onFocus={onFocus}
      onBlur={onBlur}
      className={className}
      aria-label={ariaLabel}
      title={title}
    >
      {children}
    </a>
  );
}
