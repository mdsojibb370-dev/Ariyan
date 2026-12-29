import {useState} from 'react';
import {
  Bell,
  CloudSun,
  Code2,
  Droplets,
  ImagePlus,
  LocateFixed,
  MessageSquareReply,
  Monitor,
  Plus,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sunrise,
  Sunset,
  Trash2,
  Wind,
  Workflow,
  Check,
} from 'lucide-react';
import {
  makeId,
  saveReplyDraftLocal,
  loadReplyDraftsLocal,
} from '../lib/store';
import {
  isAndroidNativeApp,
  loadNativeNotifications,
  scheduleNativeReminder,
  type NativeNotificationItem,
} from '../lib/nativeBridge';
import type {
  AppLanguage,
  ConsentPromptState,
  ReminderItem,
  ReplyDraftItem,
  RoutineItem,
  ScreenId,
} from '../lib/types';
import {getTranslations} from '../lib/i18n';

export function ToolsHubView({
  language,
  onNavigate,
}: {
  language: AppLanguage;
  onNavigate: (s: ScreenId) => void;
}) {
  const t = getTranslations(language);
  const cards: Array<{id: ScreenId; title: string; desc: string; Icon: typeof CloudSun}> = [
    {id: 'vision', title: t.imageUnderstand, desc: 'Upload or capture images for OCR, object detection & Q&A', Icon: ImagePlus},
    {id: 'image-gen', title: t.imageGenerate, desc: 'Generate & save visuals from text prompts', Icon: Sparkles},
    {id: 'reply-assistant', title: t.replyAssistant, desc: 'WhatsApp & Messenger reply drafts with explicit confirm gate', Icon: MessageSquareReply},
    {id: 'reminders', title: t.reminders, desc: 'Scheduled alerts, repeat rules & completion history', Icon: Bell},
    {id: 'routines', title: t.routines, desc: 'Time & approved event triggers with confirmation controls', Icon: Workflow},
    {id: 'weather', title: t.weather, desc: 'Live temperature, humidity, wind, sunrise/sunset & 7-day forecast', Icon: CloudSun},
    {id: 'app-builder', title: t.appBuilder, desc: 'Generate, edit & export Kotlin + Jetpack Compose projects', Icon: Code2},
    {id: 'phone-automation', title: t.phoneAutomation, desc: 'Consent-gated Android intents & interaction blueprints', Icon: Smartphone},
    {id: 'screen-capture', title: t.screenCapture, desc: 'Upload screen snapshots or inspect MediaProjection consent', Icon: Monitor},
  ];

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">{t.navTools}</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Multimodal intelligence, daily automation, weather, messaging drafts, and Android development tools.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map(({id, title, desc, Icon}) => (
          <button
            key={id}
            onClick={() => onNavigate(id)}
            className="p-5 rounded-2xl nura-surface text-left hover:border-[#2563EB]/60 transition-colors flex flex-col gap-3"
          >
            <div className="h-10 w-10 rounded-xl bg-[#2563EB]/12 text-[#2563EB] dark:text-[#06B6D4] flex items-center justify-center">
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display font-semibold text-sm">{title}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">{desc}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

// --- Weather Screen (Real Open-Meteo API) ---
interface WeatherResponse {
  locationName: string;
  country: string;
  data: {
    current: {
      temperature_2m: number;
      relative_humidity_2m: number;
      apparent_temperature: number;
      weather_code: number;
      wind_speed_10m: number;
    };
    daily: {
      time: string[];
      weather_code: number[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      sunrise: string[];
      sunset: string[];
    };
  };
}

function wmoLabel(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy';
  if (code <= 49) return 'Foggy';
  if (code <= 69) return 'Rain';
  if (code <= 79) return 'Snow';
  if (code <= 84) return 'Showers';
  return 'Thunderstorm';
}

export function WeatherView({language}: {language: AppLanguage}) {
  const t = getTranslations(language);
  const [city, setCity] = useState('Dhaka');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [weather, setWeather] = useState<WeatherResponse | null>(null);

  const fetchOpenMeteoDirect = async (lat: number, lon: number, locationName: string, country: string): Promise<WeatherResponse> => {
    const forecastResp = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto`,
    );
    if (!forecastResp.ok) throw new Error('Unable to reach Open-Meteo forecast service.');
    const data = (await forecastResp.json()) as WeatherResponse['data'];
    return {
      locationName,
      country,
      data,
    };
  };

  const fetchByCity = async (targetCity = city) => {
    if (!targetCity.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(`/api/weather?city=${encodeURIComponent(targetCity.trim())}`);
      if (resp.ok) {
        const json = (await resp.json()) as WeatherResponse;
        setWeather(json);
        return;
      }
      // Standalone APK fallback directly to Open-Meteo (no API key needed)
      const geoResp = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(targetCity.trim())}&count=1&language=en&format=json`,
      );
      if (!geoResp.ok) throw new Error('City lookup failed');
      const geoData = (await geoResp.json()) as {
        results?: Array<{name: string; country?: string; latitude: number; longitude: number}>;
      };
      const first = geoData.results?.[0];
      if (!first) throw new Error('City not found.');
      setWeather(await fetchOpenMeteoDirect(first.latitude, first.longitude, first.name, first.country || ''));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch weather.');
    } finally {
      setLoading(false);
    }
  };

  const fetchByLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    setLoading(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const resp = await fetch(`/api/weather?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`);
          if (resp.ok) {
            const json = (await resp.json()) as WeatherResponse;
            setWeather(json);
            return;
          }
          setWeather(await fetchOpenMeteoDirect(pos.coords.latitude, pos.coords.longitude, 'Current Location', 'GPS'));
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to load location weather.');
        } finally {
          setLoading(false);
        }
      },
      () => {
        setLoading(false);
        setError('Location permission denied. Search by city name instead.');
      },
    );
  };

  return (
    <div className="max-w-4xl mx-auto w-full space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">{t.weather}</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Real-time weather & 7-day forecast powered by Open-Meteo.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <input
          value={city}
          onChange={(e) => setCity(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void fetchByCity()}
          placeholder="Search city (e.g., Dhaka, London, Tokyo)…"
          className="flex-1 min-h-[46px] px-4 rounded-xl nura-surface bg-transparent text-sm focus:outline-none focus:border-[#2563EB]"
        />
        <button
          onClick={() => void fetchByCity()}
          disabled={loading}
          className="min-h-[46px] px-5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          {loading ? 'Loading…' : 'Check Weather'}
        </button>
        <button
          onClick={fetchByLocation}
          disabled={loading}
          className="min-h-[46px] px-4 rounded-xl nura-surface text-sm font-medium inline-flex items-center justify-center gap-1.5"
        >
          <LocateFixed className="h-4 w-4" />
          Use GPS
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-400/40 bg-red-500/10 p-4 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {weather ? (
        <div className="space-y-5">
          <div className="rounded-3xl nura-surface p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {weather.locationName}{weather.country ? `, ${weather.country}` : ''}
              </p>
              <p className="font-display text-5xl font-bold mt-1 font-mono tabular-nums">
                {Math.round(weather.data.current.temperature_2m)}°C
              </p>
              <p className="text-sm font-medium mt-1">
                {wmoLabel(weather.data.current.weather_code)} · Feels like {Math.round(weather.data.current.apparent_temperature)}°C
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="flex items-center gap-2">
                <Droplets className="h-4 w-4 text-[#06B6D4]" />
                <span>Humidity · <strong className="font-mono tabular-nums">{weather.data.current.relative_humidity_2m}%</strong></span>
              </div>
              <div className="flex items-center gap-2">
                <Wind className="h-4 w-4 text-[#06B6D4]" />
                <span>Wind · <strong className="font-mono tabular-nums">{weather.data.current.wind_speed_10m} km/h</strong></span>
              </div>
              <div className="flex items-center gap-2">
                <Sunrise className="h-4 w-4 text-amber-400" />
                <span>Sunrise · <strong className="font-mono tabular-nums">{weather.data.daily.sunrise[0]?.slice(11, 16)}</strong></span>
              </div>
              <div className="flex items-center gap-2">
                <Sunset className="h-4 w-4 text-orange-400" />
                <span>Sunset · <strong className="font-mono tabular-nums">{weather.data.daily.sunset[0]?.slice(11, 16)}</strong></span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl nura-surface p-5">
            <h3 className="font-display font-semibold text-sm mb-3">7-Day Forecast</h3>
            <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {weather.data.daily.time.map((day, i) => (
                <div key={day} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="font-medium w-28">{day}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 flex-1">{wmoLabel(weather.data.daily.weather_code[i])}</span>
                  <span className="font-mono tabular-nums text-xs">
                    {Math.round(weather.data.daily.temperature_2m_min[i])}° / <strong>{Math.round(weather.data.daily.temperature_2m_max[i])}°</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl nura-surface p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          Enter a city or tap Use GPS to load current weather and forecast.
        </div>
      )}
    </div>
  );
}

// --- Reminder Manager ---
export function ReminderManagerView({
  language,
  reminders,
  onSave,
  onDelete,
}: {
  language: AppLanguage;
  reminders: ReminderItem[];
  onSave: (item: ReminderItem) => void;
  onDelete: (id: string) => void;
}) {
  const t = getTranslations(language);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [scheduledAt, setScheduledAt] = useState(() => new Date(Date.now() + 3600_000).toISOString().slice(0, 16));
  const [repeatRule, setRepeatRule] = useState<ReminderItem['repeatRule']>('none');
  const [notifStatus, setNotifStatus] = useState(() => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'));

  const add = () => {
    if (!title.trim()) return;
    const now = new Date().toISOString();
    const cleanTitle = title.trim();
    const cleanNotes = notes.trim();
    scheduleNativeReminder(cleanTitle, cleanNotes || 'Scheduled Nura AI reminder', scheduledAt);
    onSave({
      id: makeId('rem'),
      title: cleanTitle,
      notes: cleanNotes,
      scheduledAt,
      repeatRule,
      enabled: true,
      completed: false,
      createdAt: now,
      updatedAt: now,
    });
    setTitle('');
    setNotes('');
  };

  const requestNotif = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    setNotifStatus(perm);
  };

  return (
    <div className="max-w-4xl mx-auto w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">{t.reminders}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Browser notifications · {notifStatus}
          </p>
        </div>
        {notifStatus !== 'granted' && notifStatus !== 'unsupported' && (
          <button onClick={requestNotif} className="min-h-[40px] px-4 rounded-xl nura-surface text-xs font-semibold">
            Enable Notifications
          </button>
        )}
      </div>

      <div className="rounded-2xl nura-surface p-5 space-y-3">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Reminder title…"
          className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm focus:outline-none"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm"
          />
          <select
            value={repeatRule}
            onChange={(e) => setRepeatRule(e.target.value as ReminderItem['repeatRule'])}
            className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm"
          >
            <option value="none" className="dark:bg-[#0D1730]">One time</option>
            <option value="daily" className="dark:bg-[#0D1730]">Daily</option>
            <option value="weekly" className="dark:bg-[#0D1730]">Weekly</option>
          </select>
        </div>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional notes…"
          className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm focus:outline-none"
        />
        <button
          onClick={add}
          disabled={!title.trim()}
          className="min-h-[44px] px-5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          Add Reminder
        </button>
      </div>

      {reminders.length === 0 ? (
        <div className="rounded-2xl nura-surface p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          No reminders scheduled yet.
        </div>
      ) : (
        <div className="rounded-2xl nura-surface divide-y divide-slate-200 dark:divide-slate-800/80 overflow-hidden">
          {reminders.map((r) => (
            <div key={r.id} className="p-4 flex items-center justify-between gap-3">
              <button
                onClick={() => onSave({...r, completed: !r.completed, updatedAt: new Date().toISOString()})}
                className={`h-6 w-6 rounded-full border flex items-center justify-center shrink-0 ${r.completed ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-400'}`}
                aria-label="Toggle completed"
              >
                {r.completed && <Check className="h-3.5 w-3.5" />}
              </button>
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-semibold truncate ${r.completed ? 'line-through text-slate-400' : ''}`}>
                  {r.title}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {r.scheduledAt.replace('T', ' ')} · {r.repeatRule}
                </p>
              </div>
              <button
                onClick={() => onDelete(r.id)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-500"
                aria-label="Delete reminder"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// --- Routines & Triggers ---
export function RoutinesView({
  language,
  routines,
  onSave,
  onDelete,
  onRequestConsent,
}: {
  language: AppLanguage;
  routines: RoutineItem[];
  onSave: (r: RoutineItem) => void;
  onDelete: (id: string) => void;
  onRequestConsent: (c: ConsentPromptState) => void;
}) {
  const t = getTranslations(language);
  const [name, setName] = useState('');
  const [triggerType, setTriggerType] = useState<'time' | 'event'>('time');
  const [triggerValue, setTriggerValue] = useState('08:00');
  const [actionSummary, setActionSummary] = useState('');

  const add = () => {
    if (!name.trim() || !actionSummary.trim()) return;
    const now = new Date().toISOString();
    onSave({
      id: makeId('rt'),
      name: name.trim(),
      triggerType,
      triggerValue,
      actionSummary: actionSummary.trim(),
      requiresConfirmation: true,
      enabled: true,
      lastRunStatus: 'Ready',
      createdAt: now,
      updatedAt: now,
    });
    setName('');
    setActionSummary('');
  };

  return (
    <div className="max-w-4xl mx-auto w-full space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">{t.routines}</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Daily & event-based routines requiring explicit confirmation before execution.
        </p>
      </div>

      <div className="rounded-2xl nura-surface p-5 space-y-3">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Routine name (e.g., Morning briefing)" className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select value={triggerType} onChange={(e) => setTriggerType(e.target.value as 'time' | 'event')} className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm">
            <option value="time" className="dark:bg-[#0D1730]">Time trigger</option>
            <option value="event" className="dark:bg-[#0D1730]">Event trigger</option>
          </select>
          <input value={triggerValue} onChange={(e) => setTriggerValue(e.target.value)} placeholder="08:00 or Charger connected" className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm" />
        </div>
        <input value={actionSummary} onChange={(e) => setActionSummary(e.target.value)} placeholder="Action summary (e.g., Read today's weather & top 3 tasks)" className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm" />
        <button onClick={add} disabled={!name.trim() || !actionSummary.trim()} className="min-h-[44px] px-5 rounded-xl bg-[#2563EB] disabled:opacity-40 text-white text-sm font-semibold">
          Create Routine
        </button>
      </div>

      <div className="space-y-3">
        {routines.map((rt) => (
          <div key={rt.id} className="rounded-2xl nura-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-sm">{rt.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {rt.triggerType}: {rt.triggerValue} · {rt.actionSummary} · Status: {rt.lastRunStatus || 'Ready'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() =>
                  onRequestConsent({
                    open: true,
                    title: `Run "${rt.name}"?`,
                    explanation: 'Nura AI will only run this automation action after your explicit confirmation.',
                    permissionLabel: 'Automation Consent',
                    previewContent: `Trigger: ${rt.triggerType} (${rt.triggerValue})\nAction: ${rt.actionSummary}`,
                    confirmLabel: 'Confirm & Run',
                    onConfirm: () => {
                      onSave({...rt, lastRunStatus: `Approved at ${new Date().toLocaleTimeString()}`, updatedAt: new Date().toISOString()});
                    },
                  })
                }
                className="min-h-[38px] px-3 rounded-xl nura-elevated text-xs font-semibold"
              >
                Preview & Run
              </button>
              <button
                onClick={() => onSave({...rt, enabled: !rt.enabled, updatedAt: new Date().toISOString()})}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold ${rt.enabled ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'nura-elevated text-slate-400'}`}
              >
                {rt.enabled ? 'Enabled' : 'Paused'}
              </button>
              <button onClick={() => onDelete(rt.id)} className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-500">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// --- WhatsApp / Messenger Reply Assistant ---
export function ReplyAssistantView({
  language,
  onRequestConsent,
}: {
  language: AppLanguage;
  onRequestConsent: (c: ConsentPromptState) => void;
}) {
  const t = getTranslations(language);
  const [sourceApp, setSourceApp] = useState<'whatsapp' | 'messenger'>('whatsapp');
  const [senderName, setSenderName] = useState('');
  const [incomingText, setIncomingText] = useState('');
  const [style, setStyle] = useState<'polite' | 'concise' | 'friendly' | 'formal'>('polite');
  const [replyLang, setReplyLang] = useState<'en' | 'bn'>(language);
  const [drafts, setDrafts] = useState<Array<{label: string; text: string}>>([]);
  const [selectedText, setSelectedText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saved, setSaved] = useState<ReplyDraftItem[]>(() => loadReplyDraftsLocal());
  const [nativeNotifs, setNativeNotifs] = useState<NativeNotificationItem[]>([]);
  const [selectedNotifKey, setSelectedNotifKey] = useState<string | null>(null);
  const nativeReady = isAndroidNativeApp();

  const refreshNativeNotifs = () => {
    if (!nativeReady) return;
    if (!window.NuraNative?.isNotificationAccessEnabled()) {
      window.NuraNative?.openNotificationAccessSettings();
      setNotice('Enable Notification Access for Nura AI in Android Settings, then tap Load Notifications again.');
      return;
    }
    const items = loadNativeNotifications();
    setNativeNotifs(items);
    setNotice(items.length > 0 ? `Loaded ${items.length} recent notifications.` : 'No unread WhatsApp/Messenger notifications captured yet.');
  };

  const generateDrafts = async () => {
    if (!incomingText.trim()) return;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const resp = await fetch('/api/ai/reply-drafts', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          sourceApp,
          senderName: senderName.trim() || 'Contact',
          incomingText: incomingText.trim(),
          style,
          language: replyLang,
        }),
      });
      const json = (await resp.json()) as {drafts?: Array<{label: string; text: string}>; error?: string};
      if (!resp.ok) throw new Error(json.error || 'Failed to draft replies');
      setDrafts(json.drafts || []);
      if (json.drafts?.[0]) setSelectedText(json.drafts[0].text);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate reply suggestions.');
    } finally {
      setLoading(false);
    }
  };

  const confirmAndCopy = () => {
    if (!selectedText.trim()) return;
    const canDirectReply = Boolean(nativeReady && selectedNotifKey);
    onRequestConsent({
      open: true,
      title: `Approve ${sourceApp === 'whatsapp' ? 'WhatsApp' : 'Messenger'} Reply`,
      explanation: canDirectReply
        ? 'Nura AI will send this reply using Android’s official Notification Reply action only after you confirm below.'
        : 'Nura AI never sends messages automatically. Confirm to approve and copy this reply.',
      permissionLabel: 'Notification Listener + User Confirmation',
      previewContent: `To: ${senderName || 'Contact'} (${sourceApp})\n\n${selectedText}`,
      confirmLabel: canDirectReply ? 'Confirm & Send Reply' : 'Confirm & Copy Reply',
      onConfirm: async () => {
        let sentNatively = false;
        if (canDirectReply && selectedNotifKey && window.NuraNative) {
          sentNatively = window.NuraNative.sendConfirmedNotificationReply(selectedNotifKey, selectedText);
        }
        if (!sentNatively) {
          await navigator.clipboard?.writeText(selectedText);
        }
        const record: ReplyDraftItem = {
          id: makeId('rep'),
          sourceApp,
          senderName: senderName || 'Contact',
          incomingText,
          style,
          language: replyLang,
          draftText: selectedText,
          confirmed: true,
          createdAt: new Date().toISOString(),
        };
        saveReplyDraftLocal(record);
        setSaved(loadReplyDraftsLocal());
        setNotice(sentNatively ? 'Reply sent via official Android Notification Reply.' : 'Reply approved and copied to clipboard.');
      },
    });
  };

  return (
    <div className="max-w-4xl mx-auto w-full space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">{t.replyAssistant}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {nativeReady
              ? 'Load unread WhatsApp/Messenger notifications with permission, edit the draft, and confirm before replying.'
              : 'Paste an incoming WhatsApp or Messenger message to draft replies. Inside the Android APK, you can also load notifications directly with explicit permission.'}
          </p>
        </div>
        {nativeReady && (
          <button onClick={refreshNativeNotifs} className="min-h-[40px] px-4 rounded-xl nura-surface text-xs font-semibold">
            {window.NuraNative?.isNotificationAccessEnabled() ? 'Load Android Notifications' : 'Grant Notification Access'}
          </button>
        )}
      </div>

      {nativeNotifs.length > 0 && (
        <div className="rounded-2xl nura-surface p-4 space-y-2">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Captured notifications</p>
          <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
            {nativeNotifs.map((n) => (
              <button
                key={n.key}
                onClick={() => {
                  setSelectedNotifKey(n.canReply ? n.key : null);
                  setSourceApp(n.sourceApp);
                  setSenderName(n.senderName);
                  setIncomingText(n.text);
                }}
                className="w-full py-2.5 text-left hover:opacity-80"
              >
                <p className="text-xs font-semibold">{n.sourceApp} · {n.senderName}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{n.text}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-2xl nura-surface p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select value={sourceApp} onChange={(e) => setSourceApp(e.target.value as 'whatsapp' | 'messenger')} className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm">
            <option value="whatsapp" className="dark:bg-[#0D1730]">WhatsApp</option>
            <option value="messenger" className="dark:bg-[#0D1730]">Messenger</option>
          </select>
          <select value={style} onChange={(e) => setStyle(e.target.value as typeof style)} className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm">
            <option value="polite" className="dark:bg-[#0D1730]">Polite</option>
            <option value="concise" className="dark:bg-[#0D1730]">Concise</option>
            <option value="friendly" className="dark:bg-[#0D1730]">Friendly</option>
            <option value="formal" className="dark:bg-[#0D1730]">Formal</option>
          </select>
          <select value={replyLang} onChange={(e) => setReplyLang(e.target.value as 'en' | 'bn')} className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm">
            <option value="en" className="dark:bg-[#0D1730]">English</option>
            <option value="bn" className="dark:bg-[#0D1730]">বাংলা</option>
          </select>
        </div>

        <input value={senderName} onChange={(e) => setSenderName(e.target.value)} placeholder="Sender name (optional)" className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm" />
        <textarea value={incomingText} onChange={(e) => setIncomingText(e.target.value)} rows={3} placeholder="Paste the incoming message here…" className="w-full p-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm resize-none" />
        <button onClick={generateDrafts} disabled={!incomingText.trim() || loading} className="min-h-[46px] px-6 rounded-xl bg-[#2563EB] disabled:opacity-40 text-white text-sm font-semibold">
          {loading ? 'Drafting…' : 'Generate Reply Options'}
        </button>

        {error && <p className="text-xs text-red-500">{error}</p>}
        {notice && <p className="text-xs text-emerald-500 font-medium">{notice}</p>}
      </div>

      {drafts.length > 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {drafts.map((d, idx) => (
              <button
                key={idx}
                onClick={() => setSelectedText(d.text)}
                className={`p-4 rounded-2xl text-left border transition-colors ${selectedText === d.text ? 'border-[#2563EB] bg-[#2563EB]/10' : 'nura-surface'}`}
              >
                <p className="text-xs font-semibold text-[#2563EB] dark:text-[#06B6D4] mb-1">{d.label}</p>
                <p className="text-sm">{d.text}</p>
              </button>
            ))}
          </div>

          <div className="rounded-2xl nura-surface p-5 space-y-3">
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
              Edit & preview before approval
            </label>
            <textarea value={selectedText} onChange={(e) => setSelectedText(e.target.value)} rows={3} className="w-full p-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm" />
            <button onClick={confirmAndCopy} disabled={!selectedText.trim()} className="min-h-[46px] px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold">
              Preview & Confirm Reply
            </button>
          </div>
        </div>
      )}

      {saved.length > 0 && (
        <div className="rounded-2xl nura-surface p-5 space-y-2">
          <h3 className="font-display font-semibold text-sm">Recent Approved Drafts</h3>
          <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
            {saved.slice(0, 5).map((s) => (
              <div key={s.id} className="py-2.5 text-xs">
                <p className="font-semibold">{s.sourceApp} · {s.senderName}</p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">{s.draftText}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// --- Phone Automation & Screen Capture Consent Blueprints ---
export function PhoneAutomationView({onRequestConsent}: {onRequestConsent: (c: ConsentPromptState) => void}) {
  const steps = [
    '1. Explain exactly what action will happen',
    '2. Display the required Android permission',
    '3. Obtain explicit user consent',
    '4. Show full action preview',
    '5. Require confirmation button tap',
    '6. Execute only after confirmation',
    '7. Display success or error result',
  ];

  const actions = [
    {title: 'Launch App Intent', perm: 'Package Visibility / Standard Intent', desc: 'Opens a user-selected installed app through standard Android Intents.'},
    {title: 'Open Notification Settings', perm: 'Notification Listener Service', desc: 'Directs user to OS settings to enable or revoke notification reading.'},
    {title: 'Accessibility Shortcut', perm: 'AccessibilityService (Opt-in)', desc: 'Assists user-approved navigation only — never captures passwords or bypasses security.'},
  ];

  return (
    <div className="max-w-4xl mx-auto w-full space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Phone Automation</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Native Android integrations are opt-in and included inside the exportable Kotlin project blueprint.
        </p>
      </div>

      <div className="rounded-2xl nura-surface p-5 space-y-3">
        <h3 className="font-display font-semibold text-sm flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#06B6D4]" />
          Mandatory 7-Step Consent Pipeline
        </h3>
        <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
          {steps.map((s) => <li key={s}>{s}</li>)}
        </ul>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {actions.map((a) => (
          <div key={a.title} className="rounded-2xl nura-surface p-5 flex flex-col justify-between gap-4">
            <div>
              <p className="font-semibold text-sm">{a.title}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{a.perm}</p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-2">{a.desc}</p>
            </div>
            <button
              onClick={() =>
                onRequestConsent({
                  open: true,
                  title: a.title,
                  explanation: `${a.desc} On web/PWA, this demonstrates the exact confirmation dialog enforced in the native Android app.`,
                  permissionLabel: a.perm,
                  previewContent: `Requested Action: ${a.title}\nStatus: Android native runtime required for OS execution.`,
                  confirmLabel: 'Acknowledge Blueprint',
                  onConfirm: () => {},
                })
              }
              className="min-h-[40px] rounded-xl nura-elevated text-xs font-semibold"
            >
              Preview Consent Flow
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ScreenCaptureView({onOpenVision}: {onOpenVision: () => void}) {
  return (
    <div className="max-w-3xl mx-auto w-full space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Screen Capture Assistant</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Explicit per-session screen capture — never runs hidden or continuous recording.
        </p>
      </div>
      <div className="rounded-2xl nura-surface p-6 space-y-4">
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          In the browser PWA, upload a screenshot to analyze visible text, errors, or UI layouts using Gemini Vision. In the native Android APK generated by our App Builder, screen capture uses Android&apos;s official <code className="font-mono text-xs">MediaProjection</code> API with a mandatory OS consent prompt for every session.
        </p>
        <button
          onClick={onOpenVision}
          className="min-h-[46px] px-6 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
        >
          Upload Screenshot for Analysis
        </button>
      </div>
    </div>
  );
}
