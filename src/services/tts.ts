// Volcengine TTS Service (火山引擎语音合成 - 豆包语音)
// API Documentation: https://www.volcengine.com/docs/6561/79823

const TTS_CONFIG = {
    // Default voice
    VOICE_TYPE: 'BV700_streaming',
};

const TTS_API_URL = 'https://random-knowledge-backend.derektaotang.workers.dev/v1/tts';

/**
 * Generate speech audio from text using Volcengine TTS (via Cloudflare Proxy)
 * Returns base64 encoded audio data
 */
export async function synthesizeSpeech(text: string): Promise<string> {
    const reqid = Math.random().toString(36).substring(2, 15);

    // Volcengine TTS has a max character limit (~500 chars)
    // Truncate long text at sentence boundary
    const MAX_LENGTH = 450;
    let truncatedText = text;
    if (text.length > MAX_LENGTH) {
        // Find the last sentence ending before the limit
        const cutoff = text.substring(0, MAX_LENGTH);
        const lastPeriod = Math.max(
            cutoff.lastIndexOf('。'),
            cutoff.lastIndexOf('.'),
            cutoff.lastIndexOf('！'),
            cutoff.lastIndexOf('!'),
            cutoff.lastIndexOf('？'),
            cutoff.lastIndexOf('?')
        );
        if (lastPeriod > MAX_LENGTH * 0.5) {
            truncatedText = text.substring(0, lastPeriod + 1);
        } else {
            truncatedText = cutoff + '...';
        }
        console.log(`[TTS] Text truncated from ${text.length} to ${truncatedText.length} chars`);
    }

    const requestBody = {
        app: {
            cluster: 'volcano_tts', // appid and token will be injected by Worker
        },
        user: {
            uid: 'uid123',
        },
        audio: {
            voice_type: String(TTS_CONFIG.VOICE_TYPE),
            encoding: 'mp3',
            speed_ratio: 1.0,
            volume_ratio: 1.0,
            pitch_ratio: 1.0,
        },
        request: {
            reqid: String(reqid),
            text: String(truncatedText || ''),
            text_type: 'plain',
            operation: 'query',
        },
    };

    try {
        console.log('Sending TTS request to Worker for reqid:', String(reqid));
        const bodyString = JSON.stringify(requestBody);

        const response = await fetch(TTS_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                // Authorization is now handled by the Cloudflare Worker
            },
            body: bodyString,
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error('HTTP ' + response.status + ': ' + errorText);
        }

        const data = await response.json();

        if (data.code !== 3000) {
            console.error('TTS API logic error code:', data.code);
            throw new Error(String(data.message || 'TTS failed'));
        }

        return data.data;
    } catch (error: any) {
        const msg = error?.message || String(error);
        console.error('TTS synthesis exception:', msg);
        throw new Error(msg);
    }
}

/**
 * Available voice types for Chinese TTS
 */
export const VOICE_TYPES = {
    '豆包': 'BV700_streaming',
    '晓源': 'zh_female_tianmeixiaoyuan_moon_bigtts',
};

export function setVoiceType(voiceType: string) {
    TTS_CONFIG.VOICE_TYPE = voiceType;
}
