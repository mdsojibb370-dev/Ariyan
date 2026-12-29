import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import path from 'path';
import fs from 'fs';
import {fileURLToPath} from 'url';
import {GoogleGenAI} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({limit: '15mb'}));

// Shared server-side Gemini clients (v1 default & v1beta for audio/TTS)
const geminiApiKey = process.env.GEMINI_API_KEY || '';
const ai = new GoogleGenAI({
  apiKey: geminiApiKey,
  httpOptions: {
    headers: {'User-Agent': 'aistudio-build'},
  },
});

const audioAi = new GoogleGenAI({
  apiKey: geminiApiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {'User-Agent': 'aistudio-build'},
  },
});

const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-helium',
  'gemini-3.5-flash-lite',
  'gemini-4-neon',
  'gemini-4-hydrogen',
  'gemini-4-carbon',
]);

function resolveGeminiModel(requested?: string): string {
  if (requested && ALLOWED_GEMINI_MODELS.has(requested)) {
    return requested;
  }
  return 'gemini-helium';
}

function getProviderRegistry() {
  return [
    {
      id: 'gemini',
      name: 'Google Gemini',
      configured: Boolean(process.env.GEMINI_API_KEY),
      managedByPlatform: true,
      models: [
        {id: 'gemini-helium', label: 'Gemini Helium', category: 'Fast Chat & Vision', tier: 'standard', available: Boolean(process.env.GEMINI_API_KEY)},
        {id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', category: 'Ultra-Low Latency', tier: 'standard', available: Boolean(process.env.GEMINI_API_KEY)},
        {id: 'gemini-4-neon', label: 'Gemini 4 Neon', category: 'Complex Reasoning & Code', tier: 'paid', available: Boolean(process.env.GEMINI_API_KEY)},
        {id: 'gemini-4-carbon', label: 'Gemini 4 Carbon', category: 'Deep Architecture & Audits', tier: 'paid', available: Boolean(process.env.GEMINI_API_KEY)},
      ],
    },
    {
      id: 'groq',
      name: 'Groq',
      configured: Boolean(process.env.GROQ_API_KEY),
      managedByPlatform: false,
      models: [
        {id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B', category: 'High-Speed Chat', tier: 'external', available: Boolean(process.env.GROQ_API_KEY)},
        {id: 'mixtral-8x7b-32768', label: 'Mixtral 8x7B', category: 'Multilingual', tier: 'external', available: Boolean(process.env.GROQ_API_KEY)},
      ],
    },
    {
      id: 'openai-compatible',
      name: 'OpenAI-Compatible',
      configured: Boolean(process.env.OPENAI_COMPAT_API_KEY && process.env.OPENAI_COMPAT_BASE_URL),
      managedByPlatform: false,
      models: [
        {id: process.env.OPENAI_COMPAT_MODEL || 'gpt-4o-mini', label: process.env.OPENAI_COMPAT_MODEL || 'Custom Compatible Model', category: 'General Purpose', tier: 'external', available: Boolean(process.env.OPENAI_COMPAT_API_KEY && process.env.OPENAI_COMPAT_BASE_URL)},
      ],
    },
  ];
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil((text || '').length / 4));
}

function formatUpstreamError(err: unknown): {status: number; message: string; code?: string} {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429') || raw.toLowerCase().includes('quota')) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: 'Quota or rate limit reached. Try switching to Gemini Helium or check your billing-enabled API key in Settings > Secrets.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'API key access denied or invalid. Please check your key in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    code: 'UPSTREAM_ERROR',
    message: raw || 'AI request failed. Please retry.',
  };
}

// Call optional external OpenAI-compatible provider (Groq or custom base URL)
async function callOpenAICompatible(opts: {
  baseUrl: string;
  apiKey: string;
  model: string;
  systemInstruction: string;
  messages: Array<{role: string; content: string}>;
  timeoutMs: number;
}): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
  try {
    const resp = await fetch(`${opts.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${opts.apiKey}`,
      },
      body: JSON.stringify({
        model: opts.model,
        messages: [
          {role: 'system', content: opts.systemInstruction},
          ...opts.messages.map((m) => ({role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content})),
        ],
      }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      const body = await resp.text();
      throw new Error(`Provider HTTP ${resp.status}: ${body.slice(0, 300)}`);
    }
    const json = (await resp.json()) as {choices?: Array<{message?: {content?: string}}>};
    return json.choices?.[0]?.message?.content || '';
  } finally {
    clearTimeout(timer);
  }
}

