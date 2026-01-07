// Cute cartoon-style fact card component - Updated with AI explanation and Volcengine TTS
import React, { useState, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Dimensions,
    ScrollView,
    ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Speech from 'expo-speech';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import Animated, {
    useSharedValue,
    useAnimatedStyle,
    withTiming,
    interpolate,
    Extrapolation,
} from 'react-native-reanimated';
import { Knowledge, explainKnowledge, continueExplanation, AIPersona, PERSONAS } from '../services/api';
import { synthesizeSpeech } from '../services/tts';

const { width, height } = Dimensions.get('window');

interface FactCardProps {
    knowledge: Knowledge;
    isFavorite: boolean;
    onToggleFavorite: () => void;
    onRefresh: () => void;
    isLoading?: boolean;
}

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
    '历史上的今天': '📅',
    '一言': '💬',
};

// Cute gradient color combinations
const gradientColors: [string, string][] = [
    ['#FF9A9E', '#FECFEF'], // Pink
    ['#A18CD1', '#FBC2EB'], // Purple
    ['#FFECD2', '#FCB69F'], // Orange
    ['#84FAB0', '#8FD3F4'], // Mint
    ['#A1C4FD', '#C2E9FB'], // Blue
    ['#FDCBF1', '#E6DEE9'], // Lavender
    ['#F6D365', '#FDA085'], // Warm
    ['#96E6A1', '#D4FC79'], // Green
];

