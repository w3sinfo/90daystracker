import React, {useState} from 'react';
import {useForm} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {z} from 'zod';
import {Layers, RotateCw, Trash2} from 'lucide-react';
import {useApp} from '@/context/AuthContext';
import {scheduleNextFlashcard} from '@/lib/calculations';
import {removeDocItem, saveFlashcard} from '@/lib/firebase/firestore';
import {getTodayISO} from '@/lib/utils';
import {Button, Card, Input, Textarea} from '@/components/ui/primitives';

const cardSchema = z.object({
  question: z.string().min(2, 'Question required').max(1000),
  answer: z.string().min(1, 'Answer required').max(3000),
  topic: z.string().min(2, 'Topic required').max(100),
});

export function FlashcardsPage() {
  const {userDoc, flashcards} = useApp();
  const [showAnswer, setShowAnswer] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: {errors, isSubmitting},
  } = useForm<z.infer<typeof cardSchema>>({resolver: zodResolver(cardSchema)});

  if (!userDoc) return null;

  const today = getTodayISO();
  const dueCards = flashcards.filter((c) => c.nextReview <= today);
  const activeCard = dueCards[0];

  const onCreate = async (vals: z.infer<typeof cardSchema>) => {
    await saveFlashcard(userDoc.uid, {
      ...vals,
      interval: 1,
      easeFactor: 2.5,
      repetitions: 0,
      nextReview: today,
      reviewCount: 0,
    });
    reset();
  };

  const handleRate = async (rating: 'again' | 'good' | 'easy') => {
    if (!activeCard) return;
    const updated = scheduleNextFlashcard(activeCard, rating);
    await saveFlashcard(userDoc.uid, updated, activeCard.id);
    setShowAnswer(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Spaced Repetition Flashcards</h1>
          <p className="text-sm text-slate-500">
            Active recall powered by SM-2 revision intervals.
          </p>
        </div>
        <p className="font-mono text-xs font-semibold text-electric-500 tabular-nums">
          {dueCards.length} Due Today · {flashcards.length} Total Cards
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="flex flex-col justify-between space-y-5 p-6 lg:col-span-2">
          {activeCard ? (
            <>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-electric-500">{activeCard.topic}</span>
                <span className="font-mono tabular-nums">
                  Interval {activeCard.interval}d · Ease {activeCard.easeFactor} · Reviews{' '}
                  {activeCard.reviewCount}
                </span>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50 p-6 text-center dark:border-slate-800 dark:bg-slate-800/50">
                <p className="text-xs font-medium text-slate-400">Question</p>
                <p className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-white">
                  {activeCard.question}
                </p>

                {showAnswer && (
                  <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-700">
                    <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      Answer
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-base leading-relaxed text-slate-700 dark:text-slate-200">
                      {activeCard.answer}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap justify-center gap-3">
                {!showAnswer ? (
                  <Button onClick={() => setShowAnswer(true)}>
                    <RotateCw className="h-4 w-4" /> Reveal Answer
                  </Button>
                ) : (
                  <>
                    <Button variant="danger" onClick={() => handleRate('again')}>
                      Again (1d)
                    </Button>
                    <Button variant="secondary" onClick={() => handleRate('good')}>
                      Good
                    </Button>
                    <Button onClick={() => handleRate('easy')}>Easy</Button>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="py-16 text-center">
              <Layers className="mx-auto h-10 w-10 text-emerald-500" />
              <p className="mt-3 font-display text-lg font-bold">All caught up for today</p>
              <p className="mt-1 text-sm text-slate-500">
                Create new flashcards on the right or check back on your next scheduled review date.
              </p>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="mb-4 font-display text-lg font-bold">Create Flashcard</h2>
          <form onSubmit={handleSubmit(onCreate)} className="space-y-3">
            <div>
              <Input placeholder="Topic (e.g., TypeScript Generics)" {...register('topic')} />
              {errors.topic && <p className="mt-1 text-xs text-rose-500">{errors.topic.message}</p>}
            </div>
            <div>
              <Textarea rows={3} placeholder="Question..." {...register('question')} />
              {errors.question && (
                <p className="mt-1 text-xs text-rose-500">{errors.question.message}</p>
              )}
            </div>
            <div>
              <Textarea rows={3} placeholder="Answer..." {...register('answer')} />
              {errors.answer && (
                <p className="mt-1 text-xs text-rose-500">{errors.answer.message}</p>
              )}
            </div>
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Adding...' : 'Add Flashcard'}
            </Button>
          </form>
        </Card>
      </div>

      <Card>
        <h2 className="mb-3 font-display text-base font-bold">Card Library & Revision History</h2>
        {flashcards.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No flashcards created yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800">
                  <th className="py-2.5 pr-4">Question</th>
                  <th className="py-2.5 pr-4">Topic</th>
                  <th className="py-2.5 pr-4">Last Rating</th>
                  <th className="py-2.5 pr-4">Next Review</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {flashcards.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-4 font-medium">{c.question}</td>
                    <td className="py-2.5 pr-4 text-xs text-slate-500">{c.topic}</td>
                    <td className="py-2.5 pr-4 text-xs capitalize text-slate-500">
                      {c.lastRating || 'new'} ({c.reviewCount})
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-500 tabular-nums">
                      {c.nextReview}
                    </td>
                    <td className="py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Delete flashcard"
                        onClick={() => removeDocItem(userDoc.uid, 'flashcards', c.id)}
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