// --- Provider & Health Routes ---
app.get('/api/providers', (_req: Request, res: Response) => {
  res.json({
    providers: getProviderRegistry(),
    capabilities: {
      voiceTranscription: Boolean(process.env.GEMINI_API_KEY),
      geminiTts: Boolean(process.env.GEMINI_API_KEY),
      imageGeneration: Boolean(process.env.GEMINI_API_KEY),
      weather: true,
      appBuilder: Boolean(process.env.GEMINI_API_KEY),
    },
    version: '1.0.0',
  });
});

app.post('/api/providers/test', async (req: Request, res: Response) => {
  const {provider = 'gemini', model = 'gemini-helium'} = req.body ?? {};
  const start = Date.now();
  try {
    if (provider === 'gemini') {
      if (!process.env.GEMINI_API_KEY) {
        res.status(400).json({ok: false, message: 'GEMINI_API_KEY is not configured in server Secrets.'});
        return;
      }
      const interaction = await ai.interactions.create({
        model: resolveGeminiModel(model),
        input: 'Reply with OK only.',
        store: false,
      });
      res.json({
        ok: true,
        provider,
        model: resolveGeminiModel(model),
        latencyMs: Date.now() - start,
        sample: (interaction.output_text || 'OK').trim(),
      });
      return;
    }
    if (provider === 'groq') {
      if (!process.env.GROQ_API_KEY) {
        res.status(400).json({ok: false, message: 'GROQ_API_KEY is not configured on the server.'});
        return;
      }
      const sample = await callOpenAICompatible({
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: process.env.GROQ_API_KEY,
        model: model || 'llama-3.3-70b-versatile',
        systemInstruction: 'Reply with OK only.',
        messages: [{role: 'user', content: 'ping'}],
        timeoutMs: 12000,
      });
      res.json({ok: true, provider, model, latencyMs: Date.now() - start, sample: sample.trim()});
      return;
    }
    if (provider === 'openai-compatible') {
      if (!process.env.OPENAI_COMPAT_API_KEY || !process.env.OPENAI_COMPAT_BASE_URL) {
        res.status(400).json({ok: false, message: 'OPENAI_COMPAT_BASE_URL and OPENAI_COMPAT_API_KEY are not configured on the server.'});
        return;
      }
      const sample = await callOpenAICompatible({
        baseUrl: process.env.OPENAI_COMPAT_BASE_URL,
        apiKey: process.env.OPENAI_COMPAT_API_KEY,
        model: model || process.env.OPENAI_COMPAT_MODEL || 'gpt-4o-mini',
        systemInstruction: 'Reply with OK only.',
        messages: [{role: 'user', content: 'ping'}],
        timeoutMs: 12000,
      });
      res.json({ok: true, provider, model, latencyMs: Date.now() - start, sample: sample.trim()});
      return;
    }
    res.status(400).json({ok: false, message: `Unknown provider: ${provider}`});
  } catch (err) {
    const info = formatUpstreamError(err);
    res.status(info.status).json({ok: false, message: info.message, code: info.code});
  }
});

