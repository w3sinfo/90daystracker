import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI, ThinkingLevel, Type} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({limit: '1mb'}));

  app.get('/api/health', (_req, res) => {
    res.json({status: 'ok'});
  });

  // Server-side AI Learning Mentor endpoint using @google/genai
  app.post('/api/mentor', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Please add your key in Settings > Secrets to use the AI Learning Mentor.',
      });
      return;
    }

    const {track, dayNumber, topic, streak, question} = req.body || {};
    if (!track || !topic) {
      res.status(400).json({error: 'Track and topic are required.'});
      return;
    }

    const safeTrack = String(track).slice(0, 120);
    const safeTopic = String(topic).slice(0, 200);
    const safeDay = Number(dayNumber) || 1;
    const safeStreak = Number(streak) || 0;
    const safeQuestion = question ? String(question).slice(0, 500) : '';

    const prompt = safeQuestion
      ? `Student is on Day ${safeDay}/90 of ${safeTrack} (current streak: ${safeStreak} days), studying "${safeTopic}". Student asks: "${safeQuestion}". Provide a concise, practical answer with one concrete example or step.`
      : `Student is on Day ${safeDay}/90 of ${safeTrack} (current streak: ${safeStreak} days), studying "${safeTopic}". Give 2 crisp, actionable study/project tips for today and 1 practice interview question to test understanding. Keep the response under 110 words in plain, encouraging language.`;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are an experienced technical mentor helping students build real engineering skills over a 90-day structured program. Be concrete, encouraging, and concise.',
          thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
        },
      });

      const text = response.text?.trim();
      if (!text) {
        res.status(502).json({error: 'Empty response received from Gemini API.'});
        return;
      }
      res.json({advice: text});
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to reach Gemini mentor.';
      res.status(500).json({error: message});
    }
  });

  // Server-side AI Daily Knowledge Check Quiz generator using @google/genai
  app.post('/api/quiz', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add your secret key to generate fresh AI quizzes, or use the built-in topic quiz below.',
      });
      return;
    }

    const {track, dayNumber, topic, weeklyGoal} = req.body || {};
    if (!track || !topic) {
      res.status(400).json({error: 'Track and topic are required.'});
      return;
    }

    const safeTrack = String(track).slice(0, 120);
    const safeTopic = String(topic).slice(0, 200);
    const safeGoal = weeklyGoal ? String(weeklyGoal).slice(0, 200) : '';
    const safeDay = Math.max(1, Math.min(90, Number(dayNumber) || 1));

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate 5 practical multiple-choice knowledge check questions for Day ${safeDay}/90 in the "${safeTrack}" track.
Topic: "${safeTopic}".
${safeGoal ? `Weekly Goal: "${safeGoal}".` : ''}
Each question must have exactly 4 distinct options, a valid correctIndex (0 to 3), and a concise 1-sentence technical explanation.`,
        config: {
          systemInstruction:
            'You are a technical assessment author creating crisp, accurate multiple-choice questions that verify practical understanding rather than trivia.',
          thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: {type: Type.STRING},
                    options: {
                      type: Type.ARRAY,
                      items: {type: Type.STRING},
                    },
                    correctIndex: {type: Type.INTEGER},
                    explanation: {type: Type.STRING},
                  },
                  required: ['question', 'options', 'correctIndex', 'explanation'],
                },
              },
            },
            required: ['questions'],
          },
        },
      });

      const raw = response.text?.trim();
      if (!raw) {
        res.status(502).json({error: 'Empty response received from Gemini API.'});
        return;
      }

      const parsed = JSON.parse(raw) as {
        questions?: Array<{
          question?: string;
          options?: string[];
          correctIndex?: number;
          explanation?: string;
        }>;
      };

      const validQuestions = (parsed.questions || [])
        .filter(
          (q) =>
            typeof q.question === 'string' &&
            Array.isArray(q.options) &&
            q.options.length >= 4 &&
            typeof q.correctIndex === 'number' &&
            q.correctIndex >= 0 &&
            q.correctIndex <= 3 &&
            typeof q.explanation === 'string',
        )
        .slice(0, 5)
        .map((q, idx) => ({
          id: `ai-d${safeDay}-${Date.now()}-${idx}`,
          question: q.question!.trim(),
          options: q.options!.slice(0, 4).map((o) => String(o).trim()),
          correctIndex: q.correctIndex!,
          explanation: q.explanation!.trim(),
        }));

      if (validQuestions.length === 0) {
        res.status(502).json({error: 'Model did not return valid quiz questions.'});
        return;
      }

      res.json({questions: validQuestions});
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate AI quiz.';
      res.status(500).json({error: message});
    }
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
