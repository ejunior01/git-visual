import { useCallback, useEffect, useState } from 'react';
import { KEYS, read, write } from './storage';

export interface Progress {
  visited: Record<string, number[]>;
  challenges: Record<string, true>;
}

const EMPTY: Progress = { visited: {}, challenges: {} };

function load(): Progress {
  const p = read<Partial<Progress> | null>(KEYS.progress, null);
  return { visited: p?.visited ?? {}, challenges: p?.challenges ?? {} };
}

export function useProgress() {
  const [p, setP] = useState<Progress>(load);
  useEffect(() => {
    write(KEYS.progress, p);
  }, [p]);
  // outra aba do curso salvou progresso: acompanha
  useEffect(() => {
    const on = (e: StorageEvent) => { if (e.key === KEYS.progress) setP(load()); };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);
  const visit = useCallback((lesson: string, step: number) => {
    setP((cur) => {
      const list = cur.visited[lesson] ?? [];
      if (list.includes(step)) return cur;
      return { ...cur, visited: { ...cur.visited, [lesson]: [...list, step] } };
    });
  }, []);
  const solve = useCallback((key: string) => {
    setP((cur) => (cur.challenges[key] ? cur : { ...cur, challenges: { ...cur.challenges, [key]: true } }));
  }, []);
  const reset = useCallback(() => setP(EMPTY), []);
  return { progress: p, visit, solve, reset };
}

export function lessonDone(p: Progress, id: string, steps: number) {
  return (p.visited[id] ?? []).includes(steps - 1);
}
