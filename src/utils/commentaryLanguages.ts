export interface CommentaryLanguageOption {
  id: string;
  label: string;
  nativeLabel: string;
}

export const COMMENTARY_LANGUAGES: readonly CommentaryLanguageOption[] = [
  { id: 'English', label: 'English', nativeLabel: 'English' },
  { id: 'Hinglish', label: 'Hinglish', nativeLabel: 'Hinglish' },
  { id: 'Hindi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { id: 'Marathi', label: 'Marathi', nativeLabel: 'मराठी' },
  { id: 'Gujarati', label: 'Gujarati', nativeLabel: 'ગુજરાતી' },
  { id: 'Bengali', label: 'Bengali', nativeLabel: 'বাংলা' },
  { id: 'Tamil', label: 'Tamil', nativeLabel: 'தமிழ்' },
  { id: 'Telugu', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { id: 'Kannada', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { id: 'Malayalam', label: 'Malayalam', nativeLabel: 'മലയാളം' },
  { id: 'Punjabi', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ' },
  { id: 'Odia', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ' },
  { id: 'Assamese', label: 'Assamese', nativeLabel: 'অসমীয়া' },
  { id: 'Urdu', label: 'Urdu', nativeLabel: 'اردو' },
  { id: 'Sanskrit', label: 'Sanskrit', nativeLabel: 'संस्कृतम्' },
  { id: 'Konkani', label: 'Konkani', nativeLabel: 'कोंकणी' },
  { id: 'Maithili', label: 'Maithili', nativeLabel: 'मैथिली' },
  { id: 'Dogri', label: 'Dogri', nativeLabel: 'डोगरी' },
  { id: 'Bodo', label: 'Bodo', nativeLabel: 'बड़ो' },
  { id: 'Kashmiri', label: 'Kashmiri', nativeLabel: 'कॉशुर' },
  { id: 'Manipuri', label: 'Manipuri', nativeLabel: 'মৈতৈলোন্' },
  { id: 'Nepali', label: 'Nepali', nativeLabel: 'नेपाली' },
  { id: 'Santali', label: 'Santali', nativeLabel: 'ᱥᱟᱱᱛᱟᱲᱤ' },
  { id: 'Sindhi', label: 'Sindhi', nativeLabel: 'سنڌي' },
] as const;

export const COMMENTARY_LANG_STORAGE_KEY = 'pavilion_ai_commentary_lang';

export function getSavedCommentaryLanguage(): string {
  try {
    const saved = window.localStorage.getItem(COMMENTARY_LANG_STORAGE_KEY);
    if (saved && COMMENTARY_LANGUAGES.some((l) => l.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'English';
}

export function saveCommentaryLanguage(langId: string): void {
  try {
    window.localStorage.setItem(COMMENTARY_LANG_STORAGE_KEY, langId);
  } catch {
    // Ignore storage errors
  }
}
