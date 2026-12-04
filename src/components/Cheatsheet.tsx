import { useState } from 'react';
import { CHEATSHEET } from '../lessons/cheatsheet';
import { ALL_LESSONS } from '../lessons/course';

export function Cheatsheet({ go }: { go: (id: string, step: number) => void }) {
  const [q, setQ] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const groups = CHEATSHEET.map((g) => ({ ...g, items: g.items.filter((i) => !q || norm(i.cmd + ' ' + i.desc).includes(norm(q))) })).filter((g) => g.items.length);

  const copy = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopied(cmd);
      setTimeout(() => setCopied(null), 1400);
    } catch {
      setCopied(null);
    }
  };

  return (
    <div className="cheat">
      <header className="lesson-head">
        <div className="crumbs">Cola de comandos</div>
        <div className="lh-row">
          <h1>Os comandos que você vai usar todo dia</h1>
          <label className="cheat-search">
            <svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
            <input id="cheat-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar: reset, desfazer, remoto…" />
          </label>
        </div>
        <p className="subtitle">Agrupados pelo que você quer fazer. Os marcados em vermelho apagam trabalho: leia duas vezes antes de rodar.</p>
      </header>
      <div className="cheat-grid">
        {groups.map((g) => (
          <section key={g.title} className={`cheat-card c-${g.color}`}>
            <h3><span className="sw" />{g.title}</h3>
            <ul>
              {g.items.map((i) => {
                const lesson = i.lesson ? ALL_LESSONS.find((l) => l.id === i.lesson) : null;
                return (
                  <li key={i.cmd} className={i.danger ? 'danger' : ''}>
                    <div className="ch-row">
                      <code>{i.cmd}</code>
                      <button className="mini" onClick={() => copy(i.cmd)} aria-label={`Copiar ${i.cmd}`}>{copied === i.cmd ? 'copiado' : 'copiar'}</button>
                    </div>
                    <p>
                      {i.desc}
                      {lesson && (
                        <>
                          {' '}
                          <button className="link" onClick={() => go(lesson.id, 0)}>aula: {lesson.title}</button>
                        </>
                      )}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {!groups.length && <p className="muted">Nada encontrado para “{q}”.</p>}
      </div>
    </div>
  );
}
