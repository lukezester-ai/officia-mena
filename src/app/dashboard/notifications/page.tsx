'use client';

import React from 'react';
import { Bell } from 'lucide-react';

export default function NotificationsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-[var(--color-desert-900)] mb-2 flex items-center gap-3">
          <Bell className="text-[var(--color-gold-600)] size={32} />
          Notifications
        </h1>
        <p className="text-[var(--color-desert-600)]">Manage your notifications</p>
      </div>

      <div className="bg-white border border-[var(--color-desert-200)] rounded-2xl shadow-sm p-6">
        <p className="text-[var(--color-desert-500)]">No notifications yet</p>
      </div>
    </div>
  );
}
