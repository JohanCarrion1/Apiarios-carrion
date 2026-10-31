import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { loadPreferencias, savePreferencia } from '../utils/storage';
import { onFirestoreHydrated } from '../services/firestoreSync';
import { auth } from '../lib/firebase';
import { translations, Language, TranslationKey } from '../i18n/translations';
import { activarTraduccion, desactivarTraduccion } from '../i18n/runtimeTranslator';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('language');
    return (saved === 'en' || saved === 'es') ? saved : 'es';
  });

  const [uid, setUid] = useState<string | undefined>(() => auth?.currentUser?.uid);
  useEffect(() => {
    if (!auth || typeof auth.onAuthStateChanged !== 'function') return;
    return auth.onAuthStateChanged((u) => setUid(u?.uid));
  }, []);

  useEffect(() => {
    if (!uid) return;
    const aplicar = () => {
      const guardado = loadPreferencias(uid).language;
      if (guardado === 'en' || guardado === 'es') setLanguageState(guardado);
      else savePreferencia('language', (localStorage.getItem('language') === 'en' ? 'en' : 'es'), uid);
    };
    aplicar();
    return onFirestoreHydrated((id) => { if (id === uid) aplicar(); });
  }, [uid]);

  useEffect(() => {
    localStorage.setItem('language', language);
    document.documentElement.lang = language;
    if (language === 'en') activarTraduccion();
    else desactivarTraduccion();
  }, [language]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    if (uid) savePreferencia('language', lang, uid);
  };

  const t = (key: TranslationKey): string => {
    return translations[language][key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useTranslation must be used within LanguageProvider');
  }
  return context;
}
