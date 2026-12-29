export type AppLanguage = 'en' | 'bn';
export type ChatLanguage = 'auto' | 'en' | 'bn' | 'hi';
export type ThemePreference = 'dark' | 'light' | 'system';
export type AvatarStyle = 'orbital' | 'aurora' | 'prism' | 'minimal';
export type AvatarExpression = 'neutral' | 'happy' | 'focused' | 'curious';
export type AvatarState = 'idle' | 'listening' | 'thinking' | 'speaking';
export type ProviderId = 'gemini' | 'groq' | 'openai-compatible';

export type BottomTab = 'home' | 'chats' | 'assistant' | 'tools' | 'settings';

export type ScreenId =
  | 'dashboard'
  | 'chat'
  | 'history'
  | 'voice'
  | 'live-voice'
  | 'avatar-studio'
  | 'tools-hub'
  | 'vision'
  | 'image-gen'
  | 'reply-assistant'
  | 'phone-automation'
  | 'screen-capture'
  | 'reminders'
  | 'routines'
  | 'weather'
  | 'app-builder'
  | 'project-editor'
  | 'build-console'
  | 'apk-manager'
  | 'settings-hub'
  | 'providers'
  | 'models'
  | 'api-keys'
  | 'profile'
  | 'premium'
  | 'updates'
  | 'privacy'
  | 'permissions'
  | 'about';

export interface ProviderModel {
  id: string;
  label: string;
  category: string;
  tier: 'standard' | 'paid' | 'external';
  available: boolean;
}

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  configured: boolean;
  managedByPlatform: boolean;
  models: ProviderModel[];
}

export interface UserPreferences {
  language: AppLanguage;
  theme: ThemePreference;
  avatarStyle: AvatarStyle;
  avatarExpression: AvatarExpression;
  activeProvider: ProviderId;
  activeModel: string;
  fallbackEnabled: boolean;
  voiceLang: 'en-US' | 'bn-BD' | 'hi-IN';
  voiceName: string;
  voiceSpeed: number;
  voicePitch: number;
  onboardingDone: boolean;
}

export interface ConversationItem {
  id: string;
  title: string;
  provider: ProviderId;
  model: string;
  language: ChatLanguage;
  messageCount: number;
  pinned?: boolean;
  lastPreview?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MessageItem {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  provider?: ProviderId;
  model?: string;
  tokenEstimate?: number;
  attachmentLabel?: string;
  createdAt: string;
}

export interface ReminderItem {
  id: string;
  title: string;
  notes?: string;
  scheduledAt: string;
  repeatRule: 'none' | 'daily' | 'weekly';
  enabled: boolean;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RoutineItem {
  id: string;
  name: string;
  triggerType: 'time' | 'event';
  triggerValue: string;
  actionSummary: string;
  requiresConfirmation: boolean;
  enabled: boolean;
  lastRunStatus?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReplyDraftItem {
  id: string;
  sourceApp: 'whatsapp' | 'messenger';
  senderName: string;
  incomingText: string;
  style: 'polite' | 'concise' | 'friendly' | 'formal';
  language: 'en' | 'bn';
  draftText: string;
  confirmed: boolean;
  createdAt: string;
}

export interface GeneratedImageItem {
  id: string;
  prompt: string;
  aspectRatio: string;
  imageUrl: string;
  model: string;
  createdAt: string;
}

export interface AndroidProjectFile {
  id: string;
  path: string;
  language: 'kotlin' | 'gradle' | 'xml' | 'json' | 'md';
  content: string;
  updatedAt: string;
}

export interface AndroidProjectItem {
  id: string;
  name: string;
  packageName: string;
  prompt: string;
  summary: string;
  minSdk: number;
  targetSdk: number;
  fileCount: number;
  buildStatus: 'ready' | 'queued' | 'building' | 'succeeded' | 'failed' | 'cancelled';
  files?: AndroidProjectFile[];
  createdAt: string;
  updatedAt: string;
}

export interface BuildLogEntry {
  time: string;
  level: 'info' | 'warn' | 'error' | 'success';
  message: string;
}

export interface ConsentPromptState {
  open: boolean;
  title: string;
  explanation: string;
  permissionLabel: string;
  previewContent: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}

export const BRAND_IMAGES = {
  appIcon: '/src/assets/images/nura_app_icon_1798557603881.jpg',
  onboardingChat: '/src/assets/images/onboarding_chat_visual_1798557606565.jpg',
  onboardingBuilder: '/src/assets/images/onboarding_builder_visual_1798557606532.jpg',
  avatarOrbital: '/src/assets/images/avatar_preset_orbital_1798557613289.jpg',
};
