'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';

export default function NotificationBell() {
  const [count, setCount] = useState(0);
  const [locale, setLocale] = useState<'ar' | 'en'>('ar');
  useEffect(() => {
    setLocale(document.cookie.split('; ').some((item) => item === 'officia_locale=en') ? 'en' : 'ar');
    let active = true;
    const refresh = () => fetch('/api/notifications', { cache: 'no-store' }).then((response) => response.json())
      .then((result) => { if (active && result.success) setCount(Number(result.count) || 0); })
      .catch(() => undefined);
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  return <Link href="/dashboard/ai-maestro/inbox" aria-label={locale === 'en' ? `${count} notifications` : `${count} إشعارات`} className="top-command relative flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-white">
    <Bell className="w-5 h-5" />
    {count > 0 && <span className="absolute -top-1 -left-1 flex min-w-5 h-5 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">{count > 99 ? '99+' : count}</span>}
  </Link>;
}
