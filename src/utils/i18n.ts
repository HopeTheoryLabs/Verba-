import { EXTRA_UI_STRINGS } from './i18nExtraLocales';

export type UiLocale = 'en' | 'bn' | 'es' | 'ja' | 'ar';

export interface UiLocaleMeta {
  code: UiLocale;
  shortLabel: string;
  nativeName: string;
  englishName: string;
  dir: 'ltr' | 'rtl';
}

export const UI_LOCALES: readonly UiLocaleMeta[] = [
  { code: 'en', shortLabel: 'EN', nativeName: 'English', englishName: 'English', dir: 'ltr' },
  { code: 'bn', shortLabel: 'বাংলা', nativeName: 'বাংলা', englishName: 'Bengali', dir: 'ltr' },
  { code: 'es', shortLabel: 'ES', nativeName: 'Español', englishName: 'Spanish', dir: 'ltr' },
  { code: 'ja', shortLabel: '日本語', nativeName: '日本語', englishName: 'Japanese', dir: 'ltr' },
  { code: 'ar', shortLabel: 'العربية', nativeName: 'العربية', englishName: 'Arabic', dir: 'rtl' },
];

export const UI_LOCALE_STORAGE_KEY = 'verba_ui_locale_v1';

const VALID_UI_LOCALES = new Set<string>(UI_LOCALES.map((item) => item.code));

export function sanitizeUiLocale(value: unknown): UiLocale {
  return typeof value === 'string' && VALID_UI_LOCALES.has(value) ? (value as UiLocale) : 'en';
}

export function getUiLocaleMeta(locale: UiLocale): UiLocaleMeta {
  return UI_LOCALES.find((item) => item.code === locale) ?? UI_LOCALES[0];
}

export function getUiLocaleDir(locale: UiLocale): 'ltr' | 'rtl' {
  return getUiLocaleMeta(locale).dir;
}

export function readInitialUiLocale(): UiLocale {
  try {
    const saved = window.localStorage.getItem(UI_LOCALE_STORAGE_KEY);
    if (saved && VALID_UI_LOCALES.has(saved)) return saved as UiLocale;
  } catch {
    // Ignore storage access errors
  }
  return 'en';
}

export function applyUiLocaleToDocument(locale: UiLocale): void {
  if (typeof document === 'undefined') return;
  const meta = getUiLocaleMeta(locale);
  document.documentElement.lang = meta.code;
  document.documentElement.dir = meta.dir;
}