export default function FactCard({
    knowledge,
    isFavorite,
    onToggleFavorite,
    onRefresh,
    isLoading,
}: FactCardProps) {
    const [explanation, setExplanation] = useState<string | null>(null);
    const [explaining, setExplaining] = useState(false);
    const [isContinuing, setIsContinuing] = useState(false);
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [isLoadingTTS, setIsLoadingTTS] = useState(false);
    const [selectedPersona, setSelectedPersona] = useState<AIPersona>(
        (knowledge.extra?.persona as AIPersona) || 'humorist'
    );
    const soundRef = useRef<Audio.Sound | null>(null);

    // Animation values
    const flipAnim = useSharedValue(0); // 0 = front, 1 = back
    const isFlipped = useRef(false);

    // Get a consistent gradient based on category
    const gradientIndex = knowledge.category
        ? knowledge.category.charCodeAt(0) % gradientColors.length
        : 0;
    const colors = gradientColors[gradientIndex];
    const categoryEmoji = categoryEmojis[knowledge.category || ''] || '💡';

    // Stop any playing audio
    const stopAudio = async () => {
        if (soundRef.current) {
            await soundRef.current.stopAsync();
            await soundRef.current.unloadAsync();
            soundRef.current = null;
        }
        Speech.stop();
        setIsSpeaking(false);
    };

    // Handle TTS - tries Volcengine first, falls back to device TTS
    const handleSpeak = async (customText?: string) => {
        if (!customText && (isSpeaking || isLoadingTTS)) {
            await stopAudio();
            return;
        }

        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

        // Build text to speak
        let textToSpeak = '';
        const lang = knowledge.language;
        if (customText) {
            textToSpeak = customText;
        } else {
            if (knowledge.title) {
                textToSpeak += knowledge.title + (lang === 'zh' ? '。' : '. ');
            }
            textToSpeak += knowledge.content;
            if (knowledge.extra?.question) {
                const funFactLabel = lang === 'zh' ? '。趣味延伸：' : '. Fun fact: ';
                textToSpeak += funFactLabel + knowledge.extra.question;
            }
            // Use local isFlipped ref to decide if we should speak the explanation
            if (isFlipped.current && explanation) {
                const persona = PERSONAS[selectedPersona];
                const intro = lang === 'zh'
                    ? `。由${persona.name.zh}为您深度解读：`
                    : `. Deep analysis by ${persona.name.en}: `;
                textToSpeak += intro + explanation;
            }
        }

        // Try Volcengine TTS first (works for all languages but optimized for Chinese)
        setIsLoadingTTS(true);
        try {
            const audioBase64 = await synthesizeSpeech(textToSpeak);
            const audioUri = `data:audio/mp3;base64,${audioBase64}`;

            const { sound } = await Audio.Sound.createAsync(
                { uri: audioUri },
                { shouldPlay: true }
            );
            soundRef.current = sound;
            setIsSpeaking(true);
            setIsLoadingTTS(false);

            sound.setOnPlaybackStatusUpdate((status) => {
                if (status.isLoaded && status.didJustFinish) {
                    setIsSpeaking(false);
                    sound.unloadAsync();
                    soundRef.current = null;
                }
            });
            return;
        } catch (error: any) {
            console.log('Volcengine TTS failed, falling back to device TTS:', error?.message || 'Unknown error');
            setIsLoadingTTS(false);
        }

        // Fallback to device TTS
        setIsSpeaking(true);
        Speech.speak(textToSpeak, {
            language: knowledge.language === 'zh' ? 'zh-CN' : 'en-US',
            rate: 0.9,
            onDone: () => setIsSpeaking(false),
            onStopped: () => setIsSpeaking(false),
            onError: () => setIsSpeaking(false),
        });
    };

    // Handle flip and explain
    const toggleFlip = async () => {
        if (isLoading) return;

        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

        if (!isFlipped.current) {
            // Flip to back
            flipAnim.value = withTiming(1, { duration: 600 });
            isFlipped.current = true;

            if (!explanation) {
                setExplaining(true);
                try {
                    const result = await explainKnowledge(knowledge, selectedPersona);
                    setExplanation(result);
                } catch (error) {
                    setExplanation('获取解释失败，请稍后重试');
                } finally {
                    setExplaining(false);
                }
            }
        } else {
            // Flip to front
            flipAnim.value = withTiming(0, { duration: 600 });
            isFlipped.current = false;
        }
    };

    const handleContinue = async () => {
        if (isContinuing || !explanation) return;

        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setIsContinuing(true);
        try {
            const result = await continueExplanation(knowledge, explanation, selectedPersona);
            const newContent = `\n\n--- 继续探究 ---\n\n${result}`;
            setExplanation(prev => (prev || '') + newContent);

            // Speak only the new content
            setTimeout(() => {
                const persona = PERSONAS[selectedPersona];
                const intro = knowledge.language === 'zh'
                    ? `${persona.name.zh}正在为您继续解读...`
                    : `${persona.name.en} is continuing the analysis for you...`;
                handleSpeak(intro + result);
            }, 500);
        } catch (error) {
            console.error('Continue failed:', error);
        } finally {
            setIsContinuing(false);
        }
    };

    const handleRefresh = () => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onRefresh();
    };

    const handleToggleFavoriteWithHaptic = () => {
        Haptics.selectionAsync();
        onToggleFavorite();
    };

    const handlePersonaChange = (persona: AIPersona) => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setSelectedPersona(persona);
        setExplanation(null); // Clear previous explanation to trigger new one
    };

    // Animation styles
    const frontAnimatedStyle = useAnimatedStyle(() => {
        const rotateY = interpolate(flipAnim.value, [0, 1], [0, 180], Extrapolation.CLAMP);
        return {
            transform: [{ rotateY: `${rotateY}deg` }],
            opacity: flipAnim.value > 0.5 ? 0 : 1,
        };
    });

    const backAnimatedStyle = useAnimatedStyle(() => {
        const rotateY = interpolate(flipAnim.value, [0, 1], [-180, 0], Extrapolation.CLAMP);
        return {
            transform: [{ rotateY: `${rotateY}deg` }],
            opacity: flipAnim.value > 0.5 ? 1 : 0,
            zIndex: flipAnim.value > 0.5 ? 2 : 1,
        };
    });

    const [isFlippedState, setIsFlippedState] = React.useState(false);

    // Monitor flip animation to update pointer events
    // We use a state to ensure re-rendering for pointerEvents change
    React.useEffect(() => {
        const id = setInterval(() => {
            const flipped = flipAnim.value > 0.5;
            if (flipped !== isFlippedState) {
                setIsFlippedState(flipped);
            }
        }, 100);
        return () => clearInterval(id);
    }, [isFlippedState]);

    React.useEffect(() => {
        setExplanation(null);
        // Reset flip state visually when content changes
        flipAnim.value = 0;
        isFlipped.current = false;
        stopAudio();

        return () => {
            stopAudio();
        };
    }, [knowledge.id]);

    return (
        <View style={styles.container}>
            {/* Front Side */}
            <Animated.View
                style={[styles.cardContainer, frontAnimatedStyle]}
                pointerEvents={isFlippedState ? 'none' : 'auto'}
            >
                <LinearGradient colors={colors} style={styles.card}>
                    <View style={styles.decorCircle1} />
                    <View style={styles.decorCircle2} />

                    <View style={styles.headerRow}>
                        {knowledge.category && (
                            <View style={styles.categoryTag}>
                                <Text style={styles.categoryEmoji}>{categoryEmoji}</Text>
                                <Text style={styles.categoryText}>
                                    {knowledge.language === 'zh' ? '分类' : 'Category'}: {knowledge.category}
                                </Text>
                            </View>
                        )}
                        {knowledge.extra?.isTrueOrFalse && (
                            <View style={[styles.categoryTag, { backgroundColor: '#FFD700' }]}>
                                <Text style={styles.categoryText}>
                                    {knowledge.language === 'zh' ? '🎯 趣味问答' : '🎯 Trivia'}
                                </Text>
                            </View>
                        )}
                    </View>

                    <ScrollView
                        style={styles.scrollView}
                        contentContainerStyle={styles.contentWrapper}
                        showsVerticalScrollIndicator={false}
                    >
                        {knowledge.title && (
                            <>
                                <Text style={styles.titleText}>{knowledge.title}</Text>
                                <View style={styles.divider} />
                            </>
                        )}

                        <Text style={styles.contentText}>{knowledge.content}</Text>

                        {knowledge.extra?.isTrueOrFalse && (
                            <TouchableOpacity style={styles.triviaHint} onPress={toggleFlip}>
                                <Text style={styles.triviaHintText}>
                                    {knowledge.language === 'zh' ? '点击翻转查看答案 ➔' : 'Tap to reveal answer ➔'}
                                </Text>
                            </TouchableOpacity>
                        )}

                        {knowledge.extra?.question && (
                            <View style={styles.funFactBox}>
                                <Text style={styles.funFactLabel}>
                                    {knowledge.language === 'zh' ? '💫 趣味延伸' : '💫 Fun Fact'}
                                </Text>
                                <Text style={styles.funFactText}>{knowledge.extra.question}</Text>
                            </View>
                        )}
                    </ScrollView>

                    {/* Simple Persona Selector */}
                    <View style={styles.personaRow}>
                        {(Object.keys(PERSONAS) as AIPersona[]).map((p) => (
                            <TouchableOpacity
                                key={p}
                                style={[
                                    styles.personaChip,
                                    selectedPersona === p && styles.personaChipActive,
                                ]}
                                onPress={() => handlePersonaChange(p)}
                                hitSlop={{ top: 10, bottom: 10, left: 5, right: 5 }}
                            >
                                <Text style={styles.personaEmoji}>{PERSONAS[p].emoji}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    <Text style={styles.personaHint}>
                        {PERSONAS[selectedPersona].name[knowledge.language]}: {PERSONAS[selectedPersona].description[knowledge.language]}
                    </Text>

                    <View style={styles.buttonRow}>
                        <TouchableOpacity
                            style={styles.button}
                            onPress={handleToggleFavoriteWithHaptic}
                            hitSlop={{ top: 15, bottom: 15, left: 5, right: 5 }}
                        >
                            <Text style={styles.buttonEmoji}>{isFavorite ? '❤️' : '🤍'}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.button, isSpeaking && styles.buttonActive]}
                            onPress={() => handleSpeak()}
                            hitSlop={{ top: 15, bottom: 15, left: 5, right: 5 }}
                        >
                            <Text style={styles.buttonEmoji}>{isSpeaking ? '⏹️' : '🔊'}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.button, styles.explainButton]}
                            onPress={toggleFlip}
                            hitSlop={{ top: 15, bottom: 15, left: 5, right: 5 }}
                        >
                            <Text style={styles.buttonEmoji}>🧠</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.button}
                            onPress={handleRefresh}
                            disabled={isLoading}
                            hitSlop={{ top: 15, bottom: 15, left: 5, right: 5 }}
                        >
                            <Text style={styles.buttonEmoji}>{isLoading ? '⏳' : '🔄'}</Text>
                        </TouchableOpacity>
                    </View>
                </LinearGradient>
            </Animated.View>

            {/* Back Side (Explanation) */}
            <Animated.View
                style={[styles.cardContainer, styles.cardBack, backAnimatedStyle]}
                pointerEvents={isFlippedState ? 'auto' : 'none'}
            >
                <LinearGradient colors={['#FDFCFB', '#E2D1C3']} style={styles.card}>
                    <View style={styles.headerRow}>
                        <View style={styles.categoryTag}>
                            <Text style={styles.categoryEmoji}>{PERSONAS[selectedPersona].emoji}</Text>
                            <Text style={styles.categoryText}>
                                {PERSONAS[selectedPersona].name[knowledge.language]}
                                {knowledge.language === 'zh' ? '解读' : ' Analysis'}
                            </Text>
                        </View>
                        <TouchableOpacity onPress={toggleFlip} style={styles.closeButton}>
                            <Text style={styles.closeButtonText}>
                                {knowledge.language === 'zh' ? '返回 ➔' : 'Back ➔'}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    <ScrollView
                        style={styles.scrollView}
                        contentContainerStyle={styles.contentWrapper}
                        showsVerticalScrollIndicator={false}
                    >
                        {knowledge.extra?.isTrueOrFalse && (
                            <View style={styles.answerBox}>
                                <Text style={styles.answerLabel}>
                                    {knowledge.language === 'zh' ? '答案是：' : 'Answer: '}
                                </Text>
                                <Text style={styles.answerText}>{knowledge.extra.answer}</Text>
                            </View>
                        )}

                        <View style={styles.explanationBox}>
                            {explaining ? (
                                <View style={styles.loadingBox}>
                                    <ActivityIndicator size="large" color="#764ba2" />
                                    <Text style={styles.loadingText}>
                                        {knowledge.language === 'zh' ? 'AI 正在组织措辞...' : 'AI is thinking...'}
                                    </Text>
                                </View>
                            ) : (
                                <>
                                    <Text style={styles.explanationText}>{explanation}</Text>
                                    {!isContinuing && (
                                        <TouchableOpacity
                                            style={styles.continueLink}
                                            onPress={handleContinue}
                                        >
                                            <Text style={styles.continueLinkText}>
                                                {knowledge.language === 'zh' ? '我想知道更多 ➔' : 'Tell me more ➔'}
                                            </Text>
                                        </TouchableOpacity>
                                    )}
                                    {isContinuing && (
                                        <View style={[styles.loadingBox, { marginTop: 10 }]}>
                                            <ActivityIndicator size="small" color="#764ba2" />
                                            <Text style={[styles.loadingText, { fontSize: 12 }]}>
                                                {knowledge.language === 'zh' ? '查看更多有趣细节...' : 'Fetching more fun details...'}
                                            </Text>
                                        </View>
                                    )}
                                </>
                            )}
                        </View>
                    </ScrollView>

                    <View style={styles.buttonRow}>
                        <TouchableOpacity
                            style={[styles.button, isSpeaking && styles.buttonActive]}
                            onPress={() => handleSpeak()}
                            hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                        >
                            <Text style={styles.buttonEmoji}>{isSpeaking ? '⏹️' : '🔊'}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.button}
                            onPress={toggleFlip}
                            hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                        >
                            <Text style={styles.buttonEmoji}>🔙</Text>
                        </TouchableOpacity>
                    </View>
                </LinearGradient>
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        width: width - 24,
        height: height * 0.75,
        alignItems: 'center',
        justifyContent: 'center',
        marginHorizontal: 12,
        flex: 1,
    },
    cardContainer: {
        width: '100%',
        height: '100%',
        position: 'absolute',
        backfaceVisibility: 'hidden',
    },
    cardBack: {
        transform: [{ rotateY: '180deg' }],
    },
    card: {
        width: '100%',
        height: '100%',
        borderRadius: 28,
        padding: 18,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.15,
        shadowRadius: 20,
        elevation: 10,
        overflow: 'hidden',
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    decorCircle1: {
        position: 'absolute',
        top: -40,
        right: -40,
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: 'rgba(255,255,255,0.3)',
    },
    decorCircle2: {
        position: 'absolute',
        bottom: -30,
        left: -30,
        width: 70,
        height: 70,
        borderRadius: 35,
        backgroundColor: 'rgba(255,255,255,0.2)',
    },
    categoryTag: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.7)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 16,
    },
    categoryEmoji: {
        fontSize: 14,
        marginRight: 5,
    },
    categoryText: {
        fontSize: 12,
        color: '#5A4A6A',
        fontWeight: '600',
    },
    closeButton: {
        padding: 5,
    },
    closeButtonText: {
        fontSize: 12,
        color: '#764ba2',
        fontWeight: 'bold',
    },
    scrollView: {
        flex: 1,
    },
    contentWrapper: {
        paddingBottom: 20,
    },
    titleText: {
        fontSize: 19,
        fontWeight: 'bold',
        color: '#3A3A3A',
        textAlign: 'center',
        marginBottom: 8,
    },
    divider: {
        height: 2,
        width: 40,
        backgroundColor: 'rgba(90,74,106,0.3)',
        alignSelf: 'center',
        marginBottom: 12,
        borderRadius: 1,
    },
    contentText: {
        fontSize: 15,
        lineHeight: 24,
        color: '#4A4A4A',
        textAlign: 'left',
    },
    triviaHint: {
        marginTop: 15,
        alignSelf: 'center',
        backgroundColor: 'rgba(255,255,255,0.4)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.6)',
    },
    triviaHintText: {
        fontSize: 12,
        color: '#5A4A6A',
        fontWeight: 'bold',
    },
    funFactBox: {
        marginTop: 15,
        backgroundColor: 'rgba(255,255,255,0.6)',
        borderRadius: 12,
        padding: 10,
    },
    funFactLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#7A6A8A',
        marginBottom: 3,
    },
    funFactText: {
        fontSize: 13,
        lineHeight: 19,
        color: '#5A5A5A',
    },
    answerBox: {
        marginBottom: 15,
        backgroundColor: '#FFD700',
        padding: 12,
        borderRadius: 14,
        alignItems: 'center',
    },
    answerLabel: {
        fontSize: 12,
        fontWeight: 'bold',
        color: '#5A4A6A',
    },
    answerText: {
        fontSize: 24,
        fontWeight: '900',
        color: '#3A3A3A',
    },
    explanationBox: {
        backgroundColor: 'rgba(255,255,255,0.75)',
        borderRadius: 14,
        padding: 15,
        borderWidth: 1,
        borderColor: 'rgba(118,75,162,0.1)',
    },
    explanationText: {
        fontSize: 14,
        lineHeight: 22,
        color: '#4A4A4A',
    },
    continueLink: {
        marginTop: 15,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: 'rgba(118,75,162,0.1)',
        alignItems: 'center',
    },
    continueLinkText: {
        fontSize: 13,
        color: '#764ba2',
        fontWeight: 'bold',
    },
    loadingBox: {
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        gap: 15,
    },
    loadingText: {
        fontSize: 14,
        color: '#764ba2',
        fontWeight: '600',
    },
    personaRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 15,
        marginVertical: 10,
    },
    personaChip: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: 'rgba(255,255,255,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.8)',
    },
    personaChipActive: {
        backgroundColor: '#fff',
        borderColor: '#764ba2',
        elevation: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 3,
    },
    personaEmoji: {
        fontSize: 24,
    },
    buttonRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 20,
        paddingTop: 10,
        paddingBottom: 5,
    },
    button: {
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: 'rgba(255,255,255,0.8)',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.15,
        shadowRadius: 6,
        elevation: 5,
    },
    explainButton: {
        backgroundColor: '#fff',
        borderWidth: 2,
        borderColor: 'rgba(118,75,162,0.3)',
    },
    buttonActive: {
        backgroundColor: 'rgba(118,75,162,0.2)',
        borderWidth: 2,
        borderColor: '#764ba2',
    },
    buttonEmoji: {
        fontSize: 22,
    },
});
