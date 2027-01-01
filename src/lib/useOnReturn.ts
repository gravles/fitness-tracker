'use client';

import { useEffect, useRef } from 'react';

/** Reload when the app comes back into view: the widget or watch may have logged meanwhile. */
export function useOnReturn(reload: () => void) {
    const latest = useRef(reload);
    useEffect(() => { latest.current = reload; });
    useEffect(() => {
        const onVisible = () => { if (document.visibilityState === 'visible') latest.current(); };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, []);
}
