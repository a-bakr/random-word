'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLanguage } from './contexts/LanguageContext';
import { AnimatePresence } from 'motion/react';

import type { WordEntry } from './types';
import { playPopSound } from './lib/sounds';
import { shuffle, getRandomColor } from './lib/utils';
import { track, setTrackContext } from './lib/track';
import { useSupabaseUser } from './hooks/useSupabaseUser';
import { useEntitlement } from './hooks/useEntitlement';
import { useSubscription } from './hooks/useSubscription';
import { useSubscriptionRequest } from './hooks/useSubscriptionRequest';
import { useLocalStorage, useLocalStorageBool, useLocalStorageStr } from './hooks/useLocalStorage';
import { useVoiceRecognition } from './hooks/useVoiceRecognition';
import { useRecordings } from './hooks/useRecordings';
import { twisters as englishTwisters, type Twister } from './lib/twisters';
import { playTwister, stopTwister, subscribeTwisterPlaying } from './lib/twisterAudio';
import { getAudioContext } from './lib/sounds';
import { useTalk, isTalkContext, isExercise, type TalkContext } from './hooks/useTalk';
import { useCoach } from './hooks/useCoach';
import { playModelAnswer, stopModelAnswer } from './lib/ai';
import { fillStarter } from './lib/talk';

import { TopBar, type AppMode } from './components/TopBar';
import { WordItem } from './components/WordItem';
import { TwisterItem } from './components/TwisterItem';
import { TalkStage } from './components/TalkStage';
import { StudioStage } from './components/StudioStage';
import { LessonSheet } from './components/LessonSheet';
import { Sheet } from './components/Sheet';
import { RecordingArea } from './components/RecordingArea';
import { TranscriptOverlay } from './components/TranscriptOverlay';
import { TranscriptCard } from './components/TranscriptCard';
import { HintOverlay } from './components/HintOverlay';
import { TimerBar } from './components/TimerBar';
import { SettingsScreen } from './components/SettingsScreen';
import { AboutScreen } from './components/AboutScreen';
import { TodayScreen, type Move } from './components/TodayScreen';
import { VoiceDrill } from './components/VoiceDrill';
import { ScenePanel } from './components/ScenePanel';
import { IntroPanel } from './components/IntroPanel';
import { useGym } from './hooks/useGym';
import { SHAPE_SKILL, dailyNumber, dailySeed, dayKey, type SkillId } from './lib/gym';
import { PATHS, PATH_DAYS, type PathId } from './lib/paths';
import type { ShapeId } from './lib/talk';
import type { ConnectSkill } from './lib/scenes';
import { PaywallScreen } from './components/PaywallScreen';
import { LoginScreen } from './components/LoginScreen';
import { Onboarding } from './components/Onboarding';
import { isAdminEmail } from './lib/admin';

