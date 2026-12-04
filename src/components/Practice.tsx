import { useCallback, useEffect, useRef, useState } from 'react';
import { emptyRepo, run, runAll, echoCmd } from '../git/engine';
import type { Line, Repo } from '../git/types';
import { EXERCISES, SCENARIOS, type Scenario } from '../lessons/practice';
import type { View } from '../lessons/types';
import type { Progress } from '../useProgress';
import { Stage } from './Stage';
import { KEYS, read, write } from '../storage';
import { play } from '../sound';

interface Saved {
  id: string;
  repo: Repo;
  lines: Line[];
  view: View;
  solved: boolean;
}

const ALL = [...SCENARIOS, ...EXERCISES];
const intro = (s: Scenario): Line => ({ kind: 'comment', text: `# ${s.title}: ${s.desc}` });

function restore(): Saved | null {
  const s = read<Saved | null>(KEYS.practice, null);
  if (!s || !ALL.some((x) => x.id === s.id) || !s.repo || !Array.isArray(s.repo.seen) || !Array.isArray(s.lines)) return null;
  return s;
}

interface Props {
  progress: Progress;
  solve: (key: string) => void;
}

export function Practice({ progress, solve }: Props) {
  const [saved] = useState(restore);
  const [current, setCurrent] = useState<Scenario>(() => (saved && ALL.find((x) => x.id === saved.id)) || SCENARIOS[1]);
  const [repo, setRepo] = useState<Repo>(() => saved?.repo ?? runAll(emptyRepo(), SCENARIOS[1].setup));
  const origin = repo.remotes.origin ? repo.servers[repo.remotes.origin] : undefined;
  const [lines, setLines] = useState<Line[]>(() =>
    saved ? [...saved.lines, { kind: 'comment', text: '# sessão restaurada: o simulador continua de onde você parou' }] : [intro(SCENARIOS[1])],
  );
  const [view, setView] = useState<View>(saved?.view ?? 'graph');
  const [solved, setSolved] = useState(saved?.solved ?? false);
  const [undo, setUndo] = useState<Repo[]>([]);
  const repoRef = useRef(repo);
  repoRef.current = repo;

  const exercise = EXERCISES.find((e) => e.id === current.id);

  const load = (s: Scenario) => {
    play('step');
    setCurrent(s);
    const r = runAll(emptyRepo(), s.setup);
    setRepo(r);
    setUndo([]);
    setSolved(false);
    setLines([intro(s)]);
    setView(['equipe', 'github', 'fork', 'ex-sync', 'ex-push', 'ex-pr'].includes(s.id) ? 'remote' : s.id === 'vazio' ? 'areas' : 'graph');
  };

  // som de missão cumprida só quando o exercício passa a estar resolvido
  const wasSolved = useRef(solved);
  useEffect(() => {
    if (solved && !wasSolved.current) play('success');
    wasSolved.current = solved;
  }, [solved]);

  // guarda a sessão da prática (cenário, repositório simulado, terminal) a cada mudança
  useEffect(() => {
    const t = setTimeout(() => write(KEYS.practice, { id: current.id, repo, lines: lines.slice(-150), view, solved } satisfies Saved), 250);
    return () => clearTimeout(t);
  }, [current, repo, lines, view, solved]);

  const exec = useCallback(
    (cmd: string) => {
      const res = run(repoRef.current, cmd);
      if (res.repo !== repoRef.current) setUndo((u) => [...u.slice(-30), repoRef.current]);
      setRepo(res.repo);
      setLines((ls) => [...ls, ...echoCmd(cmd), ...res.lines]);
      if (exercise && exercise.check(res.repo)) {
        setSolved(true);
        solve(`pratica-${exercise.id}`);
      }
    },
    [exercise, solve],
  );

  const doUndo = () => {
    const prev = undo[undo.length - 1];
    if (!prev) return;
    setRepo(prev);
    setUndo((u) => u.slice(0, -1));
    setLines((ls) => [...ls, { kind: 'comment', text: '# desfeito (o simulador voltou um comando)' }]);
  };

  return (
    <div className="practice">
      <aside className="pr-side">
        <h3>Cenários livres</h3>
        <ul className="pr-list">
          {SCENARIOS.map((s) => (
            <li key={s.id}>
              <button className={current.id === s.id ? 'on' : ''} onClick={() => load(s)}>
                <strong>{s.title}</strong>
                <span>{s.desc}</span>
              </button>
            </li>
          ))}
        </ul>
        <h3>Exercícios</h3>
        <ul className="pr-list">
          {EXERCISES.map((e) => (
            <li key={e.id}>
              <button className={current.id === e.id ? 'on' : ''} onClick={() => load(e)}>
                <strong>
                  {progress.challenges[`pratica-${e.id}`] && <span className="ok">✓ </span>}
                  {e.title}
                </strong>
                <span>{e.desc}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="pr-main">
        <header className="lesson-head">
          <div className="crumbs">Prática <span>/</span> {exercise ? 'Exercício' : 'Cenário livre'}</div>
          <h1>{current.title}</h1>
          <p className="subtitle">{current.desc}</p>
        </header>
        <Stage
          repo={repo}
          lines={lines}
          view={view}
          onView={setView}
          onCommand={exec}
          onClear={() => setLines([])}
          tallTerminal
          banner={
            exercise ? (
              <div className={`challenge-banner${solved ? ' done' : ''}`}>
                <strong>{solved ? '✓ Concluído' : 'Objetivo'}</strong> {exercise.goal}
                {!solved && <details><summary>Dica</summary>{exercise.hint}</details>}
              </div>
            ) : null
          }
          controls={
            <>
              <button className="btn" onClick={doUndo} disabled={!undo.length} title="Desfazer o último comando do simulador">
                <svg viewBox="0 0 24 24" aria-hidden><path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></svg>
                Desfazer
              </button>
              <button className="btn" onClick={() => load(current)} title="Recomeçar o cenário">
                <svg viewBox="0 0 24 24" aria-hidden><path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4" /></svg>
                Reiniciar
              </button>
              {origin && Object.keys(origin.branches).length > 0 && (
                <button className="btn" onClick={() => exec(`colega ${origin.defaultBranch in origin.branches ? origin.defaultBranch : Object.keys(origin.branches)[0]} "Commit de um colega"`)}>
                  <svg viewBox="0 0 24 24" aria-hidden><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M17 7v6M14 10h6" /></svg>
                  Commit de um colega
                </button>
              )}
            </>
          }
        />
      </section>
    </div>
  );
}