export interface UiStrings {
  nav: {
    speak: string;
    interpret: string;
    offline: string;
    signIn: string;
    signingIn: string;
    signOut: string;
    account: string;
    light: string;
    dark: string;
    switchToLight: string;
    switchToDark: string;
    skipToContent: string;
    dismiss: string;
    switchLocaleLabel: string;
    switchLocaleButton: string;
  };
  toneSpeed: {
    toneLabel: string;
    polite: string;
    casual: string;
    speedLabel: string;
    normalSpeed: string;
    slowSpeed: string;
    tonePoliteHint: string;
    toneCasualHint: string;
  };
  speak: {
    yourLanguage: string;
    theirLanguage: string;
    instantPairWith: string;
    tapToSpeak: string;
    signInToStart: string;
    offlineLiveOff: string;
    connecting: string;
    listening: string;
    listeningClosely: string;
    translating: string;
    speakingTranslation: string;
    replayingTranslation: string;
    orbSpeak: string;
    orbStop: string;
    orbSignIn: string;
    orbSigningIn: string;
    orbStarting: string;
    orbSpeaking: string;
    signInHelper: string;
    signInNotice: string;
    offlineHelper: string;
    autoDetectHelper: string;
    translateNow: string;
    stopVoice: string;
    openSavedPhrases: string;
    replay: string;
    stop: string;
    star: string;
    starred: string;
    pronunciationLabel: string;
    turnSingular: string;
    turnPlural: string;
    inThisConversation: string;
    openFullTranscript: string;
    fullInterpreter: string;
    offlinePacks: string;
    liveTag: string;
    scenariosHeading: string;
    scenariosSubheading: string;
    scenarioInterpretTitle: string;
    scenarioInterpretBody: string;
    scenarioInterpretCta: string;
    scenarioDualTitle: string;
    scenarioDualBody: string;
    scenarioDualCta: string;
    scenarioOfflineTitle: string;
    scenarioOfflineBody: string;
    scenarioOfflineCta: string;
  };
  interpret: {
    yourLanguage: string;
    theirLanguage: string;
    voice: string;
    whenToTranslate: string;
    dualView: string;
    offlineMode: string;
    online: string;
    hapticsOn: string;
    hapticsOff: string;
    notifySpeaker: string;
    downloadOfflinePacks: string;
    exportBtn: string;
    clearBtn: string;
    interpreterTitle: string;
    offlineUsingPacks: string;
    startHandsFree: string;
    stopHandsFree: string;
    connecting: string;
    hearing: string;
    speakLang: string;
    stopLang: string;
    mute: string;
    unmute: string;
    muted: string;
    liveConversation: string;
    emptyTitle: string;
    emptySubtitle: string;
    listen: string;
    copy: string;
    copied: string;
    flipDirection: string;
    flipping: string;
    deleteBtn: string;
    inputLabel: string;
    autoInput: string;
    typePlaceholderOffline: string;
    typePlaceholderOnline: string;
    translateBtn: string;
    translatingBtn: string;
    loadEarlier: string;
    loadingEarlier: string;
    exitDualView: string;
    swap: string;
    playAudio: string;
    stopAudio: string;
    dualReadyIn: string;
    dualTapStart: string;
  };
  phrasebook: {
    readyMadeTab: string;
    starredTab: string;
    tapToInsert: string;
    starredSubtitle: string;
    emptyStarredTitle: string;
    emptyStarredBody: string;
    playPhrase: string;
    insertPhrase: string;
    removeStar: string;
  };
  offline: {
    title: string;
    subtitle: string;
    offlineOn: string;
    useOfflineMode: string;
    regionalPacksTitle: string;
    regionalPacksSubtitle: string;
    added: string;
    add: string;
    savedPhrasesTitle: string;
    savedPhrasesSubtitle: string;
    searchPlaceholder: string;
    noPacksMessage: string;
    noMatchesMessage: string;
    showInInterpreter: string;
    categories: {
      all: string;
      medical: string;
      emergency: string;
      transit: string;
      dining: string;
      hotel: string;
    };
  };
  showCard: {
    title: string;
    openCard: string;
    close: string;
    flip180: string;
    sizeXl: string;
    sizeNormal: string;
    contrast: string;
  };
  exportMenu: {
    menuLabel: string;
    exportMd: string;
    exportTxt: string;
    exportCsv: string;
    exportJson: string;
    copyMarkdown: string;
    exportStarred: string;
  };
  signedOutTry: {
    eyebrow: string;
    testMic: string;
    stopMicTest: string;
    testBus: string;
    stopTestBus: string;
    tryPhrasesHeading: string;
    browseOffline: string;
  };
  usage: {
    starterPack: string;
    pilotPack: string;
    minutePack: string;
    dailyQuota: string;
    minutesShort: string;
    minutesLeft: string;
    expiresOn: string;
    resetsDailyUtc: string;
    exhaustedLabel: string;
    refreshUsage: string;
  };
  footer: {
    privacy: string;
    terms: string;
    dataControls: string;
    credits: string;
  };
}

