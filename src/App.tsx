import {Component, useEffect, useRef, useState, type ReactNode} from 'react';
import {
  ArrowLeft,
  Bell,
  CloudSun,
  Code2,
  Home,
  ImagePlus,
  MessageSquare,
  MessageSquareReply,
  Mic,
  Plus,
  Send,
  Settings,
  Sparkles,
  User as UserIcon,
  WifiOff,
  Wrench,
} from 'lucide-react';
import {
  auth,
  onAuthStateChanged,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
  type User,
} from './lib/firebase';
import {
  appendMessage,
  clearAllLocalData,
  deleteConversation,
  deleteProjectLocal,
  deleteReminder,
  deleteRoutine,
  exportAllDataJson,
  loadConversations,
  loadMessages,
  loadPreferences,
  loadProjectsLocal,
  loadReminders,
  loadRoutines,
  makeId,
  saveConversation,
  savePreferencesLocal,
  saveProject,
  saveReminder,
  saveRoutine,
  syncUserProfileFirestore,
  updateConversationMeta,
} from './lib/store';
import {getGreeting, getTranslations} from './lib/i18n';
import {useOnlineStatus} from './hooks/usePWAInstall';
import {
  BRAND_IMAGES,
  type AndroidProjectItem,
  type BottomTab,
  type ChatLanguage,
  type ConsentPromptState,
  type ConversationItem,
  type MessageItem,
  type ProviderInfo,
  type ReminderItem,
  type RoutineItem,
  type ScreenId,
  type UserPreferences,
} from './lib/types';
import {NuraAvatar} from './components/NuraAvatar';
import {ConsentModal} from './components/ConsentModal';
import {OnboardingView, SplashView} from './components/OnboardingView';
import {ChatHistoryView, ChatView} from './components/ChatViews';
import {AvatarStudioView, LiveVoiceView, VoiceAssistantView} from './components/AssistantViews';
import {ImageGenerationView, ImageUnderstandingView} from './components/ImageLabViews';
import {
  PhoneAutomationView,
  ReminderManagerView,
  ReplyAssistantView,
  RoutinesView,
  ScreenCaptureView,
  ToolsHubView,
  WeatherView,
} from './components/ToolsViews';
import {
  ApkManagerView,
  AppBuilderDashboardView,
  BuildConsoleView,
  ProjectEditorView,
} from './components/AppBuilderViews';
import {
  AboutView,
  ApiKeysView,
  ModelSelectionView,
  PermissionCenterView,
  PremiumView,
  PrivacyView,
  ProfileView,
  ProvidersView,
  SettingsHubView,
  UpdatesView,
} from './components/SettingsViews';

