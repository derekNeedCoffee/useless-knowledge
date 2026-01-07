// Device ID Service - Generates and stores a unique device identifier
import AsyncStorage from '@react-native-async-storage/async-storage';

const DEVICE_ID_KEY = '@random_knowledge:device_id';

let cachedDeviceId: string | null = null;

/**
 * Generate a UUID v4 using pure JavaScript (no native dependencies)
 */
function generateUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

/**
 * Get or create a unique device identifier
 * This ID is used for rate limiting on the backend
 */
export async function getDeviceId(): Promise<string> {
    // Return cached ID if available
    if (cachedDeviceId) {
        console.log('[DeviceID] Using cached ID:', cachedDeviceId);
        return cachedDeviceId;
    }

    try {
        // Try to get existing ID from storage
        const storedId = await AsyncStorage.getItem(DEVICE_ID_KEY);
        if (storedId) {
            console.log('[DeviceID] Loaded from storage:', storedId);
            cachedDeviceId = storedId;
            return storedId;
        }

        // Generate new UUID
        const newId = generateUUID();
        console.log('[DeviceID] Generated new ID:', newId);
        await AsyncStorage.setItem(DEVICE_ID_KEY, newId);
        cachedDeviceId = newId;
        return newId;
    } catch (error) {
        // Fallback: generate a temporary ID if storage fails
        console.warn('[DeviceID] Storage failed, using temp ID:', error);
        const tempId = `temp-${Date.now()}-${Math.random().toString(36).substring(2)}`;
        cachedDeviceId = tempId;
        return tempId;
    }
}

/**
 * Clear the device ID (for testing/debugging)
 */
export async function clearDeviceId(): Promise<void> {
    cachedDeviceId = null;
    await AsyncStorage.removeItem(DEVICE_ID_KEY);
}
