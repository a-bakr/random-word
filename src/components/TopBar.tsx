'use client';

import { Type, Zap, MessageCircle, Target, SlidersHorizontal, Info, Languages, AudioLines } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { getAllLanguages } from '../lib/languages/registry';
import type { LanguageCode } from '../lib/languages/registry';

export type AppMode = 'words' | 'twisters' | 'talk' | 'studio' | 'practice' | 'settings' | 'about' | 'paywall';

const NAV_ITEMS = [
  { id: 'words',    Icon: Type              },
  { id: 'twisters', Icon: Zap               },
  { id: 'talk',     Icon: MessageCircle     },
  { id: 'studio',   Icon: AudioLines        },
  { id: 'practice', Icon: Target            },
  { id: 'settings', Icon: SlidersHorizontal },
  { id: 'about',    Icon: Info              },
];

export function TopBar({
  mode,
  onMenuSelect,
  dimmed = false,
}: {
  mode: AppMode;
  onMenuSelect: (id: string) => void;
  /** Fade the bar while a talk is live, so the word and starters hold focus. */
  dimmed?: boolean;
}) {
  const { lang, setLanguageCode } = useLanguage();
  const allLanguages = getAllLanguages();

  const cycleLanguage = (e: React.MouseEvent) => {
    e.stopPropagation();
    const idx = allLanguages.findIndex(l => l.code === lang.code);
    const next = allLanguages[(idx + 1) % allLanguages.length];
    setLanguageCode(next.code as LanguageCode);
  };

  return (
    // dir="ltr" keeps icons in their fixed positions for every language
    <div
      dir="ltr"
      className={`absolute top-6 inset-x-0 z-20 flex justify-center pointer-events-none transition-opacity duration-500 ${dimmed ? 'opacity-30' : 'opacity-100'}`}
    >
      <div
        data-onb="modes"
        className="flex items-center gap-0.5 min-[420px]:gap-1 pointer-events-auto"
        onClick={e => e.stopPropagation()}
      >
        {NAV_ITEMS.map(({ id, Icon }) => {
          const active = id === mode;
          return (
            <button
              key={id}
              onClick={e => { e.stopPropagation(); onMenuSelect(id); }}
              aria-label={id}
              style={{ filter: 'url(#sketch)' }}
              className={`rounded-full p-2.5 min-[420px]:p-3 transition-all duration-300 ${
                active
                  ? 'text-zinc-900 dark:text-zinc-50 bg-zinc-900/10 dark:bg-zinc-50/10'
                  : 'text-zinc-500 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-50'
              }`}
            >
              <Icon size={20} strokeWidth={2.5} />
            </button>
          );
        })}

        <button
          onClick={cycleLanguage}
          aria-label={`Switch language — ${lang.nativeName}`}
          title={lang.nativeName}
          style={{ filter: 'url(#sketch)' }}
          className="rounded-full p-2.5 min-[420px]:p-3 transition-all duration-300 text-zinc-500 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-50"
        >
          <Languages size={20} strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}
