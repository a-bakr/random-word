'use client';

import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

const EASE = [0.16, 1, 0.3, 1] as const;

function stop(e: React.SyntheticEvent) {
  e.stopPropagation();
}

/**
 * A bottom sheet over the current screen (the screen stays in place behind it). It
 * swallows pointer events so the practice gestures underneath never fire.
 * Render inside <AnimatePresence> for the exit animation.
 */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const { lang } = useLanguage();
  return (
    <div
      dir={lang.direction}
      className="pointer-events-auto fixed inset-0 z-30"
      onPointerDown={stop}
      onPointerUp={stop}
      onPointerMove={stop}
      onClick={stop}
    >
      <motion.div
        className="absolute inset-0 bg-zinc-900/25 dark:bg-black/50"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
        onClick={onClose}
      />
      <motion.div
        role="dialog"
        aria-label={label}
        className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[88dvh] w-full max-w-lg flex-col overflow-y-auto rounded-t-[28px] border-t border-zinc-200 bg-zinc-50 pb-[max(20px,env(safe-area-inset-bottom))] pt-3 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ duration: 0.45, ease: EASE }}
      >
        <div className="sticky top-0 z-10 -mt-3 flex items-center justify-center bg-zinc-50/90 pb-1 pt-3 backdrop-blur dark:bg-zinc-950/90">
          <span className="h-1 w-10 rounded-full bg-zinc-200 dark:bg-zinc-700" aria-hidden="true" />
          <button onClick={onClose} aria-label={lang.labels.studio.close} className="absolute end-3 top-2 rounded-full p-2 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100">
            <X size={18} strokeWidth={2.2} />
          </button>
        </div>
        {children}
      </motion.div>
    </div>
  );
}
