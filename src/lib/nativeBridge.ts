export interface NativeNotificationItem {
  key: string;
  sourceApp: 'whatsapp' | 'messenger';
  senderName: string;
  text: string;
  timestamp: number;
  canReply: boolean;
}

interface NuraNativeAPI {
  isNativeApp: () => boolean;
  getDeviceInfo: () => string;
  triggerHaptic: () => void;
  shareText: (title: string, text: string) => void;
  scheduleReminder: (title: string, body: string, triggerAtMillis: number) => boolean;
  isNotificationAccessEnabled: () => boolean;
  openNotificationAccessSettings: () => void;
  openAppSettings: () => void;
  getRecentNotificationsJson: () => string;
  sendConfirmedNotificationReply: (key: string, replyText: string) => boolean;
  launchInstalledApp: (packageName: string) => boolean;
}

declare global {
  interface Window {
    NuraNative?: NuraNativeAPI;
  }
}

export function isAndroidNativeApp(): boolean {
  return Boolean(typeof window !== 'undefined' && window.NuraNative?.isNativeApp?.());
}

export function scheduleNativeReminder(title: string, body: string, isoDate: string): boolean {
  if (!isAndroidNativeApp() || !window.NuraNative) return false;
  const ms = new Date(isoDate).getTime();
  if (Number.isNaN(ms)) return false;
  try {
    return window.NuraNative.scheduleReminder(title, body, ms);
  } catch {
    return false;
  }
}

export function loadNativeNotifications(): NativeNotificationItem[] {
  if (!isAndroidNativeApp() || !window.NuraNative) return [];
  try {
    const raw = window.NuraNative.getRecentNotificationsJson();
    return JSON.parse(raw) as NativeNotificationItem[];
  } catch {
    return [];
  }
}
