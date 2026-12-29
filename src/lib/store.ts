import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from './firebase';
import type {
  AndroidProjectFile,
  AndroidProjectItem,
  ConversationItem,
  GeneratedImageItem,
  MessageItem,
  ReminderItem,
  ReplyDraftItem,
  RoutineItem,
  UserPreferences,
} from './types';

export const DEFAULT_PREFS: UserPreferences = {
  language: 'en',
  theme: 'dark',
  avatarStyle: 'orbital',
  avatarExpression: 'neutral',
  activeProvider: 'gemini',
  activeModel: 'gemini-helium',
  fallbackEnabled: true,
  voiceLang: 'en-US',
  voiceName: 'Kore',
  voiceSpeed: 1,
  voicePitch: 1,
  onboardingDone: false,
};

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

// --- Preferences (local + optional Firestore mirror) ---
export function loadPreferences(): UserPreferences {
  return {...DEFAULT_PREFS, ...readLocal<Partial<UserPreferences>>('nura-prefs', {})};
}

export function savePreferencesLocal(prefs: UserPreferences): void {
  writeLocal('nura-prefs', prefs);
  localStorage.setItem('nura-theme', prefs.theme);
}

export async function syncUserProfileFirestore(
  uid: string,
  displayName: string,
  email: string | null,
  photoURL: string | null,
  prefs: UserPreferences,
): Promise<void> {
  const ref = doc(db, 'users', uid);
  const path = `users/${uid}`;
  try {
    await setDoc(
      ref,
      {
        uid,
        displayName: (displayName || 'Nura User').slice(0, 80),
        ...(email ? {email: email.slice(0, 160)} : {}),
        ...(photoURL ? {photoURL: photoURL.slice(0, 500)} : {}),
        language: prefs.language,
        theme: prefs.theme,
        avatarStyle: prefs.avatarStyle,
        avatarExpression: prefs.avatarExpression,
        activeProvider: prefs.activeProvider,
        activeModel: prefs.activeModel.slice(0, 80),
        voiceLang: prefs.voiceLang,
        voiceName: prefs.voiceName.slice(0, 40),
        voiceSpeed: Math.min(2, Math.max(0.5, prefs.voiceSpeed)),
        voicePitch: Math.min(2, Math.max(0.5, prefs.voicePitch)),
        tier: 'free',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {merge: true},
    );
  } catch (err) {
    // Only log structured error without blocking UI if user is offline/unverified
    console.warn('Profile sync skipped:', err instanceof Error ? err.message : err);
  }
}

// --- Conversations & Messages ---
export async function loadConversations(uid?: string): Promise<ConversationItem[]> {
  if (!uid) {
    return readLocal<ConversationItem[]>('nura-conversations', []);
  }
  const path = `users/${uid}/conversations`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || 'Conversation'),
        provider: data.provider || 'gemini',
        model: String(data.model || 'gemini-helium'),
        language: data.language || 'auto',
        messageCount: Number(data.messageCount || 0),
        pinned: Boolean(data.pinned),
        lastPreview: String(data.lastPreview || ''),
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      };
    });
  } catch {
    return readLocal<ConversationItem[]>('nura-conversations', []);
  }
}

