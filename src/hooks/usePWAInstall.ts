import { useCallback, useEffect, useRef, useState } from 'react';
import type { CosplayTask } from '../types';
import { getCountdown } from '../lib/utils';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type NavigatorWithBadge = Navigator & {
  standalone?: boolean;
};

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const nav = window.navigator as NavigatorWithBadge;
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(ua);
    setIsIOS(isIOSDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

/**
 * Syncs urgent/overdue task count to:
 * 1. Native PWA App Icon Badge (iPhone Home Screen iOS 16.4+, macOS Dock, Windows Taskbar)
 * 2. Browser Tab Title fallback: "(N) Kumo Atelier"
 * 3. Browser / Service Worker Web Notifications when tasks enter their reminder window
 */
export function useDeadlineNotifications(
  tasks: CosplayTask[],
  enableAlerts: boolean,
  nowMs: number
) {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });
  const [badgeSupported, setBadgeSupported] = useState(false);
  const notifiedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const nav = navigator as NavigatorWithBadge;
    setBadgeSupported(typeof nav.setAppBadge === 'function');
  }, []);

  // Compute active urgent tasks (overdue OR within their reminderHoursBefore window)
  const urgentTasks = tasks.filter((task) => {
    if (task.status === 'done' || task.status === 'archived') return false;
    const cd = getCountdown(task.deadline, task.status, nowMs);
    const thresholdMs = (task.reminderHoursBefore || 24) * 3_600_000;
    return cd.isOverdue || cd.totalMs <= thresholdMs;
  });

  const urgentCount = urgentTasks.length;

  // Update Home Screen / Dock App Icon Badge + Browser Tab Title
  useEffect(() => {
    const nav = navigator as NavigatorWithBadge;
    document.title =
      urgentCount > 0
        ? `(${urgentCount}) Kumo Atelier — Style Wig & Cosplay`
        : 'Kumo Atelier — Quản lý Style Wig & Cosplay';

    if (typeof nav.setAppBadge === 'function') {
      if (urgentCount > 0) {
        nav.setAppBadge(urgentCount).catch(() => {});
      } else if (typeof nav.clearAppBadge === 'function') {
        nav.clearAppBadge().catch(() => {});
      }
    }
  }, [urgentCount]);

  // Trigger system notification once per task session when within reminder window
  useEffect(() => {
    if (!enableAlerts || permission !== 'granted') return;

    urgentTasks.forEach((task) => {
      if (notifiedIdsRef.current.has(task.id)) return;
      notifiedIdsRef.current.add(task.id);

      const cd = getCountdown(task.deadline, task.status, nowMs);
      const title = cd.isOverdue
        ? `Quá hạn: ${task.title}`
        : `Sắp đến hạn (${cd.compactLabel}): ${task.title}`;
      const body = [
        task.characterName ? `Nhân vật: ${task.characterName}` : '',
        task.clientName ? `Khách: ${task.clientName}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      void dispatchNotification(title, body || 'Mở Kumo Atelier để kiểm tra tiến độ.');
    });
  }, [urgentTasks, enableAlerts, permission, nowMs]);

  const requestPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      return 'unsupported' as const;
    }
    const result = await Notification.requestPermission();
    setPermission(result);
    return result;
  }, []);

  const sendTestNotification = useCallback(async () => {
    if (permission !== 'granted') {
      const next = await requestPermission();
      if (next !== 'granted') return false;
    }
    await dispatchNotification(
      'Kumo Atelier — Kiểm tra nhắc hẹn',
      urgentCount > 0
        ? `Bạn hiện có ${urgentCount} công việc gần đến hạn hoặc quá hạn. Badge icon đã được đồng bộ!`
        : 'Thông báo hoạt động tốt! Khi có đơn style wig gần deadline, hệ thống sẽ báo ngay cho bạn.'
    );
    return true;
  }, [permission, requestPermission, urgentCount]);

  return {
    permission,
    badgeSupported,
    urgentTasks,
    urgentCount,
    requestPermission,
    sendTestNotification,
  };
}

async function dispatchNotification(title: string, body: string) {
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: `kumo-${title.slice(0, 24)}`,
        });
        return;
      }
    }
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body, icon: '/pwa-192x192.png' });
    }
  } catch {
    // Graceful fallback if blocked in restricted iframe
  }
}
