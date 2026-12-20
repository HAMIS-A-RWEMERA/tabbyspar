import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

import {
  getOrCreateUser,
  saveTournament,
  getTournamentById,
  publishLiveBallotSlots,
  getLiveBallotsForRound,
  submitLiveBallot,
} from './src/db/tournaments.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '10mb' }));

// Multi-Key Rotation Pool & BYOK Helper
const rawKeys = (process.env.GEMINI_API_KEY || '').split(',').map(k => k.trim()).filter(Boolean);
let currentKeyIndex = 0;

function getGeminiClient(customKey?: string): GoogleGenAI {
  const selectedKey = customKey || rawKeys[currentKeyIndex % (rawKeys.length || 1)] || process.env.GEMINI_API_KEY || '';
  return new GoogleGenAI({
    apiKey: selectedKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Resilient execution with auto-key failover if 429 quota is reached
async function callGeminiWithFailover<T>(
  reqCustomKey: string | undefined,
  operation: (client: GoogleGenAI) => Promise<T>
): Promise<T> {
  if (reqCustomKey) {
    try {
      const client = getGeminiClient(reqCustomKey);
      return await operation(client);
    } catch (err: any) {
      console.warn('Custom BYOK Gemini key failed, falling back to server pool:', err.message);
    }
  }

  const totalKeys = Math.max(rawKeys.length, 1);
  let lastError: any = null;

  for (let attempt = 0; attempt < totalKeys; attempt++) {
    const key = rawKeys[currentKeyIndex % totalKeys] || process.env.GEMINI_API_KEY || '';
    const client = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    try {
      const result = await operation(client);
      return result;
    } catch (err: any) {
      lastError = err;
      const isQuotaError = err?.status === 429 || err?.message?.includes('429') || err?.message?.includes('quota') || err?.message?.includes('RESOURCE_EXHAUSTED');
      if (isQuotaError && totalKeys > 1) {
        console.warn(`Key #${currentKeyIndex + 1} exhausted. Rotating to next available Gemini key...`);
        currentKeyIndex = (currentKeyIndex + 1) % totalKeys;
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

// Endpoint: Generate AI Opponent Speech (Scales dynamically for 3, 4, 7, and 8-minute speeches)
app.post('/api/spar/opponent', async (req, res) => {
  try {
    const { motion, format, side, roundRole, speechHistory, durationMinutes } = req.body;
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;

    if (!motion || !side) {
      return res.status(400).json({ error: 'Motion and side are required' });
    }

    const previousSpeechesContext = (speechHistory || [])
      .map((s: { role: string; speaker: string; content: string }) => `[${s.role} - ${s.speaker}]:\n${s.content}`)
      .join('\n\n');

    const totalMinutes = durationMinutes || (format === 'WSDC_8MIN' ? 8 : format === 'BP_SPAR' ? 7 : format === 'RAPID_3MIN' ? 3 : 4);

    let wordCountTarget = 'approximately 700-850 words (suitable for a crisp 4-minute speech at 180 words per minute)';
    let depthInstructions = `
- Provide 2 substantive claims with logical mechanism steps and impact calculus.
- If responding to an earlier speech, allocate 2 minutes to direct refutation and 2 minutes to positive case building.`;

    if (totalMinutes >= 7) {
      wordCountTarget = 'approximately 1,300 to 1,600 words (an authentic, full-length 7-8 minute championship speech at 180 words per minute)';
      depthInstructions = `
- This is a FULL-LENGTH 8-MINUTE CHAMPIONSHIP SPEECH. Do NOT summarize or truncate.
- Section 1: Detailed Roadmap and Strategic Framing / Characterization (approx 200 words).
- Section 2: Rigorous Multi-Layered Rebuttals with 2-3 specific mechanism critiques (approx 450 words).
- Section 3: Substantive Point 1 with comprehensive causal links, incentives, and empirical plausibility (approx 350 words).
- Section 4: Substantive Point 2 (Principle or Utilitarian Delta) with full mechanism detailing (approx 350 words).
- Section 5: Comparative Impact Calculus: Weighing on magnitude, probability, reversibility, and vulnerability, taking the other side at their best (approx 200 words).`;
    } else if (totalMinutes <= 3) {
      wordCountTarget = 'approximately 500-600 words (suitable for a rapid 3-minute spar speech)';
      depthInstructions = `
- Fast-paced, high-impact argumentation. 1 primary substantive point and 1 direct counter-claim with immediate delta weighing.`;
    }

    const prompt = `You are a world-class competitive debater competing as the ${side} (${roundRole}) under ${format || 'WSDC'} rules.
The motion for debate is: "${motion}".

Previous speeches delivered in this round so far:
${previousSpeechesContext ? previousSpeechesContext : 'None yet. You are delivering the opening speech of the round.'}

Instructions:
1. Deliver a rigorous, intellectually formidable competitive debate speech for ${side}.
2. Adhere to official competitive debate structure:
   - Clear roadmap and signposting ("First, on the question of...", "Second, on our substantive...").
   - If responding to an earlier speech, directly engage with their strongest claims and mechanisms (rebuttal and reframing), explaining why their impacts are mitigated or flipped.
   - Use crisp rhetorical debate vocabulary (e.g. "On the burden of proof", "Under our comparative", "Even if we take their highest ground", "Weighing on delta").
3. Word Count Requirement: ${wordCountTarget}.
${depthInstructions}
4. Write out the full speech transcript ready for vocal delivery.`;

    const speechText = await callGeminiWithFailover(customKey, async (client) => {
      const response = await client.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          systemInstruction: 'You are a champion debate coach and debater (WSDC/WUDC grand finalist). You speak with sharp strategic clarity, logical precision, and authentic debate rhetorical elegance. Never summarize; produce the full spoken case.',
          temperature: 0.7,
        },
      });
      return response.text || '';
    });

    res.json({
      speechText,
      role: roundRole,
      side,
    });
  } catch (error: any) {
    console.error('Error generating opponent speech:', error);
    res.status(500).json({ error: error.message || 'Failed to generate opponent speech' });
  }
});

// Endpoint: AI Proactive POI Offer (AI stands up to offer a POI during human's speech)
app.post('/api/spar/poi-offer', async (req, res) => {
  try {
    const { motion, humanSpeechContext, humanSide, aiSide, aiRole } = req.body;
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;

    const prompt = `You are the ${aiSide} (${aiRole}) listening to the ${humanSide} deliver their speech on the motion: "${motion}".
Here is what the speaker has said so far in their speech:
"${(humanSpeechContext || '').slice(-600)}"

Instructions:
Formulate an official competitive debate Point of Information (POI) to interrupt them.
- In WSDC/BP, a POI must be delivered in under 15 seconds.
- It must be a sharp, devastating question or short challenge (15-25 words max) exposing a contradiction, a missing mechanism, or a worse comparative outcome in their case.
- Start directly with the question or challenge. No pleasantries.`;

    const poiText = await callGeminiWithFailover(customKey, async (client) => {
      const response = await client.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          systemInstruction: 'You are an aggressive, sharp championship debater delivering a 15-second Point of Information. Maximum 25 words.',
          temperature: 0.8,
        },
      });
      return response.text?.trim() || 'If your mechanism is so effective, why has every empirical test of this policy resulted in immediate capital flight?';
    });

    res.json({ poiText });
  } catch (error: any) {
    console.error('Error generating proactive POI:', error);
    res.status(500).json({ error: error.message || 'Failed to generate POI offer' });
  }
});

// Endpoint: AI Adjudication & RFD (Reason for Decision)
app.post('/api/spar/judge', async (req, res) => {
  try {
    const { motion, format, speeches } = req.body;

    if (!motion || !speeches || !speeches.length) {
      return res.status(400).json({ error: 'Motion and speeches are required for adjudication' });
    }

    const debateTranscript = speeches
      .map((s: { role: string; speaker: string; side: string; content: string }) => `--- [${s.side} | ${s.role} (${s.speaker})] ---\n${s.content}`)
      .join('\n\n');

    const prompt = `You are an experienced Chief Adjudicator (CA) at a World Championship debating tournament (${format || 'WSDC'}).
The motion is: "${motion}".

Transcript of the round:
${debateTranscript}

Evaluate this debate impartially strictly using international competitive debate adjudication standards:
- Treat both sides as having equal initial burden unless established by motion type (policy, value, analysis).
- Never insert your personal political bias or subjective opinion.
- Determine which side proved their comparative world was superior through robust mechanisms and weighing.
- Identify the key clash points that decided the round.
- Score each speaker on standard debate scales:
  * WSDC: Overall 65-78 scale (typical range: 68-75), Content (out of 40), Style (out of 40), Strategy (out of 20).
- Provide constructive, actionable feedback and an insightful Oral Adjudication (Reason for Decision - RFD).`;

    const customKey = (req.headers['x-gemini-key'] as string) || undefined;

    const parsed = await callGeminiWithFailover(customKey, async (client) => {
      const response = await client.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              winner: { type: Type.STRING, description: 'Winning side: "Proposition" or "Opposition" (or "Draw")' },
              decisionMargin: { type: Type.STRING, description: 'Margin of decision (e.g. "Unanimous close decision", "Clear victory on Clash 2")' },
              rfdSummary: { type: Type.STRING, description: 'Comprehensive Oral Adjudication / RFD explaining why the round fell to the winning side.' },
              clashes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING, description: 'Title of the clash (e.g. "Right to Bodily Autonomy vs State Obligation")' },
                    propPosition: { type: Type.STRING, description: 'What Proposition argued' },
                    oppPosition: { type: Type.STRING, description: 'What Opposition responded' },
                    resolution: { type: Type.STRING, description: 'How the judge resolved this clash and which side won it' },
                    winningSide: { type: Type.STRING, description: '"Proposition" or "Opposition"' }
                  },
                  required: ['title', 'propPosition', 'oppPosition', 'resolution', 'winningSide']
                }
              },
              speakerScores: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    speaker: { type: Type.STRING },
                    role: { type: Type.STRING },
                    side: { type: Type.STRING },
                    totalScore: { type: Type.NUMBER, description: 'Standard mark between 65 and 80' },
                    contentScore: { type: Type.NUMBER, description: 'Out of 40' },
                    styleScore: { type: Type.NUMBER, description: 'Out of 40' },
                    strategyScore: { type: Type.NUMBER, description: 'Out of 20' },
                    feedback: { type: Type.STRING, description: 'Constructive tips for improvement' }
                  },
                  required: ['speaker', 'role', 'side', 'totalScore', 'contentScore', 'styleScore', 'strategyScore', 'feedback']
                }
              },
              coachingTips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3-4 top strategic takeaways for future rounds'
              }
            },
            required: ['winner', 'decisionMargin', 'rfdSummary', 'clashes', 'speakerScores', 'coachingTips']
          }
        }
      });
      return JSON.parse(response.text || '{}');
    });

    res.json(parsed);
  } catch (error: any) {
    console.error('Error adjudicating debate:', error);
    res.status(500).json({ error: error.message || 'Failed to adjudicate debate' });
  }
});