// --- Streaming Multilingual AI Chat (SSE) ---
app.post('/api/ai/chat', async (req: Request, res: Response) => {
  const {
    messages = [],
    provider = 'gemini',
    model = 'gemini-helium',
    language = 'auto',
    fallbackEnabled = true,
  } = req.body ?? {};

  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({error: 'messages array is required.'});
    return;
  }

  const langDirective =
    language === 'bn'
      ? 'Respond naturally in Bengali (বাংলা) unless the user asks for code or another language.'
      : language === 'hi'
        ? 'Respond naturally in Hindi (हिन्दी) unless the user asks for code or another language.'
        : language === 'en'
          ? 'Respond clearly in English unless the user explicitly writes in another language.'
          : 'Detect the user language (Bengali, English, Hindi, or other) and reply naturally in the same language.';

  const systemInstruction = `You are Nura AI, a helpful, concise, accurate, and privacy-respecting AI assistant. ${langDirective} Use clean Markdown formatting for structure and fenced code blocks with language tags for code.`;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (payload: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  let closed = false;
  req.on('close', () => {
    closed = true;
  });

  const normalized = messages.slice(-16).map((m: {role?: string; content?: string}) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content || '').slice(0, 12000),
  }));

  try {
    let usedProvider = provider;
    let usedModel = model;

    // Optional external providers before Gemini fallback
    if (provider === 'groq' || provider === 'openai-compatible') {
      const apiKey = provider === 'groq' ? process.env.GROQ_API_KEY : process.env.OPENAI_COMPAT_API_KEY;
      const baseUrl = provider === 'groq' ? 'https://api.groq.com/openai/v1' : process.env.OPENAI_COMPAT_BASE_URL;
      if (apiKey && baseUrl) {
        const text = await callOpenAICompatible({
          baseUrl,
          apiKey,
          model,
          systemInstruction,
          messages: normalized,
          timeoutMs: 30000,
        });
        sendEvent({type: 'delta', text});
        sendEvent({
          type: 'done',
          provider: usedProvider,
          model: usedModel,
          tokenEstimate: estimateTokens(normalized.map((m) => m.content).join(' ') + text),
        });
        res.end();
        return;
      } else if (!fallbackEnabled) {
        sendEvent({type: 'error', message: `${provider} API credentials are not configured on the server.`});
        res.end();
        return;
      } else {
        usedProvider = 'gemini';
        usedModel = 'gemini-helium';
        sendEvent({type: 'notice', text: `${provider} not configured — routed via Gemini Helium fallback.`});
      }
    }

    if (!process.env.GEMINI_API_KEY) {
      sendEvent({type: 'error', message: 'GEMINI_API_KEY is not configured in server Secrets.'});
      res.end();
      return;
    }

    const geminiModel = resolveGeminiModel(usedModel);
    const inputSteps = normalized.map((m) =>
      m.role === 'assistant'
        ? {type: 'model_output' as const, content: [{type: 'text' as const, text: m.content}]}
        : {type: 'user_input' as const, content: [{type: 'text' as const, text: m.content}]}
    );

    const stream = await ai.interactions.create({
      model: geminiModel,
      input: inputSteps.length === 1 ? normalized[0].content : inputSteps,
      system_instruction: systemInstruction,
      stream: true,
      store: false,
    });

    let fullText = '';
    for await (const event of stream) {
      if (closed) break;
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        fullText += event.delta.text;
        sendEvent({type: 'delta', text: event.delta.text});
      }
    }

    if (!closed) {
      sendEvent({
        type: 'done',
        provider: 'gemini',
        model: geminiModel,
        tokenEstimate: estimateTokens(normalized.map((m) => m.content).join(' ') + fullText),
      });
      res.end();
    }
  } catch (err) {
    if (!closed) {
      const info = formatUpstreamError(err);
      sendEvent({type: 'error', message: info.message, code: info.code});
      res.end();
    }
  }
});

// --- Image Understanding, OCR & Visual Analysis ---
app.post('/api/ai/vision', async (req: Request, res: Response) => {
  const {imageBase64, mimeType = 'image/jpeg', prompt = 'Describe this image clearly.', mode = 'describe'} = req.body ?? {};
  if (!imageBase64 || typeof imageBase64 !== 'string') {
    res.status(400).json({error: 'Image data is required.'});
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(400).json({error: 'GEMINI_API_KEY is not configured in server Secrets.'});
    return;
  }

  const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
  const taskPrompt =
    mode === 'ocr'
      ? `Extract ALL visible text accurately from this image (preserve Bengali, English, Hindi, or any script verbatim). Also note any tables or labels. User note: ${prompt}`
      : mode === 'objects'
        ? `List every notable object, UI element, or entity visible in this image with spatial layout and concise descriptions. User note: ${prompt}`
        : mode === 'analyze'
          ? `Provide a thorough visual analysis (scene, lighting, composition, text, notable details, and actionable observations). User note: ${prompt}`
          : prompt;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {type: 'image', mime_type: mimeType, data: cleanBase64},
        {type: 'text', text: taskPrompt},
      ],
      store: false,
    });
    const text = interaction.output_text || 'No analysis returned.';
    res.json({text, model: 'gemini-helium', tokenEstimate: estimateTokens(taskPrompt + text)});
  } catch (err) {
    const info = formatUpstreamError(err);
    res.status(info.status).json({error: info.message, code: info.code});
  }
});

// --- Image Generation (gemini-3.1-flash-lite-image) ---
app.post('/api/ai/image', async (req: Request, res: Response) => {
  const {prompt, aspectRatio = '1:1'} = req.body ?? {};
  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    res.status(400).json({error: 'Prompt is required.'});
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(400).json({error: 'GEMINI_API_KEY is not configured in server Secrets.'});
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.1-flash-lite-image',
      input: prompt.trim().slice(0, 1500),
      response_format: {
        type: 'image',
        aspect_ratio: aspectRatio,
      },
      store: false,
    });
    const img = interaction.output_image;
    if (!img?.data) {
      res.status(502).json({error: 'No image was returned. Try refining your prompt or confirm your API key supports image generation.'});
      return;
    }
    const mime = img.mime_type || 'image/png';
    res.json({
      imageUrl: `data:${mime};base64,${img.data}`,
      model: 'gemini-3.1-flash-lite-image',
      aspectRatio,
    });
  } catch (err) {
    const info = formatUpstreamError(err);
    res.status(info.status).json({
      error: info.status === 429 || info.status === 403
        ? 'Image generation requires a billing-enabled Gemini API key in Settings > Secrets.'
        : info.message,
      code: info.code,
    });
  }
});

