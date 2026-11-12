import { useEffect, useState } from 'react';

const read = () => {
  const s = getComputedStyle(document.documentElement);
  const c = (n: string) => `rgb(${s.getPropertyValue(`--${n}`).trim().split(' ').join(',')})`;
  return { ink: c('ink'), ink2: c('ink-2'), muted: c('muted'), line: c('line'), accent: c('accent'), amber: c('amber'), danger: c('danger'), info: c('info'), surface: c('surface'), sunken: c('sunken') };
};

/** Resolved colour tokens for chart libraries that need literal colours. Updates on theme change. */
export function useTokens() {
  const [t, setT] = useState(read);
  useEffect(() => {
    const o = new MutationObserver(() => setT(read()));
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => o.disconnect();
  }, []);
  return t;
}