export async function saveConversation(item: ConversationItem, uid?: string): Promise<void> {
  const local = readLocal<ConversationItem[]>('nura-conversations', []);
  const next = [item, ...local.filter((c) => c.id !== item.id)].slice(0, 100);
  writeLocal('nura-conversations', next);

  if (!uid) return;
  const path = `users/${uid}/conversations/${item.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'conversations', item.id), {
      ownerId: uid,
      title: item.title.slice(0, 120),
      provider: item.provider,
      model: item.model.slice(0, 80),
      language: item.language,
      messageCount: Math.min(5000, Math.max(0, Math.floor(item.messageCount))),
      pinned: Boolean(item.pinned),
      lastPreview: (item.lastPreview || '').slice(0, 240),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateConversationMeta(
  id: string,
  patch: Partial<Pick<ConversationItem, 'title' | 'messageCount' | 'lastPreview' | 'pinned' | 'provider' | 'model'>>,
  uid?: string,
): Promise<void> {
  const local = readLocal<ConversationItem[]>('nura-conversations', []);
  const now = new Date().toISOString();
  writeLocal(
    'nura-conversations',
    local.map((c) => (c.id === id ? {...c, ...patch, updatedAt: now} : c)),
  );

  if (!uid) return;
  const path = `users/${uid}/conversations/${id}`;
  try {
    const clean: Record<string, unknown> = {updatedAt: serverTimestamp()};
    if (patch.title !== undefined) clean.title = patch.title.slice(0, 120);
    if (patch.lastPreview !== undefined) clean.lastPreview = patch.lastPreview.slice(0, 240);
    if (patch.messageCount !== undefined) clean.messageCount = Math.min(5000, Math.max(0, Math.floor(patch.messageCount)));
    if (patch.pinned !== undefined) clean.pinned = Boolean(patch.pinned);
    if (patch.provider !== undefined) clean.provider = patch.provider;
    if (patch.model !== undefined) clean.model = patch.model.slice(0, 80);
    await updateDoc(doc(db, 'users', uid, 'conversations', id), clean);
  } catch (err) {
    console.warn('Conversation update fallback local:', path, err instanceof Error ? err.message : err);
  }
}

export async function deleteConversation(id: string, uid?: string): Promise<void> {
  const local = readLocal<ConversationItem[]>('nura-conversations', []);
  writeLocal('nura-conversations', local.filter((c) => c.id !== id));
  localStorage.removeItem(`nura-msgs-${id}`);

  if (!uid) return;
  const path = `users/${uid}/conversations/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'conversations', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function loadMessages(conversationId: string, uid?: string): Promise<MessageItem[]> {
  if (!uid) {
    return readLocal<MessageItem[]>(`nura-msgs-${conversationId}`, []);
  }
  const path = `users/${uid}/conversations/${conversationId}/messages`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(150),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        role: data.role || 'user',
        content: String(data.content || ''),
        provider: data.provider,
        model: data.model,
        tokenEstimate: Number(data.tokenEstimate || 0),
        attachmentLabel: data.attachmentLabel,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      };
    });
  } catch {
    return readLocal<MessageItem[]>(`nura-msgs-${conversationId}`, []);
  }
}

