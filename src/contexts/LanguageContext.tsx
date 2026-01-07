import React, { createContext, useContext, useState, ReactNode } from 'react';

type Language = 'en' | 'zh';

interface LanguageContextType {
    language: Language;
    setLanguage: (lang: Language) => void;
    t: (key: string) => string;
}

const translations: Record<string, Record<Language, string>> = {
    // Tab bar
    'tab.discover': { en: 'Discover', zh: '发现' },
    'tab.favorites': { en: 'Favorites', zh: '收藏' },

    // Home screen
    'home.title': { en: '🎲 Random Facts', zh: '🎲 随机知识' },
    'home.subtitle': { en: 'Learn something new every day!', zh: '每天学点新东西！' },
    'home.loading': { en: 'AI is generating facts for you...', zh: 'AI 正在为你生成有趣的知识...' },
    'home.error_hint': { en: 'Please check your network and try again', zh: '请检查网络连接后重试' },
    'home.footer': { en: 'Tap 🔄 for new facts • Tap ❤️ to save', zh: '点击 🔄 获取新知识 • 点击 ❤️ 收藏' },
    'home.all': { en: 'All', zh: '全部' },

    // Favorites screen
    'favorites.title': { en: '❤️ My Favorites', zh: '❤️ 我的收藏' },
    'favorites.count': { en: ' facts saved', zh: ' 条知识' },
    'favorites.empty': { en: 'No favorites yet!', zh: '还没有收藏哦！' },
    'favorites.empty_hint': { en: 'Tap ❤️ on the home screen to save facts', zh: '在首页点击 ❤️ 收藏喜欢的知识' },

    // Fact card
    'card.category': { en: 'Category', zh: '分类' },
    'card.trivia': { en: '🎯 Trivia', zh: '🎯 趣味问答' },
    'card.flip_answer': { en: 'Tap to reveal answer ➔', zh: '点击翻转查看答案 ➔' },
    'card.fun_fact': { en: '💫 Fun Fact', zh: '💫 趣味延伸' },
    'card.analysis': { en: ' Analysis', zh: '解读' },
    'card.back': { en: 'Back ➔', zh: '返回 ➔' },
    'card.answer': { en: 'Answer: ', zh: '答案是：' },
    'card.thinking': { en: 'AI is thinking...', zh: 'AI 正在组织措辞...' },
    'card.tell_more': { en: 'Tell me more ➔', zh: '我想知道更多 ➔' },
    'card.fetching': { en: 'Fetching more fun details...', zh: '查看更多有趣细节...' },
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
    const [language, setLanguage] = useState<Language>('en');

    const t = (key: string): string => {
        const translation = translations[key];
        if (!translation) {
            console.warn(`Missing translation for key: ${key}`);
            return key;
        }
        return translation[language];
    };

    return (
        <LanguageContext.Provider value={{ language, setLanguage, t }}>
            {children}
        </LanguageContext.Provider>
    );
}

export function useLanguage() {
    const context = useContext(LanguageContext);
    if (!context) {
        throw new Error('useLanguage must be used within a LanguageProvider');
    }
    return context;
}

export type { Language };