// Endpoint: AI Speech Text-to-Speech (TTS)
app.post('/api/spar/tts', async (req, res) => {
  try {
    const { text, voiceName } = req.body;
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;
    if (!text) {
      return res.status(400).json({ error: 'Text is required for TTS' });
    }

    // Truncate to reasonable length for TTS if necessary (Gemini TTS limit)
    const textToSpeak = text.length > 2000 ? text.substring(0, 2000) + '...' : text;

    const base64Audio = await callGeminiWithFailover(customKey, async (client) => {
      const response = await client.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: textToSpeak,
                speechMetadata: {
                  style: 'Articulate, confident, persuasive competitive debater speaking at a brisk, clear pace.',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voiceName || 'Fenrir' }, // Fenrir, Kore, Puck, Zephyr
            },
          },
        },
      });
      return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    });

    if (!base64Audio) {
      return res.status(500).json({ error: 'No audio returned from TTS' });
    }

    res.json({ audioBase64: base64Audio });
  } catch (error: any) {
    console.error('Error generating debate TTS:', error);
    res.status(500).json({ error: error.message || 'Failed to generate voice audio' });
  }
});

// Endpoint: AI POI Interactive Response
app.post('/api/spar/poi-response', async (req, res) => {
  try {
    const { motion, currentSpeech, poiQuestion, side } = req.body;
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;

    const prompt = `You are a competitive debater delivering a speech for ${side} on the motion: "${motion}".
The opposing debater just stood up and offered this Point of Information (POI):
"${poiQuestion || 'Could the speaker clarify their mechanism?'}"

Current context of your speech:
"${currentSpeech?.substring(0, 500) || ''}"

Respond to this POI in character as a champion debater:
1. Give a crisp 2-3 sentence rebuttal directly answering and disarming their POI.
2. End with a smooth pivot back to your substantive argument (e.g. "Which is precisely why our comparative holds...").
Keep your response under 70 words so it fits official debate POI time.`;

    const poiAnswer = await callGeminiWithFailover(customKey, async (client) => {
      const response = await client.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          systemInstruction: 'You are a quick-witted, champion competitive debater. Keep your POI answer sharp, decisive, and under 70 words.',
          temperature: 0.7,
        },
      });
      return response.text?.trim() || 'We have already accounted for that in our primary mechanism, and our comparative remains superior.';
    });

    res.json({ poiAnswer });
  } catch (error: any) {
    console.error('Error generating POI response:', error);
    res.status(500).json({ error: error.message || 'Failed to generate POI response' });
  }
});

