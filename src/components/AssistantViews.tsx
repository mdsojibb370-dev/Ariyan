import {useEffect, useRef, useState} from 'react';
import {Mic, MicOff, Volume2, VolumeX, PhoneOff, Sparkles} from 'lucide-react';
import {NuraAvatar} from './NuraAvatar';
import {
  BRAND_IMAGES,
  type AppLanguage,
  type AvatarExpression,
  type AvatarState,
  type AvatarStyle,
  type UserPreferences,
} from '../lib/types';
import {getTranslations} from '../lib/i18n';

interface VoiceAssistantProps {
  language: AppLanguage;
  prefs: UserPreferences;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onOpenLive: () => void;
  onOpenAvatarStudio: () => void;
}

export function VoiceAssistantView({
  language,
  prefs,
  onUpdatePrefs,
  onOpenLive,
  onOpenAvatarStudio,
}: VoiceAssistantProps) {
  const t = getTranslations(language);
  const [avatarState, setAvatarState] = useState<AvatarState>('idle');
  const [transcript, setTranscript] = useState('');
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const recognitionRef = useRef<{stop: () => void} | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      audioRef.current?.pause();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const speakResponse = async (text: string) => {
    if (muted || !text.trim()) {
      setAvatarState('idle');
      return;
    }
    setAvatarState('speaking');
    try {
      const resp = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          text: text.slice(0, 600),
          voice: prefs.voiceName,
          language: prefs.voiceLang,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as {audioUrl?: string};
        if (data.audioUrl) {
          const audio = new Audio(data.audioUrl);
          audio.playbackRate = prefs.voiceSpeed;
          audioRef.current = audio;
          audio.onended = () => setAvatarState('idle');
          audio.onerror = () => setAvatarState('idle');
          await audio.play();
          return;
        }
      }
    } catch {
      // Fallback to browser Web Speech API
    }

    if ('speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(text.slice(0, 500));
      utter.lang = prefs.voiceLang;
      utter.rate = prefs.voiceSpeed;
      utter.pitch = prefs.voicePitch;
      utter.onend = () => setAvatarState('idle');
      window.speechSynthesis.speak(utter);
    } else {
      setAvatarState('idle');
    }
  };

  const askVoicePrompt = async (spokenText: string) => {
    setAvatarState('thinking');
    setError(null);
    try {
      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          messages: [{role: 'user', content: spokenText}],
          provider: prefs.activeProvider,
          model: prefs.activeModel,
          language: prefs.voiceLang.startsWith('bn') ? 'bn' : prefs.voiceLang.startsWith('hi') ? 'hi' : 'en',
        }),
      });
      const reader = resp.body?.getReader();
      if (!reader) throw new Error('Streaming unavailable');
      const decoder = new TextDecoder();
      let full = '';
      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        const lines = decoder.decode(value).split('\n');
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const ev = JSON.parse(line.slice(6)) as {type: string; text?: string; message?: string};
          if (ev.type === 'delta' && ev.text) {
            full += ev.text;
            setReply(full);
          } else if (ev.type === 'error') {
            throw new Error(ev.message || 'Voice request failed');
          }
        }
      }
      await speakResponse(full);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process voice request.');
      setAvatarState('idle');
    }
  };

  const startListening = () => {
    setError(null);
    const SpeechRec =
      (window as unknown as {SpeechRecognition?: new () => {lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: {results: ArrayLike<{0: {transcript: string}}>}) => void; onerror: (e: {error: string}) => void; onend: () => void}}).SpeechRecognition ||
      (window as unknown as {webkitSpeechRecognition?: new () => {lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: {results: ArrayLike<{0: {transcript: string}}>}) => void; onerror: (e: {error: string}) => void; onend: () => void}}).webkitSpeechRecognition;

    if (!SpeechRec) {
      setError('Speech recognition is not supported in this browser. Type your message below to test TTS playback.');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = prefs.voiceLang;
    rec.interimResults = false;
    rec.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript || '';
      setTranscript(text);
      if (text.trim()) void askVoicePrompt(text);
    };
    rec.onerror = (e) => {
      setError(`Microphone or recognition error: ${e.error}`);
      setAvatarState('idle');
    };
    rec.onend = () => {
      setAudioLevel(0);
    };
    recognitionRef.current = rec;
    setAvatarState('listening');
    setAudioLevel(0.5);
    rec.start();
  };

  const stopAll = () => {
    recognitionRef.current?.stop();
    audioRef.current?.pause();
    window.speechSynthesis?.cancel();
    setAvatarState('idle');
    setAudioLevel(0);
  };

  return (
    <div className="max-w-4xl mx-auto w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">{t.voiceAssistant}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Speech-to-text · Gemini TTS ({prefs.voiceName}) · {prefs.voiceLang}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onOpenAvatarStudio} className="min-h-[40px] px-4 rounded-xl nura-surface text-xs font-semibold hover:opacity-80">
            {t.avatarStudio}
          </button>
          <button onClick={onOpenLive} className="min-h-[40px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-blue-700">
            {t.liveVoice}
          </button>
        </div>
      </div>

      {/* Main Avatar Stage */}
      <div className="rounded-3xl nura-surface p-8 flex flex-col items-center text-center">
        <NuraAvatar
          style={prefs.avatarStyle}
          state={avatarState}
          expression={prefs.avatarExpression}
          size={156}
          audioLevel={audioLevel}
        />
        <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#06B6D4]">
          {avatarState}
        </p>

        {transcript && (
          <p className="mt-4 max-w-lg text-sm font-medium text-[#0B1220] dark:text-[#EEF2FF]">
            “{transcript}”
          </p>
        )}
        {reply && (
          <p className="mt-2 max-w-xl text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
            {reply}
          </p>
        )}
        {error && (
          <div className="mt-4 max-w-md rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="mt-7 flex items-center gap-3">
          <button
            onClick={() => setMuted((m) => !m)}
            className="min-h-[48px] min-w-[48px] rounded-2xl nura-elevated flex items-center justify-center hover:opacity-80"
            aria-label={muted ? 'Unmute' : 'Mute'}
          >
            {muted ? <VolumeX className="h-5 w-5 text-red-500" /> : <Volume2 className="h-5 w-5" />}
          </button>
          <button
            onClick={avatarState === 'idle' ? startListening : stopAll}
            className={`min-h-[56px] px-8 rounded-2xl text-white font-semibold text-sm inline-flex items-center gap-2 transition-colors ${
              avatarState === 'idle' ? 'bg-[#2563EB] hover:bg-blue-700' : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            {avatarState === 'idle' ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
            {avatarState === 'idle' ? (language === 'bn' ? 'কথা বলুন' : 'Start speaking') : (language === 'bn' ? 'থামুন' : 'Stop session')}
          </button>
        </div>

        {/* Fallback text-to-voice test */}
        <div className="mt-6 w-full max-w-md flex gap-2">
          <input
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={language === 'bn' ? 'অথবা লিখে ভয়েস টেস্ট করুন…' : 'Or type to test voice reply…'}
            className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm focus:outline-none"
          />
          <button
            onClick={() => transcript.trim() && void askVoicePrompt(transcript)}
            disabled={!transcript.trim() || avatarState === 'thinking'}
            className="min-h-[42px] px-4 rounded-xl nura-elevated text-xs font-semibold disabled:opacity-40"
          >
            Ask
          </button>
        </div>
      </div>

      {/* Voice Settings */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl nura-surface p-5 space-y-4">
          <h3 className="font-display font-semibold text-sm">Language & Voice</h3>
          <div className="space-y-3 text-sm">
            <label className="block">
              <span className="text-xs text-slate-500 dark:text-slate-400">Language</span>
              <select
                value={prefs.voiceLang}
                onChange={(e) => onUpdatePrefs({voiceLang: e.target.value as UserPreferences['voiceLang']})}
                className="mt-1 w-full min-h-[42px] px-3 rounded-xl nura-elevated bg-transparent text-sm"
              >
                <option value="en-US" className="dark:bg-[#0D1730]">English (en-US)</option>
                <option value="bn-BD" className="dark:bg-[#0D1730]">Bengali (bn-BD)</option>
                <option value="hi-IN" className="dark:bg-[#0D1730]">Hindi (hi-IN)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-slate-500 dark:text-slate-400">Voice Character</span>
              <select
                value={prefs.voiceName}
                onChange={(e) => onUpdatePrefs({voiceName: e.target.value})}
                className="mt-1 w-full min-h-[42px] px-3 rounded-xl nura-elevated bg-transparent text-sm"
              >
                {['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'].map((v) => (
                  <option key={v} value={v} className="dark:bg-[#0D1730]">{v}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="rounded-2xl nura-surface p-5 space-y-4">
          <h3 className="font-display font-semibold text-sm">Playback Controls</h3>
          <label className="block">
            <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
              <span>Speaking Speed</span>
              <span className="font-mono tabular-nums">{prefs.voiceSpeed.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              min="0.6"
              max="1.8"
              step="0.1"
              value={prefs.voiceSpeed}
              onChange={(e) => onUpdatePrefs({voiceSpeed: Number(e.target.value)})}
              className="w-full accent-[#2563EB]"
            />
          </label>
          <label className="block">
            <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
              <span>Voice Pitch</span>
              <span className="font-mono tabular-nums">{prefs.voicePitch.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min="0.6"
              max="1.6"
              step="0.1"
              value={prefs.voicePitch}
              onChange={(e) => onUpdatePrefs({voicePitch: Number(e.target.value)})}
              className="w-full accent-[#06B6D4]"
            />
          </label>
        </div>
      </div>
    </div>
  );
}

export function LiveVoiceView({
  prefs,
  onExit,
}: {
  prefs: UserPreferences;
  onExit: () => void;
}) {
  const [active, setActive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [level, setLevel] = useState(0);
  const [statusText, setStatusText] = useState('Tap microphone to start live audio monitoring');
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopSession = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    setActive(false);
    setLevel(0);
    setStatusText('Session ended');
  };

  useEffect(() => stopSession, []);

  const startSession = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      streamRef.current = stream;
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      setActive(true);
      setStatusText('Listening live — voice energy drives avatar reactivity');
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length / 180;
        setLevel(muted ? 0 : Math.min(1, avg));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      setStatusText('Microphone permission denied or unavailable.');
    }
  };

  return (
    <div className="min-h-[75vh] rounded-3xl bg-[#060D1F] text-[#EEF2FF] p-8 flex flex-col items-center justify-between text-center border border-slate-800">
      <div className="text-xs text-slate-400">
        Live Voice · {prefs.voiceLang} · {prefs.avatarStyle}
      </div>
      <div className="flex flex-col items-center">
        <NuraAvatar
          style={prefs.avatarStyle}
          state={active && !muted ? 'listening' : 'idle'}
          expression={active ? 'curious' : prefs.avatarExpression}
          size={210}
          audioLevel={level}
        />
        <p className="mt-6 text-sm text-slate-300 max-w-sm">{statusText}</p>
      </div>
      <div className="flex items-center gap-4">
        <button
          onClick={() => setMuted((m) => !m)}
          className="h-14 w-14 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center transition-colors"
          aria-label="Toggle mute"
        >
          {muted ? <MicOff className="h-5 w-5 text-red-400" /> : <Mic className="h-5 w-5" />}
        </button>
        <button
          onClick={active ? stopSession : startSession}
          className={`h-14 px-7 rounded-full font-semibold text-sm transition-colors ${active ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#2563EB] hover:bg-blue-700'}`}
        >
          {active ? 'Pause Live Mic' : 'Start Live Session'}
        </button>
        <button
          onClick={() => {
            stopSession();
            onExit();
          }}
          className="h-14 w-14 rounded-full bg-red-600 hover:bg-red-700 flex items-center justify-center transition-colors"
          aria-label="End live voice"
        >
          <PhoneOff className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

export function AvatarStudioView({
  language,
  prefs,
  onUpdatePrefs,
}: {
  language: AppLanguage;
  prefs: UserPreferences;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
}) {
  const [previewState, setPreviewState] = useState<AvatarState>('idle');

  const styles: Array<{id: AvatarStyle; label: string; desc: string}> = [
    {id: 'orbital', label: 'Orbital', desc: 'Dual sapphire & cyan precision rings'},
    {id: 'aurora', label: 'Aurora', desc: 'Tilted luminous horizon arcs'},
    {id: 'prism', label: 'Prism', desc: 'Geometric hexagonal crystal frame'},
    {id: 'minimal', label: 'Minimal', desc: 'Calm dashed halo core'},
  ];

  const expressions: Array<{id: AvatarExpression; label: string}> = [
    {id: 'neutral', label: 'Neutral'},
    {id: 'happy', label: 'Happy'},
    {id: 'focused', label: 'Focused'},
    {id: 'curious', label: 'Curious'},
  ];

  const states: AvatarState[] = ['idle', 'listening', 'thinking', 'speaking'];

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">
          {language === 'bn' ? 'অ্যাভাটার ও ক্যারেক্টার স্টুডিও' : 'Avatar & Character Studio'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Customize Nura AI&apos;s animated identity, expressions, and voice-reactive state.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-3xl nura-surface p-8 flex flex-col items-center justify-center min-h-[340px]">
          <NuraAvatar
            style={prefs.avatarStyle}
            state={previewState}
            expression={prefs.avatarExpression}
            size={188}
            audioLevel={previewState === 'speaking' ? 0.65 : previewState === 'listening' ? 0.45 : 0}
          />
          <p className="mt-5 text-xs font-medium text-slate-500 dark:text-slate-400">
            Style: {prefs.avatarStyle} · Expression: {prefs.avatarExpression} · State: {previewState}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {states.map((st) => (
              <button
                key={st}
                onClick={() => setPreviewState(st)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold capitalize transition-colors ${
                  previewState === st ? 'bg-[#2563EB] text-white' : 'nura-elevated hover:opacity-80'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-5">
          <div className="rounded-2xl nura-surface p-5">
            <h3 className="font-display font-semibold text-sm mb-3">Avatar Style</h3>
            <div className="grid grid-cols-2 gap-2.5">
              {styles.map((s) => (
                <button
                  key={s.id}
                  onClick={() => onUpdatePrefs({avatarStyle: s.id})}
                  className={`p-3.5 rounded-2xl text-left border transition-colors ${
                    prefs.avatarStyle === s.id
                      ? 'border-[#2563EB] bg-[#2563EB]/10'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <p className="font-semibold text-sm">{s.label}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{s.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl nura-surface p-5">
            <h3 className="font-display font-semibold text-sm mb-3">Default Expression</h3>
            <div className="grid grid-cols-4 gap-2">
              {expressions.map((ex) => (
                <button
                  key={ex.id}
                  onClick={() => onUpdatePrefs({avatarExpression: ex.id})}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold transition-colors ${
                    prefs.avatarExpression === ex.id ? 'bg-[#2563EB] text-white' : 'nura-elevated hover:opacity-80'
                  }`}
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl nura-surface p-4 flex items-center gap-4">
            <img
              src={BRAND_IMAGES.avatarOrbital}
              alt="Orbital core reference artwork"
              className="h-16 w-16 rounded-2xl object-cover shrink-0 border border-slate-700/40"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#06B6D4]" />
                Synced with voice & chat
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Your selected character automatically updates across Home, Voice Assistant, and Live Voice Chat.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