class ErrorBoundary extends Component<{children: ReactNode}, {hasError: boolean; message: string}> {
  state = {hasError: false, message: ''};
  static getDerivedStateFromError(error: Error) {
    return {hasError: true, message: error.message};
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#060D1F] text-[#EEF2FF] p-6 text-center">
          <div className="max-w-md space-y-4">
            <h1 className="font-display text-2xl font-bold">Something went wrong</h1>
            <p className="text-sm text-slate-400 break-words">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-6 rounded-xl bg-[#2563EB] text-white text-sm font-semibold"
            >
              Reload Nura AI
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const DEFAULT_PROVIDERS: ProviderInfo[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    configured: true,
    managedByPlatform: true,
    models: [
      {id: 'gemini-helium', label: 'Gemini Helium', category: 'Fast Chat & Vision', tier: 'standard', available: true},
    ],
  },
];

function tabForScreen(screen: ScreenId): BottomTab {
  if (screen === 'dashboard') return 'home';
  if (screen === 'chat' || screen === 'history') return 'chats';
  if (screen === 'voice' || screen === 'live-voice' || screen === 'avatar-studio') return 'assistant';
  if (
    screen === 'tools-hub' ||
    screen === 'vision' ||
    screen === 'image-gen' ||
    screen === 'reply-assistant' ||
    screen === 'phone-automation' ||
    screen === 'screen-capture' ||
    screen === 'reminders' ||
    screen === 'routines' ||
    screen === 'weather' ||
    screen === 'app-builder' ||
    screen === 'project-editor' ||
    screen === 'build-console' ||
    screen === 'apk-manager'
  ) {
    return 'tools';
  }
  return 'settings';
}

function NuraApp() {
  const isOnline = useOnlineStatus();
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [screen, setScreen] = useState<ScreenId>('dashboard');
  const [providers, setProviders] = useState<ProviderInfo[]>(DEFAULT_PROVIDERS);

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConv, setActiveConv] = useState<ConversationItem | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [streamNotice, setStreamNotice] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [dashboardPrompt, setDashboardPrompt] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [routines, setRoutines] = useState<RoutineItem[]>([]);
  const [projects, setProjects] = useState<AndroidProjectItem[]>(() => loadProjectsLocal());
  const [activeProject, setActiveProject] = useState<AndroidProjectItem | null>(null);
  const [consent, setConsent] = useState<ConsentPromptState | null>(null);

  const t = getTranslations(prefs.language);
  const activeTab = tabForScreen(screen);

  // Sync theme preference onto <html class="dark">
  useEffect(() => {
    const apply = () => {
      const dark =
        prefs.theme === 'dark' ||
        (prefs.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    savePreferencesLocal(prefs);
    if (prefs.theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [prefs]);

  // Boot splash + auth + Firestore connectivity check
  useEffect(() => {
    void testFirestoreConnection();
    fetch('/api/providers')
      .then((r) => r.json())
      .then((d: {providers?: ProviderInfo[]}) => {
        if (d.providers?.length) setProviders(d.providers);
      })
      .catch(() => {});

    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      setTimeout(() => setBooting(false), 450);
    });
    return unsub;
  }, []);

  // Load persisted data when auth resolves
  useEffect(() => {
    if (!authReady) return;
    const uid = user?.emailVerified ? user.uid : undefined;
    void (async () => {
      const [convs, rems, rts] = await Promise.all([
        loadConversations(uid),
        loadReminders(uid),
        loadRoutines(uid),
      ]);
      setConversations(convs);
      setReminders(rems);
      setRoutines(rts);
      if (user?.emailVerified) {
        void syncUserProfileFirestore(user.uid, user.displayName || 'Nura User', user.email, user.photoURL, prefs);
      }
    })();
  }, [authReady, user?.uid]);

  const updatePrefs = (patch: Partial<UserPreferences>) => {
    setPrefs((prev) => {
      const next = {...prev, ...patch};
      savePreferencesLocal(next);
      if (user?.emailVerified) {
        void syncUserProfileFirestore(user.uid, user.displayName || 'Nura User', user.email, user.photoURL, next);
      }
      return next;
    });
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
      updatePrefs({onboardingDone: true});
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleNewChat = () => {
    abortRef.current?.abort();
    setStreaming(false);
    setChatError(null);
    setStreamNotice(null);
    setActiveConv(null);
    setMessages([]);
    setScreen('chat');
  };

  const openConversation = async (conv: ConversationItem) => {
    setActiveConv(conv);
    setChatError(null);
    setStreamNotice(null);
    setScreen('chat');
    const uid = user?.emailVerified ? user.uid : undefined;
    const msgs = await loadMessages(conv.id, uid);
    setMessages(msgs);
  };

  const sendChatMessage = async (text: string, chatLang: ChatLanguage = 'auto', existingHistory?: MessageItem[]) => {
    const uid = user?.emailVerified ? user.uid : undefined;
    const now = new Date().toISOString();
    let conv = activeConv;
    const baseMsgs = existingHistory ?? messages;

    if (!conv) {
      conv = {
        id: makeId('conv'),
        title: text.slice(0, 48),
        provider: prefs.activeProvider,
        model: prefs.activeModel,
        language: chatLang,
        messageCount: 0,
        lastPreview: text.slice(0, 120),
        createdAt: now,
        updatedAt: now,
      };
      setActiveConv(conv);
      setConversations((prev) => [conv!, ...prev]);
      void saveConversation(conv, uid);
    }

    const userMsg: MessageItem = {
      id: makeId('msg'),
      role: 'user',
      content: text,
      createdAt: now,
    };

    const assistantId = makeId('msg');
    const assistantMsg: MessageItem = {
      id: assistantId,
      role: 'assistant',
      content: '',
      provider: prefs.activeProvider,
      model: prefs.activeModel,
      createdAt: now,
    };

    const historyForApi = [...baseMsgs, userMsg];
    setMessages([...historyForApi, assistantMsg]);
    setStreaming(true);
    setChatError(null);
    setStreamNotice(null);
    void appendMessage(conv.id, userMsg, uid);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          messages: historyForApi.map((m) => ({role: m.role, content: m.content})),
          provider: prefs.activeProvider,
          model: prefs.activeModel,
          language: chatLang,
          fallbackEnabled: prefs.fallbackEnabled,
        }),
        signal: controller.signal,
      });

      const reader = resp.body?.getReader();
      if (!reader) throw new Error('Streaming unavailable');

      const decoder = new TextDecoder();
      let buffer = '';
      let fullReply = '';
      let usedProvider = prefs.activeProvider;
      let usedModel = prefs.activeModel;
      let tokenEstimate = 0;

      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, {stream: true});
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';
        for (const chunk of chunks) {
          const line = chunk.trim();
          if (!line.startsWith('data: ')) continue;
          const ev = JSON.parse(line.slice(6)) as {
            type: string;
            text?: string;
            message?: string;
            provider?: string;
            model?: string;
            tokenEstimate?: number;
          };
          if (ev.type === 'notice' && ev.text) {
            setStreamNotice(ev.text);
          } else if (ev.type === 'delta' && ev.text) {
            fullReply += ev.text;
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? {...m, content: fullReply} : m)),
            );
          } else if (ev.type === 'done') {
            usedProvider = (ev.provider as UserPreferences['activeProvider']) || usedProvider;
            usedModel = ev.model || usedModel;
            tokenEstimate = ev.tokenEstimate || 0;
          } else if (ev.type === 'error') {
            throw new Error(ev.message || 'AI request failed');
          }
        }
      }

      const finalAssistant: MessageItem = {
        ...assistantMsg,
        content: fullReply || 'No response received.',
        provider: usedProvider,
        model: usedModel,
        tokenEstimate,
      };
      setMessages((prev) => prev.map((m) => (m.id === assistantId ? finalAssistant : m)));
      void appendMessage(conv.id, finalAssistant, uid);

      const newCount = historyForApi.length + 1;
      const preview = (fullReply || text).slice(0, 120);
      setActiveConv({...conv, messageCount: newCount, lastPreview: preview, updatedAt: new Date().toISOString()});
      setConversations((prev) =>
        prev.map((c) => (c.id === conv!.id ? {...c, messageCount: newCount, lastPreview: preview, updatedAt: new Date().toISOString()} : c)),
      );
      void updateConversationMeta(conv.id, {messageCount: newCount, lastPreview: preview}, uid);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setChatError(err instanceof Error ? err.message : 'Unable to complete response.');
        setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.content.length > 0));
      }
    } finally {
      setStreaming(false);
    }
  };

  const handleRegenerate = () => {
    const lastUserIdx = [...messages].map((m) => m.role).lastIndexOf('user');
    if (lastUserIdx === -1) return;
    const prior = messages.slice(0, lastUserIdx);
    const lastPrompt = messages[lastUserIdx].content;
    void sendChatMessage(lastPrompt, activeConv?.language || 'auto', prior);
  };

  const handleExportChat = (format: 'md' | 'json') => {
    const text =
      format === 'json'
        ? JSON.stringify({conversation: activeConv, messages}, null, 2)
        : `# ${activeConv?.title || 'Nura AI Conversation'}\n\n` +
          messages.map((m) => `### ${m.role === 'user' ? 'You' : 'Nura AI'}\n${m.content}`).join('\n\n---\n\n');
    const blob = new Blob([text], {type: format === 'json' ? 'application/json' : 'text/markdown'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nura-chat.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAll = () => {
    const blob = new Blob([exportAllDataJson()], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nura-ai-export.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (booting) return <SplashView />;

  if (!prefs.onboardingDone) {
    return (
      <OnboardingView
        language={prefs.language}
        theme={prefs.theme}
        onChangeLanguage={(language) => updatePrefs({language})}
        onChangeTheme={(theme) => updatePrefs({theme})}
        onGoogleSignIn={handleGoogleSignIn}
        onContinueGuest={() => updatePrefs({onboardingDone: true})}
        authError={authError}
        authBusy={authBusy}
      />
    );
  }

  const navItems: Array<{tab: BottomTab; label: string; screen: ScreenId; Icon: typeof Home}> = [
    {tab: 'home', label: t.navHome, screen: 'dashboard', Icon: Home},
    {tab: 'chats', label: t.navChats, screen: 'history', Icon: MessageSquare},
    {tab: 'assistant', label: t.navAssistant, screen: 'voice', Icon: Mic},
    {tab: 'tools', label: t.navTools, screen: 'tools-hub', Icon: Wrench},
    {tab: 'settings', label: t.navSettings, screen: 'settings-hub', Icon: Settings},
  ];

  const isRootScreen =
    screen === 'dashboard' ||
    screen === 'history' ||
    screen === 'voice' ||
    screen === 'tools-hub' ||
    screen === 'settings-hub';

  const handleBack = () => {
    if (screen === 'chat') setScreen('history');
    else if (screen === 'live-voice' || screen === 'avatar-studio') setScreen('voice');
    else if (screen === 'project-editor' || screen === 'build-console' || screen === 'apk-manager') setScreen('app-builder');
    else if (activeTab === 'tools') setScreen('tools-hub');
    else if (activeTab === 'settings') setScreen('settings-hub');
    else setScreen('dashboard');
  };

  const uid = user?.emailVerified ? user.uid : undefined;

  return (
    <div className="min-h-screen flex bg-[#F4F7FC] text-[#0B1220] dark:bg-[#060D1F] dark:text-[#EEF2FF]">
      {/* Desktop Left Sidebar Rail */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-slate-200 dark:border-slate-800/80 bg-white/70 dark:bg-[#081228]/90 backdrop-blur-md sticky top-0 h-screen p-5">
        <button
          onClick={() => setScreen('dashboard')}
          className="flex items-center gap-3 mb-7 text-left"
        >
          <img
            src={BRAND_IMAGES.appIcon}
            alt="Nura AI"
            className="h-9 w-9 rounded-xl object-cover shrink-0"
            referrerPolicy="no-referrer"
          />
          <span className="font-display font-bold text-lg whitespace-nowrap">{t.brand}</span>
        </button>

        <button
          onClick={handleNewChat}
          className="mb-5 w-full min-h-[44px] px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          {t.newChat}
        </button>

        <nav className="flex-1 space-y-1">
          {navItems.map(({tab, label, screen: target, Icon}) => (
            <button
              key={tab}
              onClick={() => setScreen(target)}
              className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === tab
                  ? 'bg-[#2563EB]/12 text-[#2563EB] dark:text-[#06B6D4] font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </button>
          ))}
        </nav>

        <button
          onClick={() => setScreen('profile')}
          className="mt-4 p-2.5 rounded-xl nura-surface flex items-center gap-3 text-left hover:opacity-90 transition-opacity"
        >
          {user?.photoURL ? (
            <img src={user.photoURL} alt={user.displayName || 'User'} className="h-8 w-8 rounded-full object-cover shrink-0" referrerPolicy="no-referrer" />
          ) : (
            <div className="h-8 w-8 rounded-full bg-[#2563EB]/15 text-[#2563EB] dark:text-[#06B6D4] flex items-center justify-center shrink-0">
              <UserIcon className="h-4 w-4" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">{user?.displayName || 'Local Mode'}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{prefs.activeModel}</p>
          </div>
        </button>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Top Header (56px sticky cap) */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 flex items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800/70 bg-white/85 dark:bg-[#060D1F]/85 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            {!isRootScreen ? (
              <button
                onClick={handleBack}
                className="min-h-[40px] min-w-[40px] -ml-1.5 flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label={t.back}
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            ) : (
              <img
                src={BRAND_IMAGES.appIcon}
                alt="Nura AI"
                className="h-7 w-7 rounded-lg object-cover lg:hidden shrink-0"
                referrerPolicy="no-referrer"
              />
            )}
            <span className="font-display font-bold text-base truncate">{t.brand}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400 whitespace-nowrap">
                <WifiOff className="h-3.5 w-3.5" /> Offline
              </span>
            )}
            <button
              onClick={() => updatePrefs({language: prefs.language === 'en' ? 'bn' : 'en'})}
              className="min-h-[36px] px-2.5 rounded-lg nura-surface text-xs font-semibold whitespace-nowrap hover:opacity-80"
            >
              {prefs.language === 'en' ? 'বাংলা' : 'EN'}
            </button>
            <button
              onClick={() => setScreen('profile')}
              className="h-9 w-9 rounded-full overflow-hidden bg-[#2563EB]/15 text-[#2563EB] dark:text-[#06B6D4] flex items-center justify-center shrink-0"
              aria-label="User profile"
            >
              {user?.photoURL ? (
                <img src={user.photoURL} alt="Profile" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <UserIcon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        {/* Main Scrollable Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-10">
          {screen === 'dashboard' && (
            <div className="max-w-5xl mx-auto w-full space-y-8">
              {/* Hero Companion Greeting + Composer */}
              <section className="rounded-3xl nura-surface p-6 sm:p-8">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                  <div className="space-y-2 max-w-xl">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {prefs.activeProvider} · {prefs.activeModel}
                    </p>
                    <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
                      {getGreeting(prefs.language)}, {user?.displayName?.split(' ')[0] || (prefs.language === 'bn' ? 'বন্ধু' : 'Explorer')}
                    </h1>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {t.dashboardSubtitle}
                    </p>
                  </div>
                  <button
                    onClick={() => setScreen('avatar-studio')}
                    className="self-center sm:self-auto hover:scale-105 transition-transform"
                    title="Open Avatar Studio"
                  >
                    <NuraAvatar
                      style={prefs.avatarStyle}
                      state={streaming ? 'thinking' : 'idle'}
                      expression={prefs.avatarExpression}
                      size={118}
                    />
                  </button>
                </div>

                {/* Quick Chat Bar */}
                <div className="mt-6 flex items-center gap-2 rounded-2xl bg-slate-100 dark:bg-[#060D1F] border border-slate-200 dark:border-slate-800 p-1.5">
                  <button
                    onClick={() => setScreen('vision')}
                    className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:text-[#2563EB] dark:hover:text-[#06B6D4] transition-colors"
                    title={t.imageUnderstand}
                  >
                    <ImagePlus className="h-5 w-5" />
                  </button>
                  <button
                    onClick={() => setScreen('voice')}
                    className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:text-[#2563EB] dark:hover:text-[#06B6D4] transition-colors"
                    title={t.voiceAssistant}
                  >
                    <Mic className="h-5 w-5" />
                  </button>
                  <input
                    value={dashboardPrompt}
                    onChange={(e) => setDashboardPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && dashboardPrompt.trim()) {
                        const q = dashboardPrompt.trim();
                        setDashboardPrompt('');
                        setActiveConv(null);
                        setMessages([]);
                        setScreen('chat');
                        void sendChatMessage(q, 'auto', []);
                      }
                    }}
                    placeholder={t.askPlaceholder}
                    className="flex-1 bg-transparent text-sm py-2 focus:outline-none placeholder:text-slate-400"
                  />
                  <button
                    onClick={() => {
                      const q = dashboardPrompt.trim();
                      if (!q) {
                        handleNewChat();
                        return;
                      }
                      setDashboardPrompt('');
                      setActiveConv(null);
                      setMessages([]);
                      setScreen('chat');
                      void sendChatMessage(q, 'auto', []);
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Send className="h-4 w-4" />
                    <span className="hidden sm:inline">{dashboardPrompt.trim() ? t.send : t.newChat}</span>
                  </button>
                </div>
              </section>

              {/* Quick Actions Grid */}
              <section className="space-y-3">
                <h2 className="font-display text-lg font-bold">{t.quickActions}</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {([
                    {id: 'chat', label: t.newChat, Icon: Plus, action: handleNewChat},
                    {id: 'voice', label: t.voiceAssistant, Icon: Mic, action: () => setScreen('voice')},
                    {id: 'image-gen', label: t.imageLab, Icon: Sparkles, action: () => setScreen('image-gen')},
                    {id: 'weather', label: t.weather, Icon: CloudSun, action: () => setScreen('weather')},
                    {id: 'app-builder', label: 'App Builder', Icon: Code2, action: () => setScreen('app-builder')},
                    {id: 'reply-assistant', label: 'Replies', Icon: MessageSquareReply, action: () => setScreen('reply-assistant')},
                  ] as const).map(({id, label, Icon, action}) => (
                    <button
                      key={id}
                      onClick={action}
                      className="min-h-[96px] p-4 rounded-2xl nura-surface hover:border-[#2563EB]/60 flex flex-col items-start justify-between text-left transition-colors"
                    >
                      <Icon className="h-5 w-5 text-[#2563EB] dark:text-[#06B6D4]" />
                      <span className="text-xs font-semibold">{label}</span>
                    </button>
                  ))}
                </div>
              </section>

              {/* Recent Conversations & Reminders Split */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <section className="lg:col-span-2 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-bold">{t.recentChats}</h2>
                    {conversations.length > 0 && (
                      <button onClick={() => setScreen('history')} className="text-xs font-semibold text-[#2563EB] dark:text-[#06B6D4]">
                        View all
                      </button>
                    )}
                  </div>
                  {conversations.length === 0 ? (
                    <div className="rounded-2xl nura-surface p-6 text-sm text-slate-500 dark:text-slate-400">
                      {t.noChats}
                    </div>
                  ) : (
                    <div className="rounded-2xl nura-surface divide-y divide-slate-200 dark:divide-slate-800/80 overflow-hidden">
                      {conversations.slice(0, 5).map((c) => (
                        <button
                          key={c.id}
                          onClick={() => void openConversation(c)}
                          className="w-full p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <p className="text-sm font-semibold truncate">{c.title}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {c.model} · {c.messageCount} msgs · {new Date(c.updatedAt).toLocaleDateString()}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-bold">{t.reminders}</h2>
                    <button onClick={() => setScreen('reminders')} className="text-xs font-semibold text-[#2563EB] dark:text-[#06B6D4]">
                      Manage
                    </button>
                  </div>
                  <div className="rounded-2xl nura-surface p-4 space-y-3">
                    {reminders.filter((r) => !r.completed).slice(0, 3).map((r) => (
                      <div key={r.id} className="flex items-start gap-2.5 text-xs">
                        <Bell className="h-4 w-4 text-[#06B6D4] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{r.title}</p>
                          <p className="text-slate-500 dark:text-slate-400">{r.scheduledAt.replace('T', ' ')}</p>
                        </div>
                      </div>
                    ))}
                    {reminders.filter((r) => !r.completed).length === 0 && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">No upcoming reminders.</p>
                    )}
                    <button
                      onClick={() => setScreen('routines')}
                      className="w-full min-h-[38px] rounded-xl nura-elevated text-xs font-semibold"
                    >
                      Open Routines & Automation
                    </button>
                  </div>
                </section>
              </div>
            </div>
          )}

          {screen === 'chat' && (
            <ChatView
              language={prefs.language}
              prefs={prefs}
              activeConversation={activeConv}
              messages={messages}
              streaming={streaming}
              streamNotice={streamNotice}
              chatError={chatError}
              isOnline={isOnline}
              onSend={(text, lang) => void sendChatMessage(text, lang)}
              onStop={() => {
                abortRef.current?.abort();
                setStreaming(false);
              }}
              onRegenerate={handleRegenerate}
              onNewChat={handleNewChat}
              onOpenVision={() => setScreen('vision')}
              onOpenVoice={() => setScreen('voice')}
              onExportChat={handleExportChat}
            />
          )}

          {screen === 'history' && (
            <ChatHistoryView
              language={prefs.language}
              conversations={conversations}
              onOpen={(c) => void openConversation(c)}
              onNew={handleNewChat}
              onRename={(id, title) => {
                setConversations((prev) => prev.map((c) => (c.id === id ? {...c, title} : c)));
                void updateConversationMeta(id, {title}, uid);
              }}
              onTogglePin={(id) => {
                const target = conversations.find((c) => c.id === id);
                if (!target) return;
                const pinned = !target.pinned;
                setConversations((prev) => prev.map((c) => (c.id === id ? {...c, pinned} : c)));
                void updateConversationMeta(id, {pinned}, uid);
              }}
              onDelete={(c) =>
                setConsent({
                  open: true,
                  title: 'Delete conversation?',
                  explanation: 'This will remove the conversation from your saved history.',
                  permissionLabel: 'Chat Storage',
                  previewContent: c.title,
                  confirmLabel: t.delete,
                  destructive: true,
                  onConfirm: async () => {
                    setConversations((prev) => prev.filter((x) => x.id !== c.id));
                    if (activeConv?.id === c.id) {
                      setActiveConv(null);
                      setMessages([]);
                    }
                    await deleteConversation(c.id, uid);
                  },
                })
              }
            />
          )}

          {screen === 'voice' && (
            <VoiceAssistantView
              language={prefs.language}
              prefs={prefs}
              onUpdatePrefs={updatePrefs}
              onOpenLive={() => setScreen('live-voice')}
              onOpenAvatarStudio={() => setScreen('avatar-studio')}
            />
          )}

          {screen === 'live-voice' && <LiveVoiceView prefs={prefs} onExit={() => setScreen('voice')} />}

          {screen === 'avatar-studio' && (
            <AvatarStudioView language={prefs.language} prefs={prefs} onUpdatePrefs={updatePrefs} />
          )}

          {screen === 'tools-hub' && <ToolsHubView language={prefs.language} onNavigate={setScreen} />}
          {screen === 'vision' && <ImageUnderstandingView language={prefs.language} />}
          {screen === 'image-gen' && <ImageGenerationView language={prefs.language} />}
          {screen === 'weather' && <WeatherView language={prefs.language} />}
          {screen === 'reminders' && (
            <ReminderManagerView
              language={prefs.language}
              reminders={reminders}
              onSave={(r) => {
                setReminders((prev) => [r, ...prev.filter((x) => x.id !== r.id)]);
                void saveReminder(r, uid);
              }}
              onDelete={(id) => {
                setReminders((prev) => prev.filter((x) => x.id !== id));
                void deleteReminder(id, uid);
              }}
            />
          )}
          {screen === 'routines' && (
            <RoutinesView
              language={prefs.language}
              routines={routines}
              onSave={(r) => {
                setRoutines((prev) => [r, ...prev.filter((x) => x.id !== r.id)]);
                void saveRoutine(r, uid);
              }}
              onDelete={(id) => {
                setRoutines((prev) => prev.filter((x) => x.id !== id));
                void deleteRoutine(id, uid);
              }}
              onRequestConsent={setConsent}
            />
          )}
          {screen === 'reply-assistant' && (
            <ReplyAssistantView language={prefs.language} onRequestConsent={setConsent} />
          )}
          {screen === 'phone-automation' && <PhoneAutomationView onRequestConsent={setConsent} />}
          {screen === 'screen-capture' && <ScreenCaptureView onOpenVision={() => setScreen('vision')} />}

          {screen === 'app-builder' && (
            <AppBuilderDashboardView
              language={prefs.language}
              projects={projects}
              onCreateProject={(p) => {
                setProjects((prev) => [p, ...prev]);
                void saveProject(p, uid);
              }}
              onOpenProject={(p) => {
                setActiveProject(p);
                setScreen('project-editor');
              }}
              onDeleteProject={(id) => {
                setProjects((prev) => prev.filter((p) => p.id !== id));
                deleteProjectLocal(id);
              }}
              onOpenConsole={() => setScreen('build-console')}
              onOpenApk={() => setScreen('apk-manager')}
            />
          )}
          {screen === 'project-editor' && (
            <ProjectEditorView
              project={activeProject}
              onSaveProject={(p) => {
                setActiveProject(p);
                setProjects((prev) => prev.map((x) => (x.id === p.id ? p : x)));
                void saveProject(p, uid);
              }}
              onOpenConsole={() => setScreen('build-console')}
            />
          )}
          {screen === 'build-console' && <BuildConsoleView project={activeProject} />}
          {screen === 'apk-manager' && <ApkManagerView project={activeProject} />}

          {screen === 'settings-hub' && (
            <SettingsHubView
              language={prefs.language}
              prefs={prefs}
              user={user}
              onNavigate={setScreen}
              onUpdatePrefs={updatePrefs}
            />
          )}
          {screen === 'providers' && (
            <ProvidersView providers={providers} prefs={prefs} onUpdatePrefs={updatePrefs} />
          )}
          {screen === 'models' && (
            <ModelSelectionView providers={providers} prefs={prefs} onUpdatePrefs={updatePrefs} />
          )}
          {screen === 'api-keys' && <ApiKeysView providers={providers} />}
          {screen === 'profile' && (
            <ProfileView user={user} onSignIn={handleGoogleSignIn} onSignOut={signOutUser} />
          )}
          {screen === 'premium' && <PremiumView />}
          {screen === 'updates' && <UpdatesView />}
          {screen === 'privacy' && (
            <PrivacyView
              onExportAll={handleExportAll}
              onClearAll={() => {
                clearAllLocalData();
                setConversations([]);
                setMessages([]);
                setActiveConv(null);
                setReminders([]);
                setRoutines([]);
                setProjects([]);
              }}
              onRequestConsent={setConsent}
            />
          )}
          {screen === 'permissions' && <PermissionCenterView />}
          {screen === 'about' && <AboutView />}
        </main>

        {/* Mobile Fixed Bottom Tab Bar (5 tabs, <= 64px height) */}
        <nav
          className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-white/92 dark:bg-[#081228]/92 backdrop-blur-md border-t border-slate-200 dark:border-slate-800/80 pb-safe"
          aria-label="Primary navigation"
        >
          <div className="grid grid-cols-5 h-16 items-center">
            {navItems.map(({tab, label, screen: target, Icon}) => {
              const active = activeTab === tab;
              return (
                <button
                  key={tab}
                  onClick={() => setScreen(target)}
                  className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    active ? 'text-[#2563EB] dark:text-[#06B6D4]' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.8} />
                  <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      <ConsentModal prompt={consent} onClose={() => setConsent(null)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <NuraApp />
    </ErrorBoundary>
  );
}
