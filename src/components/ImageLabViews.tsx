import {useRef, useState} from 'react';
import {Camera, Download, ImagePlus, Share2, Sparkles, Upload, X} from 'lucide-react';
import {loadGeneratedImagesLocal, saveGeneratedImageLocal, makeId} from '../lib/store';
import type {AppLanguage, GeneratedImageItem} from '../lib/types';
import {getTranslations} from '../lib/i18n';

export function ImageUnderstandingView({language}: {language: AppLanguage}) {
  const t = getTranslations(language);
  const [imageData, setImageData] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [mode, setMode] = useState<'describe' | 'ocr' | 'objects' | 'analyze'>('describe');
  const [prompt, setPrompt] = useState('');
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const handleFile = (file?: File | null) => {
    if (!file) return;
    setMimeType(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => {
      setImageData(String(reader.result));
      setResult('');
      setError(null);
    };
    reader.readAsDataURL(file);
  };

  const openCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}});
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 50);
    } catch {
      setError('Camera permission denied or unavailable on this device.');
    }
  };

  const closeCamera = () => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    setCameraOpen(false);
  };

  const capturePhoto = () => {
    const v = videoRef.current;
    if (!v) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth || 640;
    canvas.height = v.videoHeight || 480;
    canvas.getContext('2d')?.drawImage(v, 0, 0, canvas.width, canvas.height);
    setImageData(canvas.toDataURL('image/jpeg', 0.88));
    setMimeType('image/jpeg');
    closeCamera();
  };

  const analyze = async () => {
    if (!imageData) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/ai/vision', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          imageBase64: imageData,
          mimeType,
          mode,
          prompt: prompt.trim() || 'Analyze this image clearly.',
        }),
      });
      const json = (await resp.json()) as {text?: string; error?: string};
      if (!resp.ok) throw new Error(json.error || 'Vision request failed');
      setResult(json.text || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze image.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto w-full space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">{t.imageUnderstand}</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Upload or capture photos for OCR text extraction, object recognition, and visual Q&A.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl nura-surface p-5 space-y-4">
          {cameraOpen ? (
            <div className="space-y-3">
              <video ref={videoRef} autoPlay playsInline className="w-full rounded-xl bg-black aspect-[4/3] object-cover" />
              <div className="flex gap-2">
                <button onClick={capturePhoto} className="flex-1 min-h-[44px] rounded-xl bg-[#2563EB] text-white text-sm font-semibold">
                  Capture Photo
                </button>
                <button onClick={closeCamera} className="min-h-[44px] px-4 rounded-xl nura-elevated text-sm font-medium">
                  Cancel
                </button>
              </div>
            </div>
          ) : imageData ? (
            <div className="relative">
              <img src={imageData} alt="Selected for analysis" className="w-full rounded-xl object-contain max-h-80 bg-black/5 dark:bg-black/30" />
              <button
                onClick={() => setImageData(null)}
                className="absolute top-2 right-2 h-9 w-9 rounded-full bg-black/60 text-white flex items-center justify-center"
                aria-label="Remove image"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center">
              <ImagePlus className="h-8 w-8 mx-auto text-slate-400 mb-3" />
              <p className="text-sm font-medium">Choose an image or take a photo</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Supports PNG, JPEG, and WebP</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <label className="min-h-[44px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-blue-700">
                  <Upload className="h-4 w-4" />
                  Upload Image
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
                </label>
                <button
                  onClick={openCamera}
                  className="min-h-[44px] px-4 rounded-xl nura-elevated text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-80"
                >
                  <Camera className="h-4 w-4" />
                  Use Camera
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl nura-elevated">
            {([
              {id: 'describe', label: 'Describe'},
              {id: 'ocr', label: 'OCR Text'},
              {id: 'objects', label: 'Objects'},
              {id: 'analyze', label: 'Analyze'},
            ] as const).map((m) => (
              <button
                key={m.id}
                onClick={() => setMode(m.id)}
                className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${mode === m.id ? 'bg-[#2563EB] text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Optional question about the image…"
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm focus:outline-none"
          />

          <button
            onClick={analyze}
            disabled={!imageData || loading}
            className="w-full min-h-[46px] rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-40 text-white text-sm font-semibold transition-colors"
          >
            {loading ? 'Analyzing…' : 'Analyze Image'}
          </button>
        </div>

        <div className="rounded-2xl nura-surface p-5 flex flex-col">
          <h3 className="font-display font-semibold text-sm mb-3">Analysis Output</h3>
          {error && (
            <div className="rounded-xl border border-red-400/40 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300 mb-3">
              {error}
            </div>
          )}
          {result ? (
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-[#0B1220] dark:text-[#EEF2FF] flex-1">
              {result}
            </p>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400 flex-1">
              {loading ? 'Reading visual details and text…' : 'Upload or capture an image and choose an analysis mode to inspect results.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function ImageGenerationView({language}: {language: AppLanguage}) {
  const t = getTranslations(language);
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<GeneratedImageItem | null>(null);
  const [history, setHistory] = useState<GeneratedImageItem[]>(() => loadGeneratedImagesLocal());

  const generate = async () => {
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/ai/image', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({prompt: prompt.trim(), aspectRatio}),
      });
      const json = (await resp.json()) as {imageUrl?: string; model?: string; error?: string};
      if (!resp.ok || !json.imageUrl) {
        throw new Error(json.error || 'Image generation failed');
      }
      const item: GeneratedImageItem = {
        id: makeId('img'),
        prompt: prompt.trim(),
        aspectRatio,
        imageUrl: json.imageUrl,
        model: json.model || 'gemini-3.1-flash-lite-image',
        createdAt: new Date().toISOString(),
      };
      setCurrent(item);
      saveGeneratedImageLocal(item);
      setHistory(loadGeneratedImagesLocal());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate image.');
    } finally {
      setLoading(false);
    }
  };

  const downloadImg = (item: GeneratedImageItem) => {
    const a = document.createElement('a');
    a.href = item.imageUrl;
    a.download = `nura-${item.id}.png`;
    a.click();
  };

  const shareImg = async (item: GeneratedImageItem) => {
    if (navigator.share) {
      try {
        await navigator.share({title: 'Nura AI Image', text: item.prompt});
      } catch {
        // Ignored
      }
    } else {
      await navigator.clipboard?.writeText(item.prompt);
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">{t.imageGenerate}</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Text-to-image studio · gemini-3.1-flash-lite-image (requires billing-enabled API key).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl nura-surface p-5 space-y-4">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={4}
            placeholder="Describe the image you want to create (subject, lighting, style, mood)…"
            className="w-full p-3.5 rounded-xl bg-slate-100 dark:bg-[#060D1F] text-sm resize-none focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-2">
            {['1:1', '4:3', '16:9', '9:16'].map((ar) => (
              <button
                key={ar}
                onClick={() => setAspectRatio(ar)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold font-mono transition-colors ${aspectRatio === ar ? 'bg-[#2563EB] text-white' : 'nura-elevated'}`}
              >
                {ar}
              </button>
            ))}
          </div>

          {error && (
            <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 text-xs text-amber-700 dark:text-amber-300">
              {error}
            </div>
          )}

          <button
            onClick={generate}
            disabled={!prompt.trim() || loading}
            className="w-full min-h-[48px] rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Generating…' : 'Generate Image'}
          </button>
        </div>

        <div className="rounded-2xl nura-surface p-5 flex flex-col items-center justify-center min-h-[300px]">
          {current ? (
            <div className="w-full space-y-3">
              <img src={current.imageUrl} alt={current.prompt} className="w-full rounded-xl object-contain max-h-96" />
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{current.prompt}</p>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => downloadImg(current)} className="min-h-[38px] px-3 rounded-xl nura-elevated text-xs font-semibold inline-flex items-center gap-1">
                    <Download className="h-3.5 w-3.5" /> Save
                  </button>
                  <button onClick={() => shareImg(current)} className="min-h-[38px] px-3 rounded-xl nura-elevated text-xs font-semibold inline-flex items-center gap-1">
                    <Share2 className="h-3.5 w-3.5" /> Share
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400 text-center">
              {loading ? 'Creating image…' : 'Your generated artwork will appear here.'}
            </p>
          )}
        </div>
      </div>

      {history.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-display font-semibold text-sm">Generation History</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {history.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setCurrent(item);
                  setPrompt(item.prompt);
                  setAspectRatio(item.aspectRatio);
                }}
                className="rounded-2xl overflow-hidden nura-surface text-left hover:border-[#2563EB]/60 transition-colors"
              >
                <img src={item.imageUrl} alt={item.prompt} className="w-full aspect-square object-cover" />
                <p className="p-2.5 text-xs truncate">{item.prompt}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
