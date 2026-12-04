import { useEffect, useMemo, useRef, useState } from 'react';
import { CHEATSHEET } from '../lessons/cheatsheet';
import { ALL_LESSONS } from '../lessons/course';

interface Hit {
  title: string;
  sub: string;
  kind: string;
  go: () => void;
}

export function Search({ onClose, go, nav }: { onClose: () => void; go: (id: string, step: number) => void; nav: (hash: string) => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const hits = useMemo<Hit[]>(() => {
    const n = norm(q.trim());
    const out: Hit[] = [];
    for (const l of ALL_LESSONS) {
      if (!n || norm(l.title + ' ' + l.subtitle).includes(n)) out.push({ title: l.title, sub: `${l.module.title} · aula`, kind: 'aula', go: () => go(l.id, 0) });
      if (n) l.steps.forEach((s, i) => {
        if (norm(s.title + ' ' + s.body).includes(n)) out.push({ title: s.title, sub: `${l.title} · passo ${i + 1}`, kind: 'passo', go: () => go(l.id, i) });
      });
    }
    if (n) for (const g of CHEATSHEET) for (const c of g.items) if (norm(c.cmd + ' ' + c.desc).includes(n)) out.push({ title: c.cmd, sub: c.desc, kind: 'comando', go: () => nav('cola') });
    return out.slice(0, 40);
  }, [q, go, nav]);

  const pick = (h?: Hit) => {
    if (!h) return;
    h.go();
    onClose();
  };

  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-label="Buscar" onMouseDown={(e) => e.stopPropagation()}>
        <label className="m-input">
          <svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          <input
            id="search-q"
            ref={input}
            value={q}
            placeholder="Buscar aulas, conceitos e comandos…"
            onChange={(e) => { setQ(e.target.value); setSel(0); }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(hits.length - 1, s + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
              else if (e.key === 'Enter') pick(hits[sel]);
            }}
          />
          <kbd>Esc</kbd>
        </label>
        <ul className="m-list">
          {hits.map((h, i) => (
            <li key={i}>
              <button className={i === sel ? 'on' : ''} onMouseEnter={() => setSel(i)} onClick={() => pick(h)}>
                <span className={`m-kind k-${h.kind}`}>{h.kind}</span>
                <span className="m-t">{h.title}</span>
                <span className="m-s">{h.sub}</span>
              </button>
            </li>
          ))}
          {!hits.length && <li className="muted m-empty">Nada encontrado.</li>}
        </ul>
      </div>
    </div>
  );
}
