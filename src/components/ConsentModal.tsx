import {ShieldAlert, X} from 'lucide-react';
import type {ConsentPromptState} from '../lib/types';

interface ConsentModalProps {
  prompt: ConsentPromptState | null;
  onClose: () => void;
}

export function ConsentModal({prompt, onClose}: ConsentModalProps) {
  if (!prompt || !prompt.open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-modal-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D1730] border border-slate-200 dark:border-slate-700/60 p-6 shadow-2xl">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-600 sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#2563EB]/12 text-[#2563EB] dark:text-[#06B6D4]">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h3 id="consent-modal-title" className="font-display text-lg font-bold text-[#0B1220] dark:text-[#EEF2FF]">
                {prompt.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Required permission · {prompt.permissionLabel}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {prompt.explanation}
        </p>

        <div className="mt-4 rounded-2xl bg-slate-100 dark:bg-[#060D1F] border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Action preview</p>
          <p className="text-sm text-[#0B1220] dark:text-[#EEF2FF] whitespace-pre-wrap break-words">
            {prompt.previewContent}
          </p>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            onClick={async () => {
              await prompt.onConfirm();
              onClose();
            }}
            className={`min-h-[44px] px-5 rounded-xl text-sm font-semibold text-white transition-colors whitespace-nowrap ${
              prompt.destructive
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-[#2563EB] hover:bg-blue-700'
            }`}
          >
            {prompt.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
