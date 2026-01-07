// Speech service using expo-speech for TTS
import * as Speech from 'expo-speech';

interface SpeakOptions {
    text: string;
    language?: string;
    pitch?: number;
    rate?: number;
    onStart?: () => void;
    onDone?: () => void;
    onError?: (error: Error) => void;
}

// Default speech settings
const DEFAULT_OPTIONS = {
    language: 'en-US',
    pitch: 1.0,
    rate: 0.9, // Slightly slower for better comprehension
};

/**
 * Speak text using TTS
 */
export async function speak({
    text,
    language = DEFAULT_OPTIONS.language,
    pitch = DEFAULT_OPTIONS.pitch,
    rate = DEFAULT_OPTIONS.rate,
    onStart,
    onDone,
    onError,
}: SpeakOptions): Promise<void> {
    try {
        // Stop any ongoing speech first
        await stop();

        Speech.speak(text, {
            language,
            pitch,
            rate,
            onStart,
            onDone,
            onError: (error) => {
                console.error('Speech error:', error);
                onError?.(error as Error);
            },
        });
    } catch (error) {
        console.error('Failed to speak:', error);
        throw error;
    }
}

/**
 * Stop current speech
 */
export async function stop(): Promise<void> {
    try {
        await Speech.stop();
    } catch (error) {
        console.error('Failed to stop speech:', error);
    }
}

/**
 * Check if currently speaking
 */
export async function isSpeaking(): Promise<boolean> {
    try {
        return await Speech.isSpeakingAsync();
    } catch (error) {
        console.error('Failed to check speaking status:', error);
        return false;
    }
}

/**
 * Get available voices
 */
export async function getVoices(): Promise<Speech.Voice[]> {
    try {
        return await Speech.getAvailableVoicesAsync();
    } catch (error) {
        console.error('Failed to get voices:', error);
        return [];
    }
}
