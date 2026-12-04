import { useRef, useState } from 'react';
import { exportBackup, importBackup } from '../storage';
import { COURSE } from '../lessons/course';
import { lessonDone, type Progress } from '../useProgress';

interface Props {
  currentLesson: string | null;
  go: (id: string, step: number) => void;
  progress: Progress;
  onReset: () => void;
}

export function Sidebar({ currentLesson, go, progress, onReset }: Props) {
  const openIdx = COURSE.findIndex((m) => m.lessons.some((l) => l.id === currentLesson));
  const [open, setOpen] = useState<Set<number>>(() => new Set([Math.max(0, openIdx)]));
  const total = COURSE.reduce((n, m) => n + m.lessons.length, 0);
  const done = COURSE.reduce((n, m) => n + m.lessons.filter((l) => lessonDone(progress, l.id, l.steps.length)).length, 0);
  const isOpen = (i: number) => open.has(i) || i === openIdx;
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const doExport = () => {
    const blob = new Blob([JSON.stringify(exportBackup(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'git-visual-progresso.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const doImport = async (f: File | undefined) => {
    if (!f) return;
    const err = importBackup(await f.text());
    if (err) setMsg(err);
    else location.reload();
  };
  const doReset = () => {
    if (window.confirm('Apagar o progresso salvo neste navegador?')) onReset();
  };

  return (
    <nav className="sidebar" aria-label="Curso">
      <div className="sb-head">
        <svg viewBox="0 0 24 24" aria-hidden><path d="M3 6h7l2 2h9v11H3z" /></svg>
        <span>Curso</span>
        <span className="muted">{total} aulas</span>
      </div>
      <ul className="tree">
        {COURSE.map((m, mi) => {
          const mDone = m.lessons.filter((l) => lessonDone(progress, l.id, l.steps.length)).length;
          return (
            <li key={m.title}>
              <button
                className="mod"
                aria-expanded={isOpen(mi)}
                onClick={() => setOpen((s) => { const n = new Set(s); if (isOpen(mi)) n.delete(mi); else n.add(mi); return n; })}
              >
                <svg className="chev" viewBox="0 0 24 24" aria-hidden><path d="M9 6l6 6-6 6" /></svg>
                <span className={`folder c-${m.color}`} aria-hidden />
                <span className="mod-t">
                  {String(mi + 1).padStart(2, '0')}. {m.title}
                  {m.chapter && <small className="cap">Pro Git · cap. {m.chapter}</small>}
                </span>
                <span className="muted">{mDone}/{m.lessons.length}</span>
              </button>
              {isOpen(mi) && (
                <ul className="lessons">
                  {m.lessons.map((l) => {
                    const d = lessonDone(progress, l.id, l.steps.length);
                    return (
                      <li key={l.id}>
                        <button className={`les${l.id === currentLesson ? ' on' : ''}${d ? ' done' : ''}`} onClick={() => go(l.id, 0)}>
                          <span className="les-ico" aria-hidden>{d ? '✓' : ''}</span>
                          {l.title}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      <div className="sb-progress">
        <div className="sbp-row">
          <span>Progresso</span>
          <span>{done} / {total}</span>
        </div>
        <div className="bar"><span style={{ width: `${(done / total) * 100}%` }} /></div>
        <p className="sb-saved">Salvo automaticamente neste navegador.</p>
        <div className="sb-actions">
          <button className="link small" onClick={doExport} title="Baixar um arquivo com seu progresso">exportar</button>
          <button className="link small" onClick={() => file.current?.click()} title="Restaurar de um arquivo exportado">importar</button>
          {done > 0 && <button className="link small" onClick={doReset}>zerar</button>}
        </div>
        <input ref={file} id="import-progress" type="file" accept="application/json,.json" hidden onChange={(e) => { void doImport(e.target.files?.[0]); e.target.value = ''; }} />
        {msg && <p className="sb-saved err">{msg}</p>}
      </div>
    </nav>
  );
}