// Database: Save/Sync Tournament to Cloud SQL
app.post('/api/tournaments/sync', async (req, res) => {
  try {
    const { tournament, ownerUid } = req.body;
    if (!tournament || !tournament.id) {
      return res.status(400).json({ error: 'Valid tournament object is required' });
    }
    const saved = await saveTournament(tournament, ownerUid || 'anonymous-director');
    res.json({ success: true, tournament: saved });
  } catch (err: any) {
    console.error('Error syncing tournament:', err);
    res.status(500).json({ error: err.message || 'Failed to sync tournament to database' });
  }
});

// Database: Load Tournament from Cloud SQL
app.get('/api/tournaments/:id', async (req, res) => {
  try {
    const tournament = await getTournamentById(req.params.id);
    if (!tournament) {
      return res.status(404).json({ error: 'Tournament not found' });
    }
    res.json({ success: true, tournament });
  } catch (err: any) {
    console.error('Error retrieving tournament:', err);
    res.status(500).json({ error: err.message || 'Failed to retrieve tournament' });
  }
});

// Database: Publish Round Live Ballot Slots (generates room PINs for judges)
app.post('/api/live-ballots/publish', async (req, res) => {
  try {
    const { tournamentId, roundNumber, pairings, teams, adjudicators } = req.body;
    if (!tournamentId || !roundNumber || !pairings) {
      return res.status(400).json({ error: 'tournamentId, roundNumber, and pairings are required' });
    }
    const published = await publishLiveBallotSlots(
      tournamentId,
      roundNumber,
      pairings,
      teams || [],
      adjudicators || []
    );
    res.json({ success: true, ballots: published });
  } catch (err: any) {
    console.error('Error publishing live ballots:', err);
    res.status(500).json({ error: err.message || 'Failed to publish live ballots' });
  }
});

