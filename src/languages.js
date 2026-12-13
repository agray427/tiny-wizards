export const LANGUAGES = [
  { code: 'en', scryfall: 'en', name: 'English', english: 'English', dir: 'ltr' },
  { code: 'es', scryfall: 'es', name: 'Español', english: 'Spanish', dir: 'ltr' },
  { code: 'fr', scryfall: 'fr', name: 'Français', english: 'French', dir: 'ltr' },
  { code: 'de', scryfall: 'de', name: 'Deutsch', english: 'German', dir: 'ltr' },
  { code: 'it', scryfall: 'it', name: 'Italiano', english: 'Italian', dir: 'ltr' },
  { code: 'pt-BR', scryfall: 'pt', name: 'Português (Brasil)', english: 'Portuguese (Brazil)', dir: 'ltr' },
  { code: 'ja', scryfall: 'ja', name: '日本語', english: 'Japanese', dir: 'ltr' },
  { code: 'ko', scryfall: 'ko', name: '한국어', english: 'Korean', dir: 'ltr' },
  { code: 'ru', scryfall: 'ru', name: 'Русский', english: 'Russian', dir: 'ltr' },
  { code: 'zh-Hans', scryfall: 'zhs', name: '简体中文', english: 'Chinese (Simplified)', dir: 'ltr' },
  { code: 'zh-Hant', scryfall: 'zht', name: '繁體中文', english: 'Chinese (Traditional)', dir: 'ltr' },
];

export const languageInfo = (code) => LANGUAGES.find((l) => l.code === code) || null;
export const scryfallLang = (code) => languageInfo(code)?.scryfall || null;
