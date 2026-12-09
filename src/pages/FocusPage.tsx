import React, {useEffect, useRef, useState} from 'react';
import {CheckCircle2, Pause, Play, RotateCcw, Timer} from 'lucide-react';
import {useApp, useTrackRoadmap} from '@/context/AuthContext';
import {addFocusSession, upsertDailyProgress} from '@/lib/firebase/firestore';
import {addDaysISO, getTodayISO} from '@/lib/utils';
import {FocusMode} from '@/types';
import {Button, Card, Input} from '@/components/ui/primitives';

const DURATIONS: Record<FocusMode, number> = {
  focus: 25 * 60,
  'short-break': 5 * 60,
  'long-break': 15 * 60,
};

export function FocusPage() {
  const {userDoc, stats, progressMap, focusSessions} = useApp();
  const roadmap = useTrackRoadmap();
  const [mode, setMode] = useState<FocusMode>('focus');
  const [secondsLeft, setSecondsLeft] = useState(DURATIONS.focus);
  const [running, setRunning] = useState(false);
  const [topic, setTopic] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const completedRef = useRef(false);

  const currentTopic =
    topic.trim() || (stats ? roadmap[stats.currentDay - 1]?.topic : 'Deep Work Session') || 'Deep Work';

  const logSession = async (completedMode: FocusMode, customMinutes?: number) => {
    if (!userDoc || !stats) return;
    const mins = customMinutes ?? DURATIONS[completedMode] / 60;
    await addFocusSession(userDoc.uid, {
      mode: completedMode,
      durationMinutes: mins,
      date: getTodayISO(),
      topic: currentTopic,
    });
    if (completedMode === 'focus') {
      const existingEntry = progressMap[stats.currentDay];
      const existingMins = existingEntry?.focusMinutes || 0;
      await upsertDailyProgress(
        userDoc.uid,
        stats.currentDay,
        addDaysISO(userDoc.startDate, stats.currentDay - 1),
        {focusMinutes: existingMins + mins},
        existingEntry,
      );
    }
    setStatusMsg(`Logged ${mins}m ${completedMode} session.`);
    setTimeout(() => setStatusMsg(''), 4000);
  };

  useEffect(() => {
    if (!running) return;
    completedRef.current = false;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (!completedRef.current) {
            completedRef.current = true;
            logSession(mode);
          }
          return DURATIONS[mode];
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, mode]);

  const switchMode = (next: FocusMode) => {
    setRunning(false);
    setMode(next);
    setSecondsLeft(DURATIONS[next]);
  };

  const elapsedMinutes = Math.max(1, Math.round((DURATIONS[mode] - secondsLeft) / 60));
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Pomodoro Focus Timer</h1>
        <p className="text-sm text-slate-500">
          Completed focus blocks automatically credit minutes and XP to your 90-day tracker.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="flex flex-col items-center space-y-6 p-8 text-center">
          <div className="flex flex-wrap justify-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                ['focus', 'Focus 25m'],
                ['short-break', 'Short Break 5m'],
                ['long-break', 'Long Break 15m'],
              ] as [FocusMode, string][]
            ).map(([m, label]) => (
              <button
                key={m}
                onClick={() => switchMode(m)}
                className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  mode === m
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="font-mono text-7xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
            {mm}:{ss}
          </div>

          <Input
            placeholder={`Session topic (default: ${currentTopic})`}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="max-w-sm text-center"
          />

          <div className="flex flex-wrap justify-center gap-3">
            <Button size="lg" onClick={() => setRunning((r) => !r)}>
              {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {running ? 'Pause' : 'Start'}
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => {
                setRunning(false);
                setSecondsLeft(DURATIONS[mode]);
              }}
            >
              <RotateCcw className="h-4 w-4" /> Reset
            </Button>
            {secondsLeft < DURATIONS[mode] && (
              <Button
                size="lg"
                variant="secondary"
                onClick={() => {
                  setRunning(false);
                  logSession(mode, elapsedMinutes);
                  setSecondsLeft(DURATIONS[mode]);
                }}
              >
                <CheckCircle2 className="h-4 w-4" /> Finish & Log ({elapsedMinutes}m)
              </Button>
            )}
          </div>

          {statusMsg && (
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {statusMsg}
            </p>
          )}
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold">
              <Timer className="h-5 w-5 text-electric-500" /> Session History
            </h2>
            <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
              Today {stats?.todayFocusMinutes ?? 0}m · Total{' '}
              {((stats?.totalFocusMinutes ?? 0) / 60).toFixed(1)}h
            </span>
          </div>

          {focusSessions.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No completed focus sessions yet. Start your first 25-minute block.
            </p>
          ) : (
            <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto pr-1 dark:divide-slate-800">
              {focusSessions.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{s.topic}</p>
                    <p className="text-xs text-slate-400">
                      {s.date} · {s.mode}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                    {s.durationMinutes} min
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