// --- Audio Transcription (v1beta) ---
app.post('/api/ai/transcribe', async (req: Request, res: Response) => {
  const {audioBase64, mimeType = 'audio/webm', language = 'auto'} = req.body ?? {};
  if (!audioBase64 || typeof audioBase64 !== 'string') {
    res.status(400).json({error: 'audioBase64 is required.'});
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(400).json({error: 'GEMINI_API_KEY is not configured in server Secrets.'});
    return;
  }
  const cleanBase64 = audioBase64.replace(/^data:[^;]+;base64,/, '');
  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {type: 'audio', data: cleanBase64, mime_type: mimeType},
        {type: 'text', text: language === 'auto' ? 'Transcribe this audio accurately in its spoken language.' : `Transcribe this audio accurately in ${language}.`},
      ],
      store: false,
    });
    res.json({text: interaction.output_text || '', model: 'gemini-3.5-transcribe'});
  } catch (err) {
    const info = formatUpstreamError(err);
    res.status(info.status).json({error: info.message, code: info.code});
  }
});

// --- Text-to-Speech (v1beta gemini-3.8-flash-lite-tts) ---
app.post('/api/ai/tts', async (req: Request, res: Response) => {
  const {text, voice = 'Kore', language = 'en-US'} = req.body ?? {};
  if (!text || typeof text !== 'string' || !text.trim()) {
    res.status(400).json({error: 'Text is required.'});
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(400).json({error: 'GEMINI_API_KEY is not configured in server Secrets.'});
    return;
  }
  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: text.trim().slice(0, 2000),
          annotations: [{type: 'speech_metadata', style: 'Natural, warm, articulate assistant voice'}],
        },
      ],
      response_format: {type: 'audio'},
      generation_config: {
        speech_config: [{language, voice}],
      },
      store: false,
    });
    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({error: 'No audio returned by TTS model.'});
      return;
    }
    res.json({
      audioUrl: `data:${audio.mime_type || 'audio/wav'};base64,${audio.data}`,
      model: 'gemini-3.8-flash-lite-tts',
    });
  } catch (err) {
    const info = formatUpstreamError(err);
    res.status(info.status).json({error: info.message, code: info.code});
  }
});

// --- WhatsApp / Messenger Reply Suggestions ---
app.post('/api/ai/reply-drafts', async (req: Request, res: Response) => {
  const {sourceApp = 'whatsapp', senderName = 'Contact', incomingText, style = 'polite', language = 'en'} = req.body ?? {};
  if (!incomingText || typeof incomingText !== 'string') {
    res.status(400).json({error: 'incomingText is required.'});
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(400).json({error: 'GEMINI_API_KEY is not configured in server Secrets.'});
    return;
  }
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Draft 3 ready-to-send ${style} replies in ${language === 'bn' ? 'Bengali (বাংলা)' : 'English'} for a ${sourceApp} message from "${senderName}":\n"${incomingText.slice(0, 1200)}"`,
      system_instruction: 'Return ONLY a JSON array of 3 objects with fields label and text. Keep replies natural, respectful, and concise.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              label: {type: 'string'},
              text: {type: 'string'},
            },
            required: ['label', 'text'],
          },
        },
      },
      store: false,
    });
    const drafts = JSON.parse(interaction.output_text || '[]');
    res.json({drafts, model: 'gemini-helium'});
  } catch (err) {
    const info = formatUpstreamError(err);
    res.status(info.status).json({error: info.message, code: info.code});
  }
});

// --- AI Android App Builder (Kotlin + Jetpack Compose + Gradle) ---
app.post('/api/builder/generate', async (req: Request, res: Response) => {
  const {appName, packageName, prompt, minSdk = 26, targetSdk = 35} = req.body ?? {};
  if (!appName || !prompt) {
    res.status(400).json({error: 'appName and prompt are required.'});
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(400).json({error: 'GEMINI_API_KEY is not configured in server Secrets.'});
    return;
  }

  const pkg = String(packageName || `com.nura.generated.${String(appName).toLowerCase().replace(/[^a-z0-9]/g, '') || 'app'}`).slice(0, 100);
  const pkgPath = pkg.replace(/\./g, '/');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Generate a clean, compilable Android Studio starter project in Kotlin + Jetpack Compose + Material 3 for:
App Name: ${appName}
Package: ${pkg}
Min SDK: ${minSdk}, Target SDK: ${targetSdk}
Requirements: ${prompt}

Produce 5-7 essential project files including:
- settings.gradle.kts
- build.gradle.kts (root)
- app/build.gradle.kts
- app/src/main/AndroidManifest.xml
- app/src/main/java/${pkgPath}/MainActivity.kt
- app/src/main/java/${pkgPath}/ui/AppScreen.kt
- README.md (Android Studio build instructions)

Use clean Material 3 Jetpack Compose with working state, zero hardcoded secrets, and realistic Kotlin code.`,
      system_instruction: 'Return valid JSON matching the schema with complete, usable Android project source files.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: {type: 'string'},
            files: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  path: {type: 'string'},
                  language: {type: 'string', enum: ['kotlin', 'gradle', 'xml', 'json', 'md']},
                  content: {type: 'string'},
                },
                required: ['path', 'language', 'content'],
              },
            },
          },
          required: ['summary', 'files'],
        },
      },
      store: false,
    });

    const parsed = JSON.parse(interaction.output_text || '{"summary":"","files":[]}');
    res.json({
      packageName: pkg,
      summary: parsed.summary || `Generated Android project for ${appName}.`,
      files: Array.isArray(parsed.files) ? parsed.files.slice(0, 12) : [],
      model: 'gemini-helium',
    });
  } catch (err) {
    const info = formatUpstreamError(err);
    res.status(info.status).json({error: info.message, code: info.code});
  }
});

