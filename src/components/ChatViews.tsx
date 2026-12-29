import {useEffect, useRef, useState} from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Copy,
  Check,
  Download,
  ImagePlus,
  Mic,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Send,
  Share2,
  Square,
  Trash2,
  Edit3,
  MessageSquare,
} from 'lucide-react';
import type {
  AppLanguage,
  ChatLanguage,
  ConversationItem,
  MessageItem,
  UserPreferences,
} from '../lib/types';
import {getTranslations} from '../lib/i18n';

interface ChatViewProps {
  language: AppLanguage;
  prefs: UserPreferences;
  activeConversation: ConversationItem | null;
  messages: MessageItem[];
  streaming: boolean;
  streamNotice: string | null;
  chatError: string | null;
  isOnline: boolean;
  onSend: (text: string, chatLang: ChatLanguage) => void;
  onStop: () => void;
  onRegenerate: () => void;
  onNewChat: () => void;
  onOpenVision: () => void;
  onOpenVoice: () => void;
  onExportChat: (format: 'md' | 'json') => void;
}

export function ChatView({
  language,
  prefs,
  activeConversation,
  messages,
  streaming,
  streamNotice,
  chatError,
  isOnline,
  onSend,
  onStop,
  onRegenerate,
  onNewChat,
  onOpenVision,
  onOpenVoice,
  onExportChat,
}: ChatViewProps) {
  const t = getTranslations(language);
  const [input, setInput] = useState('');
  const [chatLang, setChatLang] = useState<ChatLanguage>('auto');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [messages, streaming]);

  const handleSubmit = () => {
    const trimmed = input.trim();
    if (!trimmed || streaming) return;
    onSend(trimmed, chatLang);
    setInput('');
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleShare = async (text: string) => {
    if (navigator.share) {
      try {
        await navigator.share({title: activeConversation?.title || 'Nura AI', text});
      } catch {
        // User cancelled share
      }
    } else {
      await navigator.clipboard?.writeText(text);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-132px)] lg:h-[calc(100dvh-84px)] max-w-4xl mx-auto w-full">
      {/* Chat utility toolbar */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800/80">
        <div className="min-w-0">
          <h2 className="font-display font-bold text-base truncate">
            {activeConversation?.title || t.newChat}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {prefs.activeProvider} · {prefs.activeModel} · {messages.length} msgs
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <select
            aria-label="Response language"
            value={chatLang}
            onChange={(e) => setChatLang(e.target.value as ChatLanguage)}
            className="min-h-[38px] px-2.5 rounded-xl nura-surface text-xs font-medium bg-transparent"
          >
            <option value="auto" className="dark:bg-[#0D1730]">Auto</option>
            <option value="en" className="dark:bg-[#0D1730]">English</option>
            <option value="bn" className="dark:bg-[#0D1730]">বাংলা</option>
            <option value="hi" className="dark:bg-[#0D1730]">हिन्दी</option>
          </select>
          <button
            onClick={() => onExportChat('md')}
            disabled={messages.length === 0}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl nura-surface disabled:opacity-40 hover:opacity-80 transition-opacity"
            title="Export Markdown"
          >
            <Download className="h-4 w-4" />
          </button>
          <button
            onClick={onNewChat}
            className="min-h-[40px] px-3 rounded-xl bg-[#2563EB] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.newChat}</span>
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto py-5 space-y-5 pr-1">
        {messages.length === 0 && (
          <div className="py-12 text-center max-w-md mx-auto">
            <h3 className="font-display text-xl font-bold">
              {language === 'bn' ? 'কীভাবে সাহায্য করতে পারি?' : 'How can I help today?'}
            </h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {language === 'bn'
                ? 'বাংলা, ইংরেজি বা হিন্দিতে লিখুন। কোড, সারসংক্ষেপ, অনুবাদ বা পরিকল্পনার জন্য বলুন।'
                : 'Write in Bengali, English, or Hindi. Ask for explanations, Kotlin code, translations, or daily plans.'}
            </p>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
              {[
                language === 'bn' ? 'বাংলায় একটি পেশাদার ইমেইল লিখে দাও' : 'Draft a concise project update email',
                language === 'bn' ? 'Jetpack Compose-এ লগইন স্ক্রিন কোড দাও' : 'Write a Jetpack Compose login card',
                language === 'bn' ? 'আজকের পড়ার একটি সুন্দর রুটিন বানাও' : 'Plan a focused 3-hour study block',
                language === 'bn' ? 'Kotlin Coroutines সহজভাবে বোঝাও' : 'Explain Kotlin Coroutines vs Threads',
              ].map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => onSend(prompt, chatLang)}
                  className="p-3.5 rounded-2xl nura-surface hover:border-[#2563EB]/50 text-xs font-medium text-left transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm ${
                  isUser
                    ? 'bg-[#2563EB] text-white'
                    : 'nura-surface text-[#0B1220] dark:text-[#EEF2FF]'
                }`}
              >
                {isUser ? (
                  <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.content}</p>
                ) : (
                  <div className="nura-prose break-words">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        code({className, children, ...rest}) {
                          const isBlock = Boolean(className?.includes('language-'));
                          const codeStr = String(children).replace(/\n$/, '');
                          if (!isBlock) {
                            return (
                              <code className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-xs" {...rest}>
                                {children}
                              </code>
                            );
                          }
                          return (
                            <div className="my-2.5 rounded-xl overflow-hidden bg-[#060D1F] border border-slate-700/60">
                              <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900/80 text-xs text-slate-400">
                                <span className="font-mono">{className?.replace('language-', '') || 'code'}</span>
                                <button
                                  onClick={() => handleCopy(codeStr.slice(0, 16), codeStr)}
                                  className="inline-flex items-center gap-1 hover:text-white transition-colors"
                                >
                                  {copiedId === codeStr.slice(0, 16) ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                                  Copy
                                </button>
                              </div>
                              <pre className="p-3 overflow-x-auto text-xs font-mono text-slate-100 leading-relaxed">
                                <code>{codeStr}</code>
                              </pre>
                            </div>
                          );
                        },
                      }}
                    >
                      {msg.content || (streaming ? '…' : '')}
                    </ReactMarkdown>
                  </div>
                )}
              </div>

              <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 px-1">
                {!isUser && msg.model && (
                  <>
                    <span>{msg.model}</span>
                    {msg.tokenEstimate ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">~{msg.tokenEstimate} tok</span>
                      </>
                    ) : null}
                  </>
                )}
                <button
                  onClick={() => handleCopy(msg.id, msg.content)}
                  className="inline-flex items-center gap-1 hover:text-[#2563EB] dark:hover:text-[#06B6D4] transition-colors"
                >
                  {copiedId === msg.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedId === msg.id ? 'Copied' : 'Copy'}
                </button>
                <button
                  onClick={() => handleShare(msg.content)}
                  className="inline-flex items-center gap-1 hover:text-[#2563EB] dark:hover:text-[#06B6D4] transition-colors"
                >
                  <Share2 className="h-3 w-3" />
                  Share
                </button>
              </div>
            </div>
          );
        })}

        {streamNotice && (
          <div className="text-xs text-amber-600 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3.5 py-2">
            {streamNotice}
          </div>
        )}

        {chatError && (
          <div className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
            <span>{chatError}</span>
            <button onClick={onRegenerate} className="shrink-0 font-semibold underline">
              {t.retry}
            </button>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80">
        {messages.length > 0 && !streaming && (
          <div className="mb-2 flex items-center justify-end gap-2">
            <button
              onClick={onRegenerate}
              className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#2563EB] dark:hover:text-[#06B6D4] inline-flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              Regenerate
            </button>
          </div>
        )}
        <div className="flex items-end gap-2 rounded-2xl nura-surface p-2">
          <button
            onClick={onOpenVision}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Image Understanding"
          >
            <ImagePlus className="h-5 w-5" />
          </button>
          <button
            onClick={onOpenVoice}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Voice Assistant"
          >
            <Mic className="h-5 w-5" />
          </button>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            rows={1}
            placeholder={isOnline ? t.askPlaceholder : 'Offline — reconnect to send'}
            disabled={!isOnline}
            className="flex-1 bg-transparent py-2.5 text-sm resize-none focus:outline-none max-h-32 placeholder:text-slate-400"
          />
          {streaming ? (
            <button
              onClick={onStop}
              className="min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              {t.stop}
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={!input.trim() || !isOnline}
              className="min-h-[44px] px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">{t.send}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface HistoryViewProps {
  language: AppLanguage;
  conversations: ConversationItem[];
  onOpen: (c: ConversationItem) => void;
  onNew: () => void;
  onRename: (id: string, title: string) => void;
  onTogglePin: (id: string) => void;
  onDelete: (c: ConversationItem) => void;
}

export function ChatHistoryView({
  language,
  conversations,
  onOpen,
  onNew,
  onRename,
  onTogglePin,
  onDelete,
}: HistoryViewProps) {
  const t = getTranslations(language);
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const filtered = conversations
    .filter((c) => {
      const q = search.trim().toLowerCase();
      return !q || c.title.toLowerCase().includes(q) || (c.lastPreview || '').toLowerCase().includes(q);
    })
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">{t.recentChats}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {conversations.length} conversations saved
          </p>
        </div>
        <button
          onClick={onNew}
          className="min-h-[44px] px-5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          {t.newChat}
        </button>
      </div>

      <div className="relative">
        <Search className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.searchChats}
          className="w-full min-h-[46px] pl-10 pr-4 rounded-xl nura-surface text-sm bg-transparent focus:outline-none focus:border-[#2563EB]"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl nura-surface p-10 text-center">
          <MessageSquare className="h-8 w-8 mx-auto text-slate-400 mb-3" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {search ? 'No matching conversations found.' : t.noChats}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800/80 nura-surface rounded-2xl overflow-hidden">
          {filtered.map((c) => (
            <div key={c.id} className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
              {editingId === c.id ? (
                <div className="flex-1 flex items-center gap-2">
                  <input
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && draftTitle.trim()) {
                        onRename(c.id, draftTitle.trim());
                        setEditingId(null);
                      }
                    }}
                    className="flex-1 min-h-[40px] px-3 rounded-lg bg-slate-100 dark:bg-[#060D1F] text-sm focus:outline-none"
                    autoFocus
                  />
                  <button
                    onClick={() => {
                      if (draftTitle.trim()) onRename(c.id, draftTitle.trim());
                      setEditingId(null);
                    }}
                    className="min-h-[40px] px-3 rounded-lg bg-[#2563EB] text-white text-xs font-semibold"
                  >
                    {t.save}
                  </button>
                </div>
              ) : (
                <button onClick={() => onOpen(c)} className="flex-1 min-w-0 text-left">
                  <p className="font-semibold text-sm truncate">
                    {c.pinned ? '★ ' : ''}
                    {c.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {c.model} · {c.messageCount} msgs · {new Date(c.updatedAt).toLocaleDateString()}
                  </p>
                </button>
              )}

              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => onTogglePin(c.id)}
                  className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-700/60 transition-colors ${c.pinned ? 'text-[#2563EB] dark:text-[#06B6D4]' : 'text-slate-400'}`}
                  title="Pin conversation"
                >
                  <Pin className="h-4 w-4" />
                </button>
                <button
                  onClick={() => {
                    setEditingId(c.id);
                    setDraftTitle(c.title);
                  }}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 transition-colors"
                  title="Rename"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  onClick={() => onDelete(c)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                  title="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
