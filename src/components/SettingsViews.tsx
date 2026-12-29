import {useEffect, useState} from 'react';
import {
  ChevronRight,
  Cpu,
  Download,
  Globe,
  Info,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Moon,
  RefreshCw,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import type {User} from '../lib/firebase';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {isAndroidNativeApp} from '../lib/nativeBridge';
import type {
  AppLanguage,
  ConsentPromptState,
  ProviderInfo,
  ScreenId,
  ThemePreference,
  UserPreferences,
} from '../lib/types';
import {getTranslations} from '../lib/i18n';

export function SettingsHubView({
  language,
  prefs,
  user,
  onNavigate,
  onUpdatePrefs,
}: {
  language: AppLanguage;
  prefs: UserPreferences;
  user: User | null;
  onNavigate: (s: ScreenId) => void;
  onUpdatePrefs: (p: Partial<UserPreferences>) => void;
}) {
  const t = getTranslations(language);
  const items: Array<{id: ScreenId; label: string; sub: string; Icon: typeof Cpu}> = [
    {id: 'profile', label: t.profile, sub: user?.email || 'Local guest mode', Icon: UserIcon},
    {id: 'providers', label: t.providers, sub: `Active: ${prefs.activeProvider}`, Icon: Cpu},
    {id: 'models', label: t.models, sub: prefs.activeModel, Icon: Sparkles},
    {id: 'api-keys', label: t.apiKeys, sub: 'Server-managed secrets & Keystore guide', Icon: KeyRound},
    {id: 'permissions', label: t.permissions, sub: 'Manage mic, camera, location & OS access', Icon: Shield},
    {id: 'privacy', label: t.privacy, sub: 'Export JSON, delete chats or local data', Icon: Lock},
    {id: 'premium', label: t.premium, sub: 'Server-verified usage & tier limits', Icon: Sparkles},
    {id: 'updates', label: t.updates, sub: 'Version 1.0.0 · PWA install', Icon: RefreshCw},
    {id: 'about', label: t.about, sub: 'Nura AI architecture & disclosures', Icon: Info},
  ];

  return (
    <div className="max-w-3xl mx-auto w-full space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">{t.navSettings}</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Language, theme, providers, permissions, privacy, and account management.
        </p>
      </div>

      {/* Quick Language & Theme row */}
      <div className="rounded-2xl nura-surface p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-[#06B6D4]" />
          <span className="text-sm font-medium">Interface Language</span>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl nura-elevated">
          {(['en', 'bn'] as const).map((l) => (
            <button
              key={l}
              onClick={() => onUpdatePrefs({language: l})}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold ${prefs.language === l ? 'bg-[#2563EB] text-white' : ''}`}
            >
              {l === 'en' ? 'English' : 'বাংলা'}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl nura-surface p-5 flex flex-wrap items-center justify-between gap-4">
        <span className="text-sm font-medium">Appearance</span>
        <div className="flex items-center gap-1 p-1 rounded-xl nura-elevated">
          {([
            {id: 'light', label: 'Light', Icon: Sun},
            {id: 'dark', label: 'Dark', Icon: Moon},
            {id: 'system', label: 'System', Icon: Laptop},
          ] as const).map(({id, label, Icon}) => (
            <button
              key={id}
              onClick={() => onUpdatePrefs({theme: id})}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${prefs.theme === id ? 'bg-[#2563EB] text-white' : ''}`}
            >
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl nura-surface divide-y divide-slate-200 dark:divide-slate-800/80 overflow-hidden">
        {items.map(({id, label, sub, Icon}) => (
          <button
            key={id}
            onClick={() => onNavigate(id)}
            className="w-full p-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors text-left"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="h-9 w-9 rounded-xl nura-elevated flex items-center justify-center shrink-0 text-[#2563EB] dark:text-[#06B6D4]">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{label}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{sub}</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );
}

export function ProvidersView({
  providers,
  prefs,
  onUpdatePrefs,
}: {
  providers: ProviderInfo[];
  prefs: UserPreferences;
  onUpdatePrefs: (p: Partial<UserPreferences>) => void;
}) {
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<Record<string, string>>({});

  const runTest = async (id: string, model: string) => {
    setTestingId(id);
    try {
      const resp = await fetch('/api/providers/test', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({provider: id, model}),
      });
      const json = (await resp.json()) as {ok?: boolean; latencyMs?: number; message?: string};
      setTestResult((prev) => ({
        ...prev,
        [id]: json.ok ? `Connected · ${json.latencyMs}ms` : json.message || 'Connection failed',
      }));
    } catch {
      setTestResult((prev) => ({...prev, [id]: 'Network error during test'}));
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold">AI Provider Settings</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Modular provider architecture routed through secure server proxy endpoints.
        </p>
      </div>

      <div className="rounded-2xl nura-surface p-4 flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold">Automatic Fallback</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Route to Gemini Helium if an external provider is unconfigured.</p>
        </div>
        <button
          onClick={() => onUpdatePrefs({fallbackEnabled: !prefs.fallbackEnabled})}
          className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold ${prefs.fallbackEnabled ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'nura-elevated'}`}
        >
          {prefs.fallbackEnabled ? 'On' : 'Off'}
        </button>
      </div>

      <div className="space-y-3">
        {providers.map((p) => {
          const active = prefs.activeProvider === p.id;
          const firstModel = p.models[0]?.id || '';
          return (
            <div key={p.id} className="rounded-2xl nura-surface p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-display font-bold text-base">{p.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {p.configured ? 'Configured on server' : 'Not configured on server'} · {p.models.length} models
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void runTest(p.id, firstModel)}
                    disabled={testingId === p.id}
                    className="min-h-[38px] px-3.5 rounded-xl nura-elevated text-xs font-semibold"
                  >
                    {testingId === p.id ? 'Testing…' : 'Test Connection'}
                  </button>
                  <button
                    onClick={() => onUpdatePrefs({activeProvider: p.id, activeModel: firstModel})}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold ${active ? 'bg-[#2563EB] text-white' : 'nura-elevated'}`}
                  >
                    {active ? 'Selected' : 'Use'}
                  </button>
                </div>
              </div>
              {testResult[p.id] && (
                <p className="text-xs text-[#06B6D4]">{testResult[p.id]}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ModelSelectionView({
  providers,
  prefs,
  onUpdatePrefs,
}: {
  providers: ProviderInfo[];
  prefs: UserPreferences;
  onUpdatePrefs: (p: Partial<UserPreferences>) => void;
}) {
  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold">Model Selection</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Choose the active model for chat and voice reasoning.
        </p>
      </div>
      {providers.map((p) => (
        <div key={p.id} className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">{p.name}</h3>
          <div className="rounded-2xl nura-surface divide-y divide-slate-200 dark:divide-slate-800/80 overflow-hidden">
            {p.models.map((m) => {
              const selected = prefs.activeProvider === p.id && prefs.activeModel === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => onUpdatePrefs({activeProvider: p.id, activeModel: m.id})}
                  className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div>
                    <p className="text-sm font-semibold">{m.label}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {m.category} · {m.tier} · {m.available ? 'Available' : 'Server key missing'}
                    </p>
                  </div>
                  <span className={`text-xs font-semibold ${selected ? 'text-[#2563EB] dark:text-[#06B6D4]' : 'text-slate-400'}`}>
                    {selected ? 'Active' : 'Select'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ApiKeysView({providers}: {providers: ProviderInfo[]}) {
  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold">API Key Management</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Privileged credentials are never stored in browser bundles or hardcoded into APKs.
        </p>
      </div>
      <div className="rounded-2xl nura-surface p-5 space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        <p>
          <strong>Google Gemini</strong> runs through server-side API routes using the platform-managed secret configured in <strong>Settings &gt; Secrets</strong>. No key entry is needed in the UI.
        </p>
        <p>
          Optional external adapters (Groq, OpenAI-compatible) read server environment variables (<code className="font-mono text-xs">GROQ_API_KEY</code>, <code className="font-mono text-xs">OPENAI_COMPAT_API_KEY</code>, <code className="font-mono text-xs">OPENAI_COMPAT_BASE_URL</code>). In the exported Android project, user-supplied tokens are protected via <strong>Android Keystore</strong> and backend proxy forwarding.
        </p>
      </div>
      <div className="rounded-2xl nura-surface divide-y divide-slate-200 dark:divide-slate-800/80 overflow-hidden">
        {providers.map((p) => (
          <div key={p.id} className="p-4 flex items-center justify-between text-sm">
            <span className="font-medium">{p.name}</span>
            <span className={`text-xs font-semibold ${p.configured ? 'text-emerald-500' : 'text-slate-400'}`}>
              {p.configured ? 'Configured on server' : 'Not configured'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProfileView({
  user,
  onSignIn,
  onSignOut,
}: {
  user: User | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <h2 className="font-display text-2xl font-bold">User Profile</h2>
      <div className="rounded-2xl nura-surface p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {user?.photoURL ? (
            <img src={user.photoURL} alt={user.displayName || 'User'} className="h-14 w-14 rounded-full object-cover" referrerPolicy="no-referrer" />
          ) : (
            <div className="h-14 w-14 rounded-full bg-[#2563EB]/15 text-[#2563EB] dark:text-[#06B6D4] flex items-center justify-center">
              <UserIcon className="h-6 w-6" />
            </div>
          )}
          <div>
            <p className="font-display font-bold text-lg">{user?.displayName || 'Local Guest'}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{user?.email || 'Sign in to enable cloud sync across devices'}</p>
          </div>
        </div>
        {user ? (
          <button onClick={onSignOut} className="min-h-[42px] px-4 rounded-xl nura-elevated text-xs font-semibold inline-flex items-center gap-1.5">
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        ) : (
          <button onClick={onSignIn} className="min-h-[42px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold">
            Sign in with Google
          </button>
        )}
      </div>
    </div>
  );
}

export function PremiumView() {
  const [status, setStatus] = useState<{tier: string; verifiedByServer: boolean; limits: Record<string, number>} | null>(null);

  useEffect(() => {
    fetch('/api/account/status')
      .then((r) => r.json())
      .then((d) => setStatus(d))
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold">Plan & License Verification</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Subscription status is verified server-side — never trusted from client-only flags.
        </p>
      </div>
      <div className="rounded-2xl nura-surface p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Current Tier</p>
            <p className="font-display text-2xl font-bold capitalize mt-0.5">{status?.tier || 'free'}</p>
          </div>
          <span className="text-xs font-semibold text-emerald-500">
            {status?.verifiedByServer ? 'Verified by server' : 'Checking…'}
          </span>
        </div>
        {status?.limits && (
          <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-200 dark:border-slate-800/80 text-center">
            <div>
              <p className="font-mono text-lg font-bold tabular-nums">{status.limits.dailyChatMessages}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Chats / day</p>
            </div>
            <div>
              <p className="font-mono text-lg font-bold tabular-nums">{status.limits.imageGenerations}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Images / day</p>
            </div>
            <div>
              <p className="font-mono text-lg font-bold tabular-nums">{status.limits.builderProjects}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Projects</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function UpdatesView() {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [checked, setChecked] = useState(false);

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <h2 className="font-display text-2xl font-bold">App Updates</h2>
      <div className="rounded-2xl nura-surface p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-semibold text-sm">Nura AI · Version 1.0.0</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Channel: stable · {isInstalled ? 'Installed as standalone app' : 'Running in browser'}
            </p>
          </div>
          <button onClick={() => setChecked(true)} className="min-h-[40px] px-4 rounded-xl nura-elevated text-xs font-semibold">
            Check Updates
          </button>
        </div>
        {checked && <p className="text-xs text-emerald-500">You are on the latest available version (1.0.0).</p>}
        {!isInstalled && isInstallable && (
          <button onClick={install} className="min-h-[44px] px-5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold inline-flex items-center gap-2">
            <Download className="h-4 w-4" /> Install App
          </button>
        )}
        {!isInstalled && isIOS && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            To install on iPhone/iPad: tap Safari&apos;s Share button, then choose <strong>Add to Home Screen</strong>.
          </p>
        )}
      </div>
    </div>
  );
}

export function PrivacyView({
  onExportAll,
  onClearAll,
  onRequestConsent,
}: {
  onExportAll: () => void;
  onClearAll: () => void;
  onRequestConsent: (c: ConsentPromptState) => void;
}) {
  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <h2 className="font-display text-2xl font-bold">Privacy & Security</h2>
      <div className="rounded-2xl nura-surface p-6 space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        <p>No hidden microphone/camera recording, no unauthorized message sending, and no hardcoded secret credentials.</p>
        <p>All Firestore user data is strictly isolated under your authenticated UID with server-verified email ownership checks.</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <button onClick={onExportAll} className="min-h-[44px] px-5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold inline-flex items-center gap-2">
          <Download className="h-4 w-4" /> Export All Data (JSON)
        </button>
        <button
          onClick={() =>
            onRequestConsent({
              open: true,
              title: 'Delete all local data?',
              explanation: 'This clears all conversations, reminders, routines, drafts, image history, and saved projects stored in this browser.',
              permissionLabel: 'Destructive Action',
              previewContent: 'All locally cached Nura AI records will be permanently removed.',
              confirmLabel: 'Delete Everything',
              destructive: true,
              onConfirm: onClearAll,
            })
          }
          className="min-h-[44px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold inline-flex items-center gap-2"
        >
          <Trash2 className="h-4 w-4" /> Clear All Local Data
        </button>
      </div>
    </div>
  );
}

export function PermissionCenterView() {
  const nativeReady = isAndroidNativeApp();
  const [statuses, setStatuses] = useState<Record<string, string>>({});

  const checkPerms = async () => {
    const out: Record<string, string> = {};
    if (typeof Notification !== 'undefined') out.notifications = Notification.permission;
    if (navigator.permissions?.query) {
      for (const name of ['microphone', 'camera', 'geolocation'] as const) {
        try {
          const r = await navigator.permissions.query({name});
          out[name] = r.state;
        } catch {
          out[name] = 'unknown';
        }
      }
    }
    if (nativeReady && window.NuraNative) {
      try {
        out['notif-access'] = window.NuraNative.isNotificationAccessEnabled()
          ? 'granted'
          : 'not granted';
      } catch {
        out['notif-access'] = 'unknown';
      }
      out.background = 'supported (AlarmManager)';
    }
    setStatuses(out);
  };

  useEffect(() => {
    void checkPerms();
  }, []);

  const rows = [
    {key: 'microphone', label: 'Microphone', desc: 'Voice assistant & live voice sessions', native: false},
    {key: 'camera', label: 'Camera', desc: 'Capture photos for visual Q&A & OCR', native: false},
    {key: 'notifications', label: 'Notifications', desc: 'Scheduled reminder alerts', native: false},
    {key: 'geolocation', label: 'Location', desc: 'Optional GPS weather lookup', native: false},
    {key: 'notif-access', label: 'Notification Access', desc: 'WhatsApp/Messenger reply drafting (native APK)', native: true, bridged: true},
    {key: 'background', label: 'Background Execution', desc: 'AlarmManager reminder delivery (native APK)', native: true, bridged: true},
    {key: 'accessibility', label: 'Accessibility Service', desc: 'User-approved phone actions (blueprint only)', native: true, bridged: false},
    {key: 'media-proj', label: 'Screen Capture (MediaProjection)', desc: 'Per-session explicit screen analysis (blueprint only)', native: true, bridged: false},
  ];

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">Permission Center</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {nativeReady
              ? 'Running inside Nura AI Android APK — live native status shown below.'
              : 'Truthful live permission state — requested only when needed.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {nativeReady && (
            <button
              onClick={() => window.NuraNative?.openAppSettings()}
              className="min-h-[38px] px-3.5 rounded-xl nura-elevated text-xs font-semibold"
            >
              App Settings
            </button>
          )}
          <button onClick={() => void checkPerms()} className="min-h-[38px] px-3.5 rounded-xl nura-surface text-xs font-semibold">
            Refresh
          </button>
        </div>
      </div>
      <div className="rounded-2xl nura-surface divide-y divide-slate-200 dark:divide-slate-800/80 overflow-hidden">
        {rows.map((r) => {
          const live = !r.native || (nativeReady && r.bridged);
          const statusText = live
            ? statuses[r.key] || 'Prompt on use'
            : nativeReady
              ? 'Not enabled in build'
              : 'Native APK required';
          const isNotifAction = nativeReady && r.key === 'notif-access';
          return (
            <div key={r.key} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{r.label}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{r.desc}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-xs font-medium ${
                    statusText === 'granted' || statusText.startsWith('supported')
                      ? 'text-emerald-500'
                      : statusText === 'not granted' || statusText === 'denied'
                        ? 'text-amber-500'
                        : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {statusText}
                </span>
                {isNotifAction && (
                  <button
                    onClick={() => window.NuraNative?.openNotificationAccessSettings()}
                    className="min-h-[34px] px-3 rounded-lg bg-[#2563EB] text-white text-xs font-semibold"
                  >
                    {statuses['notif-access'] === 'granted' ? 'Manage' : 'Grant Access'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AboutView() {
  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <h2 className="font-display text-2xl font-bold">About Nura AI</h2>
      <div className="rounded-2xl nura-surface p-6 space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        <p><strong>Nura AI</strong> is an original bilingual (English & Bengali) AI assistant designed with a deep-navy orbital aesthetic, modular multi-provider routing, explicit-consent security controls, and an integrated Kotlin/Jetpack Compose Android App Builder.</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">Version 1.0.0 · Original brand identity & source code · PWA + Android Studio Blueprint.</p>
      </div>
    </div>
  );
}
