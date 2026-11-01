import React, { useState, useEffect, useRef } from 'react';
import {
  Gavel,
  Mic,
  MicOff,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Sparkles,
  Send,
  Award,
  ChevronRight,
  ShieldAlert,
  Clock,
  CheckCircle2,
  HelpCircle,
  Radio,
  Sliders,
  Settings2,
  MessageSquare,
  Key,
  Users,
  Bot,
  Zap,
  AlertTriangle,
  Check,
  ExternalLink,
  ShieldCheck,
  X,
  UserCheck,
} from 'lucide-react';
import { gavel } from '../../services/audioGavel';
import { sampleMotionsBank } from '../../data/sampleTournaments';

interface SpeechEntry {
  speaker: string;
  side: 'Proposition' | 'Opposition';
  role: string;
  content: string;
  durationSeconds?: number;
  audioBase64?: string;
}

interface ClashItem {
  title: string;
  propPosition: string;
  oppPosition: string;
  resolution: string;
  winningSide: string;
}

interface SpeakerScoreItem {
  speaker: string;
  role: string;
  side: string;
  totalScore: number;
  contentScore: number;
  styleScore: number;
  strategyScore: number;
  feedback: string;
}

interface AdjudicationResult {
  winner: string;
  decisionMargin: string;
  rfdSummary: string;
  clashes: ClashItem[];
  speakerScores: SpeakerScoreItem[];
  coachingTips: string[];
}

type SparMode = 'SOLO_AI' | 'HEAD_TO_HEAD' | 'EXHIBITION';

