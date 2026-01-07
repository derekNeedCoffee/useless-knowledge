// Home Screen - Main page showing random knowledge from Doubao AI
import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    StyleSheet,
    StatusBar,
    Text,
    ActivityIndicator,
    ScrollView,
    TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import FactCard from '../components/FactCard';
import {
    Knowledge,
    fetchRandomKnowledge,
    KNOWLEDGE_CATEGORIES_ZH,
    KNOWLEDGE_CATEGORIES_EN
} from '../services/api';
import { addFavorite, removeFavorite, isFavorite } from '../services/storage';
import { useLanguage } from '../contexts/LanguageContext';

export default function HomeScreen() {
    const { language, setLanguage, t } = useLanguage();
    const [knowledge, setKnowledge] = useState<Knowledge | null>(null);
    const [loading, setLoading] = useState(true);
    const [favorite, setFavorite] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedCategory, setSelectedCategory] = useState<string>('All');

    const currentCategories = language === 'zh' ? KNOWLEDGE_CATEGORIES_ZH : KNOWLEDGE_CATEGORIES_EN;
    const categories = [t('home.all'), ...currentCategories];

    const loadKnowledge = useCallback(async (category?: string, currentLang: 'en' | 'zh' = language) => {
        setLoading(true);
        setError(null);
        try {
            const targetCategory = (category === 'All' || category === '全部') ? undefined : category;
            const newKnowledge = await fetchRandomKnowledge(currentLang, targetCategory);
            setKnowledge(newKnowledge);
            // Check if this knowledge is already a favorite
            const isFav = await isFavorite(newKnowledge.id);
            setFavorite(isFav);
        } catch (err) {
            console.error('Error loading knowledge:', err);
            setError(currentLang === 'zh' ? '加载失败，请重试！' : 'Loading failed, please try again!');
        } finally {
            setLoading(false);
        }
    }, [language]);

    useEffect(() => {
        loadKnowledge(selectedCategory);
    }, [selectedCategory, language]); // Reload when category or language changes

    const handleToggleFavorite = async () => {
        if (!knowledge) return;
        try {
            if (favorite) {
                await removeFavorite(knowledge.id);
                setFavorite(false);
            } else {
                await addFavorite(knowledge);
                setFavorite(true);
            }
        } catch (err) {
            console.error('Error toggling favorite:', err);
        }
    };

    const handleCategorySelect = (category: string) => {
        setSelectedCategory(category);
    };

    const toggleLanguage = () => {
        const newLang = language === 'en' ? 'zh' : 'en';
        setLanguage(newLang);
        setSelectedCategory(newLang === 'zh' ? '全部' : 'All');
    };

    return (
        <LinearGradient
            colors={['#667eea', '#764ba2', '#f093fb']}
            style={styles.container}
        >
            <SafeAreaView style={styles.safeArea}>
                <StatusBar barStyle="light-content" />

                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity style={styles.langToggle} onPress={toggleLanguage}>
                        <Text style={styles.langToggleText}>{language === 'en' ? 'EN' : '中'}</Text>
                    </TouchableOpacity>
                    <Text style={styles.title}>{t('home.title')}</Text>
                    <Text style={styles.subtitle}>{t('home.subtitle')}</Text>
                </View>

                {/* Category Selector */}
                <View style={styles.categoryContainer}>
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.categoryScroll}
                    >
                        {categories.map((cat) => (
                            <TouchableOpacity
                                key={cat}
                                style={[
                                    styles.categoryChip,
                                    selectedCategory === cat && styles.categoryChipActive,
                                ]}
                                onPress={() => handleCategorySelect(cat)}
                            >
                                <Text
                                    style={[
                                        styles.categoryChipText,
                                        selectedCategory === cat && styles.categoryChipTextActive,
                                    ]}
                                >
                                    {cat}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>

                {/* Content */}
                <View style={styles.content}>
                    {loading && !knowledge ? (
                        <View style={styles.loadingContainer}>
                            <ActivityIndicator size="large" color="#fff" />
                            <Text style={styles.loadingText}>{t('home.loading')}</Text>
                        </View>
                    ) : error ? (
                        <View style={styles.errorContainer}>
                            <Text style={styles.errorEmoji}>😕</Text>
                            <Text style={styles.errorText}>{error}</Text>
                            <Text style={styles.errorHint}>{t('home.error_hint')}</Text>
                        </View>
                    ) : knowledge ? (
                        <FactCard
                            knowledge={knowledge}
                            isFavorite={favorite}
                            onToggleFavorite={handleToggleFavorite}
                            onRefresh={() => loadKnowledge(selectedCategory)}
                            isLoading={loading}
                        />
                    ) : null}
                </View>

                {/* Footer hint */}
                <View style={styles.footer}>
                    <Text style={styles.footerText}>{t('home.footer')}</Text>
                </View>
            </SafeAreaView>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    safeArea: {
        flex: 1,
    },
    header: {
        alignItems: 'center',
        paddingTop: 10,
        paddingBottom: 10,
        position: 'relative',
    },
    langToggle: {
        position: 'absolute',
        right: 20,
        top: 15,
        backgroundColor: 'rgba(255,255,255,0.25)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 15,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.4)',
        zIndex: 10,
    },
    langToggleText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: 'bold',
    },
    title: {
        fontSize: 26,
        fontWeight: 'bold',
        color: '#fff',
        textShadowColor: 'rgba(0,0,0,0.2)',
        textShadowOffset: { width: 1, height: 1 },
        textShadowRadius: 3,
    },
    subtitle: {
        fontSize: 14,
        color: 'rgba(255,255,255,0.8)',
        marginTop: 2,
    },
    categoryContainer: {
        paddingVertical: 10,
    },
    categoryScroll: {
        paddingHorizontal: 16,
        gap: 10,
    },
    categoryChip: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.3)',
    },
    categoryChipActive: {
        backgroundColor: '#fff',
        borderColor: '#fff',
    },
    categoryChipText: {
        color: '#fff',
        fontSize: 14,
        fontWeight: '600',
    },
    categoryChipTextActive: {
        color: '#764ba2',
    },
    content: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingContainer: {
        alignItems: 'center',
    },
    loadingText: {
        color: '#fff',
        marginTop: 16,
        fontSize: 16,
    },
    errorContainer: {
        alignItems: 'center',
        padding: 20,
    },
    errorEmoji: {
        fontSize: 48,
        marginBottom: 12,
    },
    errorText: {
        color: '#fff',
        fontSize: 16,
        textAlign: 'center',
    },
    errorHint: {
        color: 'rgba(255,255,255,0.7)',
        fontSize: 14,
        marginTop: 8,
        textAlign: 'center',
    },
    footer: {
        alignItems: 'center',
        paddingBottom: 100, // Make space for the floating tab bar
    },
    footerText: {
        color: 'rgba(255,255,255,0.7)',
        fontSize: 12,
    },
});
