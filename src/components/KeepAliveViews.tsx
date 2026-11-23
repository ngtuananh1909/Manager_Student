import React, { Suspense, useEffect, useRef, useState } from 'react';
import { TAB_ACTIVATED_EVENT } from '../lib/apiCache';

export interface KeepAliveTabConfig {
  key: string;
  render: () => React.ReactNode;
}

interface KeepAliveViewsProps {
  activeKey: string | null;
  evictKeys?: string[];
  tabs: KeepAliveTabConfig[];
  fallback: React.ReactNode;
  volatileContent?: React.ReactNode;
}

/**
 * Persistent Keep-Alive tab host:
 * - Mounts each main tab lazily on first visit and keeps it mounted in DOM (`display: none` when inactive),
 *   delivering 0ms tab switches with exact DOM, filter state, loaded lists, and scroll position preserved.
 * - Saves & restores scrollTop for each kept-alive pane (guards against browsers resetting scroll on `display: none`).
 * - Dispatches a debounced rAF `resize` event on tab reactivation so charts/tables reflow cleanly.
 * - Unmounts volatile routes (`activeKey === null`) cleanly when navigated away.
 */
export const KeepAliveViews: React.FC<KeepAliveViewsProps> = ({
  activeKey,
  evictKeys = [],
  tabs,
  fallback,
  volatileContent,
}) => {
  const [mountedKeys, setMountedKeys] = useState<string[]>(() => (activeKey ? [activeKey] : []));
  const mountedKeysRef = useRef<string[]>(mountedKeys);
  mountedKeysRef.current = mountedKeys;
  const paneRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const scrollPositions = useRef<Record<string, number>>({});
  const prevActiveKeyRef = useRef<string | null>(activeKey);
  const evictSignature = evictKeys.join('|');

  useEffect(() => {
    setMountedKeys((prev) => {
      let next = prev;
      if (evictKeys.length > 0) {
        const filtered = next.filter((k) => !evictKeys.includes(k));
        if (filtered.length !== next.length) {
          next = filtered;
        }
      }
      if (activeKey && !next.includes(activeKey)) {
        next = [...next, activeKey];
      }
      return next;
    });
  }, [activeKey, evictSignature]);

  useEffect(() => {
    const prevKey = prevActiveKeyRef.current;
    if (prevKey && prevKey !== activeKey) {
      const prevEl = paneRefs.current[prevKey];
      if (prevEl) {
        // Save outer container & first scrollable child scrollTop
        scrollPositions.current[prevKey] = prevEl.scrollTop;
        const firstChild = prevEl.firstElementChild as HTMLElement | null;
        if (firstChild && firstChild.scrollTop > 0) {
          scrollPositions.current[`${prevKey}::child`] = firstChild.scrollTop;
        }
      }
    }

    let rafId: number | null = null;
    if (activeKey && prevKey !== activeKey) {
      const wasAlreadyMounted = mountedKeysRef.current.includes(activeKey);
      rafId = window.requestAnimationFrame(() => {
        const el = paneRefs.current[activeKey];
        if (el) {
          const savedOuter = scrollPositions.current[activeKey];
          if (typeof savedOuter === 'number' && savedOuter > 0) {
            el.scrollTop = savedOuter;
          }
          const savedChild = scrollPositions.current[`${activeKey}::child`];
          const firstChild = el.firstElementChild as HTMLElement | null;
          if (firstChild && typeof savedChild === 'number' && savedChild > 0) {
            firstChild.scrollTop = savedChild;
          }
        }
        window.dispatchEvent(new Event('resize'));
        if (wasAlreadyMounted) {
          window.dispatchEvent(new CustomEvent(TAB_ACTIVATED_EVENT, { detail: { key: activeKey } }));
        }
      });
    }

    prevActiveKeyRef.current = activeKey;
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [activeKey]);

  const tabMap = new Map(tabs.map((t) => [t.key, t]));

  return (
    <div
      className="keep-alive-host"
      style={{
        flex: 1,
        minHeight: 0,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {mountedKeys.map((key) => {
        const tab = tabMap.get(key);
        if (!tab) return null;
        const isActive = activeKey === key;
        return (
          <div
            key={key}
            ref={(el) => {
              paneRefs.current[key] = el;
            }}
            data-keepalive-tab={key}
            data-keepalive-active={isActive ? 'true' : 'false'}
            aria-hidden={!isActive}
            style={{
              flex: 1,
              minHeight: 0,
              height: '100%',
              display: isActive ? 'flex' : 'none',
              flexDirection: 'column',
              overflowY: 'auto',
              overflowX: 'hidden',
            }}
          >
            <Suspense fallback={fallback}>{tab.render()}</Suspense>
          </div>
        );
      })}

      {activeKey === null && volatileContent && (
        <div
          className="keep-alive-volatile"
          style={{
            flex: 1,
            minHeight: 0,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            overflowY: 'auto',
            overflowX: 'hidden',
          }}
        >
          <Suspense fallback={fallback}>{volatileContent}</Suspense>
        </div>
      )}
    </div>
  );
};

export default KeepAliveViews;
