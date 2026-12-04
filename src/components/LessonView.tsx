import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { play } from '../sound';
import { emptyRepo, run, runAll, echoCmd } from '../git/engine';
import type { Line, Repo } from '../git/types';
import { ALL_LESSONS } from '../lessons/course';
import { SECTIONS, SKILLS, skillUrl } from '../lessons/refs';
import type { View } from '../lessons/types';
import type { Progress } from '../useProgress';
import { Rich } from './Rich';
import { Stage } from './Stage';
import { parseTodoPreview } from './TodoEditor';

type L = (typeof ALL_LESSONS)[number];

interface Props {
  lesson: L;
  step: number;
  go: (lessonId: string, step: number) => void;
  progress: Progress;
  visit: (id: string, step: number) => void;
  solve: (key: string) => void;
}

const DELAY = 1150;

export function LessonView({ lesson, step, go, progress, visit, solve }: Props) {
  const s = lesson.steps[step];
  const total = lesson.steps.length;
  const idx = ALL_LESSONS.findIndex((l) => l.id === lesson.id);
  const next = ALL_LESSONS[idx + 1];

  // estado antes de cada passo (cumulativo)
  const before = useMemo(() => {
    const out: Repo[] = [];
    let r = runAll(emptyRepo(), lesson.setup);
    for (const st of lesson.steps) {
      out.push(r);
      r = runAll(r, st.run ?? []);
    }
    return out;
  }, [lesson]);

  const [repo, setRepo] = useState<Repo>(before[step]);
  const [lines, setLines] = useState<Line[]>([]);
  const [pos, setPos] = useState(0);
  const [paused, setPaused] = useState(false);
  const [replayKey, setReplayKey] = useState(0);
  const [view, setView] = useState<View>(s.view ?? lesson.view);
  const [showSol, setShowSol] = useState(false);
  const [solved, setSolved] = useState(false);
  const repoRef = useRef(repo);
  repoRef.current = repo;

  const queue = s.run ?? [];
  const playing = pos < queue.length;
  const chKey = `${lesson.id}-${step}`;

  useEffect(() => {
    setRepo(before[step]);
    setLines([]);
    setPos(0);
    setPaused(false);
    setShowSol(false);
    setSolved(false);
    visit(lesson.id, step);
    play('step');
  }, [before, step, replayKey, lesson.id, visit]);

  useEffect(() => {
    if (solved) play('success');
  }, [solved]);

  useEffect(() => {
    setView(s.view ?? lesson.view);
  }, [s, lesson]);

  useEffect(() => {
    if (!playing || paused) return;
    const t = setTimeout(() => {
      const cmd = queue[pos];
      const res = run(repoRef.current, cmd);
      setRepo(res.repo);
      setLines((ls) => [...ls, ...echoCmd(cmd), ...res.lines]);
      setPos((p) => p + 1);
    }, pos === 0 ? 650 : DELAY);
    return () => clearTimeout(t);
  }, [pos, paused, playing, queue]);

  const exec = useCallback(
    (cmd: string) => {
      const res = run(repoRef.current, cmd);
      setRepo(res.repo);
      setLines((ls) => [...ls, ...echoCmd(cmd), ...res.lines]);
      if (s.challenge && s.challenge.check(res.repo)) {
        setSolved(true);
        solve(chKey);
      }
    },
    [s, solve, chKey],
  );

  const skip = useCallback(() => {
    if (!playing) return;
    let r = repoRef.current;
    const extra: Line[] = [];
    for (const c of queue.slice(pos)) {
      const res = run(r, c);
      r = res.repo;
      extra.push(...echoCmd(c), ...res.lines);
    }
    setRepo(r);
    setLines((ls) => [...ls, ...extra]);
    setPos(queue.length);
  }, [playing, queue, pos]);

  const prev = () => (step > 0 ? go(lesson.id, step - 1) : idx > 0 ? go(ALL_LESSONS[idx - 1].id, ALL_LESSONS[idx - 1].steps.length - 1) : undefined);
  const fwd = () => (step < total - 1 ? go(lesson.id, step + 1) : next ? go(next.id, 0) : undefined);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') fwd();
      else if (e.key === 'ArrowLeft') prev();
      else if (e.key === 'r' || e.key === 'R') setReplayKey((k) => k + 1);
      else if (e.key === ' ') { e.preventDefault(); setPaused((p) => !p); }
      else return;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const visited = progress.visited[lesson.id] ?? [];
  const learnDone = (i: number) => {
    const threshold = Math.ceil(((i + 1) / lesson.learn.length) * total) - 1;
    return visited.some((v) => v >= threshold);
  };
  const wasSolved = solved || !!progress.challenges[chKey];
  const nextLabel = step < total - 1 ? `Próximo: ${lesson.steps[step + 1].label}` : next ? `Próxima aula: ${next.title}` : 'Fim do curso';

  return (
    <div className="lesson">
      <div className="lesson-main">
        <header className="lesson-head">
          <div className="crumbs">
            {String(lesson.moduleIndex + 1).padStart(2, '0')}. {lesson.module.title} <span>/</span> Aula {lesson.lessonIndex + 1} de {lesson.module.lessons.length}
            {lesson.module.chapter && <> <span>/</span> Pro Git cap. {lesson.module.chapter}</>}
          </div>
          <div className="lh-row">
            <h1>{lesson.title}</h1>
            <div className="chips">
              <span className="chip c-yellow">
                <svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></svg>
                {lesson.minutes} min
              </span>
              <span className="chip c-green">{lesson.level}</span>
              <span className="chip c-purple">{total} passos</span>
            </div>
          </div>
          <p className="subtitle">{lesson.subtitle}</p>
        </header>

        <Stage
          repo={repo}
          lines={lines}
          view={view}
          onView={setView}
          onCommand={exec}
          onClear={() => setLines([])}
          inputDisabled={playing && !paused}
          todoPreview={repo.todo && playing ? parseTodoPreview(queue[pos], repo.todo) : null}
          banner={
            s.challenge ? (
              <div className={`challenge-banner${wasSolved ? ' done' : ''}`}>
                <strong>{wasSolved ? '✓ Desafio concluído' : 'Desafio'}</strong> {s.challenge.goal}
              </div>
            ) : null
          }
          controls={
            <>
              <button className="btn" onClick={() => setReplayKey((k) => k + 1)} title="Reiniciar o passo (R)">
                <svg viewBox="0 0 24 24" aria-hidden><path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4" /></svg>
                Replay
              </button>
              {playing ? (
                <>
                  <button className="btn" onClick={() => setPaused((p) => !p)} title="Pausar (Espaço)">
                    {paused ? (
                      <svg viewBox="0 0 24 24" aria-hidden><path d="M7 5l12 7-12 7z" /></svg>
                    ) : (
                      <svg viewBox="0 0 24 24" aria-hidden><path d="M8 5v14M16 5v14" /></svg>
                    )}
                    {paused ? 'Continuar' : 'Pausar'}
                  </button>
                  <button className="btn" onClick={skip} title="Executar tudo agora">Pular</button>
                </>
              ) : null}
            </>
          }
        />

        <nav className="stepper" aria-label="Passos da aula">
          <div className="stepper-h">
            <span>Nesta aula</span>
            <span className="muted">Passo {step + 1} de {total}</span>
          </div>
          <ol>
            {lesson.steps.map((st, i) => (
              <li key={i} className={`${i === step ? 'on' : ''}${visited.includes(i) ? ' seen' : ''}${st.challenge ? ' ch' : ''}`}>
                <button onClick={() => go(lesson.id, i)} aria-current={i === step ? 'step' : undefined}>
                  <span className="dot">{progress.challenges[`${lesson.id}-${i}`] ? '✓' : i + 1}</span>
                  <span className="sl">{st.label}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </div>

      <aside className="lesson-side">
        <div className="step-card" key={step}>
          <div className="sc-top">
            <span className="sc-n">Passo {step + 1} / {total}</span>
            {s.tag && <span className={`tag t-${s.tag.replace(/\s/g, '-')}`}>{s.tag}</span>}
          </div>
          <h2>{s.title}</h2>
          <Rich text={s.body} className="prose" />
          {s.key && (
            <div className="key">
              <span className="key-ico" aria-hidden>
                <svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /></svg>
              </span>
              <div>
                <div className="key-l">Ideia-chave</div>
                <Rich text={s.key} />
              </div>
            </div>
          )}
          {s.challenge && (
            <div className={`ch-box${wasSolved ? ' done' : ''}`}>
              <div className="ch-goal">
                <span>{wasSolved ? '✓' : '◎'}</span>
                {wasSolved ? 'Mandou bem! Desafio concluído.' : s.challenge.goal}
              </div>
              {!wasSolved && <p className="muted small">Dica: {s.challenge.hint}</p>}
              <button className="link" onClick={() => setShowSol((v) => !v)}>{showSol ? 'Esconder solução' : 'Ver uma solução'}</button>
              {showSol && (
                <pre className="sol">{s.challenge.solution.map((c) => `$ ${c}`).join('\n')}</pre>
              )}
            </div>
          )}
          {!s.challenge && !playing && queue.length > 0 && (
            <p className="muted small try">Experimente: o terminal está livre. Digite comandos e veja o grafo reagir; Replay restaura o passo.</p>
          )}
          <div className="sc-nav">
            <button className="btn" onClick={prev} disabled={step === 0 && idx === 0}>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
              Voltar
            </button>
            <button className="btn primary" onClick={fwd} disabled={step === total - 1 && !next}>
              <span>{nextLabel}</span>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </button>
          </div>
          <div className="kbd-hint">
            <kbd>←</kbd><kbd>→</kbd> passo · <kbd>R</kbd> replay · <kbd>Espaço</kbd> pausa
          </div>
        </div>

        <div className="learn-card">
          <h3>Você vai aprender</h3>
          <ul>
            {lesson.learn.map((t, i) => (
              <li key={i} className={learnDone(i) ? 'done' : ''}>
                <span className="cb" aria-hidden>{learnDone(i) ? '✓' : ''}</span>
                {t}
              </li>
            ))}
          </ul>
        </div>

        {((lesson.book?.length ?? 0) > 0 || (lesson.skills?.length ?? 0) > 0) && (
          <div className="refs-card">
            <h3>Para ir além</h3>
            {(lesson.book ?? []).map((b) => SECTIONS[b] && (
              <a key={b} className="ref" href={SECTIONS[b].url} target="_blank" rel="noreferrer">
                <span className="ref-ico book" aria-hidden>
                  <svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11" /></svg>
                </span>
                <span><small>Pro Git · {b}</small>{SECTIONS[b].title}</span>
              </a>
            ))}
            {(lesson.skills ?? []).map((s) => SKILLS[s] && (
              <a key={s} className="ref" href={skillUrl(s)} target="_blank" rel="noreferrer">
                <span className="ref-ico skill" aria-hidden>
                  <svg viewBox="0 0 24 24"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5" /></svg>
                </span>
                <span><small>GitHub Skills · curso prático</small>{SKILLS[s].title}</span>
              </a>
            ))}
            <a className="link small" href="#recursos">Ver o mapa completo do livro e dos cursos →</a>
          </div>
        )}
      </aside>
    </div>
  );
}