const EN_STRINGS: UiStrings = {
  nav: {
    speak: 'Speak',
    interpret: 'Interpret',
    offline: 'Offline Packs',
    signIn: 'Sign in',
    signingIn: 'Signing in…',
    signOut: 'Sign out',
    account: 'Account',
    light: 'Light',
    dark: 'Dark',
    switchToLight: 'Switch to light mode',
    switchToDark: 'Switch to dark mode',
    skipToContent: 'Skip to content',
    dismiss: 'Dismiss',
    switchLocaleLabel: 'Interface language',
    switchLocaleButton: 'EN',
  },
  toneSpeed: {
    toneLabel: 'Tone',
    polite: 'Polite',
    casual: 'Casual',
    speedLabel: 'Replay',
    normalSpeed: '1×',
    slowSpeed: '0.8× Slow',
    tonePoliteHint: 'Respectful everyday phrasing',
    toneCasualHint: 'Relaxed, friendly phrasing',
  },
  speak: {
    yourLanguage: 'Your language',
    theirLanguage: 'Their language',
    instantPairWith: 'Instant pair with',
    tapToSpeak: 'Tap to speak',
    signInToStart: 'Sign in to start live voice',
    offlineLiveOff: 'Live voice is off while offline',
    connecting: 'Connecting hands-free audio…',
    listening: 'Listening',
    listeningClosely: 'Listening closely…',
    translating: 'Translating…',
    speakingTranslation: 'Speaking translation',
    replayingTranslation: 'Replaying translation',
    orbSpeak: 'Speak',
    orbStop: 'Stop',
    orbSignIn: 'Sign in',
    orbSigningIn: 'Signing in',
    orbStarting: 'Starting',
    orbSpeaking: 'Speaking',
    signInHelper: 'Sign in to enable live voice. Saved offline phrases remain available without an account.',
    signInNotice:
      'Live audio is processed by Google Gemini to provide translation. Verba saves conversation text to your account—not raw audio. History can be cleared at any time.',
    offlineHelper: 'Saved phrases remain available.',
    autoDetectHelper: 'Speak in either language. Verba identifies the active speaker automatically.',
    translateNow: 'Translate now',
    stopVoice: 'Stop voice',
    openSavedPhrases: 'Open saved phrases',
    replay: 'Replay',
    stop: 'Stop',
    star: 'Save phrase',
    starred: 'Saved',
    pronunciationLabel: 'Say it:',
    turnSingular: 'turn',
    turnPlural: 'turns',
    inThisConversation: 'in this conversation',
    openFullTranscript: 'Open full transcript',
    fullInterpreter: 'Full interpreter',
    offlinePacks: 'Offline Packs',
    liveTag: 'Live',
    scenariosHeading: 'Designed for real-world conversations',
    scenariosSubheading:
      'Move seamlessly between hands-free voice, face-to-face display, and offline phrases.',
    scenarioInterpretTitle: 'Complete conversation workspace',
    scenarioInterpretBody:
      'Access live transcripts, typed input, speaker notifications, and instant audio replay.',
    scenarioInterpretCta: 'Open Interpret',
    scenarioDualTitle: 'Face-to-face Dual-View',
    scenarioDualBody:
      'Rotate the upper panel 180° across a table or counter so both participants can read comfortably.',
    scenarioDualCta: 'Launch Dual-View',
    scenarioOfflineTitle: 'Offline phrase packs',
    scenarioOfflineBody:
      'Download essential medical, transit, dining, and hospitality phrases for low-signal or roaming-free travel.',
    scenarioOfflineCta: 'Browse Offline Packs',
  },
  interpret: {
    yourLanguage: 'Your language',
    theirLanguage: 'Their language',
    voice: 'Voice',
    whenToTranslate: 'When to translate',
    dualView: 'Dual-View',
    offlineMode: 'Offline Mode',
    online: 'Online',
    hapticsOn: 'Haptics On',
    hapticsOff: 'Haptics Off',
    notifySpeaker: 'Notify speaker',
    downloadOfflinePacks: 'Download offline packs',
    exportBtn: 'Export',
    clearBtn: 'Clear',
    interpreterTitle: 'Interpreter',
    offlineUsingPacks: 'Offline mode: showing matches from your saved language packs.',
    startHandsFree: 'Start hands-free',
    stopHandsFree: 'Stop hands-free',
    connecting: 'Connecting…',
    hearing: 'hearing',
    speakLang: 'Speak',
    stopLang: 'Stop',
    mute: 'Mute',
    unmute: 'Unmute',
    muted: 'Muted',
    liveConversation: 'Live Conversation',
    emptyTitle: 'Start speaking or enter text',
    emptySubtitle:
      'Translations appear here with voice playback, fullscreen show cards, and saved phrases.',
    listen: 'Listen',
    copy: 'Copy',
    copied: 'Copied',
    flipDirection: 'Flip direction',
    flipping: 'Flipping…',
    deleteBtn: 'Delete',
    inputLabel: 'Input:',
    autoInput: 'Auto',
    typePlaceholderOffline: 'Type a keyword, such as doctor…',
    typePlaceholderOnline: 'Type a phrase in either language…',
    translateBtn: 'Translate',
    translatingBtn: 'Translating…',
    loadEarlier: 'Load earlier turns',
    loadingEarlier: 'Loading earlier turns…',
    exitDualView: 'Exit Dual-View',
    swap: 'Swap',
    playAudio: 'Play audio',
    stopAudio: 'Stop audio',
    dualReadyIn: 'Ready in',
    dualTapStart: 'Tap Start hands-free, then speak',
  },
  phrasebook: {
    readyMadeTab: 'Ready-made',
    starredTab: 'Starred',
    tapToInsert: 'Tap to insert',
    starredSubtitle: 'Saved on this device for playback, display, or export',
    emptyStarredTitle: 'No saved phrases yet',
    emptyStarredBody:
      'Save a translated turn to add it to your personal phrasebook.',
    playPhrase: 'Play',
    insertPhrase: 'Insert',
    removeStar: 'Remove from saved phrases',
  },
  offline: {
    title: 'Offline Language Packs',
    subtitle:
      'Prepared phrases for medical, emergency, transit, dining, and hotel situations. Packs work without a network connection; free-form translation requires an internet connection.',
    offlineOn: 'Offline mode is on',
    useOfflineMode: 'Use offline mode',
    regionalPacksTitle: 'Regional language packs',
    regionalPacksSubtitle:
      'Store essential phrases on this device before flights or low-signal trips.',
    added: 'Added',
    add: 'Add',
    savedPhrasesTitle: 'Saved phrases',
    savedPhrasesSubtitle: 'Search the packs you added, then play a phrase or flash it fullscreen.',
    searchPlaceholder: 'Search allergy, passport, train…',
    noPacksMessage: 'Add a regional language pack on the left to unlock its offline phrases.',
    noMatchesMessage: 'No saved phrases match. Try another word or category.',
    showInInterpreter: 'Show in interpreter',
    categories: {
      all: 'All',
      medical: 'Medical',
      emergency: 'Emergency',
      transit: 'Transit',
      dining: 'Dining',
      hotel: 'Hotel',
    },
  },
  showCard: {
    title: 'Fullscreen Show Card',
    openCard: 'Show card',
    close: 'Close',
    flip180: 'Flip 180°',
    sizeXl: 'XL Type',
    sizeNormal: 'Normal Type',
    contrast: 'High Contrast',
  },
  exportMenu: {
    menuLabel: 'Export Format',
    exportMd: 'Markdown',
    exportTxt: 'Plain Text',
    exportCsv: 'CSV Spreadsheet',
    exportJson: 'Structured JSON',
    copyMarkdown: 'Copy Markdown',
    exportStarred: 'Export Starred',
  },
  signedOutTry: {
    eyebrow: 'Try now without signing in',
    testMic: 'Test Studio Mic',
    stopMicTest: 'Stop Mic Test',
    testBus: 'Test Tone Bus',
    stopTestBus: 'Stop Test Bus',
    tryPhrasesHeading: 'Instant offline phrases',
    browseOffline: 'Browse all packs',
  },
  usage: {
    starterPack: 'Starter Pack',
    pilotPack: 'Pilot Pack',
    minutePack: 'Minute Pack',
    dailyQuota: 'Daily',
    minutesShort: 'm',
    minutesLeft: 'min left',
    expiresOn: 'Expires',
    resetsDailyUtc: 'Resets 00:00 UTC',
    exhaustedLabel: '0 min left',
    refreshUsage: 'Refresh balance',
  },
  footer: {
    privacy: 'Privacy',
    terms: 'Terms',
    dataControls: 'Data & Privacy',
    credits: 'Open-Source Credits',
  },
};

