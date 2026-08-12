'use client';

import React, { createContext, useContext, ReactNode, useMemo, useEffect, useRef } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import type { Language, TranslationStrings } from '@/types';

// Import all locale files
import en from '@/locales/en.json';
import tr from '@/locales/tr.json';
import de from '@/locales/de.json';
import it from '@/locales/it.json';
import fr from '@/locales/fr.json';
import zh from '@/locales/zh.json';

const translations: Record<Language, TranslationStrings> = {
    en: en as TranslationStrings,
    tr: tr as TranslationStrings,
    de: de as TranslationStrings,
    it: it as TranslationStrings,
    fr: fr as TranslationStrings,
    zh: zh as TranslationStrings
};

interface LanguageContextType {
    language: Language;
    setLanguage: (language: Language) => void;
    t: TranslationStrings;
    availableLanguages: { code: Language; name: string }[];
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

interface LanguageProviderProps {
    children: ReactNode;
}

const availableLanguages: { code: Language; name: string }[] = [
    { code: 'en', name: 'English' },
    { code: 'tr', name: 'Türkçe' },
    { code: 'de', name: 'Deutsch' },
    { code: 'it', name: 'Italiano' },
    { code: 'fr', name: 'Français' },
    { code: 'zh', name: '中文' }
];

const LANGUAGE_STORAGE_KEY = 'json-formatter-language';

function isSupportedLanguage(value: string | null | undefined): value is Language {
    return value != null && availableLanguages.some(({ code }) => code === value);
}

/** useLocalStorage değerleri JSON.stringify'lı yazar; ham değeri aynı mantıkla çözer. */
function readStoredLanguage(): string | null {
    try {
        const rawValue = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
        if (rawValue === null) return null;
        try {
            return JSON.parse(rawValue) as string;
        } catch {
            return rawValue;
        }
    } catch {
        return null;
    }
}

export function LanguageProvider({ children }: LanguageProviderProps) {
    const [language, setLanguage] = useLocalStorage<Language>(LANGUAGE_STORAGE_KEY, 'en');
    const resolvedInitialLanguageRef = useRef(false);

    // Dil önceliği: ?lang= → localStorage → navigator.language → 'en'.
    // Statik export'ta hydration uyuşmazlığı yaratmamak için sadece mount sonrası çalışır.
    useEffect(() => {
        if (resolvedInitialLanguageRef.current) return;
        resolvedInitialLanguageRef.current = true;

        const queryLanguage = new URLSearchParams(window.location.search).get('lang');
        if (isSupportedLanguage(queryLanguage)) {
            setLanguage(queryLanguage);
            return;
        }

        // Kullanıcının kayıtlı tercihi tarayıcı dilini ezer.
        if (isSupportedLanguage(readStoredLanguage())) return;

        const browserLanguage = window.navigator.language?.slice(0, 2).toLowerCase();
        if (isSupportedLanguage(browserLanguage)) {
            setLanguage(browserLanguage);
        }
    }, [setLanguage]);

    // <html lang> etiketini aktif dille senkron tut.
    useEffect(() => {
        document.documentElement.lang = language;
    }, [language]);

    const t = useMemo(() => translations[language], [language]);

    return (
        <LanguageContext.Provider value={{ language, setLanguage, t, availableLanguages }}>
            {children}
        </LanguageContext.Provider>
    );
}

export function useLanguage() {
    const context = useContext(LanguageContext);
    if (context === undefined) {
        throw new Error('useLanguage must be used within a LanguageProvider');
    }
    return context;
}
