import React, {useMemo, useState} from 'react';
import {useForm} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {z} from 'zod';
import {NotebookPen, Search, Trash2} from 'lucide-react';
import {useApp} from '@/context/AuthContext';
import {removeDocItem, saveNote} from '@/lib/firebase/firestore';
import {getTodayISO} from '@/lib/utils';
import {NoteItem} from '@/types';
import {Button, Card, Input, Textarea} from '@/components/ui/primitives';

const noteSchema = z.object({
  title: z.string().min(2, 'Title is required').max(160),
  topic: z.string().min(2, 'Topic is required').max(100),
  content: z.string().min(3, 'Write some note content').max(15000),
  dayNumber: z.string().optional(),
});

export function NotesPage() {
  const {userDoc, notes, stats} = useApp();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<NoteItem | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: {errors, isSubmitting},
  } = useForm<z.infer<typeof noteSchema>>({
    resolver: zodResolver(noteSchema),
    defaultValues: {dayNumber: stats ? String(stats.currentDay) : '1'},
  });

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.topic.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q),
    );
  }, [notes, search]);

  if (!userDoc) return null;

  const onSubmit = async (vals: z.infer<typeof noteSchema>) => {
    const parsedDay = vals.dayNumber ? Number(vals.dayNumber) : undefined;
    await saveNote(
      userDoc.uid,
      {
        title: vals.title,
        topic: vals.topic,
        content: vals.content,
        date: editing?.date || getTodayISO(),
        ...(parsedDay && parsedDay >= 1 && parsedDay <= 90 ? {dayNumber: parsedDay} : {}),
      },
      editing?.id,
    );
    setEditing(null);
    reset({title: '', topic: '', content: '', dayNumber: stats ? String(stats.currentDay) : '1'});
  };

  const startEdit = (n: NoteItem) => {
    setEditing(n);
    setValue('title', n.title);
    setValue('topic', n.topic);
    setValue('content', n.content);
    setValue('dayNumber', n.dayNumber ? String(n.dayNumber) : '');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Notes & Learning Journal</h1>
          <p className="text-sm text-slate-500">
            Capture concepts, debugging discoveries, and daily summaries.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <Input
            className="pl-10"
            placeholder="Search notes or topics..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="h-fit">
          <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-bold">
            <NotebookPen className="h-5 w-5 text-electric-500" />
            {editing ? 'Edit Note' : 'New Journal Entry'}
          </h2>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
            <div>
              <Input placeholder="Note title" {...register('title')} />
              {errors.title && <p className="mt-1 text-xs text-rose-500">{errors.title.message}</p>}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <Input placeholder="Topic (e.g., React Hooks)" {...register('topic')} />
                {errors.topic && <p className="mt-1 text-xs text-rose-500">{errors.topic.message}</p>}
              </div>
              <Input type="number" min={1} max={90} placeholder="Day" {...register('dayNumber')} />
            </div>
            <div>
              <Textarea rows={6} placeholder="Write key takeaways..." {...register('content')} />
              {errors.content && <p className="mt-1 text-xs text-rose-500">{errors.content.message}</p>}
            </div>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1" disabled={isSubmitting}>
                {editing ? 'Update Note' : 'Save Note'}
              </Button>
              {editing && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditing(null);
                    reset();
                  }}
                >
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          {filtered.length === 0 ? (
            <Card className="py-12 text-center text-sm text-slate-500">
              No notes found. Create your first learning journal entry on the left.
            </Card>
          ) : (
            filtered.map((n) => (
              <Card key={n.id} className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {n.title}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {n.topic} · {n.date}
                      {n.dayNumber ? ` · Day ${n.dayNumber}` : ''}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => startEdit(n)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Delete note"
                      onClick={() => removeDocItem(userDoc.uid, 'notes', n.id)}
                    >
                      <Trash2 className="h-4 w-4 text-rose-500" />
                    </Button>
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {n.content}
                </p>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