export default function App() {
  const [words, setWords] = useState<WordEntry[]>([]);
  const [twister, setTwister] = useState<{ entry: Twister; key: number } | null>(null);
  const [maxWords, setMaxWords] = useLocalStorage('maxWords', 1);
  const [fontSize, setFontSize] = useLocalStorage('fontSize', 80);
  const [duration, setDuration] = useLocalStorage('timerDuration', 60);
  const [timerEnabled, setTimerEnabled] = useLocalStorageBool('timerEnabled', true);
  const [isTwisterMode, setIsTwisterMode] = useLocalStorageBool('twisterMode', false);
  const [isTalkMode, setIsTalkMode] = useLocalStorageBool('talkMode', false);
  // Studio: the one-screen practice page (contexts, frameworks, lessons, talk, coach).
  const [isStudioMode, setIsStudioMode] = useLocalStorageBool('studioMode', false);
  const [studioContext, setStudioContext] = useLocalStorageStr('studioContext', '');
  const [dailyShown, setDailyShown] = useLocalStorageStr('dailyShown', '');
  // The framework lesson open over Talk (old Talk screen; Studio keeps its own).
  const [lessonShape, setLessonShape] = useState<ShapeId | null>(null);
  // Studio's progress sheet (today's set, mission, skill map, then and now).
  const [progressOpen, setProgressOpen] = useState(false);
  const [centeredWord, setCenteredWord] = useLocalStorageBool('centeredWord', false);
  const [lastTwisterId, setLastTwisterId] = useLocalStorageStr('lastTwisterId', '');
  const [lastWordText, setLastWordText] = useLocalStorageStr('lastWordText', '');
  const [twisterOrder, setTwisterOrder] = useState<string[]>([]);
  const contentMode: 'words' | 'twisters' | 'talk' | 'studio' =
    isStudioMode ? 'studio' : isTalkMode ? 'talk' : isTwisterMode ? 'twisters' : 'words';
  /** Talk and Studio share the talk engine and its gestures. */
  const talkLike = contentMode === 'talk' || contentMode === 'studio';

  const [isDark, setIsDark] = useState(false);
  const [hasClicked, setHasClicked] = useState(false);
  const [isSoundEnabled, setIsSoundEnabled] = useState(true);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [timerKey, setTimerKey] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [isTwisterPlaying, setIsTwisterPlaying] = useState(false);
  const [panel, setPanel] = useState<'settings' | 'about' | 'practice' | 'paywall' | 'voice' | 'scene' | 'intro' | null>(null);
  const [sceneSkill, setSceneSkill] = useState<ConnectSkill>('listen');
  // Where the paywall was opened from, so its back arrow returns there
  // ('settings' → back to Settings; 'app' → back to the practice screen).
  const [paywallFrom, setPaywallFrom] = useState<'settings' | 'app'>('app');
  const [onboarded, setOnboarded] = useLocalStorageBool('onboarded', false);

  // Gym screens (voice drill, scene, intro) belong to Today in the top bar.
  const mode: AppMode = panel === 'voice' || panel === 'scene' || panel === 'intro' ? 'practice' : panel ?? contentMode;

  const { lang } = useLanguage();
  const auth = useSupabaseUser();
  const isAdmin = isAdminEmail(auth.user?.email);
  // Freemium gating: trial is derived from the signup date; `isPremium` comes from
  // the user's active subscription (granted manually by the admin after reviewing
  // the payment screenshot the user submits in the paywall).
  const sub = useSubscription(auth.user?.id);
  const subRequest = useSubscriptionRequest(auth.user?.id);
  const entitlement = useEntitlement(auth.user?.created_at, sub.isPremium);

  const openPaywall = (from: 'settings' | 'app') => { setPaywallFrom(from); setPanel('paywall'); };
  const closePaywall = () => setPanel(paywallFrom === 'settings' ? 'settings' : null);

  const activeTwisters = lang.twisters ?? englishTwisters;
  // Studio scenes default to today's least-practised open Connect skill (from the gym,
  // which itself reads Talk progress, hence the ref).
  const sceneSkillRef = useRef<ConnectSkill>('listen');
  const talk = useTalk(lang, { sceneSkill: () => sceneSkillRef.current });
  const gym = useGym(talk.good, talk.dailyCount > 0);
  sceneSkillRef.current = gym.sceneSkill;
  /** The last talk context chosen in Studio (for the Talk dot of today's set). */
  const lastTalkCtxRef = useRef<TalkContext | null>(null);
  const coach = useCoach();
  // The coach's fix, shown during an "Again · fix it" round.
  const [fixNote, setFixNote] = useState<string | null>(null);

  const voice = useVoiceRecognition(lang.speechRecognitionCode);
  const rec = useRecordings();

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingStartRef = useRef<number>(0);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdFiredRef = useRef(false);
  const isRecordingRef = useRef(false);
  const pullStartYRef = useRef(0);
  const isPullingRef = useRef(false);
  const pullYRef = useRef(0);
  const swipeStartXRef = useRef(0);
  const swipeDirRef = useRef<'h' | 'v' | null>(null);
  const pointerDownRef = useRef(false);
  // Talk mode: whether the live round is locked (finger can lift), and what to do with
  // the recording once MediaRecorder hands it over ('attach' to the result, or 'discard'
  // a hold that was too short).
  const talkLockedRef = useRef(false);
  const talkRecordingRef = useRef<'attach' | 'discard' | null>(null);

  // Word history for backward navigation (up to 20 words)
  const wordHistoryRef = useRef<WordEntry[]>([]);
  const historyPosRef = useRef<number>(-1);

  // Per-language cache of the *currently displayed* word/twister. Switching language
  // re-renders the current slot in the new language, but must not mint unlimited fresh
  // practice content (a free user could otherwise toggle en↔ar to bypass the daily
  // quota). We remember what each language showed for the current slot and reuse it on
  // toggle-back; a genuinely new generation (doGenerate) clears the cache.
  const langWordCacheRef = useRef<Record<string, string>>({});
  const langTwisterCacheRef = useRef<Record<string, string>>({});

  const sessionStartRef = useRef<number>(Date.now());
  const countersRef = useRef({ words: 0, twisters: 0, talks: 0, recordings: 0, mode_toggles: 0 });
  const sessionEndedRef = useRef(false);

  useEffect(() => {
    setIsDark(window.matchMedia('(prefers-color-scheme: dark)').matches);

    const sendEnd = () => {
      if (sessionEndedRef.current) return;
      sessionEndedRef.current = true;
      track('session_end', {
        duration_ms: Date.now() - sessionStartRef.current,
        ...countersRef.current,
      });
    };
    const onVis = () => { if (document.visibilityState === 'hidden') sendEnd(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', sendEnd);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', sendEnd);
    };
  }, []);

  // Keep analytics language dimension in sync.
  useEffect(() => {
    setTrackContext({ language: lang.code });
  }, [lang.code]);

  // Fire the first pageview/session_start only once the (anonymous) auth user
  // is known, so these events carry a user_id.
  const sessionStartedRef = useRef(false);
  useEffect(() => {
    if (!auth.user || sessionStartedRef.current) return;
    sessionStartedRef.current = true;
    track('pageview');
    track('session_start');
  }, [auth.user]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  useEffect(() => {
    document.documentElement.lang = lang.code;
    document.documentElement.dir = lang.direction;
  }, [lang]);

  useEffect(() => subscribeTwisterPlaying(setIsTwisterPlaying), []);

  // A new result (or a new word) starts a fresh coaching state.
  useEffect(() => {
    coach.reset();
    setFixNote(null);
    stopModelAnswer();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [talk.result]);

  const runCoach = () => {
    if (!talk.entry || !talk.result) return;
    const shapeLabels = lang.labels.talk.shapes[talk.shape];
    const starters = shapeLabels.starters.map(st => fillStarter(st, talk.entry.words, lang.code === 'en'));
    const beats = lang.labels.studio.learn[talk.shape].beats;
    track('coach_requested', { shape: talk.shape, round: talk.result.round, context: talk.context, language: lang.code });
    void coach.run(talk.lastWav(), {
      lang: lang.code,
      words: talk.entry.words,
      prompt: talk.entry.prompt,
      framework: `${shapeLabels.name}, ${beats.length} steps (${beats.join(' → ')}): ${starters.join(' / ')}`,
      meter: { wpm: talk.result.wpm, pausesPerMin: talk.result.pausesPerMin, melody: talk.result.melody },
    });
  };

  const againWithFix = () => {
    if (coach.state.status === 'done') {
      const d = coach.state.data;
      setFixNote(d.fix.said ? d.fix.better : d.phrase.better || null);
    }
    talk.again({ fix: true });
  };

  const hearBetter = () => {
    if (coach.state.status !== 'done') return;
    track('coach_hear_better', { language: lang.code });
    void playModelAnswer(coach.state.data.better_version, lang.code);
  };

  // Talk mode always opens on a word (the last one shown, or a fresh one); Studio opens
  // on the context it was left in.
  useEffect(() => {
    if (contentMode === 'talk') talk.ensureWord();
    if (contentMode === 'studio') openContext(isTalkContext(studioContext) ? studioContext : gym.path?.id ?? 'smalltalk');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentMode]);

  // Restore last content on page refresh
  useEffect(() => {
    if (isTwisterMode && lastTwisterId) {
      const entry = activeTwisters.find(t => t.id === lastTwisterId);
      if (entry) { langTwisterCacheRef.current = { [lang.code]: entry.id }; setTwister({ entry, key: 0 }); setHasClicked(true); }
      else {
        // Last twister was from a different language — pick one from current language
        const list = activeTwisters;
        if (list.length) {
          const entry = list[Math.floor(Math.random() * list.length)];
          langTwisterCacheRef.current = { [lang.code]: entry.id };
          setTwister({ entry, key: 0 });
          setHasClicked(true);
        }
      }
    } else if (!isTwisterMode && !isTalkMode && lastWordText) {
      const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const entry: WordEntry = {
        text: lang.generateWord(),
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
        id: Date.now(),
        color: getRandomColor(dark),
      };
      langWordCacheRef.current = { [lang.code]: entry.text };
      wordHistoryRef.current = [entry];
      historyPosRef.current = 0;
      setWords([entry]);
      setHasClicked(true);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const allIds = activeTwisters.map(t => t.id);
    const allSet = new Set(allIds);
    let order: string[] | null = null;
    const storageKey = `twisterOrder_${lang.code}`;
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length === allIds.length && parsed.every(id => typeof id === 'string' && allSet.has(id))) {
          order = parsed;
        }
      }
    } catch {}
    if (!order) {
      order = shuffle(allIds);
      try { localStorage.setItem(storageKey, JSON.stringify(order)); } catch {}
    }
    setTwisterOrder(order);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang.code]);

  const langCodeRef = useRef(lang.code);
  useEffect(() => {
    if (langCodeRef.current === lang.code) return;
    langCodeRef.current = lang.code;

    if (contentMode === 'words' && words.length > 0) {
      const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      // Reuse the word this language previously showed for the current slot so that
      // toggling languages can't hand a quota-exhausted free user endless new words.
      const cached = langWordCacheRef.current[lang.code] ?? lang.generateWord();
      langWordCacheRef.current[lang.code] = cached;
      setWords(prev => prev.map(w => ({ ...w, text: cached, color: getRandomColor(dark) })));
    } else if (contentMode === 'twisters' && twister !== null) {
      const list = activeTwisters;
      const cachedId = langTwisterCacheRef.current[lang.code];
      const next = (cachedId && list.find(t => t.id === cachedId)) || list[Math.floor(Math.random() * list.length)];
      langTwisterCacheRef.current[lang.code] = next.id;
      setLastTwisterId(next.id);
      setTwister({ entry: next, key: Date.now() });
    } else if (talkLike) {
      talk.onLanguageChange();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang.code]);

  const doGenerate = (x = window.innerWidth / 2, y = window.innerHeight / 2) => {
    if (panel !== null) return;
    if (!hasClicked) {
      setHasClicked(true);
      track('hint_dismissed');
    }

    if (talkLike) {
      if (talk.phase === 'talking') return;
      // Re-showing a word from history is free; only a brand-new word counts. Voice lines
      // and scenes are never counted (scenes have their own AI cap).
      if (!talk.canStepForward && !talk.isExercise && !entitlement.tryConsume('talks')) { openPaywall('app'); return; }
      if (isSoundEnabled) playPopSound();
      if (!talk.canStepForward) countersRef.current.words++;
      talk.newWord();
      return;
    }

    // Free-tier daily caps. Back-navigation goes through doGoBack (never counted), and
    // stepping forward through already-generated word history re-views existing words,
    // so it isn't counted either — only genuinely new content consumes quota.
    const steppingForward =
      historyPosRef.current >= 0 && historyPosRef.current < wordHistoryRef.current.length - 1;
    if (contentMode === 'twisters' && !entitlement.tryConsume('twisters')) {
      openPaywall('app');
      return;
    }
    if (contentMode === 'words' && !steppingForward && !entitlement.tryConsume('words')) {
      openPaywall('app');
      return;
    }

    if (isSoundEnabled) playPopSound();
    if (timerEnabled) {
      if (isTimerRunning) setTimerKey(k => k + 1);
      else setIsTimerRunning(true);
    }

    if (contentMode === 'twisters') {
      if (!twisterOrder.length) return;
      const currentId = twister?.entry.id ?? lastTwisterId ?? null;
      const currentIdx = currentId ? twisterOrder.indexOf(currentId) : -1;
      const nextIdx = (currentIdx + 1) % twisterOrder.length;
      let order = twisterOrder;
      if (nextIdx === 0) {
        order = shuffle(twisterOrder);
        setTwisterOrder(order);
        try { localStorage.setItem(`twisterOrder_${lang.code}`, JSON.stringify(order)); } catch {}
      }
      const nextId = order[nextIdx];
      const next = activeTwisters.find(t => t.id === nextId);
      if (!next) return;
      track('twister_generated', { id: next.id, mode: 'twisters', language: lang.code });
      countersRef.current.twisters++;
      gym.addSound();
      langTwisterCacheRef.current = { [lang.code]: next.id };
      setLastTwisterId(next.id);
      setTwister({ entry: next, key: Date.now() });
      playTwister(next.id);
      return;
    }

    // If navigated back into history, step forward through it first
    const pos = historyPosRef.current;
    const history = wordHistoryRef.current;
    if (pos >= 0 && pos < history.length - 1) {
      historyPosRef.current = pos + 1;
      const newPos = historyPosRef.current;
      const displayStart = Math.max(0, newPos - maxWords + 1);
      setWords(history.slice(displayStart, newPos + 1));
      setLastWordText(history[newPos].text);
      langWordCacheRef.current = { [lang.code]: history[newPos].text };
      return;
    }

    const word = lang.generateWord();
    const newEntry: WordEntry = { text: word, x, y, id: Date.now(), color: getRandomColor(isDark) };

    // Trim any leftover "future" entries (shouldn't happen here, but guard anyway)
    let updatedHistory = pos >= 0 && pos < history.length - 1
      ? history.slice(0, pos + 1)
      : history;
    updatedHistory = [...updatedHistory, newEntry].slice(-20);
    wordHistoryRef.current = updatedHistory;
    historyPosRef.current = updatedHistory.length - 1;

    setLastWordText(word);
    langWordCacheRef.current = { [lang.code]: word };
    track('word_generated', { word, mode: 'words', language: lang.code });
    countersRef.current.words++;
    const displayStart = Math.max(0, updatedHistory.length - maxWords);
    setWords(updatedHistory.slice(displayStart));
  };

  const doGoBack = () => {
    if (panel !== null) return;
    if (talkLike) {
      if (talk.phase === 'talking') return;
      if (talk.goBack() && isSoundEnabled) playPopSound();
      return;
    }
    if (contentMode === 'twisters') {
      if (!twisterOrder.length) return;
      const currentId = twister?.entry.id ?? lastTwisterId ?? null;
      const currentIdx = currentId ? twisterOrder.indexOf(currentId) : 0;
      const prevIdx = (currentIdx - 1 + twisterOrder.length) % twisterOrder.length;
      const prev = activeTwisters.find(t => t.id === twisterOrder[prevIdx]);
      if (!prev) return;
      if (isSoundEnabled) playPopSound();
      stopTwister();
      langTwisterCacheRef.current = { [lang.code]: prev.id };
      setLastTwisterId(prev.id);
      setTwister({ entry: prev, key: Date.now() });
      return;
    }
    // words: navigate backward through history
    const pos = historyPosRef.current;
    if (pos <= 0) return; // at beginning or no history
    if (isSoundEnabled) playPopSound();
    historyPosRef.current = pos - 1;
    const newPos = historyPosRef.current;
    const history = wordHistoryRef.current;
    const displayStart = Math.max(0, newPos - maxWords + 1);
    setWords(history.slice(displayStart, newPos + 1));
    setLastWordText(history[newPos].text);
    langWordCacheRef.current = { [lang.code]: history[newPos].text };
  };

  const handleScreenClick = (e: React.MouseEvent) => {
    if (holdFiredRef.current) { holdFiredRef.current = false; return; }
    if (talkLike) {
      // While a locked talk runs, stray taps do nothing; Done ends it.
      if (talk.phase !== 'talking') doGenerate();
    } else if (contentMode === 'words') {
      doGenerate(e.clientX, e.clientY);
    } else {
      if (e.clientX > window.innerWidth / 2) doGenerate(e.clientX, e.clientY);
      else doGoBack();
    }
  };

  const replayTwister = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isTwisterPlaying) {
      stopTwister();
      track('twister_stopped');
      return;
    }
    if (twister) {
      playTwister(twister.entry.id);
      track('twister_replayed', { id: twister.entry.id });
    }
  };

  const toggleTimerEnabled = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !timerEnabled;
    setTimerEnabled(next);
    if (!next && isTimerRunning) setIsTimerRunning(false);
    track('setting_changed', { key: 'timerEnabled', value: next });
  };

  const onFontSizeChange = (n: number) => {
    setFontSize(n);
    track('setting_changed', { key: 'fontSize', value: n });
  };

  const onMaxWordsChange = (n: number) => {
    setMaxWords(n);
    setWords(prev => prev.slice(-n));
    track('setting_changed', { key: 'maxWords', value: n });
  };

  const onDurationChange = (secs: number) => {
    setDuration(secs);
    track('setting_changed', { key: 'timerDuration', value: secs });
  };

  const onSoundToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsSoundEnabled(v => {
      const next = !v;
      track('setting_changed', { key: 'soundEnabled', value: next });
      return next;
    });
  };

  const onThemeToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsDark(v => {
      const next = !v;
      track('setting_changed', { key: 'theme', value: next ? 'dark' : 'light' });
      return next;
    });
  };

  const handleMenuSelect = (id: string) => {
    // Leaving a live talk (or any recording) ends it first.
    if (isRecordingRef.current && id !== contentMode) void doStopRecording();
    if (id === 'words')         { setPanel(null); stopTwister(); setIsTwisterMode(false); setIsTalkMode(false); setIsStudioMode(false); }
    else if (id === 'twisters') { setPanel(null); setIsTwisterMode(true); setIsTalkMode(false); setIsStudioMode(false); }
    else if (id === 'talk')     { setPanel(null); stopTwister(); setIsTalkMode(true); setIsTwisterMode(false); setIsStudioMode(false); if (contentMode !== 'talk') talk.setContext('words'); }
    else if (id === 'studio')   { setPanel(null); stopTwister(); setIsStudioMode(true); }
    else if (id === 'practice') setPanel(p => p === 'practice' ? null : 'practice');
    else if (id === 'settings') setPanel(p => p === 'settings' ? null : 'settings');
    else if (id === 'about')    setPanel(p => p === 'about' ? null : 'about');

    if ((id === 'words' || id === 'twisters' || id === 'talk' || id === 'studio') && id !== contentMode) {
      track('mode_changed', { mode: id, from: contentMode, language: lang.code });
      countersRef.current.mode_toggles++;
    }
  };

  // Seed a single preview word (no quota consumption) so the Words screen isn't empty
  // during onboarding. Independent of contentMode so it works right after a mode switch.
  const seedPreviewWord = () => {
    if (words.length > 0) return;
    const word = lang.generateWord();
    const entry: WordEntry = {
      text: word,
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
      id: Date.now(),
      color: getRandomColor(isDark),
    };
    wordHistoryRef.current = [...wordHistoryRef.current, entry].slice(-20);
    historyPosRef.current = wordHistoryRef.current.length - 1;
    setLastWordText(word);
    setWords([entry]);
    setHasClicked(true);
  };

  /** Open the Talk screen on Words (optionally on a shape that trains `shapeFor`). */
  const goTalk = (shapeFor?: 'answer' | 'story') => {
    setPanel(null);
    stopTwister();
    setIsTalkMode(true);
    setIsTwisterMode(false);
    setIsStudioMode(false);
    const pin = shapeFor && SHAPE_SKILL[talk.wordsShape] !== shapeFor ? (shapeFor === 'story' ? 'story' : 'point') : undefined;
    talk.setContext('words', null, pin);
  };

  /** The shared word of the day (same for everyone). */
  const daily = dailyNumber();
  const dailyWord = lang.dailyWord(dailySeed(daily));

  const openDailyWord = () => {
    goTalk();
    setDailyShown(dayKey());
    talk.showDaily(dailyWord, daily);
  };

  /** Share a text result card (never audio): native share sheet, else the clipboard. */
  const shareResult = async () => {
    if (!talk.entry || talk.entry.daily == null) return;
    const rounds = talk.roundsLog.map(r => `${Math.round(r.durationMs / 1000)}s`).join(' → ');
    const last = talk.roundsLog[talk.roundsLog.length - 1];
    const tl = lang.labels.talk;
    const line2 = [
      rounds,
      last?.pausesPerMin != null ? `${last.pausesPerMin} ${tl.pausesPerMin}` : null,
      last?.melody != null ? `${tl.melody} ${last.melody}` : null,
    ].filter(Boolean).join(' · ');
    const text = `Faseeh #${talk.entry.daily} · ${talk.entry.words.join(' & ')}\n${line2}\n${window.location.origin}`;
    track('result_shared', { n: talk.entry.daily, rounds: talk.roundsLog.length, language: lang.code });
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
    } catch { /* cancelled or unavailable: fall back to copying */ }
    try { await navigator.clipboard.writeText(text); talk.setNotice('copied'); } catch { /* nothing else to do */ }
  };

  /**
   * Open a context. A path becomes the active path (keeping its progress) and opens on
   * today's day prompt while that is still to do; after it, Next keeps giving prompts
   * from the same context. A finished path stays open for practice.
   */
  const openContext = (ctx: TalkContext) => {
    if (isExercise(ctx)) { talk.setContext(ctx); return; }
    lastTalkCtxRef.current = ctx;
    if (ctx === 'words') {
      // Words opens on the shared word of the day once a day.
      if (dailyShown !== dayKey()) { setDailyShown(dayKey()); talk.showDaily(dailyWord, daily); }
      else talk.setContext('words');
      return;
    }
    const st = gym.pathStatus(ctx);
    if (!st.completed) gym.startPath(ctx);
    talk.setContext(ctx, st.completed || st.doneToday ? null : st.day);
  };

  /** Studio → a context chip. */
  const chooseContext = (ctx: TalkContext) => {
    if (talk.phase === 'talking') return;
    setStudioContext(ctx);
    track('studio_context', { context: ctx, language: lang.code });
    openContext(ctx);
  };

  /** Studio progress sheet → a skill from the map. */
  const studioSkill = (skill: SkillId) => {
    setProgressOpen(false);
    track('skill_opened', { skill, screen: 'studio', language: lang.code });
    if (skill === 'sounds') { handleMenuSelect('twisters'); return; }
    if (skill === 'voice') { chooseContext('voice'); return; }
    if (skill === 'answer' || skill === 'story') {
      setStudioContext('words');
      lastTalkCtxRef.current = 'words';
      const pin = SHAPE_SKILL[talk.wordsShape] !== skill ? (skill === 'story' ? 'story' : 'point') : undefined;
      talk.setContext('words', null, pin);
      return;
    }
    setStudioContext('scene');
    talk.pickSceneSkill(skill, true);
  };

  /** Studio → a move of today's set. */
  const openMove = (move: 'voice' | 'talk' | 'scene') => {
    setProgressOpen(false);
    if (move !== 'talk') { chooseContext(move); return; }
    if (!isExercise(talk.context)) return;
    chooseContext(lastTalkCtxRef.current ?? (isTalkContext(studioContext) && !isExercise(studioContext) ? studioContext : gym.path?.id ?? 'words'));
  };

  /** Today → a path: open today's path prompt in Talk. */
  const openPath = (id: PathId) => {
    setPanel(null);
    stopTwister();
    setIsTalkMode(true);
    setIsTwisterMode(false);
    setIsStudioMode(false);
    openContext(id);
  };

  /** Today → one move of the daily set. On a path, Talk and Scene follow the path. */
  const startMove = (move: Move) => {
    track('move_started', { move, language: lang.code });
    if (move === 'voice') setPanel('voice');
    else if (move === 'talk') {
      if (gym.path && !gym.path.doneToday) openPath(gym.path.id);
      else goTalk();
    } else {
      const pathScene = gym.path ? PATHS[gym.path.id].scene : null;
      setSceneSkill(pathScene && gym.isUnlocked(pathScene) ? pathScene : gym.sceneSkill);
      setPanel('scene');
    }
  };

  // A finished round on a path's day prompt advances that path (once per day).
  useEffect(() => {
    if (talk.result && talk.entry?.pathDay && talk.entry.path && talk.result.round === 1) gym.completePathDay(talk.entry.path);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [talk.result?.round, talk.result?.durationMs]);

  const promptLabel = talk.entry?.path
    ? lang.labels.gym.pathNames[talk.entry.path] + (talk.entry.pathDay
      ? ` · ${lang.labels.gym.dayOf.replace('{d}', String(talk.entry.pathDay)).replace('{n}', String(PATH_DAYS))}`
      : '')
    : undefined;

  /** Today → practise one skill from the map. */
  const practiseSkill = (skill: SkillId) => {
    track('skill_opened', { skill, language: lang.code });
    if (skill === 'voice') setPanel('voice');
    else if (skill === 'sounds') { setPanel(null); setIsTwisterMode(true); setIsTalkMode(false); }
    else if (skill === 'answer' || skill === 'story') goTalk(skill);
    else { setSceneSkill(skill); setPanel('scene'); }
  };

  // Onboarding drives the live mode behind its card. Switches mode + seeds preview
  // content without touching the free-tier quota or the paywall.
  const onboardingEnterStep = useCallback((m: 'words' | 'twisters' | 'talk') => {
    if (m === 'twisters') {
      setIsTwisterMode(true); setIsTalkMode(false);
      if (!twister && twisterOrder.length) {
        const first = activeTwisters.find(t => t.id === twisterOrder[0]);
        if (first) {
          setLastTwisterId(first.id);
          setTwister({ entry: first, key: Date.now() });
          playTwister(first.id);
        }
      }
      setHasClicked(true);
    } else if (m === 'talk') {
      setIsTalkMode(true); setIsTwisterMode(false); stopTwister();
      setHasClicked(true);
    } else {
      setIsTwisterMode(false); setIsTalkMode(false); stopTwister();
      seedPreviewWord();
    }
    setIsStudioMode(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [twister, twisterOrder, activeTwisters, words.length, isDark, lang]);

  const finishOnboarding = () => {
    setIsTwisterMode(false); setIsTalkMode(false); setIsStudioMode(false); stopTwister();
    seedPreviewWord();
    setOnboarded(true);
  };

  const doStartRecording = async (): Promise<boolean> => {
    if (isRecordingRef.current) return false;
    const forTalk = talkLike;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      if (forTalk) talk.setNotice('micBlocked');
      return false;
    }

    audioChunksRef.current = [];
    const mediaRecorder = new MediaRecorder(stream);
    mediaRecorderRef.current = mediaRecorder;

    mediaRecorder.ondataavailable = ev => {
      if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
    };

    mediaRecorder.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      const talkAction = talkRecordingRef.current;
      talkRecordingRef.current = null;
      if (talkAction === 'discard') return;
      const mimeType = mediaRecorder.mimeType || 'audio/webm';
      const blob = new Blob(audioChunksRef.current, { type: mimeType });
      const transcript = voice.transcriptRef.current;
      const id = rec.addRecording(blob, transcript);
      if (talkAction === 'attach') talk.attachRecording(id);
    };

    mediaRecorder.start();
    voice.start(stream);
    recordingStartRef.current = Date.now();
    track('recording_started');
    isRecordingRef.current = true;
    setIsRecording(true);

    if (forTalk) {
      talkLockedRef.current = false;
      talk.begin(stream);
      // The finger already lifted (e.g. to answer the mic permission prompt):
      // lock the round so it keeps going until Done.
      if (!pointerDownRef.current) { talkLockedRef.current = true; talk.lock(); }
    }
    return true;
  };

  const doStopRecording = async () => {
    if (!isRecordingRef.current) return;
    isRecordingRef.current = false;
    const duration_ms = Date.now() - recordingStartRef.current;
    track('recording_stopped', { duration_ms });
    countersRef.current.recordings++;
    const transcript = (await voice.stop()) ?? '';
    if (talk.isLive()) {
      const kept = talk.finish(transcript);
      talkRecordingRef.current = kept ? 'attach' : 'discard';
      if (kept) countersRef.current.talks++;
      talkLockedRef.current = false;
      voice.clearTranscript();
    }
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  };

  const startRecording = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await doStartRecording();
  };

  const stopRecording = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await doStopRecording();
  };

  const toggleTalkPlayback = () => {
    const id = talk.result?.recordingId;
    if (id == null) return;
    rec.togglePlayback(id)({ stopPropagation() {} } as React.MouseEvent);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (panel !== null) return;
    if ((e.target as Element).closest('button, a, [role="button"]')) return;
    pointerDownRef.current = true;
    // A recording is already running (mic button, or a locked talk): no new hold.
    if (isRecordingRef.current) return;
    // Wake the shared AudioContext inside the gesture (iOS needs this) so the
    // talk meter can read the mic once recording starts.
    if (talkLike) { try { getAudioContext(); } catch { /* no audio */ } }
    pullStartYRef.current = e.clientY;
    swipeStartXRef.current = e.clientX;
    swipeDirRef.current = null;
    isPullingRef.current = false;
    pullYRef.current = 0;
    holdFiredRef.current = false;
    holdTimerRef.current = setTimeout(async () => {
      holdFiredRef.current = true;
      await doStartRecording();
    }, 300);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (panel !== null) return;
    // Only a pressed pointer can swipe or lock (a mouse hovering must not arm a swipe).
    if (!pointerDownRef.current) return;
    const deltaX = e.clientX - swipeStartXRef.current;
    const deltaY = e.clientY - pullStartYRef.current;

    // Talk: slide up while holding to lock the round, like a voice note.
    if (
      talkLike && holdFiredRef.current && isRecordingRef.current &&
      !talkLockedRef.current && deltaY < -70
    ) {
      talkLockedRef.current = true;
      talk.lock();
      try { navigator.vibrate?.(15); } catch { /* unsupported */ }
      return;
    }

    if (!swipeDirRef.current && (Math.abs(deltaX) > 8 || deltaY > 8)) {
      swipeDirRef.current = Math.abs(deltaX) > Math.abs(deltaY) * 1.2 ? 'h' : 'v';
      if (swipeDirRef.current === 'h') {
        if (holdTimerRef.current) { clearTimeout(holdTimerRef.current); holdTimerRef.current = null; }
      }
    }

    if (swipeDirRef.current === 'v' && deltaY > 15) {
      if (!isPullingRef.current) {
        if (holdTimerRef.current) { clearTimeout(holdTimerRef.current); holdTimerRef.current = null; }
        isPullingRef.current = true;
      }
      pullYRef.current = Math.min(deltaY, 120);
    }
  };

  const handlePointerUp = async (e: React.PointerEvent) => {
    pointerDownRef.current = false;
    if (panel !== null) return;
    if (holdTimerRef.current) { clearTimeout(holdTimerRef.current); holdTimerRef.current = null; }
    const heldToTalk = holdFiredRef.current;
    if (heldToTalk && isRecordingRef.current && !talkLockedRef.current) { await doStopRecording(); }

    // A hold in Talk mode is never also a swipe.
    if (talkLike && heldToTalk) {
      swipeDirRef.current = null;
      return;
    }

    const deltaX = e.clientX - swipeStartXRef.current;

    if (swipeDirRef.current === 'h' && Math.abs(deltaX) > 50) {
      holdFiredRef.current = true;
      swipeDirRef.current = null;
      if (deltaX > 0) doGenerate();
      else doGoBack();
      return;
    }

    swipeDirRef.current = null;

    if (isPullingRef.current) {
      isPullingRef.current = false;
      pullYRef.current = 0;
    }
  };

  const handlePointerCancel = async () => {
    pointerDownRef.current = false;
    if (holdTimerRef.current) { clearTimeout(holdTimerRef.current); holdTimerRef.current = null; }
    if (holdFiredRef.current && isRecordingRef.current && !talkLockedRef.current) { await doStopRecording(); }
    holdFiredRef.current = false;
    isPullingRef.current = false;
    pullYRef.current = 0;
    swipeDirRef.current = null;
  };

  // Login gate: require a (non-anonymous) Google sign-in before any content.
  if (auth.loading) {
    return <div className="h-dvh w-dvw bg-zinc-50 dark:bg-zinc-950" />;
  }
  if (!auth.isRegistered) {
    return <LoginScreen onSignIn={auth.signInGoogle} />;
  }

  return (
    <div
      dir={lang.direction}
      className={`relative h-dvh w-dvw overflow-hidden bg-zinc-50 dark:bg-zinc-950 transition-colors duration-700 select-none touch-none ${panel === null ? 'cursor-pointer' : 'cursor-default'}`}
      onClick={handleScreenClick}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <filter id="sketch" x="-25%" y="-25%" width="150%" height="150%">
            <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="4" seed="8" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.8" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>

      <TopBar mode={mode} onMenuSelect={handleMenuSelect} dimmed={panel === null && talkLike && talk.phase === 'talking'} />

      {panel === null && !talkLike && <div
        data-onb="pace"
        className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2"
        onClick={e => e.stopPropagation()}
      >
        <button
          onClick={e => { e.stopPropagation(); onFontSizeChange(Math.max(16, fontSize - 4)); }}
          className="rounded-full px-3 py-2 text-zinc-500 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-50 transition-colors duration-300"
          style={{ filter: 'url(#sketch)' }}
          aria-label="Decrease font size"
        >
          <span className="text-base font-semibold leading-none select-none">a</span>
        </button>
        <button
          onClick={e => { e.stopPropagation(); onFontSizeChange(Math.min(160, fontSize + 4)); }}
          className="rounded-full px-3 py-2 text-zinc-500 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-50 transition-colors duration-300"
          style={{ filter: 'url(#sketch)' }}
          aria-label="Increase font size"
        >
          <span className="text-2xl font-semibold leading-none select-none">A</span>
        </button>
      </div>}

      <AnimatePresence>
        {panel === null && contentMode === 'words' && words.map(word => (
          <WordItem key={word.id} word={word} fontSize={fontSize} centered={centeredWord} />
        ))}
        {panel === null && contentMode === 'twisters' && twister && (
          <TwisterItem
            key={twister.key}
            id={String(twister.key)}
            text={twister.entry.text}
            fontSize={fontSize}
            isDark={isDark}
          />
        )}
      </AnimatePresence>

      {panel === null && contentMode === 'talk' && talk.entry && (
        <TalkStage
          words={talk.entry.words}
          wordKey={talk.entry.key}
          shape={talk.shape}
          cue={talk.cue}
          phase={talk.phase}
          round={talk.round}
          seconds={talk.seconds}
          startedAt={talk.startedAt}
          locked={talk.locked}
          level={talk.level}
          result={talk.result}
          dailyCount={talk.dailyCount}
          offerShape={talk.offerShape}
          notice={talk.notice}
          micReady={talk.micReady}
          isPlaying={talk.result?.recordingId != null && rec.playingId === talk.result.recordingId}
          onCycleShape={() => talk.cycleShape()}
          onAcceptOffer={() => talk.offerShape && talk.cycleShape(talk.offerShape)}
          onAgain={() => talk.again()}
          onTogglePlay={toggleTalkPlayback}
          onDone={() => { void doStopRecording(); }}
          hideFooter={!onboarded}
          coach={coach.state}
          onCoach={runCoach}
          onAgainFix={againWithFix}
          onHearBetter={hearBetter}
          onUpgrade={() => openPaywall('app')}
          onFlagCoach={() => track('coach_flagged', { language: lang.code })}
          fixNote={talk.fixing ? fixNote : null}
          daily={talk.entry.daily}
          onShare={() => { void shareResult(); }}
          prompt={talk.entry.prompt}
          promptLabel={promptLabel}
          onLearn={() => { setLessonShape(talk.shape); track('lesson_opened', { shape: talk.shape, auto: false, screen: 'talk', language: lang.code }); }}
          nextLabel={talk.context !== 'words' ? lang.labels.studio.tapNext : undefined}
        />
      )}
      {panel === null && contentMode === 'talk' && lessonShape && (
        <LessonSheet shape={lessonShape} onClose={() => setLessonShape(null)} />
      )}

      {panel === null && contentMode === 'studio' && talk.entry && (
        <StudioStage
          talk={talk}
          gym={gym}
          onProgress={() => { setProgressOpen(true); track('progress_opened', { language: lang.code }); }}
          onContext={chooseContext}
          onNext={() => doGenerate()}
          isPlaying={talk.result?.recordingId != null && rec.playingId === talk.result.recordingId}
          onTogglePlay={toggleTalkPlayback}
          onDone={() => { void doStopRecording(); }}
          hideFooter={!onboarded}
          coach={coach.state}
          onCoach={runCoach}
          onAgainFix={againWithFix}
          onHearBetter={hearBetter}
          onUpgrade={() => openPaywall('app')}
          onFlagCoach={() => track('coach_flagged', { language: lang.code })}
          fixNote={talk.fixing ? fixNote : null}
          onShare={() => { void shareResult(); }}
        />
      )}

      {!talkLike && <TranscriptOverlay text={voice.transcript} onDismiss={voice.clearTranscript} />}

      {panel === null && !talkLike && <RecordingArea
        recordings={rec.recordings}
        isRecording={isRecording}
        playingId={rec.playingId}
        transcribingId={null}
        onToggleRecord={isRecording ? stopRecording : startRecording}
        onTogglePlayback={rec.togglePlayback}
        onRemove={rec.removeRecording}
        onSelect={rec.selectRecording}
      />}

      <TranscriptCard recording={rec.selectedRecording} onClose={rec.clearSelection} />

      {panel === null && !talkLike && <HintOverlay
        visible={(contentMode === 'words' && words.length === 0) || (contentMode === 'twisters' && twister === null)}
        fontSize={fontSize}
        isDark={isDark}
      />}

      {panel === null && !talkLike && <TimerBar
        timerEnabled={timerEnabled}
        toggleTimerEnabled={toggleTimerEnabled}
        timerKey={timerKey}
        duration={duration}
        isTimerRunning={isTimerRunning}
        onTimerStop={() => setIsTimerRunning(false)}
        onDurationChange={onDurationChange}
        mode={contentMode}
        onReplay={replayTwister}
        isTwisterPlaying={isTwisterPlaying}
      />}

      {panel === 'settings' && (
        <SettingsScreen
          isDark={isDark}
          onThemeToggle={() => setIsDark(v => !v)}
          isSoundEnabled={isSoundEnabled}
          onSoundToggle={() => setIsSoundEnabled(v => !v)}
          centeredWord={centeredWord}
          onCenteredWordToggle={() => setCenteredWord(!centeredWord)}
          maxWords={maxWords}
          onMaxWordsChange={onMaxWordsChange}
          isAdmin={isAdmin}
          onOpenDashboard={() => { window.location.href = '/admin'; }}
          onOpenPaywall={() => openPaywall('settings')}
          onReplayOnboarding={() => { setPanel(null); setOnboarded(false); }}
          isPremium={sub.isPremium}
          subscriptionEnd={sub.currentPeriodEnd}
          requestPending={subRequest.status === 'pending'}
          account={{
            isRegistered: auth.isRegistered,
            email: auth.user?.email,
            name: auth.user?.user_metadata?.full_name ?? auth.user?.user_metadata?.name,
            avatarUrl: auth.user?.user_metadata?.avatar_url ?? auth.user?.user_metadata?.picture,
            onLinkGoogle: auth.linkGoogle,
            onSignOut: auth.signOut,
          }}
        />
      )}

      {panel === 'about' && <AboutScreen />}

      {panel === 'practice' && (
        <TodayScreen
          gym={gym}
          recordings={rec.recordings}
          onStart={startMove}
          onSkill={practiseSkill}
          onIntro={() => setPanel('intro')}
          dailyWord={dailyWord}
          dailyNumber={daily}
          onDailyWord={openDailyWord}
          onPath={openPath}
        />
      )}
      {panel === 'voice' && <VoiceDrill gym={gym} onBack={() => setPanel('practice')} onNext={() => setPanel('practice')} />}
      {panel === 'scene' && (
        <ScenePanel key={sceneSkill} gym={gym} skill={sceneSkill} onBack={() => setPanel('practice')} onUpgrade={() => openPaywall('app')} />
      )}
      {panel === 'intro' && <IntroPanel gym={gym} onBack={() => setPanel(contentMode === 'studio' ? null : 'practice')} />}

      <AnimatePresence>
        {panel === null && contentMode === 'studio' && progressOpen && (
          <Sheet key="progress" label={lang.labels.practice.title} onClose={() => setProgressOpen(false)}>
            <TodayScreen
              variant="sheet"
              gym={gym}
              recordings={rec.recordings}
              onStart={openMove}
              onSkill={studioSkill}
              onIntro={() => { setProgressOpen(false); setPanel('intro'); }}
              dailyWord={dailyWord}
              dailyNumber={daily}
              onDailyWord={() => { setProgressOpen(false); chooseContext('words'); }}
              onPath={id => { setProgressOpen(false); chooseContext(id); }}
            />
          </Sheet>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {panel === 'paywall' && (
          <PaywallScreen
            onBack={closePaywall}
            requestStatus={subRequest.status}
            onSubmitted={subRequest.refresh}
          />
        )}
      </AnimatePresence>

      {!onboarded && panel === null && (
        <Onboarding
          onEnterStep={onboardingEnterStep}
          onDone={finishOnboarding}
        />
      )}
    </div>
  );
}
