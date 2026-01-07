/**
 * Random Knowledge Backend - Cloudflare Worker
 * 
 * Features:
 * 1. Proxies Doubao AI requests (injects API key)
 * 2. Proxies Volcengine TTS requests (injects credentials)
 * 3. Rate limiting using KV (50 requests/day per device)
 * 
 * Setup Instructions:
 * 1. Create a KV namespace in Cloudflare dashboard called "RATE_LIMIT"
 * 2. Bind it to this worker with variable name "RATE_LIMIT"
 * 3. Set the following secrets:
 *    - DOUBAO_API_KEY: Your Doubao API key
 *    - TTS_ACCESS_TOKEN: Volcengine TTS access token
 *    - TTS_APP_ID: Volcengine TTS app ID
 */

const DAILY_LIMIT = 50; // Max requests per device per day

export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        // Handle CORS preflight
        if (request.method === 'OPTIONS') {
            return new Response(null, {
                headers: {
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
                    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Device-ID',
                },
            });
        }

        // Route requests
        if (url.pathname === '/v1/chat/completions') {
            return handleDoubaoRequest(request, env);
        } else if (url.pathname === '/v1/tts') {
            return handleTTSRequest(request, env);
        } else if (url.pathname === '/v1/usage') {
            return handleUsageCheck(request, env);
        } else if (url.pathname === '/privacy-policy' || url.pathname === '/privacy') {
            return handlePrivacyPolicy();
        }

        return new Response('Not Found', { status: 404 });
    },
};

/**
 * Check and update rate limit for a device
 * Returns { allowed: boolean, remaining: number, resetTime: string }
 */
async function checkRateLimit(deviceId, env) {
    if (!deviceId || !env.RATE_LIMIT) {
        // If no device ID or KV not configured, allow request but log warning
        console.warn('Rate limiting not configured properly');
        return { allowed: true, remaining: DAILY_LIMIT, resetTime: null };
    }

    // Get today's date as key suffix (UTC)
    const today = new Date().toISOString().split('T')[0];
    const key = `usage:${deviceId}:${today}`;

    try {
        // Get current usage
        const currentUsage = await env.RATE_LIMIT.get(key);
        const count = currentUsage ? parseInt(currentUsage, 10) : 0;

        if (count >= DAILY_LIMIT) {
            return {
                allowed: false,
                remaining: 0,
                resetTime: getNextDayUTC()
            };
        }

        // Increment usage (expires after 48 hours to auto-cleanup)
        await env.RATE_LIMIT.put(key, String(count + 1), { expirationTtl: 172800 });

        return {
            allowed: true,
            remaining: DAILY_LIMIT - count - 1,
            resetTime: null
        };
    } catch (error) {
        console.error('Rate limit check failed:', error);
        // On error, allow request to avoid blocking users
        return { allowed: true, remaining: DAILY_LIMIT, resetTime: null };
    }
}

function getNextDayUTC() {
    const tomorrow = new Date();
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    tomorrow.setUTCHours(0, 0, 0, 0);
    return tomorrow.toISOString();
}

async function handleDoubaoRequest(request, env) {
    const deviceId = request.headers.get('X-Device-ID');

    // Check rate limit
    const { allowed, remaining, resetTime } = await checkRateLimit(deviceId, env);

    if (!allowed) {
        return new Response(
            JSON.stringify({
                error: 'Rate limit exceeded',
                message: '今日请求次数已用完，请明天再来！',
                resetTime
            }),
            {
                status: 429,
                headers: {
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*',
                    'X-RateLimit-Remaining': '0',
                    'X-RateLimit-Reset': resetTime,
                },
            }
        );
    }

    // Forward request to Doubao API
    const body = await request.json();

    const response = await fetch('https://ark.cn-beijing.volces.com/api/v3/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${env.DOUBAO_API_KEY}`,
        },
        body: JSON.stringify(body),
    });

    const data = await response.json();

    return new Response(JSON.stringify(data), {
        status: response.status,
        headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'X-RateLimit-Remaining': String(remaining),
        },
    });
}

