import {useState} from 'react';
import {ArrowRight, Globe, Moon, ShieldCheck, Sun, Laptop} from 'lucide-react';
import {BRAND_IMAGES, type AppLanguage, type ThemePreference} from '../lib/types';
import {getTranslations} from '../lib/i18n';

interface OnboardingViewProps {
  language: AppLanguage;
  theme: ThemePreference;
  onChangeLanguage: (lang: AppLanguage) => void;
  onChangeTheme: (theme: ThemePreference) => void;
  onGoogleSignIn: () => Promise<void>;
  onContinueGuest: () => void;
  authError: string | null;
  authBusy: boolean;
}

export function SplashView() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#060D1F] text-[#EEF2FF] px-6">
      <div className="relative h-24 w-24 rounded-3xl overflow-hidden shadow-2xl shadow-blue-950/60 border border-slate-700/40 anim-nura-float">
        <img
          src={BRAND_IMAGES.appIcon}
          alt="Nura AI"
          className="h-full w-full object-cover"
          referrerPolicy="no-referrer"
        />
      </div>
      <h1 className="mt-6 font-display text-2xl font-bold tracking-tight">Nura AI</h1>
      <p className="mt-1.5 text-sm text-slate-400">Initializing your workspace</p>
    </div>
  );
}

export function OnboardingView({
  language,
  theme,
  onChangeLanguage,
  onChangeTheme,
  onGoogleSignIn,
  onContinueGuest,
  authError,
  authBusy,
}: OnboardingViewProps) {
  const t = getTranslations(language);
  const [step, setStep] = useState(0);

  const slides = [
    {
      title: language === 'bn' ? 'বাংলা, ইংরেজি ও হিন্দিতে বুদ্ধিমান চ্যাট' : 'Fluent in Bengali, English, and Hindi',
      desc:
        language === 'bn'
          ? 'একাধিক এআই প্রোভাইডার রাউটিং, রিয়েল-টাইম স্ট্রিমিং, কোড হাইলাইটিং এবং চ্যাট এক্সপোর্টসহ আপনার ব্যক্তিগত সহকারী।'
          : 'Modular multi-provider AI routing with streaming responses, code blocks, searchable history, and local or cloud sync.',
      image: BRAND_IMAGES.onboardingChat,
      alt: 'Translucent glass ribbons representing multilingual voice and chat waves',
    },
    {
      title: language === 'bn' ? 'ভয়েস, ভিশন ও অ্যান্ড্রয়েড অ্যাপ বিল্ডার' : 'Voice, Vision & Android App Builder',
      desc:
        language === 'bn'
          ? 'ছবি থেকে টেক্সট (OCR), লাইভ ভয়েস কথোপকথন, আবহাওয়া, রিমাইন্ডার এবং কটলিন ও জেটপ্যাক কম্পোজ প্রজেক্ট এক্সপোর্ট।'
          : 'Analyze images and OCR text, speak naturally with an animated avatar, track weather, and export Kotlin/Jetpack Compose starter projects.',
      image: BRAND_IMAGES.onboardingBuilder,
      alt: 'Isometric layered glass cards assembling above a dark smartphone frame',
    },
    {
      title: language === 'bn' ? 'গোপনীয়তা ও স্পষ্ট সম্মতি সবার আগে' : 'Privacy & Explicit Consent First',
      desc:
        language === 'bn'
          ? 'আপনার অনুমতি ছাড়া কোনো মেসেজ পাঠানো হয় না বা কোনো সংবেদনশীল অ্যাকশন নেওয়া হয় না।'
          : 'Zero hardcoded keys, on-demand permissions, and mandatory preview confirmation before sending replies or running actions.',
      image: BRAND_IMAGES.avatarOrbital,
      alt: 'Minimalist concentric sapphire orbital rings representing protected AI core',
    },
  ];

  const isAuthStep = step >= slides.length;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F4F7FC] dark:bg-[#060D1F] text-[#0B1220] dark:text-[#EEF2FF]">
      {/* Visual Side */}
      <div className="relative lg:w-1/2 min-h-[300px] lg:min-h-screen bg-[#060D1F] flex items-center justify-center overflow-hidden p-8">
        <img
          src={isAuthStep ? BRAND_IMAGES.appIcon : slides[step].image}
          alt={isAuthStep ? 'Nura AI emblem' : slides[step].alt}
          className={`transition-opacity duration-300 ${isAuthStep ? 'w-44 h-44 rounded-3xl object-cover shadow-2xl border border-slate-700/40' : 'w-full max-w-lg rounded-3xl object-cover aspect-[4/3] shadow-2xl border border-slate-700/30'}`}
          referrerPolicy="no-referrer"
        />
      </div>

      {/* Controls Side */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 lg:p-16 max-w-xl mx-auto w-full">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img src={BRAND_IMAGES.appIcon} alt="Nura AI" className="h-8 w-8 rounded-lg object-cover" referrerPolicy="no-referrer" />
            <span className="font-display font-bold text-lg">{t.brand}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onChangeLanguage(language === 'en' ? 'bn' : 'en')}
              className="min-h-[40px] px-3 rounded-xl nura-surface text-xs font-medium flex items-center gap-1.5 hover:opacity-80 transition-opacity whitespace-nowrap"
              title="Toggle language"
            >
              <Globe className="h-3.5 w-3.5" />
              {language === 'en' ? 'বাংলা' : 'English'}
            </button>
            <div className="flex items-center p-1 rounded-xl nura-surface">
              {([
                {id: 'light', Icon: Sun, label: 'Light theme'},
                {id: 'dark', Icon: Moon, label: 'Dark theme'},
                {id: 'system', Icon: Laptop, label: 'System theme'},
              ] as const).map(({id, Icon, label}) => (
                <button
                  key={id}
                  onClick={() => onChangeTheme(id)}
                  aria-label={label}
                  className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors ${theme === id ? 'bg-[#2563EB] text-white' : 'text-slate-500 dark:text-slate-400'}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="my-10">
          {!isAuthStep ? (
            <>
              <div className="flex items-center gap-2 mb-5">
                {slides.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setStep(i)}
                    aria-label={`Step ${i + 1}`}
                    className={`h-1.5 rounded-full transition-all ${step === i ? 'w-8 bg-[#2563EB] dark:bg-[#06B6D4]' : 'w-2 bg-slate-300 dark:bg-slate-700'}`}
                  />
                ))}
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
                {slides[step].title}
              </h1>
              <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
                {slides[step].desc}
              </p>
            </>
          ) : (
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#2563EB] dark:text-[#06B6D4] mb-3">
                <ShieldCheck className="h-4 w-4" />
                <span>{language === 'bn' ? 'নিরাপদ গুগল সাইন ইন' : 'Secure account access'}</span>
              </div>
              <h1 className="font-display text-3xl font-bold tracking-tight">
                {language === 'bn' ? 'নূরা এআই-তে স্বাগতম' : 'Sign in to Nura AI'}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {language === 'bn'
                  ? 'আপনার চ্যাট ইতিহাস, রিমাইন্ডার এবং অ্যান্ড্রয়েড প্রজেক্ট ক্লাউডে সিঙ্ক করতে গুগল দিয়ে সাইন ইন করুন অথবা লোকাল মোডে শুরু করুন।'
                  : 'Sign in with Google to sync conversations, reminders, routines, and Android projects across devices, or continue locally in this browser.'}
              </p>

              {authError && (
                <div className="mt-4 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
                  {authError}
                </div>
              )}

              <div className="mt-7 space-y-3">
                <button
                  onClick={onGoogleSignIn}
                  disabled={authBusy}
                  className="w-full min-h-[48px] px-5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  {authBusy ? (language === 'bn' ? 'সাইন ইন হচ্ছে…' : 'Signing in…') : t.signInGoogle}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  onClick={onContinueGuest}
                  className="w-full min-h-[48px] px-5 rounded-xl nura-surface hover:opacity-85 text-sm font-medium transition-opacity"
                >
                  {t.continueGuest}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800/80">
          {!isAuthStep ? (
            <>
              <button
                onClick={() => setStep(slides.length)}
                className="min-h-[44px] px-3 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                {language === 'bn' ? 'স্কিপ করুন' : 'Skip'}
              </button>
              <button
                onClick={() => setStep((s) => s + 1)}
                className="min-h-[44px] px-6 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                {language === 'bn' ? 'পরবর্তী' : 'Next'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {language === 'bn' ? 'কোনো API কী ব্রাউজারে সংরক্ষণ করা হয় না।' : 'No API keys are hardcoded or stored in the browser.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
