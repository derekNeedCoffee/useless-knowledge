// Storage service for managing favorites using AsyncStorage
// Updated to support Knowledge interface
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Knowledge } from './api';

const FAVORITES_KEY = '@random_knowledge_favorites';

export async function getFavorites(): Promise<Knowledge[]> {
    try {
        const jsonValue = await AsyncStorage.getItem(FAVORITES_KEY);
        return jsonValue != null ? JSON.parse(jsonValue) : [];
    } catch (error) {
        console.error('Error getting favorites:', error);
        return [];
    }
}

export async function addFavorite(knowledge: Knowledge): Promise<void> {
    try {
        const favorites = await getFavorites();
        // Check if already exists
        if (favorites.some(f => f.id === knowledge.id)) {
            return;
        }
        favorites.unshift(knowledge); // Add to beginning
        await AsyncStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch (error) {
        console.error('Error adding favorite:', error);
        throw error;
    }
}

export async function removeFavorite(knowledgeId: string): Promise<void> {
    try {
        const favorites = await getFavorites();
        const filtered = favorites.filter(f => f.id !== knowledgeId);
        await AsyncStorage.setItem(FAVORITES_KEY, JSON.stringify(filtered));
    } catch (error) {
        console.error('Error removing favorite:', error);
        throw error;
    }
}

export async function isFavorite(knowledgeId: string): Promise<boolean> {
    try {
        const favorites = await getFavorites();
        return favorites.some(f => f.id === knowledgeId);
    } catch (error) {
        console.error('Error checking favorite:', error);
        return false;
    }
}
