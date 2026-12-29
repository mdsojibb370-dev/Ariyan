import {useState} from 'react';
import JSZip from 'jszip';
import {
  Bug,
  Code2,
  Download,
  FileCode2,
  HelpCircle,
  Package,
  Play,
  Plus,
  Square,
  Terminal,
  Trash2,
} from 'lucide-react';
import {makeId} from '../lib/store';
import type {
  AndroidProjectFile,
  AndroidProjectItem,
  AppLanguage,
  BuildLogEntry,
} from '../lib/types';

export function AppBuilderDashboardView({
  projects,
  onCreateProject,
  onOpenProject,
  onDeleteProject,
  onOpenConsole,
  onOpenApk,
}: {
  language: AppLanguage;
  projects: AndroidProjectItem[];
  onCreateProject: (p: AndroidProjectItem) => void;
  onOpenProject: (p: AndroidProjectItem) => void;
  onDeleteProject: (id: string) => void;
  onOpenConsole: () => void;
  onOpenApk: () => void;
}) {
  const [appName, setAppName] = useState('');
  const [packageName, setPackageName] = useState('');
  const [prompt, setPrompt] = useState('');
  const [minSdk, setMinSdk] = useState(26);
  const [targetSdk, setTargetSdk] = useState(35);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    if (!appName.trim() || !prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/builder/generate', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          appName: appName.trim(),
          packageName: packageName.trim() || undefined,
          prompt: prompt.trim(),
          minSdk,
          targetSdk,
        }),
      });
      const json = (await resp.json()) as {
        packageName?: string;
        summary?: string;
        files?: Array<{path: string; language: AndroidProjectFile['language']; content: string}>;
        error?: string;
      };
      if (!resp.ok) throw new Error(json.error || 'Project generation failed');

      const now = new Date().toISOString();
      const files: AndroidProjectFile[] = (json.files || []).map((f) => ({
        id: makeId('file'),
        path: f.path,
        language: f.language,
        content: f.content,
        updatedAt: now,
      }));
      const project: AndroidProjectItem = {
        id: makeId('proj'),
        name: appName.trim(),
        packageName: json.packageName || 'com.nura.generated.app',
        prompt: prompt.trim(),
        summary: json.summary || '',
        minSdk,
        targetSdk,
        fileCount: files.length,
        buildStatus: 'ready',
        files,
        createdAt: now,
        updatedAt: now,
      };
      onCreateProject(project);
      onOpenProject(project);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate Android project.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">AI Android App Builder</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Generate Kotlin, Jetpack Compose, Material 3 & Gradle projects and export as Android Studio ZIP.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onOpenConsole} className="min-h-[40px] px-3.5 rounded-xl nura-surface text-xs font-semibold inline-flex items-center gap-1.5">
            <Terminal className="h-3.5 w-3.5" /> Build Console
          </button>
          <button onClick={onOpenApk} className="min-h-[40px] px-3.5 rounded-xl nura-surface text-xs font-semibold inline-flex items-center gap-1.5">
            <Package className="h-3.5 w-3.5" /> APK Guide
          </button>
        </div>
      </div>

      <div className="rounded-2xl nura-surface p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input value={appName} onChange={(e) => setAppName(e.target.value)} placeholder="App Name (e.g., Daily Habits)" className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm" />
          <input value={packageName} onChange={(e) => setPackageName(e.target.value)} placeholder="Package (e.g., com.example.habits)" className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm font-mono" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-slate-500 dark:text-slate-400">
            Min SDK
            <input type="number" min={21} max={35} value={minSdk} onChange={(e) => setMinSdk(Number(e.target.value))} className="mt-1 w-full min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm font-mono" />
          </label>
          <label className="text-xs text-slate-500 dark:text-slate-400">
            Target SDK
            <input type="number" min={28} max={36} value={targetSdk} onChange={(e) => setTargetSdk(Number(e.target.value))} className="mt-1 w-full min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm font-mono" />
          </label>
        </div>
        <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} placeholder="Describe features, screens, Material 3 UI, and offline Room/StateFlow behavior…" className="w-full p-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm resize-none" />

        {error && <p className="text-xs text-red-500">{error}</p>}

        <button onClick={generate} disabled={!appName.trim() || !prompt.trim() || loading} className="min-h-[48px] px-6 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2">
          <Plus className="h-4 w-4" />
          {loading ? 'Generating Kotlin & Gradle project…' : 'Generate Android Project'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {projects.map((p) => (
          <div key={p.id} className="rounded-2xl nura-surface p-5 flex flex-col justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-base truncate">{p.name}</h3>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">{p.packageName}</p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 line-clamp-2">{p.summary || p.prompt}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
                {p.fileCount} files · SDK {p.minSdk}–{p.targetSdk}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => onOpenProject(p)} className="flex-1 min-h-[40px] rounded-xl bg-[#2563EB] text-white text-xs font-semibold">
                Open Editor
              </button>
              <button onClick={() => onDeleteProject(p.id)} className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl nura-elevated text-slate-400 hover:text-red-500">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
        {projects.length === 0 && (
          <div className="sm:col-span-2 lg:col-span-3 rounded-2xl nura-surface p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No generated projects yet. Describe an Android app above to create Kotlin + Jetpack Compose source files.
          </div>
        )}
      </div>
    </div>
  );
}

export function ProjectEditorView({
  project,
  onSaveProject,
  onOpenConsole,
}: {
  project: AndroidProjectItem | null;
  onSaveProject: (p: AndroidProjectItem) => void;
  onOpenConsole: () => void;
}) {
  const files = project?.files || [];
  const [selectedId, setSelectedId] = useState<string>(files[0]?.id || '');
  const [aiNote, setAiNote] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  if (!project) {
    return (
      <div className="max-w-3xl mx-auto nura-surface rounded-2xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
        Select or generate an Android project first from the App Builder dashboard.
      </div>
    );
  }

  const activeFile = files.find((f) => f.id === selectedId) || files[0];

  const updateContent = (content: string) => {
    if (!activeFile) return;
    const nextFiles = files.map((f) => (f.id === activeFile.id ? {...f, content, updatedAt: new Date().toISOString()} : f));
    onSaveProject({...project, files: nextFiles, updatedAt: new Date().toISOString()});
  };

  const downloadZip = async () => {
    const zip = new JSZip();
    for (const f of files) {
      zip.file(f.path, f.content);
    }
    zip.file(
      '.github/workflows/build-apk.yml',
      `name: Build Android APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v5
        with:
          distribution: temurin
          java-version: '17'
      - name: Accept Android SDK licenses and install SDK 35
        shell: bash
        run: |
          SDK_BIN="\${ANDROID_HOME:-/usr/local/lib/android/sdk}/cmdline-tools/latest/bin/sdkmanager"
          if [ ! -x "\$SDK_BIN" ]; then
            SDK_BIN="\$(command -v sdkmanager)"
          fi
          yes | "\$SDK_BIN" --licenses > /dev/null || true
          "\$SDK_BIN" "platforms;android-35" "build-tools;35.0.0"
      - uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.9'
      - name: Build Debug APK
        run: |
          if [ -f "./gradlew" ]; then
            chmod +x ./gradlew
            ./gradlew assembleDebug --stacktrace
          else
            gradle assembleDebug --stacktrace
          fi
      - name: Upload Debug APK
        uses: actions/upload-artifact@v4
        with:
          name: app-debug-apk
          path: app/build/outputs/apk/debug/*.apk
`,
    );
    const blob = await zip.generateAsync({type: 'blob'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-android.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const assist = async (mode: 'explain' | 'debug') => {
    if (!activeFile) return;
    setAiLoading(true);
    setAiNote('');
    try {
      const resp = await fetch('/api/builder/assist', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({mode, filePath: activeFile.path, content: activeFile.content}),
      });
      const json = (await resp.json()) as {text?: string; error?: string};
      setAiNote(json.text || json.error || 'No feedback returned.');
    } catch {
      setAiNote('Unable to reach AI code assistant.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">{project.name}</h2>
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400">{project.packageName} · {files.length} files</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => void assist('explain')} disabled={aiLoading} className="min-h-[38px] px-3 rounded-xl nura-surface text-xs font-semibold inline-flex items-center gap-1.5">
            <HelpCircle className="h-3.5 w-3.5" /> Explain
          </button>
          <button onClick={() => void assist('debug')} disabled={aiLoading} className="min-h-[38px] px-3 rounded-xl nura-surface text-xs font-semibold inline-flex items-center gap-1.5">
            <Bug className="h-3.5 w-3.5" /> Debug
          </button>
          <button onClick={onOpenConsole} className="min-h-[38px] px-3 rounded-xl nura-surface text-xs font-semibold inline-flex items-center gap-1.5">
            <Terminal className="h-3.5 w-3.5" /> Console
          </button>
          <button onClick={downloadZip} className="min-h-[38px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold inline-flex items-center gap-1.5">
            <Download className="h-3.5 w-3.5" /> Export ZIP
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl nura-surface p-3 space-y-1 max-h-[520px] overflow-y-auto">
          {files.map((f) => (
            <button
              key={f.id}
              onClick={() => setSelectedId(f.id)}
              className={`w-full px-3 py-2 rounded-xl text-left text-xs font-mono flex items-center gap-2 truncate transition-colors ${
                activeFile?.id === f.id ? 'bg-[#2563EB] text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{f.path}</span>
            </button>
          ))}
        </div>

        <div className="lg:col-span-3 space-y-3">
          {activeFile && (
            <textarea
              value={activeFile.content}
              onChange={(e) => updateContent(e.target.value)}
              rows={20}
              spellCheck={false}
              className="w-full p-4 rounded-2xl bg-[#060D1F] text-slate-100 border border-slate-700/60 font-mono text-xs leading-relaxed focus:outline-none focus:border-[#06B6D4]"
            />
          )}
          {(aiLoading || aiNote) && (
            <div className="rounded-2xl nura-surface p-4 text-xs leading-relaxed whitespace-pre-wrap">
              <p className="font-semibold mb-1.5 flex items-center gap-1.5">
                <Code2 className="h-3.5 w-3.5 text-[#06B6D4]" /> AI Code Feedback
              </p>
              {aiLoading ? 'Inspecting file…' : aiNote}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function BuildConsoleView({project}: {project: AndroidProjectItem | null}) {
  const [logs, setLogs] = useState<BuildLogEntry[]>([]);
  const [running, setRunning] = useState(false);

  const runCheck = () => {
    setRunning(true);
    setLogs([]);
    const sequence: BuildLogEntry[] = [
      {time: new Date().toLocaleTimeString(), level: 'info', message: `Validating project structure for ${project?.name || 'Android Starter'}…`},
      {time: new Date().toLocaleTimeString(), level: 'info', message: `Found ${project?.files?.length || 0} Kotlin/Gradle/Manifest files.`},
      {time: new Date().toLocaleTimeString(), level: 'warn', message: 'Native Gradle APK compilation runs inside an isolated Android SDK worker or Android Studio — browser sandbox does not execute arbitrary generated bytecode.'},
      {time: new Date().toLocaleTimeString(), level: 'success', message: 'Export your project ZIP from the Editor and open it in Android Studio (or connect a remote Gradle build runner) to compile signed APKs.'},
    ];
    sequence.forEach((entry, idx) => {
      setTimeout(() => {
        setLogs((prev) => [...prev, entry]);
        if (idx === sequence.length - 1) setRunning(false);
      }, idx * 450);
    });
  };

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">Build Console</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Isolated build-worker validation & log viewer.
          </p>
        </div>
        <button
          onClick={running ? () => setRunning(false) : runCheck}
          className={`min-h-[42px] px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 ${running ? 'bg-red-600' : 'bg-[#2563EB]'}`}
        >
          {running ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {running ? 'Stop' : 'Run Preflight Check'}
        </button>
      </div>

      <div className="rounded-2xl bg-[#060D1F] border border-slate-700/60 p-5 min-h-[280px] font-mono text-xs space-y-2 text-slate-200">
        {logs.length === 0 ? (
          <p className="text-slate-500">Tap “Run Preflight Check” to inspect project structure and build pipeline readiness.</p>
        ) : (
          logs.map((l, i) => (
            <div key={i} className="flex gap-3">
              <span className="text-slate-500 shrink-0">{l.time}</span>
              <span className={l.level === 'success' ? 'text-emerald-400' : l.level === 'warn' ? 'text-amber-300' : l.level === 'error' ? 'text-red-400' : 'text-sky-300'}>
                [{l.level.toUpperCase()}]
              </span>
              <span className="break-words">{l.message}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function ApkManagerView({project}: {project: AndroidProjectItem | null}) {
  return (
    <div className="max-w-4xl mx-auto w-full space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">APK Management & Signing Guide</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Instructions to compile signed Debug and Release APKs safely from your exported ZIP.
        </p>
      </div>
      <div className="rounded-2xl nura-surface p-6 space-y-4 text-sm leading-relaxed">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-slate-200 dark:border-slate-800/80 text-xs">
          <div>
            <p className="text-slate-500 dark:text-slate-400">Project</p>
            <p className="font-semibold mt-0.5">{project?.name || '—'}</p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Min / Target SDK</p>
            <p className="font-mono font-semibold mt-0.5">{project ? `${project.minSdk} / ${project.targetSdk}` : '26 / 35'}</p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Files</p>
            <p className="font-mono font-semibold mt-0.5">{project?.fileCount ?? 0}</p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Output Format</p>
            <p className="font-semibold mt-0.5">Android Studio ZIP</p>
          </div>
        </div>
        <ol className="list-decimal pl-5 space-y-2 text-slate-600 dark:text-slate-300">
          <li>Open your project in the Editor and click <strong>Export ZIP</strong>.</li>
          <li>Unzip locally and open the folder in <strong>Android Studio Ladybug+</strong>.</li>
          <li>Sync Gradle dependencies, then run <strong>Build → Build Bundle(s) / APK(s) → Build APK(s)</strong> for a Debug APK.</li>
          <li>For a signed Release APK, generate a keystore via <strong>Build → Generate Signed App Bundle / APK</strong> (never commit keystore passwords or secrets).</li>
          <li>Install on your Android device via <code className="font-mono text-xs">adb install app-debug.apk</code>.</li>
        </ol>
      </div>
    </div>
  );
}