async function handleTTSRequest(request, env) {
    const body = await request.json();

    // Inject credentials
    const enrichedBody = {
        ...body,
        app: {
            ...body.app,
            appid: env.TTS_APP_ID,
            token: env.TTS_ACCESS_TOKEN,
        },
    };

    const response = await fetch('https://openspeech.bytedance.com/api/v1/tts', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer;${env.TTS_ACCESS_TOKEN}`,
        },
        body: JSON.stringify(enrichedBody),
    });

    const data = await response.json();

    return new Response(JSON.stringify(data), {
        status: response.status,
        headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
        },
    });
}

async function handleUsageCheck(request, env) {
    const deviceId = request.headers.get('X-Device-ID');

    if (!deviceId || !env.RATE_LIMIT) {
        return new Response(
            JSON.stringify({ used: 0, limit: DAILY_LIMIT, remaining: DAILY_LIMIT }),
            {
                headers: {
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*',
                }
            }
        );
    }

    const today = new Date().toISOString().split('T')[0];
    const key = `usage:${deviceId}:${today}`;

    const currentUsage = await env.RATE_LIMIT.get(key);
    const used = currentUsage ? parseInt(currentUsage, 10) : 0;

    return new Response(
        JSON.stringify({
            used,
            limit: DAILY_LIMIT,
            remaining: Math.max(0, DAILY_LIMIT - used)
        }),
        {
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*',
            }
        }
    );
}

function handlePrivacyPolicy() {
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Privacy Policy - Random Knowledge</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            max-width: 800px;
            margin: 0 auto;
            padding: 40px 20px;
            line-height: 1.8;
            color: #333;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
        }
        .container {
            background: white;
            padding: 40px;
            border-radius: 20px;
            box-shadow: 0 10px 40px rgba(0,0,0,0.2);
        }
        h1 { color: #764ba2; border-bottom: 3px solid #764ba2; padding-bottom: 15px; }
        h2 { color: #667eea; margin-top: 30px; }
        .last-updated { color: #888; font-size: 14px; }
        a { color: #764ba2; }
    </style>
</head>
<body>
    <div class="container">
        <h1>🎲 Random Knowledge - Privacy Policy</h1>
        <p class="last-updated">Last Updated: January 7, 2026</p>

        <h2>1. Introduction</h2>
        <p>Welcome to Random Knowledge. We respect your privacy and are committed to protecting your personal data.</p>

        <h2>2. Information We Collect</h2>
        <p><strong>Device Identifier:</strong> We generate a random, anonymous device identifier to prevent abuse. This ID cannot identify you.</p>
        <p><strong>Usage Data:</strong> We track AI requests per day for rate limiting. Data is deleted after 48 hours.</p>
        <p><strong>Local Data:</strong> Favorites are stored locally on your device only.</p>

        <h2>3. Information We Do NOT Collect</h2>
        <ul>
            <li>Personal information (name, email, phone)</li>
            <li>Location data</li>
            <li>Contact lists</li>
            <li>Photos or media</li>
            <li>Browsing history</li>
        </ul>

        <h2>4. How We Use Information</h2>
        <p>The anonymous device identifier is solely for preventing abuse and enforcing daily usage limits (50 requests/day).</p>

        <h2>5. Third-Party Services</h2>
        <ul>
            <li><strong>Doubao AI (ByteDance)</strong> - Content generation</li>
            <li><strong>Volcengine TTS</strong> - Text-to-speech</li>
            <li><strong>Cloudflare Workers</strong> - API proxying</li>
        </ul>

        <h2>6. Data Security</h2>
        <ul>
            <li>All communications encrypted via HTTPS</li>
            <li>API keys stored securely on backend servers</li>
            <li>Usage data auto-deleted after 48 hours</li>
        </ul>

        <h2>7. Children's Privacy</h2>
        <p>Our app is suitable for all ages. We do not collect personal information from children.</p>

        <h2>8. Changes to This Policy</h2>
        <p>We may update this policy. Changes will be posted here with an updated date.</p>

        <h2>9. Contact Us</h2>
        <p>Email: <a href="mailto:derektaotang@gmail.com">derektaotang@gmail.com</a></p>

        <hr style="margin-top: 40px;">
        <p style="text-align: center; color: #888;">© 2026 Random Knowledge. All rights reserved.</p>
    </div>
</body>
</html>`;

    return new Response(html, {
        headers: {
            'Content-Type': 'text/html; charset=utf-8',
        },
    });
}