const BN_STRINGS: UiStrings = {
  nav: {
    speak: 'বলুন',
    interpret: 'অনুবাদ',
    offline: 'অফলাইন প্যাক',
    signIn: 'সাইন ইন',
    signingIn: 'সাইন ইন হচ্ছে…',
    signOut: 'সাইন আউট',
    account: 'অ্যাকাউন্ট',
    light: 'লাইট',
    dark: 'ডার্ক',
    switchToLight: 'লাইট মোডে যান',
    switchToDark: 'ডার্ক মোডে যান',
    skipToContent: 'মূল অংশে যান',
    dismiss: 'বন্ধ করুন',
    switchLocaleLabel: 'ইন্টারফেসের ভাষা',
    switchLocaleButton: 'বাংলা',
  },
  toneSpeed: {
    toneLabel: 'ভঙ্গি',
    polite: 'ভদ্র',
    casual: 'ঘরোয়া',
    speedLabel: 'গতি',
    normalSpeed: '১×',
    slowSpeed: '০.৮× ধীর',
    tonePoliteHint: 'সম্মানজনক ও ভদ্র ভাষা',
    toneCasualHint: 'সহজ ও বন্ধুত্বপূর্ণ ভাষা',
  },
  speak: {
    yourLanguage: 'আপনার ভাষা',
    theirLanguage: 'তাঁদের ভাষা',
    instantPairWith: 'দ্রুত জুটি বাঁধুন:',
    tapToSpeak: 'কথা বলতে ট্যাপ করুন',
    signInToStart: 'লাইভ ভয়েস শুরু করতে সাইন ইন করুন',
    offlineLiveOff: 'অফলাইনে লাইভ ভয়েস বন্ধ আছে',
    connecting: 'হ্যান্ডস-ফ্রি অডিও যুক্ত হচ্ছে…',
    listening: 'শুনছে',
    listeningClosely: 'মনোযোগ দিয়ে শুনছে…',
    translating: 'অনুবাদ হচ্ছে…',
    speakingTranslation: 'অনুবাদ শোনানো হচ্ছে',
    replayingTranslation: 'আবার শোনানো হচ্ছে',
    orbSpeak: 'বলুন',
    orbStop: 'থামান',
    orbSignIn: 'সাইন ইন',
    orbSigningIn: 'সাইন ইন…',
    orbStarting: 'শুরু হচ্ছে',
    orbSpeaking: 'বলছে',
    signInHelper: 'লাইভ ভয়েসের জন্য উপরে সাইন ইন করুন · সংরক্ষিত বাক্য অফলাইনেও কাজ করে।',
    signInNotice:
      'লাইভ অডিও Google Gemini দিয়ে অনুবাদ হয়। Verba কেবল কথোপকথনের লেখা আপনার অ্যাকাউন্টে সংরক্ষণ করে, অডিও নয়। যেকোনো সময় মুছে ফেলতে পারবেন।',
    offlineHelper: 'আপনার সংরক্ষিত অফলাইন বাক্যগুলো এখন কাজ করবে।',
    autoDetectHelper: 'যেকোনো এক ভাষায় কথা বলুন। Verba নিজেই বুঝে নেবে কে কথা বলছে।',
    translateNow: 'এখনই অনুবাদ করুন',
    stopVoice: 'ভয়েস থামান',
    openSavedPhrases: 'সংরক্ষিত বাক্য খুলুন',
    replay: 'শুনুন',
    stop: 'থামান',
    star: 'সংরক্ষণ করুন',
    starred: 'সংরক্ষিত',
    pronunciationLabel: 'উচ্চারণ:',
    turnSingular: 'টি বাক্য',
    turnPlural: 'টি বাক্য',
    inThisConversation: 'এই কথোপকথনে',
    openFullTranscript: 'সম্পূর্ণ কথোপকথন দেখুন',
    fullInterpreter: 'সম্পূর্ণ অনুবাদক',
    offlinePacks: 'অফলাইন প্যাক',
    liveTag: 'লাইভ',
    scenariosHeading: 'বাস্তব কথোপকথনের জন্য তৈরি',
    scenariosSubheading:
      'হ্যান্ডস-ফ্রি ভয়েস, মুখোমুখি স্প্লিট স্ক্রিন এবং অফলাইন ট্রাভেল প্যাকের মধ্যে সহজেই সুইচ করুন।',
    scenarioInterpretTitle: 'সম্পূর্ণ অনুবাদ ডেস্ক',
    scenarioInterpretBody:
      'দীর্ঘ আলোচনার জন্য লাইভ ট্রান্সক্রিপ্ট, টাইপ করা অনুবাদ, সম্মতি কার্ড এবং এক-ট্যাপে অডিও রিপ্লে।',
    scenarioInterpretCta: 'অনুবাদ খুলুন',
    scenarioDualTitle: 'মুখোমুখি ডুয়াল-ভিউ',
    scenarioDualBody:
      'টেবিল বা কাউন্টারে উপরের অংশ ১৮০° ঘুরিয়ে নিন যাতে দুজনই একই সাথে স্বাভাবিকভাবে পড়তে পারেন।',
    scenarioDualCta: 'ডুয়াল-ভিউ চালু করুন',
    scenarioOfflineTitle: 'নেটওয়ার্ক-ছাড়া অফলাইন প্যাক',
    scenarioOfflineBody:
      'ফ্লাইট বা রোমিং-ছাড়া ভ্রমণের জন্য চিকিৎসা, যাতায়াত ও হোটেলের জরুরি বাক্য ফোনে সংরক্ষণ করুন।',
    scenarioOfflineCta: 'অফলাইন প্যাক দেখুন',
  },
  interpret: {
    yourLanguage: 'আপনার ভাষা',
    theirLanguage: 'তাঁদের ভাষা',
    voice: 'ভয়েস',
    whenToTranslate: 'অনুবাদের বিরতি',
    dualView: 'ডুয়াল-ভিউ',
    offlineMode: 'অফলাইন মোড',
    online: 'অনলাইন',
    hapticsOn: 'হ্যাপটিক্স চালু',
    hapticsOff: 'হ্যাপটিক্স বন্ধ',
    notifySpeaker: 'বক্তাকে জানান',
    downloadOfflinePacks: 'অফলাইন প্যাক ডাউনলোড করুন',
    exportBtn: 'এক্সপোর্ট',
    clearBtn: 'মুছুন',
    interpreterTitle: 'অনুবাদক',
    offlineUsingPacks: 'অফলাইন: আপনার ডাউনলোড করা প্যাকের বাক্য ব্যবহার হচ্ছে।',
    startHandsFree: 'হ্যান্ডস-ফ্রি শুরু করুন',
    stopHandsFree: 'হ্যান্ডস-ফ্রি থামান',
    connecting: 'যুক্ত হচ্ছে…',
    hearing: 'শোনা যাচ্ছে',
    speakLang: 'বলুন:',
    stopLang: 'থামান:',
    mute: 'মিউট',
    unmute: 'আনমিউট',
    muted: 'মিউট করা',
    liveConversation: 'লাইভ কথোপকথন',
    emptyTitle: 'কথা বলা শুরু করুন বা নিচে লিখুন',
    emptySubtitle:
      'তাৎক্ষণিক অনুবাদ, উচ্চারণ গাইড, পূর্ণ-স্ক্রিন শো কার্ড এবং পছন্দের বাক্য সংরক্ষণ এখানে দেখা যাবে।',
    listen: 'শুনুন',
    copy: 'কপি',
    copied: 'কপি হয়েছে',
    flipDirection: 'দিক বদলান',
    flipping: 'বদলানো হচ্ছে…',
    deleteBtn: 'মুছুন',
    inputLabel: 'ভাষা:',
    autoInput: 'স্বয়ংক্রিয়',
    typePlaceholderOffline: 'যেমন: doctor, passport লিখুন…',
    typePlaceholderOnline: 'যেকোনো এক ভাষায় লিখুন…',
    translateBtn: 'অনুবাদ',
    translatingBtn: 'অনুবাদ হচ্ছে…',
    loadEarlier: 'আগের কথোপকথন দেখুন',
    loadingEarlier: 'লোড হচ্ছে…',
    exitDualView: 'ডুয়াল-ভিউ বন্ধ করুন',
    swap: 'বদলান',
    playAudio: 'অডিও শুনুন',
    stopAudio: 'অডিও থামান',
    dualReadyIn: 'প্রস্তুত:',
    dualTapStart: 'হ্যান্ডস-ফ্রি শুরু করে কথা বলুন',
  },
  phrasebook: {
    readyMadeTab: 'প্রস্তুত বাক্য',
    starredTab: 'তারকাচিহ্নিত',
    tapToInsert: 'যোগ করতে ট্যাপ করুন',
    starredSubtitle: 'এই ডিভাইসে সংরক্ষিত · শুনুন, বড় কার্ডে দেখান বা এক্সপোর্ট করুন',
    emptyStarredTitle: 'এখনো কোনো বাক্য সংরক্ষিত নেই',
    emptyStarredBody:
      'যেকোনো অনুবাদের তারকা (★) আইকনে ট্যাপ করে আপনার ব্যক্তিগত ফ্রেজবুকে সংরক্ষণ করুন।',
    playPhrase: 'শুনুন',
    insertPhrase: 'যোগ করুন',
    removeStar: 'সংরক্ষিত তালিকা থেকে সরান',
  },
  offline: {
    title: 'অফলাইন ভাষা প্যাক',
    subtitle:
      'চিকিৎসা, জরুরি অবস্থা, যাতায়াত, খাবার ও হোটেলের প্রয়োজনীয় বাক্য। কোনো সিগন্যাল ছাড়াই কাজ করে। মুক্ত অনুবাদের জন্য ইন্টারনেট প্রয়োজন।',
    offlineOn: 'অফলাইন মোড চালু আছে',
    useOfflineMode: 'অফলাইন মোড চালু করুন',
    regionalPacksTitle: 'আঞ্চলিক ভাষা প্যাক',
    regionalPacksSubtitle:
      'ফ্লাইট বা দুর্বল নেটওয়ার্কে ভ্রমণের আগে দরকারি বাক্য এই ডিভাইসে সংরক্ষণ করুন।',
    added: 'যুক্ত আছে',
    add: 'যোগ করুন',
    savedPhrasesTitle: 'সংরক্ষিত বাক্যসমূহ',
    savedPhrasesSubtitle: 'আপনার যুক্ত করা প্যাক থেকে বাক্য খুঁজুন, শুনুন বা বড় কার্ডে দেখান।',
    searchPlaceholder: 'allergy, passport, train খুঁজুন…',
    noPacksMessage: 'অফলাইন বাক্য দেখতে বাম দিক থেকে একটি ভাষা প্যাক যোগ করুন।',
    noMatchesMessage: 'কোনো বাক্য পাওয়া যায়নি। অন্য শব্দ বা বিভাগ চেষ্টা করুন।',
    showInInterpreter: 'অনুবাদকে দেখান',
    categories: {
      all: 'সব',
      medical: 'চিকিৎসা',
      emergency: 'জরুরি',
      transit: 'যাতায়াত',
      dining: 'খাবার',
      hotel: 'হোটেল',
    },
  },
  showCard: {
    title: 'পূর্ণ-স্ক্রিন শো কার্ড',
    openCard: 'বড় কার্ড',
    close: 'বন্ধ করুন',
    flip180: '১৮০° ঘোরান',
    sizeXl: 'বড় লেখা',
    sizeNormal: 'সাধারণ লেখা',
    contrast: 'উচ্চ কনট্রাস্ট',
  },
  exportMenu: {
    menuLabel: 'এক্সপোর্ট ফরম্যাট',
    exportMd: 'Markdown',
    exportTxt: 'সাধারণ টেক্সট',
    exportCsv: 'CSV স্প্রেডশিট',
    exportJson: 'JSON ডেটা',
    copyMarkdown: 'Markdown কপি করুন',
    exportStarred: 'সংরক্ষিত এক্সপোর্ট',
  },
  signedOutTry: {
    eyebrow: 'সাইন ইন ছাড়াই এখনই পরীক্ষা করুন',
    testMic: 'মাইক টেস্ট করুন',
    stopMicTest: 'টেস্ট থামান',
    testBus: 'টেস্ট সিগন্যাল',
    stopTestBus: 'সিগন্যাল থামান',
    tryPhrasesHeading: 'তাৎক্ষণিক অফলাইন বাক্য',
    browseOffline: 'সব প্যাক দেখুন',
  },
  usage: {
    starterPack: 'স্টার্টার প্যাক',
    pilotPack: 'পাইলট প্যাক',
    minutePack: 'মিনিট প্যাক',
    dailyQuota: 'দৈনিক',
    minutesShort: 'মি',
    minutesLeft: 'মিনিট বাকি',
    expiresOn: 'মেয়াদ',
    resetsDailyUtc: 'রিসেট ০০:০০ UTC',
    exhaustedLabel: '০ মিনিট বাকি',
    refreshUsage: 'রিফ্রেশ করুন',
  },
  footer: {
    privacy: 'গোপনীয়তা',
    terms: 'শর্তাবলী',
    dataControls: 'ডেটা ও গোপনীয়তা',
    credits: 'ওপেন-সোর্স কৃতজ্ঞতা',
  },
};

export const UI_STRINGS: Record<UiLocale, UiStrings> = {
  en: EN_STRINGS,
  bn: BN_STRINGS,
  es: EXTRA_UI_STRINGS.es,
  ja: EXTRA_UI_STRINGS.ja,
  ar: EXTRA_UI_STRINGS.ar,
};
