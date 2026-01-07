// Favorites Screen - Display saved knowledge
import React, { useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { Knowledge } from '../services/api';
import { getFavorites, removeFavorite } from '../services/storage';
import { useLanguage } from '../contexts/LanguageContext';

// Category to emoji mapping
const categoryEmojis: Record<string, string> = {
    '科学与技术': '🔬',
    '历史与文明': '🏛️',
    '自然与动物': '🦋',
    '人体与健康': '🫀',
    '心理与认知': '🧠',
    '宇宙与天文': '🌌',
    '艺术与文化': '🎭',
    '数学与逻辑': '📐',
    '经济与社会': '🌍',
    '语言与文字': '📚',
};

export default function FavoritesScreen() {
    const { language, t } = useLanguage();
    const [favorites, setFavorites] = useState<Knowledge[]>([]);

    const loadFavorites = useCallback(async () => {
        const favs = await getFavorites();
        setFavorites(favs);
    }, []);

    // Reload favorites when screen comes into focus
    useFocusEffect(
        useCallback(() => {
            loadFavorites();
        }, [loadFavorites])
    );

    const handleRemove = async (knowledgeId: string) => {
        await removeFavorite(knowledgeId);
        setFavorites(prev => prev.filter(f => f.id !== knowledgeId));
    };

    const renderItem = ({ item, index }: { item: Knowledge; index: number }) => {
        // Alternate gradient colors for variety
        const gradients: [string, string][] = [
            ['#FF9A9E', '#FECFEF'],
            ['#A18CD1', '#FBC2EB'],
            ['#FFECD2', '#FCB69F'],
            ['#84FAB0', '#8FD3F4'],
            ['#A1C4FD', '#C2E9FB'],
        ];
        const colors = gradients[index % gradients.length];
        const emoji = categoryEmojis[item.category] || '💡';

        return (
            <LinearGradient colors={colors} style={styles.card}>
                <View style={styles.cardHeader}>
                    <Text style={styles.cardEmoji}>{emoji}</Text>
                    <Text style={styles.cardCategory}>{item.category}</Text>
                </View>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardContent} numberOfLines={4}>
                    {item.content}
                </Text>
                {item.funFact && (
                    <Text style={styles.funFact}>💫 {item.funFact}</Text>
                )}
                <TouchableOpacity
                    style={styles.removeButton}
                    onPress={() => handleRemove(item.id)}
                >
                    <Text style={styles.removeButtonText}>
                        {language === 'zh' ? '❌ 移除' : '❌ Remove'}
                    </Text>
                </TouchableOpacity>
            </LinearGradient>
        );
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
                    <Text style={styles.title}>{t('favorites.title')}</Text>
                    <Text style={styles.subtitle}>
                        {favorites.length}{t('favorites.count')}
                    </Text>
                </View>

                {/* Content */}
                {favorites.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyEmoji}>📚</Text>
                        <Text style={styles.emptyText}>{t('favorites.empty')}</Text>
                        <Text style={styles.emptyHint}>{t('favorites.empty_hint')}</Text>
                    </View>
                ) : (
                    <FlatList
                        data={favorites}
                        renderItem={renderItem}
                        keyExtractor={item => item.id}
                        contentContainerStyle={styles.list}
                        showsVerticalScrollIndicator={false}
                    />
                )}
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
        paddingTop: 20,
        paddingBottom: 16,
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        color: '#fff',
        textShadowColor: 'rgba(0,0,0,0.2)',
        textShadowOffset: { width: 1, height: 1 },
        textShadowRadius: 3,
    },
    subtitle: {
        fontSize: 16,
        color: 'rgba(255,255,255,0.8)',
        marginTop: 4,
    },
    list: {
        padding: 16,
        paddingBottom: 120,
    },
    card: {
        borderRadius: 20,
        padding: 18,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        elevation: 5,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 10,
    },
    cardEmoji: {
        fontSize: 18,
        marginRight: 8,
    },
    cardCategory: {
        fontSize: 13,
        color: '#6A5A7A',
        fontWeight: '600',
    },
    cardTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#3A3A3A',
        marginBottom: 8,
    },
    cardContent: {
        fontSize: 14,
        lineHeight: 22,
        color: '#4A4A4A',
    },
    funFact: {
        fontSize: 13,
        color: '#6A5A7A',
        marginTop: 10,
        fontStyle: 'italic',
    },
    removeButton: {
        alignSelf: 'flex-end',
        marginTop: 12,
        paddingVertical: 8,
        paddingHorizontal: 14,
        backgroundColor: 'rgba(255,255,255,0.8)',
        borderRadius: 20,
    },
    removeButtonText: {
        fontSize: 14,
        color: '#666',
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 40,
    },
    emptyEmoji: {
        fontSize: 64,
        marginBottom: 16,
    },
    emptyText: {
        fontSize: 22,
        fontWeight: 'bold',
        color: '#fff',
        marginBottom: 8,
    },
    emptyHint: {
        fontSize: 16,
        color: 'rgba(255,255,255,0.8)',
        textAlign: 'center',
    },
});