export const SparZone: React.FC = () => {
  // Debate Mode & Configuration
  const [sparMode, setSparMode] = useState<SparMode>('SOLO_AI');
  const [format, setFormat] = useState<'WSDC_8MIN' | 'WSDC_4MIN' | 'BP_SPAR' | 'RAPID_3MIN'>('WSDC_4MIN');
  const [motion, setMotion] = useState<string>(sampleMotionsBank[0].motionText);
  const [userSide, setUserSide] = useState<'Proposition' | 'Opposition'>('Proposition');
  const [userRole, setUserRole] = useState<string>('1st Proposition (Prime Minister)');
  const [aiRole, setAiRole] = useState<string>('1st Opposition (Leader of Opposition)');

  // Head-to-Head debater names
  const [h2hDebater1, setH2hDebater1] = useState<string>('Alex (Proposition)');
  const [h2hDebater2, setH2hDebater2] = useState<string>('Jordan (Opposition)');

  // BYOK (Bring Your Own Key) & Quota Resilience
  const [byokKey, setByokKey] = useState<string>(() => localStorage.getItem('tabbyspar_gemini_key') || '');
  const [showByokModal, setShowByokModal] = useState<boolean>(false);
  const [byokInput, setByokInput] = useState<string>('');
  const [byokSavedMsg, setByokSavedMsg] = useState<string>('');

  // Voice & Audio Settings
  const [autoSpeakAloud, setAutoSpeakAloud] = useState<boolean>(true);
  const [aiVoicePersona, setAiVoicePersona] = useState<'Fenrir' | 'Kore' | 'Puck' | 'Zephyr' | 'browser'>('Fenrir');
  const [speakingRate, setSpeakingRate] = useState<number>(1.1); // 1.1x brisk debate pace
  const [isCurrentlySpeaking, setIsCurrentlySpeaking] = useState<boolean>(false);
  const [currentSpeechSentence, setCurrentSpeechSentence] = useState<string>('');
  const [activeSpeakingTitle, setActiveSpeakingTitle] = useState<string>('');

  // Round State
  const [isDebateActive, setIsDebateActive] = useState<boolean>(false);
  const [currentTurn, setCurrentTurn] = useState<number>(0);
  const [speeches, setSpeeches] = useState<SpeechEntry[]>([]);

  // Speech Duration Config (in seconds)
  const getSpeechDuration = () => {
    switch (format) {
      case 'WSDC_8MIN':
        return 8 * 60; // 8 minutes
      case 'WSDC_4MIN':
        return 4 * 60; // 4 minutes
      case 'BP_SPAR':
        return 7 * 60; // 7 minutes
      case 'RAPID_3MIN':
        return 3 * 60; // 3 minutes
    }
  };

  const getFormatMinutes = () => {
    switch (format) {
      case 'WSDC_8MIN': return 8;
      case 'BP_SPAR': return 7;
      case 'WSDC_4MIN': return 4;
      case 'RAPID_3MIN': return 3;
    }
  };

  // Timer & Gavel State
  const [timeLeft, setTimeLeft] = useState<number>(getSpeechDuration());
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [hasKnockedOneMin, setHasKnockedOneMin] = useState<boolean>(false);
  const [hasKnockedProtectedEnd, setHasKnockedProtectedEnd] = useState<boolean>(false);
  const [hasKnockedOvertime, setHasKnockedOvertime] = useState<boolean>(false);
  const [timeNotice, setTimeNotice] = useState<string | null>(null);
  const [isOvertimeCutoff, setIsOvertimeCutoff] = useState<boolean>(false);

  // User Speech Drafting & Speech-to-Text
  const [userDraftText, setUserDraftText] = useState<string>('');
  const [isRecordingMic, setIsRecordingMic] = useState<boolean>(false);
  const recognitionRef = useRef<any>(null);

  // AI Opponent generation state
  const [isGeneratingAiSpeech, setIsGeneratingAiSpeech] = useState<boolean>(false);

  // Audio elements & synthesis refs
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Human interrupting AI POI State
  const [isPoiModalOpen, setIsPoiModalOpen] = useState<boolean>(false);
  const [poiQuestionText, setPoiQuestionText] = useState<string>('');
  const [isAnsweringPoi, setIsAnsweringPoi] = useState<boolean>(false);
  const [poiAnswerResult, setPoiAnswerResult] = useState<string | null>(null);

  // AI Proactive POI against Human State
  const [incomingAiPoi, setIncomingAiPoi] = useState<{ text: string; side: string; role: string } | null>(null);
  const [hasOfferedAiPoiThisSpeech, setHasOfferedAiPoiThisSpeech] = useState<boolean>(false);
  const [isOfferingAiPoi, setIsOfferingAiPoi] = useState<boolean>(false);
  const [acceptedAiPoiActive, setAcceptedAiPoiActive] = useState<boolean>(false);

  // Adjudication state
  const [isJudging, setIsJudging] = useState<boolean>(false);
  const [adjudication, setAdjudication] = useState<AdjudicationResult | null>(null);
  const [isReadingRfdAloud, setIsReadingRfdAloud] = useState<boolean>(false);

  // Headers helper with BYOK support
  const getApiHeaders = () => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (byokKey.trim()) {
      headers['x-gemini-key'] = byokKey.trim();
    }
    return headers;
  };

  // Format change handler
  const handleFormatChange = (newFormat: 'WSDC_8MIN' | 'WSDC_4MIN' | 'BP_SPAR' | 'RAPID_3MIN') => {
    setFormat(newFormat);
    let dur = 4 * 60;
    if (newFormat === 'WSDC_8MIN') dur = 8 * 60;
    if (newFormat === 'BP_SPAR') dur = 7 * 60;
    if (newFormat === 'RAPID_3MIN') dur = 3 * 60;
    setTimeLeft(dur);
    setTimerRunning(false);
    resetTimerMarkers();
  };

  const resetTimerMarkers = () => {
    setHasKnockedOneMin(false);
    setHasKnockedProtectedEnd(false);
    setHasKnockedOvertime(false);
    setTimeNotice(null);
    setIsOvertimeCutoff(false);
    setIncomingAiPoi(null);
    setHasOfferedAiPoiThisSpeech(false);
    setAcceptedAiPoiActive(false);
  };

  // Official Gavel Timer Ticks & Automatic Reminders
  useEffect(() => {
    let interval: any = null;
    if (timerRunning) {
      interval = setInterval(() => {
        setTimeLeft(prev => {
          const next = prev - 1;
          const totalDur = getSpeechDuration();
          const elapsed = totalDur - next;

          // 1. Minute 1.00: 1 Gavel Knock (POIs Open)
          if (elapsed === 60 && !hasKnockedOneMin) {
            gavel.knock(1);
            setHasKnockedOneMin(true);
            setTimeNotice('🔔 Minute 1 Reached: Floor is now OPEN for Points of Information (POIs)!');
          }

          // 2. 1 Minute Remaining (Protected Time Close): 1 Gavel Knock
          const protectedThreshold = totalDur > 180 ? 60 : 30;
          if (next === protectedThreshold && !hasKnockedProtectedEnd) {
            gavel.knock(1);
            setHasKnockedProtectedEnd(true);
            setTimeNotice('🔒 Final Minute: Protected Time! Points of Information are now CLOSED.');
          }

          // 3. 0:00 Expiration: 2 Gavel Knocks (Grace Period Begins)
          if (next === 0) {
            gavel.knock(2);
            setTimeNotice('⚠️ 0:00 TIME EXPIRED: 15-Second Grace Period Active. Conclude speech now!');
          }

          // 4. -0:15 Overtime Cutoff: 3 Continuous Gavel Knocks & Stern Voice Warning
          if (next <= -15 && !hasKnockedOvertime) {
            gavel.knock(3);
            setHasKnockedOvertime(true);
            setIsOvertimeCutoff(true);
            setTimerRunning(false);
            setTimeNotice('🛑 TIME! Grace period has expired. The speaker must yield the floor.');

            // Automatically stop mic recording
            if (recognitionRef.current) {
              try { recognitionRef.current.stop(); } catch (e) {}
              setIsRecordingMic(false);
            }

            // Vocal interjection from Chief Adjudicator
            if ('speechSynthesis' in window && autoSpeakAloud) {
              const u = new SpeechSynthesisUtterance('Thank you, speaker. Your time has expired. Please yield the floor.');
              u.rate = 1.1;
              window.speechSynthesis.speak(u);
            }
          }

          // 5. Proactive AI POI Trigger: between 75s and 180s into speech, offer AI POI
          if (
            sparMode === 'SOLO_AI' &&
            !hasOfferedAiPoiThisSpeech &&
            !incomingAiPoi &&
            elapsed >= 75 &&
            next > 60 &&
            userDraftText.trim().split(/\s+/).length >= 30
          ) {
            triggerProactiveAiPoi();
          }

          return next;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [timerRunning, hasKnockedOneMin, hasKnockedProtectedEnd, hasKnockedOvertime, format, sparMode, hasOfferedAiPoiThisSpeech, incomingAiPoi, userDraftText]);

  // Speech-to-text Web Speech API initialization
  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setUserDraftText(prev => (prev ? prev + ' ' : '') + transcript);
      };

      recognition.onerror = (event: any) => {
        console.warn('Speech recognition error:', event.error);
        setIsRecordingMic(false);
      };

      recognition.onend = () => {
        setIsRecordingMic(false);
      };

      recognitionRef.current = recognition;
    }
  }, []);

  const toggleMicRecording = () => {
    if (isOvertimeCutoff) {
      alert('Your speaking time has expired. Reset or submit your speech.');
      return;
    }

    if (!recognitionRef.current) {
      alert('Speech-to-text is supported natively in Chrome, Edge, and Safari.');
      return;
    }

    if (isRecordingMic) {
      recognitionRef.current.stop();
      setIsRecordingMic(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsRecordingMic(true);
        // Automatically start official floor timer when speaking starts!
        if (!timerRunning) setTimerRunning(true);
      } catch (err) {
        console.warn('Could not start recognition', err);
      }
    }
  };

  // Stop all playing speech
  const stopAllSpeech = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current.currentTime = 0;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsCurrentlySpeaking(false);
    setIsReadingRfdAloud(false);
    setCurrentSpeechSentence('');
  };

  // Speak text aloud using dual-engine
  const speakTextAloud = async (
    text: string,
    title: string,
    existingAudioBase64?: string
  ) => {
    stopAllSpeech();
    setIsCurrentlySpeaking(true);
    setActiveSpeakingTitle(title);
    setCurrentSpeechSentence(text.substring(0, 120) + '...');

    if (existingAudioBase64 && aiVoicePersona !== 'browser') {
      try {
        const audio = new Audio(`data:audio/wav;base64,${existingAudioBase64}`);
        audioPlayerRef.current = audio;
        audio.playbackRate = speakingRate;
        audio.play();
        audio.onended = () => {
          setIsCurrentlySpeaking(false);
          setCurrentSpeechSentence('');
        };
        audio.onerror = () => {
          fallbackBrowserSpeech(text);
        };
        return;
      } catch (err) {
        console.warn('Audio element error, falling back to browser synthesis', err);
      }
    }

    if (aiVoicePersona !== 'browser') {
      try {
        const res = await fetch('/api/spar/tts', {
          method: 'POST',
          headers: getApiHeaders(),
          body: JSON.stringify({
            text,
            voiceName: aiVoicePersona,
          }),
        });
        const data = await res.json();
        if (data.audioBase64) {
          const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
          audioPlayerRef.current = audio;
          audio.playbackRate = speakingRate;
          audio.play();
          audio.onended = () => {
            setIsCurrentlySpeaking(false);
            setCurrentSpeechSentence('');
          };
          audio.onerror = () => {
            fallbackBrowserSpeech(text);
          };
          return;
        }
      } catch (err) {
        console.warn('Gemini TTS failed, falling back to browser speech synthesis', err);
      }
    }

    fallbackBrowserSpeech(text);
  };

  const fallbackBrowserSpeech = (text: string) => {
    if (!('speechSynthesis' in window)) {
      setIsCurrentlySpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    activeUtteranceRef.current = utterance;
    utterance.rate = speakingRate;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const preferredVoice =
      voices.find(v => v.lang.includes('en-GB') || v.name.includes('Daniel') || v.name.includes('Arthur')) ||
      voices.find(v => v.lang.includes('en-US')) ||
      voices[0];

    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onboundary = (event) => {
      if (event.name === 'sentence' || event.name === 'word') {
        const slice = text.substring(event.charIndex, event.charIndex + 140);
        setCurrentSpeechSentence(slice);
      }
    };

    utterance.onend = () => {
      setIsCurrentlySpeaking(false);
      setCurrentSpeechSentence('');
      setIsReadingRfdAloud(false);
    };

    utterance.onerror = () => {
      setIsCurrentlySpeaking(false);
      setCurrentSpeechSentence('');
      setIsReadingRfdAloud(false);
    };

    window.speechSynthesis.speak(utterance);
  };

  // Start Debate
  const handleStartDebate = () => {
    stopAllSpeech();
    setIsDebateActive(true);
    setSpeeches([]);
    setCurrentTurn(0);
    setTimeLeft(getSpeechDuration());
    setTimerRunning(false);
    resetTimerMarkers();
    setAdjudication(null);

    if (sparMode === 'EXHIBITION') {
      // AI vs AI: Trigger Proposition 1 immediately
      triggerAiSpeech('Proposition', '1st Proposition (Prime Minister)', []);
    } else if (sparMode === 'SOLO_AI' && userSide === 'Opposition') {
      // User is Opp, AI speaks first as Proposition!
      triggerAiSpeech('Proposition', '1st Proposition (Prime Minister)', []);
    }
  };

  // AI Opponent Speech Generation (Scales duration for 3, 4, 7, and 8 min)
  const triggerAiSpeech = async (side: 'Proposition' | 'Opposition', role: string, history: SpeechEntry[]) => {
    setIsGeneratingAiSpeech(true);
    try {
      const res = await fetch('/api/spar/opponent', {
        method: 'POST',
        headers: getApiHeaders(),
        body: JSON.stringify({
          motion,
          format,
          side: side === 'Proposition' ? 'Gov' : 'Opp',
          roundRole: role,
          speechHistory: history,
          durationMinutes: getFormatMinutes(),
        }),
      });

      const data = await res.json();
      if (data.speechText) {
        const newSpeech: SpeechEntry = {
          speaker: `AI Debater (${side})`,
          side,
          role,
          content: data.speechText,
        };

        const updatedSpeeches = [...history, newSpeech];
        setSpeeches(updatedSpeeches);
        setCurrentTurn(updatedSpeeches.length);

        if (autoSpeakAloud) {
          speakTextAloud(data.speechText, `${role} - AI Debater (${side})`);
        }

        // In Exhibition Mode, trigger Opposition response automatically after Prop
        if (sparMode === 'EXHIBITION' && updatedSpeeches.length < 4) {
          const nextAiSide = side === 'Proposition' ? 'Opposition' : 'Proposition';
          const nextAiRole = updatedSpeeches.length === 1 ? '1st Opposition (Leader of Opp)' : updatedSpeeches.length === 2 ? '2nd Proposition' : '2nd Opposition';
          // Trigger next after delay or speech concludes
        }
      }
    } catch (err) {
      console.error('Failed to generate AI speech:', err);
    } finally {
      setIsGeneratingAiSpeech(false);
    }
  };

  // Proactive AI POI Trigger: AI stands up during human speech
  const triggerProactiveAiPoi = async () => {
    if (isOfferingAiPoi || incomingAiPoi || hasOfferedAiPoiThisSpeech) return;
    setIsOfferingAiPoi(true);

    try {
      const opposingSide = userSide === 'Proposition' ? 'Opposition' : 'Proposition';
      const opposingRole = opposingSide === 'Opposition' ? 'Leader of Opposition' : 'Deputy Prime Minister';

      const res = await fetch('/api/spar/poi-offer', {
        method: 'POST',
        headers: getApiHeaders(),
        body: JSON.stringify({
          motion,
          humanSpeechContext: userDraftText,
          humanSide: userSide,
          aiSide: opposingSide,
          aiRole: opposingRole,
        }),
      });

      const data = await res.json();
      if (data.poiText) {
        gavel.knock(1);
        setIncomingAiPoi({
          text: data.poiText,
          side: opposingSide,
          role: opposingRole,
        });
        setHasOfferedAiPoiThisSpeech(true);
      }
    } catch (e) {
      console.warn('Failed to offer proactive POI:', e);
    } finally {
      setIsOfferingAiPoi(false);
    }
  };

  // Handle Accepting AI POI
  const handleAcceptAiPoi = () => {
    if (!incomingAiPoi) return;
    setAcceptedAiPoiActive(true);
    // Pause speech timer while POI is delivered
    setTimerRunning(false);
    gavel.knock(1);

    // Speak the POI aloud
    speakTextAloud(
      `Point of Information: ${incomingAiPoi.text}`,
      `Opposition Standing for POI (${incomingAiPoi.role})`
    );
  };

  // Handle Declining AI POI (Wave down)
  const handleDeclineAiPoi = () => {
    gavel.knock(1);
    setIncomingAiPoi(null);
    setAcceptedAiPoiActive(false);
  };

  // Handle Resuming Speech after answering AI POI
  const handleResumeAfterAnsweringAiPoi = () => {
    stopAllSpeech();
    setIncomingAiPoi(null);
    setAcceptedAiPoiActive(false);
    setTimerRunning(true);
  };

  // Submit User Speech (Solo Mode or Head-to-Head Mode)
  const handleUserSubmitSpeech = () => {
    if (!userDraftText.trim()) return;

    if (isRecordingMic && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecordingMic(false);
    }

    setTimerRunning(false);

    let speakerLabel = 'You (Human Debater)';
    let currentSpeechSide = userSide;
    let roleLabel = speeches.length === 0 ? userRole : `Rebuttal / ${userSide} 2`;

    if (sparMode === 'HEAD_TO_HEAD') {
      const isPropTurn = speeches.length % 2 === 0;
      speakerLabel = isPropTurn ? h2hDebater1 : h2hDebater2;
      currentSpeechSide = isPropTurn ? 'Proposition' : 'Opposition';
      roleLabel = isPropTurn
        ? speeches.length === 0 ? '1st Proposition (Prime Minister)' : '2nd Proposition (Deputy PM)'
        : speeches.length === 1 ? '1st Opposition (Leader of Opp)' : '2nd Opposition (Deputy LO)';
    }

    const userSpeech: SpeechEntry = {
      speaker: speakerLabel,
      side: currentSpeechSide,
      role: roleLabel,
      content: userDraftText.trim(),
      durationSeconds: getSpeechDuration() - timeLeft,
    };

    const updatedSpeeches = [...speeches, userSpeech];
    setSpeeches(updatedSpeeches);
    setUserDraftText('');
    setCurrentTurn(updatedSpeeches.length);

    // Reset speech timer & markers for next speaker
    setTimeLeft(getSpeechDuration());
    resetTimerMarkers();

    // In SOLO_AI mode, trigger AI opponent response
    if (sparMode === 'SOLO_AI' && updatedSpeeches.length < 4) {
      const nextAiSide = userSide === 'Proposition' ? 'Opposition' : 'Proposition';
      const nextAiRole = updatedSpeeches.length === 1 ? aiRole : `Rebuttal / ${nextAiSide} 2`;
      triggerAiSpeech(nextAiSide, nextAiRole, updatedSpeeches);
    }
  };

  // Human interrupting AI during its speech
  const handleTriggerPoiInterruption = () => {
    if (audioPlayerRef.current) audioPlayerRef.current.pause();
    if ('speechSynthesis' in window) window.speechSynthesis.pause();
    setIsCurrentlySpeaking(false);
    gavel.knock(1);
    setIsPoiModalOpen(true);
    setPoiQuestionText('');
    setPoiAnswerResult(null);
  };

  const handleConfirmPoi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poiQuestionText.trim()) return;

    setIsAnsweringPoi(true);
    try {
      const lastAiSpeech = speeches[speeches.length - 1]?.content || '';
      const res = await fetch('/api/spar/poi-response', {
        method: 'POST',
        headers: getApiHeaders(),
        body: JSON.stringify({
          motion,
          currentSpeech: lastAiSpeech,
          poiQuestion: poiQuestionText.trim(),
          side: userSide === 'Proposition' ? 'Opposition' : 'Proposition',
        }),
      });

      const data = await res.json();
      const answer = data.poiAnswer || 'I acknowledge your point, but our core mechanism remains intact.';
      setPoiAnswerResult(answer);

      const verbalPoiAnswer = `On your point: ${answer} And now returning to our substantive arguments...`;
      speakTextAloud(verbalPoiAnswer, 'AI Debater Responding to POI');
    } catch (err) {
      console.warn('POI response error:', err);
    } finally {
      setIsAnsweringPoi(false);
    }
  };

  const handleResumeAfterPoi = () => {
    setIsPoiModalOpen(false);
    setPoiAnswerResult(null);
    setPoiQuestionText('');

    if (audioPlayerRef.current && audioPlayerRef.current.paused) {
      audioPlayerRef.current.play();
      setIsCurrentlySpeaking(true);
    } else if ('speechSynthesis' in window && window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setIsCurrentlySpeaking(true);
    }
  };

  // Call for AI Oral Adjudication & RFD
  const handleRequestAdjudication = async () => {
    if (speeches.length === 0) return;
    setIsJudging(true);
    try {
      const res = await fetch('/api/spar/judge', {
        method: 'POST',
        headers: getApiHeaders(),
        body: JSON.stringify({
          motion,
          format,
          speeches,
        }),
      });
      const data = await res.json();
      setAdjudication(data);

      if (autoSpeakAloud && data.rfdSummary) {
        setIsReadingRfdAloud(true);
        speakTextAloud(
          `Official Adjudication for this round. The panel awards this debate to the ${data.winner}, by a margin of ${data.decisionMargin}. ${data.rfdSummary}`,
          'Chief Adjudicator RFD'
        );
      }
    } catch (err) {
      console.error('Adjudication error:', err);
    } finally {
      setIsJudging(false);
    }
  };

  const handleReadRfdAloud = () => {
    if (!adjudication) return;
    if (isReadingRfdAloud) {
      stopAllSpeech();
    } else {
      setIsReadingRfdAloud(true);
      speakTextAloud(
        `Official Reason for Decision. The panel awards this debate to the ${adjudication.winner}, on a margin of ${adjudication.decisionMargin}. ${adjudication.rfdSummary}`,
        'Chief Adjudicator Oral Adjudication'
      );
    }
  };

  const handleSaveByok = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = byokInput.trim();
    if (cleanKey) {
      localStorage.setItem('tabbyspar_gemini_key', cleanKey);
      setByokKey(cleanKey);
      setByokSavedMsg('Personal key active! Saved in your browser.');
    } else {
      localStorage.removeItem('tabbyspar_gemini_key');
      setByokKey('');
      setByokSavedMsg('Removed. Falling back to server pool.');
    }
    setTimeout(() => {
      setByokSavedMsg('');
      setShowByokModal(false);
    }, 1500);
  };

  const formatTime = (secs: number) => {
    const isNegative = secs < 0;
    const absSecs = Math.abs(secs);
    const m = Math.floor(absSecs / 60);
    const s = absSecs % 60;
    return `${isNegative ? '-' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const wordCount = userDraftText.trim().split(/\s+/).filter(Boolean).length;
  const estimatedMin = (wordCount / 160).toFixed(1);

  // Active speaker for Head-to-Head
  const isH2hPropTurn = sparMode === 'HEAD_TO_HEAD' ? speeches.length % 2 === 0 : true;
  const currentActiveDebaterName = sparMode === 'HEAD_TO_HEAD'
    ? (isH2hPropTurn ? h2hDebater1 : h2hDebater2)
    : 'You';

  return (
    <div className="space-y-6">
      {/* Top Spar Header, Voice Engine Settings & Mode Selector */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                AI Debate Spar Zone
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Impromptu sparring with <strong>audible spoken voice</strong>, official gavel knocks, two-way POI interruptions, and Oral Adjudication (RFD).
            </p>
          </div>

          {/* BYOK & Audio Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* BYOK Key Status Button */}
            <button
              onClick={() => {
                setByokInput(byokKey);
                setShowByokModal(true);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border flex items-center gap-1.5 transition-colors ${
                byokKey
                  ? 'bg-indigo-950/70 border-indigo-500/50 text-indigo-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
              title="Configure your own personal Gemini API key to avoid shared quota limits"
            >
              <Key className="w-3.5 h-3.5 text-indigo-400" />
              {byokKey ? 'BYOK: Personal Key Active' : 'API Key: Server Pool'}
            </button>

            {/* Auto-Speak Aloud Toggle */}
            <button
              onClick={() => {
                const nextState = !autoSpeakAloud;
                setAutoSpeakAloud(nextState);
                if (!nextState) stopAllSpeech();
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border flex items-center gap-1.5 transition-colors ${
                autoSpeakAloud
                  ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400'
              }`}
            >
              {autoSpeakAloud ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5" />}
              AI Speaks Aloud: {autoSpeakAloud ? 'ON' : 'OFF'}
            </button>

            {/* AI Voice Persona Selector */}
            <select
              value={aiVoicePersona}
              onChange={e => setAiVoicePersona(e.target.value as any)}
              className="px-2.5 py-1.5 text-xs font-mono bg-slate-950 border border-slate-700 text-slate-200 rounded-lg focus:outline-none"
            >
              <option value="Fenrir">Voice: Fenrir (Oxford RP Debater)</option>
              <option value="Kore">Voice: Kore (Collegiate Orator)</option>
              <option value="Puck">Voice: Puck (Rapid Rebuttalist)</option>
              <option value="Zephyr">Voice: Zephyr (Calm Adjudicator)</option>
              <option value="browser">Voice: Browser Native Voice</option>
            </select>

            {/* Speaking Rate Selector */}
            <select
              value={speakingRate}
              onChange={e => setSpeakingRate(parseFloat(e.target.value))}
              className="px-2 py-1.5 text-xs font-mono bg-slate-950 border border-slate-700 text-slate-200 rounded-lg focus:outline-none"
            >
              <option value={1.0}>1.0x Normal Pace</option>
              <option value={1.15}>1.15x Debate Cadence</option>
              <option value={1.3}>1.3x High-Speed Spar</option>
            </select>
          </div>
        </div>

        {/* Match Mode Tabs */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Spar Mode:</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => { setSparMode('SOLO_AI'); }}
              disabled={isDebateActive}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border flex items-center gap-1.5 transition-colors ${
                sparMode === 'SOLO_AI'
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              Solo Spar (Human vs AI)
            </button>

            <button
              onClick={() => { setSparMode('HEAD_TO_HEAD'); }}
              disabled={isDebateActive}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border flex items-center gap-1.5 transition-colors ${
                sparMode === 'HEAD_TO_HEAD'
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Duet Spar (Human vs Human)
            </button>

            <button
              onClick={() => { setSparMode('EXHIBITION'); }}
              disabled={isDebateActive}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border flex items-center gap-1.5 transition-colors ${
                sparMode === 'EXHIBITION'
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              Exhibition (AI vs AI Showcase)
            </button>
          </div>
        </div>

        {/* Live Audio Speaker Podium Bar */}
        {isCurrentlySpeaking && (
          <div className="bg-indigo-950/70 border border-indigo-500/50 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 animate-in fade-in">
            <div className="flex items-center gap-3">
              <div className="flex items-end gap-1 h-6 shrink-0">
                <span className="w-1 bg-indigo-400 rounded-full animate-bounce [animation-delay:0ms] h-3" />
                <span className="w-1 bg-indigo-400 rounded-full animate-bounce [animation-delay:150ms] h-6" />
                <span className="w-1 bg-indigo-400 rounded-full animate-bounce [animation-delay:300ms] h-4" />
                <span className="w-1 bg-indigo-400 rounded-full animate-bounce [animation-delay:75ms] h-5" />
                <span className="w-1 bg-indigo-400 rounded-full animate-bounce [animation-delay:225ms] h-2" />
              </div>

              <div>
                <span className="text-xs font-bold text-white block">
                  {activeSpeakingTitle || 'Debater is Speaking on the Floor'}
                </span>
                <p className="text-[11px] text-indigo-200 italic line-clamp-1 max-w-xl">
                  "{currentSpeechSentence}"
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Stand for POI button (when AI is speaking) */}
              <button
                onClick={handleTriggerPoiInterruption}
                className="px-3.5 py-1.5 text-xs font-bold text-amber-300 bg-amber-950/60 border border-amber-500/40 hover:bg-amber-900/60 rounded-lg flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <HelpCircle className="w-3.5 h-3.5 text-amber-400" />
                Stand for POI (Interrupt)
              </button>

              <button
                onClick={stopAllSpeech}
                className="px-3 py-1.5 text-xs font-semibold text-slate-300 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg flex items-center gap-1.5 transition-colors"
              >
                <VolumeX className="w-3.5 h-3.5" />
                Mute Voice
              </button>
            </div>
          </div>
        )}

        {/* Real-time Time Notice Banner */}
        {timeNotice && (
          <div className="bg-amber-950/50 border border-amber-500/40 rounded-xl px-4 py-2.5 flex items-center justify-between animate-fadeIn">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Clock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{timeNotice}</span>
            </div>
            <button
              onClick={() => setTimeNotice(null)}
              className="text-[11px] text-slate-400 hover:text-white underline ml-3"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Incoming Proactive AI POI Card (When AI interrupts human!) */}
        {incomingAiPoi && (
          <div className="bg-amber-950/80 border-2 border-amber-400 rounded-xl p-4 shadow-xl animate-bounce space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gavel className="w-4 h-4 text-amber-400 animate-spin" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  🔔 {incomingAiPoi.role} ({incomingAiPoi.side}) Stands: "Point of Information!"
                </span>
              </div>
              <span className="text-[11px] font-mono text-amber-300">Official 15s Window</span>
            </div>

            {!acceptedAiPoiActive ? (
              <div className="flex items-center justify-between pt-1">
                <p className="text-xs text-slate-200">
                  The opposing debater has risen to offer a POI. Will you accept or wave them down?
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={handleAcceptAiPoi}
                    className="px-3 py-1.5 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors shadow-sm"
                  >
                    Accept POI
                  </button>
                  <button
                    onClick={handleDeclineAiPoi}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    Wave Down (Decline)
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-slate-950/80 border border-amber-500/50 rounded-lg p-3 space-y-2">
                <span className="text-[11px] font-bold text-amber-300 font-mono block">
                  Spoken POI from {incomingAiPoi.role}:
                </span>
                <p className="text-xs text-white italic">"{incomingAiPoi.text}"</p>
                <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                  <span className="text-[11px] text-slate-400">
                    Respond to the POI verbally or in your draft, then resume.
                  </span>
                  <button
                    onClick={handleResumeAfterAnsweringAiPoi}
                    className="px-3 py-1 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded transition-colors"
                  >
                    Answered · Resume Speech
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Motion Input & Setup */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-slate-300">Debate Motion (Resolution)</label>
              <button
                onClick={() => {
                  const randomM = sampleMotionsBank[Math.floor(Math.random() * sampleMotionsBank.length)];
                  setMotion(randomM.motionText);
                }}
                disabled={isDebateActive}
                className="text-indigo-400 hover:text-indigo-300 font-mono flex items-center gap-1 disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3" />
                Pick Random Motion
              </button>
            </div>
            <input
              type="text"
              value={motion}
              onChange={e => setMotion(e.target.value)}
              disabled={isDebateActive}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white disabled:opacity-60 font-sans"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-300 block">Speech Length Format</label>
            <select
              value={format}
              onChange={e => handleFormatChange(e.target.value as any)}
              disabled={isDebateActive}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white disabled:opacity-60 font-mono"
            >
              <option value="WSDC_8MIN">WSDC Championship (8 min speeches)</option>
              <option value="BP_SPAR">BP Format (7 min speeches)</option>
              <option value="WSDC_4MIN">WSDC Rapid Spar (4 min speeches)</option>
              <option value="RAPID_3MIN">Express Spar (3 min speeches)</option>
            </select>
          </div>
        </div>

        {/* Head-to-Head debater names or Solo Side selection */}
        {sparMode === 'HEAD_TO_HEAD' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3 bg-slate-950/60 rounded-xl border border-slate-800">
            <div>
              <label className="text-[11px] font-bold text-emerald-400 block mb-1">
                Debater 1 Name (Proposition - Government)
              </label>
              <input
                type="text"
                value={h2hDebater1}
                onChange={e => setH2hDebater1(e.target.value)}
                disabled={isDebateActive}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-rose-400 block mb-1">
                Debater 2 Name (Opposition)
              </label>
              <input
                type="text"
                value={h2hDebater2}
                onChange={e => setH2hDebater2(e.target.value)}
                disabled={isDebateActive}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white"
              />
            </div>
          </div>
        ) : sparMode === 'SOLO_AI' ? (
          <div className="flex items-center gap-4">
            <span className="text-xs font-semibold text-slate-300">Your Side:</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setUserSide('Proposition')}
                disabled={isDebateActive}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${
                  userSide === 'Proposition'
                    ? 'bg-emerald-950 border-emerald-500 text-emerald-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Proposition (Gov)
              </button>
              <button
                onClick={() => setUserSide('Opposition')}
                disabled={isDebateActive}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${
                  userSide === 'Opposition'
                    ? 'bg-rose-950 border-rose-500 text-rose-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Opposition (Opp)
              </button>
            </div>
          </div>
        ) : null}

        {/* Commence Arena Button */}
        {!isDebateActive ? (
          <button
            onClick={handleStartDebate}
            className="w-full py-2.5 text-xs font-bold uppercase tracking-wider text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors shadow-sm flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-white" />
            Enter Arena & Commence {sparMode === 'HEAD_TO_HEAD' ? 'Head-to-Head Spar' : sparMode === 'EXHIBITION' ? 'Exhibition Showcase' : 'Verbal Spar'}
          </button>
        ) : (
          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
            <span className="text-xs text-emerald-400 font-mono font-semibold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              Round in Progress · Speeches Delivered: {speeches.length}
            </span>
            <button
              onClick={() => {
                if (window.confirm('Reset this spar round?')) {
                  stopAllSpeech();
                  setIsDebateActive(false);
                  setSpeeches([]);
                  setAdjudication(null);
                  setTimerRunning(false);
                  resetTimerMarkers();
                }
              }}
              className="text-xs text-slate-400 hover:text-rose-400 font-mono transition-colors"
            >
              Reset Round
            </button>
          </div>
        )}
      </div>

      {/* ACTIVE DEBATE ARENA */}
      {isDebateActive && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Debate Transcript & Speech Replay */}
          <div className="lg:col-span-2 space-y-4">
            {/* Speeches Feed */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 max-h-[600px] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-sm font-bold text-white">Chamber Speeches Transcript</h3>
                <span className="text-xs text-slate-400 font-mono">
                  {speeches.length} Speeches Delivered
                </span>
              </div>

              {speeches.length === 0 && !isGeneratingAiSpeech && (
                <div className="text-center py-10 text-slate-500 text-xs">
                  Awaiting opening speech from {currentActiveDebaterName}. Click microphone or type to begin.
                </div>
              )}

              {speeches.map((sp, idx) => (
                <div
                  key={idx}
                  className={`p-4 rounded-xl border space-y-2.5 ${
                    sp.side === 'Proposition'
                      ? 'bg-emerald-950/20 border-emerald-500/30'
                      : 'bg-rose-950/20 border-rose-500/30'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-bold ${
                          sp.side === 'Proposition' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {sp.speaker}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        ({sp.role})
                      </span>
                    </div>

                    <button
                      onClick={() => speakTextAloud(sp.content, `${sp.role} - ${sp.speaker}`, sp.audioBase64)}
                      className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-mono transition-colors"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Listen Aloud
                    </button>
                  </div>

                  <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line font-sans">
                    {sp.content}
                  </p>
                </div>
              ))}

              {isGeneratingAiSpeech && (
                <div className="p-4 rounded-xl bg-slate-950/80 border border-indigo-500/40 text-center space-y-2 animate-pulse">
                  <span className="text-xs font-semibold text-indigo-400">
                    AI Opponent is formulating full-length competitive arguments ({getFormatMinutes()} min case)...
                  </span>
                  <div className="h-1.5 w-32 bg-indigo-600 rounded-full mx-auto" />
                </div>
              )}
            </div>

            {/* User / Human Speech Input & Mic Controls */}
            {sparMode !== 'EXHIBITION' && (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white uppercase tracking-wider">
                      Floor: {currentActiveDebaterName} ({sparMode === 'HEAD_TO_HEAD' ? (isH2hPropTurn ? 'Proposition' : 'Opposition') : userSide})
                    </span>
                    <span className="text-[11px] text-slate-400 font-mono">
                      {wordCount} words · ~{estimatedMin} min pace
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Manual trigger for AI POI during speech if user wants to practice */}
                    {sparMode === 'SOLO_AI' && !hasOfferedAiPoiThisSpeech && (
                      <button
                        onClick={triggerProactiveAiPoi}
                        disabled={isOfferingAiPoi || !timerRunning}
                        className="px-2.5 py-1.5 text-[11px] text-amber-300 bg-amber-950/60 border border-amber-500/30 hover:bg-amber-900/60 rounded-lg flex items-center gap-1 transition-colors disabled:opacity-40"
                        title="Simulate Opposition standing up to interrupt with a 15-second POI"
                      >
                        <HelpCircle className="w-3 h-3 text-amber-400" />
                        {isOfferingAiPoi ? 'Formulating...' : 'Simulate Opposition POI'}
                      </button>
                    )}

                    <button
                      onClick={toggleMicRecording}
                      disabled={isOvertimeCutoff}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
                        isRecordingMic
                          ? 'bg-rose-600 text-white animate-pulse'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {isRecordingMic ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                      {isRecordingMic ? 'Stop Mic' : 'Live Speech-to-Text'}
                    </button>
                  </div>
                </div>

                <textarea
                  rows={5}
                  value={userDraftText}
                  onChange={e => setUserDraftText(e.target.value)}
                  disabled={isOvertimeCutoff}
                  placeholder={`Speak into your microphone or type your ${getFormatMinutes()}-minute speech: roadmap, refutations, substantive mechanisms, and delta weighing...`}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-sans leading-relaxed disabled:opacity-60"
                />

                {isOvertimeCutoff && (
                  <div className="p-2.5 bg-rose-950/60 border border-rose-500/40 rounded-lg text-xs text-rose-300 flex items-center justify-between">
                    <span>🛑 Speaking time cutoff has been enforced by the Chief Adjudicator. Submit your speech.</span>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <button
                    onClick={() => gavel.knock(1)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 bg-slate-800 rounded-lg flex items-center gap-1.5 transition-colors"
                  >
                    <Gavel className="w-3.5 h-3.5 text-amber-400" />
                    Sound Gavel
                  </button>

                  <button
                    onClick={handleUserSubmitSpeech}
                    disabled={!userDraftText.trim() || isGeneratingAiSpeech}
                    className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg flex items-center gap-2 transition-colors shadow-sm"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Deliver Speech & Yield Floor
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Official Speech Timer, Gavel Strikes, & Oral Adjudication */}
          <div className="space-y-4">
            {/* Gavel & Official Debate Timer */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 text-center space-y-4 shadow-sm">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block">
                Official Floor Timer ({getFormatMinutes()} Min)
              </span>

              <div
                className={`text-5xl font-mono font-bold tracking-tight tabular-nums ${
                  timeLeft <= 0 ? 'text-rose-500 animate-pulse' : 'text-white'
                }`}
              >
                {formatTime(timeLeft)}
              </div>

              {/* Status Indicator */}
              <div className="text-xs font-mono">
                {timeLeft > getSpeechDuration() - 60 ? (
                  <span className="text-slate-400">🔒 Protected Time (No POIs)</span>
                ) : timeLeft <= 60 && timeLeft > 0 ? (
                  <span className="text-slate-400">🔒 Protected Time (Closing)</span>
                ) : timeLeft <= 0 ? (
                  <span className="text-rose-400 font-bold">⚠️ OVERTIME GRACE</span>
                ) : (
                  <span className="text-emerald-400">🔔 Floor Open for POIs</span>
                )}
              </div>

              {/* Timer Controls */}
              <div className="flex items-center justify-center gap-2">
                <button
                  onClick={() => setTimerRunning(!timerRunning)}
                  className={`px-4 py-2 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors ${
                    timerRunning
                      ? 'bg-amber-600 text-white'
                      : 'bg-emerald-600 text-white'
                  }`}
                >
                  {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {timerRunning ? 'Pause' : 'Start Timer'}
                </button>

                <button
                  onClick={() => {
                    setTimeLeft(getSpeechDuration());
                    setTimerRunning(false);
                    resetTimerMarkers();
                  }}
                  className="p-2 text-slate-400 hover:text-white bg-slate-800 rounded-lg transition-colors"
                  title="Reset Speech Timer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                <button
                  onClick={() => gavel.knock(1)}
                  className="px-3 py-2 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg flex items-center gap-1.5 transition-colors"
                  title="Strike Gavel (1 Knock)"
                >
                  <Gavel className="w-4 h-4 text-amber-400" />
                  Knock
                </button>
              </div>

              {/* Gavel rules cheat-sheet */}
              <div className="text-[11px] text-slate-500 font-mono text-left pt-2 border-t border-slate-800/80 space-y-1">
                <div>• 1 knock at 1:00 (POIs open)</div>
                <div>• 1 knock at 1:00 left (POIs close)</div>
                <div>• 2 knocks at time expiration (0:00)</div>
                <div>• 3 knocks at -0:15 (Overtime cutoff)</div>
              </div>
            </div>

            {/* Adjudication Trigger Card */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3 shadow-sm">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Oral Adjudication & RFD
              </h4>
              <p className="text-xs text-slate-400">
                When speeches are concluded, submit the round to the AI Chief Adjudicator for a verbal RFD, clash analysis, and speaker marks.
              </p>
              <button
                onClick={handleRequestAdjudication}
                disabled={speeches.length === 0 || isJudging}
                className="w-full py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                {isJudging ? (
                  <>
                    <Sparkles className="w-4 h-4 animate-spin" />
                    Chief Adjudicator Deliberating...
                  </>
                ) : (
                  <>
                    <Award className="w-4 h-4" />
                    Call for Oral Adjudication
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INTERACTIVE HUMAN POI INTERRUPTION MODAL */}
      {isPoiModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/50 rounded-xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-bold text-white">
                  Point of Information (15s Floor Time)
                </h3>
              </div>
              <button
                onClick={handleResumeAfterPoi}
                className="text-xs text-slate-400 hover:text-white"
              >
                Cancel / Decline
              </button>
            </div>

            <p className="text-xs text-slate-300">
              You stood up to interrupt the AI speaker. Deliver your sharpest factual or logical challenge:
            </p>

            <form onSubmit={handleConfirmPoi} className="space-y-3">
              <textarea
                rows={3}
                value={poiQuestionText}
                onChange={e => setPoiQuestionText(e.target.value)}
                placeholder="e.g. If the government passes this policy, how do you prevent immediate capital flight into offshore havens?"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 font-sans"
              />

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={handleResumeAfterPoi}
                  className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                >
                  Sit Down
                </button>

                <button
                  type="submit"
                  disabled={!poiQuestionText.trim() || isAnsweringPoi}
                  className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 rounded-lg flex items-center gap-2 transition-colors shadow-sm"
                >
                  {isAnsweringPoi ? 'AI Responding Aloud...' : 'Deliver POI & Hear AI Answer'}
                </button>
              </div>
            </form>

            {poiAnswerResult && (
              <div className="p-3 bg-amber-950/40 border border-amber-500/40 rounded-lg space-y-2">
                <span className="text-[10px] font-mono uppercase text-amber-300 font-bold block">
                  AI Speaker's Verbal Response:
                </span>
                <p className="text-xs text-slate-200 italic">
                  "{poiAnswerResult}"
                </p>
                <button
                  onClick={handleResumeAfterPoi}
                  className="w-full mt-2 py-1.5 text-xs font-bold text-white bg-slate-800 hover:bg-slate-700 rounded transition-colors"
                >
                  Continue Main Speech
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* BYOK SETTINGS MODAL */}
      {showByokModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-indigo-500/50 rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Key className="w-5 h-5 text-indigo-400" />
                <h3 className="text-base font-bold text-white">API Key Settings (BYOK)</h3>
              </div>
              <button
                onClick={() => setShowByokModal(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              To prevent token exhaustion and rate limits when debating with teams, you can bring your own <strong>free personal Gemini API key</strong>.
            </p>

            <div className="bg-slate-950/60 p-3 rounded-lg border border-slate-800 text-[11px] text-slate-400 space-y-1">
              <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>100% Client-Side Privacy</span>
              </div>
              <div>• Saved locally in your browser (never stored permanently on any server).</div>
              <div>• You only have to enter it once; it persists across reloads.</div>
              <div>• Free tier keys can be generated in 30 seconds at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-indigo-400 hover:underline inline-flex items-center gap-0.5">Google AI Studio <ExternalLink className="w-2.5 h-2.5" /></a>.</div>
            </div>

            <form onSubmit={handleSaveByok} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Gemini API Key
                </label>
                <input
                  type="password"
                  value={byokInput}
                  onChange={e => setByokInput(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white placeholder-slate-600 font-mono"
                />
              </div>

              {byokSavedMsg && (
                <div className="text-xs text-emerald-400 font-mono flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> {byokSavedMsg}
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    localStorage.removeItem('tabbyspar_gemini_key');
                    setByokKey('');
                    setByokInput('');
                    setByokSavedMsg('Cleared. Using server pool.');
                  }}
                  className="px-3 py-1.5 text-xs text-rose-400 hover:text-rose-300"
                >
                  Clear Key
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowByokModal(false)}
                    className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg shadow-sm"
                  >
                    Save & Activate
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADJUDICATION / RFD MODAL OR PANEL */}
      {adjudication && (
        <div className="bg-slate-900 border border-indigo-500/40 rounded-xl p-6 space-y-6 shadow-xl">
          <div className="border-b border-slate-800 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-400 block">
                Official World Championship Adjudication
              </span>
              <h3 className="text-xl font-bold text-white mt-1">
                Reason for Decision (RFD):{' '}
                <span className="text-emerald-400">{adjudication.winner} Win</span>
              </h3>
            </div>

            <div className="flex items-center gap-3">
              <span className="px-3 py-1 bg-indigo-950 border border-indigo-500/40 text-indigo-300 text-xs font-mono font-bold rounded-lg">
                Margin: {adjudication.decisionMargin}
              </span>

              {/* Listen RFD Aloud Button */}
              <button
                onClick={handleReadRfdAloud}
                className="px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <Volume2 className="w-3.5 h-3.5" />
                {isReadingRfdAloud ? 'Stop Oral RFD' : 'Listen to Oral RFD'}
              </button>
            </div>
          </div>

          {/* RFD Summary */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
            <h4 className="text-xs font-bold uppercase text-slate-400 font-mono mb-2">
              Oral Adjudication Summary
            </h4>
            <p className="text-xs text-slate-200 leading-relaxed font-sans whitespace-pre-line">
              {adjudication.rfdSummary}
            </p>
          </div>

          {/* Clash-by-Clash Analysis */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase text-slate-400 font-mono">
              Clash Breakdown & Comparative Delta
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {adjudication.clashes.map((c, idx) => (
                <div key={idx} className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">{c.title}</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                        c.winningSide === 'Proposition'
                          ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/30'
                          : 'bg-rose-950 text-rose-400 border border-rose-500/30'
                      }`}
                    >
                      Won by {c.winningSide}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{c.resolution}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Speaker Scores Breakdown */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase text-slate-400 font-mono">
              Speaker Marks & Feedback (WSDC Rubric)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {adjudication.speakerScores.map((spkr, idx) => (
                <div key={idx} className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-white block">{spkr.speaker}</span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {spkr.role} ({spkr.side})
                      </span>
                    </div>
                    <span className="text-lg font-mono font-bold text-indigo-400 tabular-nums">
                      {spkr.totalScore}
                      <span className="text-xs text-slate-500"> / 80</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-mono bg-slate-900/60 p-1.5 rounded">
                    <div>
                      <span className="text-slate-400 block">Content</span>
                      <span className="text-white font-bold">{spkr.contentScore}/40</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Style</span>
                      <span className="text-white font-bold">{spkr.styleScore}/40</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Strategy</span>
                      <span className="text-white font-bold">{spkr.strategyScore}/20</span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 italic pt-1">{spkr.feedback}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Top Coaching Tips */}
          {adjudication.coachingTips && (
            <div className="p-4 bg-indigo-950/30 border border-indigo-500/30 rounded-lg space-y-2">
              <span className="text-xs font-bold text-indigo-300 uppercase font-mono">
                Chief Adjudicator's Coaching Takeaways
              </span>
              <ul className="text-xs text-slate-300 space-y-1 list-disc list-inside">
                {adjudication.coachingTips.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
