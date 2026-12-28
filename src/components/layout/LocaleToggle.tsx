'use client';

import { useState } from 'react';

export default function LocaleToggle() {
  const [locale, setLocale] = useState(() => {
    if (typeof document === 'undefined') return 'ar';
    return document.cookie.split('; ').find((item) => item.startsWith('officia_locale='))?.split('=')[1] === 'en' ? 'en' : 'ar';
  });
  const toggle = () => {
    const next = locale === 'ar' ? 'en' : 'ar';
    document.cookie = `officia_locale=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    setLocale(next);
    window.location.reload();
  };
  return <button type="button" onClick={toggle} aria-label="Change language" className="top-command rounded-lg px-3 py-2 text-xs font-bold text-white hover:bg-white/10">{locale === 'ar' ? 'English' : 'العربية'}</button>;
}
