import type { Twister } from '../twisters';
import type { ShapeId } from '../talk';
import type { SkillId, SkillGroup, VoiceDrillId } from '../gym';
import type { PathId } from '../paths';

export type LanguageDirection = 'ltr' | 'rtl';
export type WordDifficulty = 'easy' | 'medium' | 'hard';
export type LanguageCode = 'en' | 'ar';

export interface LanguageLabels {
  nav: {
    words: string;
    twisters: string;
    talk: string;
    tapMe: string;
  };
  settings: {
    title: string;
    preferences: string;
    language: string;
    tapToCycle: string;
    tapToClose: string;
    theme: string;
    themeLight: string;
    themeDark: string;
    sound: string;
    soundOn: string;
    soundOff: string;
    fontSize: string;
    wordsOnScreen: string;
    wordDisplay: string;
    wordCentered: string;
    wordRandom: string;
    timer: string;
    tutorial: string;
    replay: string;
    on: string;
    off: string;
    admin: string;
    dashboard: string;
    plan: string;
    planFree: string;
    planPremium: string;
    planExpires: string;
    planPending: string;
  };
  premium: {
    eyebrow: string;
    title: string;
    features: string[];
    yearly: string;
    yearlyPrice: string;
    monthly: string;
    monthlyPrice: string;
    perMonth: string;
    save: string;
    startTrial: string;
    trialNote: string;
    restore: string;
    subscribe: string;
    processing: string;
  };
  manualPay: {
    payTitle: string;
    payBody: string;
    amountLabel: string;
    sendTo: string;
    copy: string;
    copied: string;
    walletUsed: string;
    instapay: string;
    vodafoneCash: string;
    uploadProof: string;
    changeImage: string;
    submit: string;
    submitting: string;
    submitError: string;
    pendingTitle: string;
    pendingBody: string;
    rejectedNote: string;
  };
  onboarding: {
    skip: string;
    next: string;
    back: string;
    start: string;
    steps: {
      eyebrow?: string;
      title: string;
      body: string;
      how?: string;
      mode?: 'words' | 'twisters' | 'talk';
      icon?: 'spark' | 'words' | 'twisters' | 'talk' | 'mic' | 'controls' | 'text' | 'timer';
      accent?: 'zinc' | 'sky' | 'emerald' | 'violet' | 'amber' | 'rose';
      /** When set, the step highlights the real on-screen control carrying this `data-onb` value. */
      spotlight?: 'modes' | 'record' | 'timer' | 'pace';
    }[];
  };
  about: {
    createdBy: string;
    appName: string;
    bioSubtitle: string;
    appTagline: string;
    appDescription: string;
    bioText: string;
    tapToClose: string;
  };
  account: {
    title: string;
    loginPrompt: string;
    syncCta: string;
    syncDescription: string;
    emailPlaceholder: string;
    continueWithEmail: string;
    continueWithGoogle: string;
    checkEmail: string;
    signedInAs: string;
    guest: string;
    signOut: string;
  };
  talk: {
    /** Idle hint under the word. */
    hold: string;
    /** Shown before the first talk: the browser asks for the mic on the first hold. */
    micFirst: string;
    micBlocked: string;
    /** Shown when a hold was too short to count. */
    holdLonger: string;
    slideToLock: string;
    done: string;
    again: string;
    play: string;
    stop: string;
    newWord: string;
    round: string;
    /** Seconds suffix, e.g. "45s". */
    seconds: string;
    time: string;
    pace: string;
    pause: string;
    pauses: string;
    pausesPerMin: string;
    melody: string;
    faster: string;
    smoother: string;
    keepGoing: string;
    /** "Ready for {shape}?" */
    readyFor: string;
    share: string;
    copied: string;
    shapes: Record<ShapeId, { name: string; starters: string[] }>;
  };
  coach: {
    /** Button under a Talk result. */
    cta: string;
    listening: string;
    title: string;
    showFix: string;
    betterPhrase: string;
    hearBetter: string;
    againFix: string;
    againFaster: string;
    /** Shown above the next round: "This time:" + the fix. */
    thisTime: string;
    aiNote: string;
    notSaid: string;
    premium: string;
    upgrade: string;
    limit: string;
    signIn: string;
    unavailable: string;
    tooShort: string;
  };
  gym: {
    day: string;
    wordOfDay: string;
    talkAboutIt: string;
    paths: string;
    pathNames: Record<PathId, string>;
    pathDesc: Record<PathId, string>;
    /** "Day {d} of {n}" */
    dayOf: string;
    boss: string;
    leave: string;
    pathDone: string;
    pathToday: string;
    continue: string;
    allDone: string;
    moves: { voice: string; talk: string; scene: string };
    missionTitle: string;
    missions: Record<SkillId, string>;
    missionAsk: string;
    yes: string;
    notYet: string;
    missionsDone: string;
    skillsTitle: string;
    groups: Record<SkillGroup, string>;
    skills: Record<SkillId, string>;
    locked: string;
    back: string;
    next: string;
    tapToSpeak: string;
    micBlocked: string;
    voiceTitle: string;
    drills: Record<VoiceDrillId, { name: string; how: string }>;
    melody: string;
    pause: string;
    ending: string;
    flat: string;
    lively: string;
    landsDown: string;
    goesUp: string;
    noPause: string;
    pass: string;
    notYet2: string;
    tryAgain: string;
    sceneTitle: string;
    replay: string;
    listening: string;
    sounded: string;
    strongReply: string;
    selfCheck: string;
    introTitle: string;
    introPrompt: string;
    introCta: string;
    introAgain: string;
    introSaved: string;
    introFirst: string;
    introNow: string;
    introNext: string;
  };
  practice: {
    title: string;
    dayStreak: string;
    bestStreak: string;
    weekdayLetters: string[];
    words: string;
    talks: string;
    practiced: string;
    clips: string;
    recent: string;
    empty: string;
  };
  ui: {
    noTranscript: string;
  };
  /** The one-screen practice studio and the framework lessons. */
  studio: {
    /** Context chip for random words. */
    words: string;
    how: string;
    useFor: string;
    example: string;
    hear: string;
    stopHear: string;
    tryIt: string;
    pick: string;
    /** Marks the framework that fits this prompt best. */
    best: string;
    next: string;
    /** Bottom hint after a result: tap for the next prompt. */
    tapNext: string;
    pathDone: string;
    close: string;
    /** Exercise chips and pickers. */
    voice: string;
    scenes: string;
    pickDrill: string;
    pickSkill: string;
    /** What a pass looks like, per voice drill. */
    voiceAim: Record<VoiceDrillId, string>;
    /** Label for the daily-set dots (Voice · Talk · Scene). */
    todaySet: string;
    /** Per framework: what it is, when to use it, short beat names, one tip per beat, an example. */
    learn: Record<ShapeId, { what: string; when: string; beats: string[]; steps: string[]; example: { topic: string; lines: string[] } }>;
  };
}

export interface LanguageConfig {
  code: string;
  name: string;
  nativeName: string;
  direction: LanguageDirection;
  speechRecognitionCode: string;
  labels: LanguageLabels;
  generateWord: (opts?: { difficulty?: WordDifficulty }) => string;
  /** Words that are easy to talk about (mostly nouns), by difficulty. Used by Talk mode. */
  generateTalkWord: (difficulty: WordDifficulty) => string;
  /** The same word for everyone on a given day (Wordle-style), from a stable seed. */
  dailyWord: (seed: number) => string;
  /** Average syllables per word, to estimate pace from audio when there is no transcript. */
  syllablesPerWord: number;
  // Undefined means fall back to English content
  twisters?: Twister[];
}

const LANGUAGES: Record<string, LanguageConfig> = {};

export function registerLanguage(config: LanguageConfig): void {
  LANGUAGES[config.code] = config;
}

export function getLanguage(code: string): LanguageConfig {
  return LANGUAGES[code] ?? LANGUAGES['en'];
}

export function getAllLanguages(): LanguageConfig[] {
  return Object.values(LANGUAGES);
}