app.post('/api/builder/assist', async (req: Request, res: Response) => {
  const {mode = 'explain', filePath, content, question = ''} = req.body ?? {};
  if (!content || typeof content !== 'string') {
    res.status(400).json({error: 'File content is required.'});
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(400).json({error: 'GEMINI_API_KEY is not configured in server Secrets.'});
    return;
  }
  const promptText =
    mode === 'debug'
      ? `Review this Android/Kotlin file (${filePath || 'file'}) for build errors, missing imports, Compose/Gradle bugs, and security issues. Provide concrete fixes.\nUser issue: ${question}\n\n${content.slice(0, 16000)}`
      : `Explain clearly what this Android file (${filePath || 'file'}) does, its architecture role, and any suggested improvements.\n${question}\n\n${content.slice(0, 16000)}`;
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: promptText,
      store: false,
    });
    res.json({text: interaction.output_text || 'No response generated.', model: 'gemini-helium'});
  } catch (err) {
    const info = formatUpstreamError(err);
    res.status(info.status).json({error: info.message, code: info.code});
  }
});

// --- Real Weather Proxy (Open-Meteo, no key required) ---
app.get('/api/weather', async (req: Request, res: Response) => {
  try {
    const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
    let lat = req.query.lat ? Number(req.query.lat) : NaN;
    let lon = req.query.lon ? Number(req.query.lon) : NaN;
    let locationName = city || 'Your Location';
    let country = '';

    if (city && (Number.isNaN(lat) || Number.isNaN(lon))) {
      const geoResp = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`);
      if (!geoResp.ok) throw new Error('Geocoding service unavailable.');
      const geoJson = (await geoResp.json()) as {results?: Array<{name: string; country?: string; latitude: number; longitude: number}>};
      const first = geoJson.results?.[0];
      if (!first) {
        res.status(404).json({error: `City "${city}" not found. Try another city name.`});
        return;
      }
      lat = first.latitude;
      lon = first.longitude;
      locationName = first.name;
      country = first.country || '';
    }

    if (Number.isNaN(lat) || Number.isNaN(lon)) {
      res.status(400).json({error: 'Provide a city name or valid lat/lon coordinates.'});
      return;
    }

    const weatherResp = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto&forecast_days=7`
    );
    if (!weatherResp.ok) throw new Error('Weather forecast service unavailable.');
    const data = (await weatherResp.json()) as Record<string, unknown>;
    res.json({locationName, country, lat, lon, data});
  } catch (err) {
    res.status(502).json({error: err instanceof Error ? err.message : 'Unable to load weather.'});
  }
});

// --- Server-Verified License Status Contract ---
app.get('/api/account/status', (_req: Request, res: Response) => {
  res.json({
    tier: 'free',
    verifiedByServer: true,
    latestVersion: '1.0.0',
    releaseChannel: 'stable',
    checkedAt: new Date().toISOString(),
    limits: {
      dailyChatMessages: 100,
      imageGenerations: 10,
      builderProjects: 10,
    },
  });
});

// --- Mount Vite Dev Middleware or Static Production Build ---
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nura AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Nura AI server:', err);
  process.exit(1);
});