// Database: Get Live Ballots for Round (for Tab Director dashboard live monitoring)
app.get('/api/live-ballots/:tournamentId/:roundNumber', async (req, res) => {
  try {
    const { tournamentId, roundNumber } = req.params;
    const ballots = await getLiveBallotsForRound(tournamentId, parseInt(roundNumber, 10));
    res.json({ success: true, ballots });
  } catch (err: any) {
    console.error('Error fetching live ballots:', err);
    res.status(500).json({ error: err.message || 'Failed to fetch live ballots' });
  }
});

// Database: Mobile Adjudicator Submit Ballot with Room PIN
app.post('/api/live-ballots/:ballotId/submit', async (req, res) => {
  try {
    const { ballotId } = req.params;
    const { pin, ballotData } = req.body;
    if (!pin || !ballotData) {
      return res.status(400).json({ error: 'PIN and ballotData are required' });
    }
    const result = await submitLiveBallot(ballotId, pin, ballotData);
    res.json({ success: true, result });
  } catch (err: any) {
    console.error('Error submitting mobile ballot:', err);
    res.status(400).json({ error: err.message || 'Failed to submit ballot' });
  }
});

// Mount Vite or serve static files
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  if (process.env.VERCEL !== '1') {
    app.listen(Number(PORT), '0.0.0.0', () => {
      console.log(`Debate Server running on http://0.0.0.0:${PORT}`);
    });
  }
}

if (process.env.VERCEL !== '1') {
  startServer();
}

export default app;
