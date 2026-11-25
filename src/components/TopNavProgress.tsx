'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Slim top progress bar that gives instant visual feedback on route transitions.
 */
export function TopNavProgress({ navigatingTo }: { navigatingTo: string | null }) {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (navigatingTo && navigatingTo !== pathname) {
      setVisible(true);
      setWidth(35);
      const t1 = setTimeout(() => setWidth(78), 80);
      return () => clearTimeout(t1);
    } else if (visible) {
      setWidth(100);
      const t2 = setTimeout(() => {
        setVisible(false);
        setWidth(0);
      }, 180);
      return () => clearTimeout(t2);
    }
  }, [navigatingTo, pathname, visible]);

  if (!visible) return null;

  return (
    <div className="pointer-events-none fixed left-0 right-0 top-0 z-50 h-0.5 bg-transparent">
      <div
        className="h-full bg-primary transition-all duration-200 ease-out"
        style={{ width: `${width}%` }}
      />
    </div>
  );
}