export async function appendMessage(conversationId: string, msg: MessageItem, uid?: string): Promise<void> {
  const local = readLocal<MessageItem[]>(`nura-msgs-${conversationId}`, []);
  writeLocal(`nura-msgs-${conversationId}`, [...local, msg]);

  if (!uid) return;
  const path = `users/${uid}/conversations/${conversationId}/messages/${msg.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'conversations', conversationId, 'messages', msg.id), {
      ownerId: uid,
      role: msg.role,
      content: msg.content.slice(0, 30000),
      ...(msg.provider ? {provider: msg.provider} : {}),
      ...(msg.model ? {model: msg.model.slice(0, 80)} : {}),
      ...(msg.tokenEstimate !== undefined ? {tokenEstimate: Math.min(200000, Math.max(0, Math.floor(msg.tokenEstimate)))} : {}),
      ...(msg.attachmentLabel ? {attachmentLabel: msg.attachmentLabel.slice(0, 120)} : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Message cloud save skipped:', path, err instanceof Error ? err.message : err);
  }
}

// --- Reminders ---
export async function loadReminders(uid?: string): Promise<ReminderItem[]> {
  if (!uid) return readLocal<ReminderItem[]>('nura-reminders', []);
  try {
    const q = query(collection(db, `users/${uid}/reminders`), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({id: d.id, ...(d.data() as Omit<ReminderItem, 'id'>), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()}));
  } catch {
    return readLocal<ReminderItem[]>('nura-reminders', []);
  }
}

export async function saveReminder(item: ReminderItem, uid?: string): Promise<void> {
  const local = readLocal<ReminderItem[]>('nura-reminders', []);
  writeLocal('nura-reminders', [item, ...local.filter((r) => r.id !== item.id)]);
  if (!uid) return;
  try {
    await setDoc(doc(db, 'users', uid, 'reminders', item.id), {
      ownerId: uid,
      title: item.title.slice(0, 120),
      notes: (item.notes || '').slice(0, 500),
      scheduledAt: item.scheduledAt.slice(0, 40),
      repeatRule: item.repeatRule,
      enabled: item.enabled,
      completed: item.completed,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Reminder sync skipped:', err instanceof Error ? err.message : err);
  }
}

export async function deleteReminder(id: string, uid?: string): Promise<void> {
  const local = readLocal<ReminderItem[]>('nura-reminders', []);
  writeLocal('nura-reminders', local.filter((r) => r.id !== id));
  if (!uid) return;
  try {
    await deleteDoc(doc(db, 'users', uid, 'reminders', id));
  } catch (err) {
    console.warn('Reminder delete skipped:', err instanceof Error ? err.message : err);
  }
}

// --- Routines ---
export async function loadRoutines(uid?: string): Promise<RoutineItem[]> {
  if (!uid) return readLocal<RoutineItem[]>('nura-routines', []);
  try {
    const q = query(collection(db, `users/${uid}/routines`), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({id: d.id, ...(d.data() as Omit<RoutineItem, 'id'>), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()}));
  } catch {
    return readLocal<RoutineItem[]>('nura-routines', []);
  }
}

export async function saveRoutine(item: RoutineItem, uid?: string): Promise<void> {
  const local = readLocal<RoutineItem[]>('nura-routines', []);
  writeLocal('nura-routines', [item, ...local.filter((r) => r.id !== item.id)]);
  if (!uid) return;
  try {
    await setDoc(doc(db, 'users', uid, 'routines', item.id), {
      ownerId: uid,
      name: item.name.slice(0, 100),
      triggerType: item.triggerType,
      triggerValue: item.triggerValue.slice(0, 120),
      actionSummary: item.actionSummary.slice(0, 300),
      requiresConfirmation: item.requiresConfirmation,
      enabled: item.enabled,
      lastRunStatus: (item.lastRunStatus || '').slice(0, 80),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Routine sync skipped:', err instanceof Error ? err.message : err);
  }
}

export async function deleteRoutine(id: string, uid?: string): Promise<void> {
  const local = readLocal<RoutineItem[]>('nura-routines', []);
  writeLocal('nura-routines', local.filter((r) => r.id !== id));
  if (!uid) return;
  try {
    await deleteDoc(doc(db, 'users', uid, 'routines', id));
  } catch (err) {
    console.warn('Routine delete skipped:', err instanceof Error ? err.message : err);
  }
}

// --- Reply Drafts ---
export function loadReplyDraftsLocal(): ReplyDraftItem[] {
  return readLocal<ReplyDraftItem[]>('nura-reply-drafts', []);
}

export function saveReplyDraftLocal(item: ReplyDraftItem): void {
  const list = readLocal<ReplyDraftItem[]>('nura-reply-drafts', []);
  writeLocal('nura-reply-drafts', [item, ...list.filter((d) => d.id !== item.id)].slice(0, 40));
}

// --- Generated Image History (local only — keeps Firestore compact without base64 blobs) ---
export function loadGeneratedImagesLocal(): GeneratedImageItem[] {
  return readLocal<GeneratedImageItem[]>('nura-images', []);
}

export function saveGeneratedImageLocal(item: GeneratedImageItem): void {
  const list = readLocal<GeneratedImageItem[]>('nura-images', []);
  writeLocal('nura-images', [item, ...list].slice(0, 12));
}

// --- Android Builder Projects ---
export function loadProjectsLocal(): AndroidProjectItem[] {
  return readLocal<AndroidProjectItem[]>('nura-projects', []);
}

export async function saveProject(item: AndroidProjectItem, uid?: string): Promise<void> {
  const local = readLocal<AndroidProjectItem[]>('nura-projects', []);
  writeLocal('nura-projects', [item, ...local.filter((p) => p.id !== item.id)].slice(0, 25));
  if (!uid) return;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid, 'projects', item.id), {
      ownerId: uid,
      name: item.name.slice(0, 80),
      packageName: item.packageName.slice(0, 120),
      prompt: item.prompt.slice(0, 2000),
      summary: (item.summary || '').slice(0, 1000),
      minSdk: item.minSdk,
      targetSdk: item.targetSdk,
      fileCount: (item.files || []).length,
      buildStatus: item.buildStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const f of (item.files || []).slice(0, 12)) {
      batch.set(doc(db, 'users', uid, 'projects', item.id, 'files', f.id), {
        ownerId: uid,
        path: f.path.slice(0, 200),
        language: f.language,
        content: f.content.slice(0, 40000),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    console.warn('Project cloud sync skipped:', err instanceof Error ? err.message : err);
  }
}

export function deleteProjectLocal(id: string): void {
  const local = readLocal<AndroidProjectItem[]>('nura-projects', []);
  writeLocal('nura-projects', local.filter((p) => p.id !== id));
}

export function clearAllLocalData(): void {
  const keysToRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith('nura-')) keysToRemove.push(k);
  }
  keysToRemove.forEach((k) => localStorage.removeItem(k));
}

export function exportAllDataJson(): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'Nura AI',
      preferences: loadPreferences(),
      conversations: readLocal<ConversationItem[]>('nura-conversations', []),
      reminders: readLocal<ReminderItem[]>('nura-reminders', []),
      routines: readLocal<RoutineItem[]>('nura-routines', []),
      replyDrafts: readLocal<ReplyDraftItem[]>('nura-reply-drafts', []),
      projects: readLocal<AndroidProjectItem[]>('nura-projects', []).map((p) => ({
        ...p,
        files: (p.files || []).map((f: AndroidProjectFile) => ({path: f.path, language: f.language, content: f.content})),
      })),
    },
    null,
    2,
  );
}
