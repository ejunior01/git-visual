import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { play } from '../sound';
import { currentBranch, fileStatuses, headId, isAncestor } from '../git/engine';
import { layoutLocal } from '../git/layout';
import type { Line, Repo } from '../git/types';
import type { View } from '../lessons/types';
import { Areas } from './Areas';
import { Graph } from './Graph';
import { Objects } from './Objects';
import { RemoteView } from './RemoteView';
import { TodoEditor } from './TodoEditor';
import { todoLine } from '../git/engine';
import type { TodoItem } from '../git/types';
import { Terminal } from './Terminal';

interface Props {
  repo: Repo;
  lines: Line[];
  view: View;
  onView: (v: View) => void;
  onCommand?: (c: string) => void;
  onClear?: () => void;
  inputDisabled?: boolean;
  controls?: ReactNode;
  banner?: ReactNode;
  tallTerminal?: boolean;
  /** pré-visualização das ações do rebase -i que a lição vai aplicar */
  todoPreview?: TodoItem[] | null;
}

function Stat({ label, value, tone, icon }: { label: string; value: ReactNode; tone?: string; icon: ReactNode }) {
  return (
    <div className={`stat${tone ? ` tone-${tone}` : ''}`}>
      <span className="stat-l">
        <svg viewBox="0 0 24 24" aria-hidden>{icon}</svg>
        {label}
      </span>
      <span className="stat-v" key={typeof value === 'string' || typeof value === 'number' ? String(value) : undefined}>{value}</span>
    </div>
  );
}

function syncInfo(r: Repo): { text: string; tone?: string } | null {
  if (!Object.keys(r.remotes).length) return null;
  const b = currentBranch(r);
  const up = b ? r.upstream[b] : undefined;
  const mine = b ? r.branches[b] : undefined;
  const theirs = up ? r.tracking[up] : undefined;
  if (!up || !mine || !theirs) return { text: 'sem upstream', tone: 'muted' };
  if (mine === theirs) return { text: 'em dia', tone: 'good' };
  if (isAncestor(r, theirs, mine)) return { text: 'à frente ↑', tone: 'warn' };
  if (isAncestor(r, mine, theirs)) return { text: 'atrás ↓', tone: 'warn' };
  return { text: 'divergiu', tone: 'bad' };
}

export function Stage({ repo, lines, view, onView, onCommand, onClear, inputDisabled, controls, banner, tallTerminal, todoPreview }: Props) {
  const local = useMemo(() => layoutLocal(repo), [repo]);
  const st = fileStatuses(repo);
  const staged = st.filter((f) => f.staged !== 'none').length;
  const changed = st.filter((f) => f.work !== 'clean').length;
  const conflicts = st.filter((f) => f.work === 'conflict').length;
  const sync = syncInfo(repo);
  const head = headId(repo);
  const branch = currentBranch(repo);
  // conta mudanças no repositório para disparar a varredura do tema Futuro
  const pulse = useRef({ repo, n: 0 });
  if (pulse.current.repo !== repo) pulse.current = { repo, n: pulse.current.n + 1 };

  // sons: um por leva de linhas novas no terminal
  const heard = useRef({ lines, repo });
  useEffect(() => {
    const prev = heard.current;
    heard.current = { lines, repo };
    if (!prev.repo.todo && repo.todo) play('open');
    if (lines.length <= prev.lines.length || prev.lines.some((l, i) => lines[i] !== l)) return;
    const fresh = lines.slice(prev.lines.length);
    if (fresh.some((l) => l.kind === 'err')) return play('error');
    if (repo.seen.length > prev.repo.seen.length) {
      const h = headId(repo);
      return play(h && repo.commits[h]?.parents.length > 1 && prev.repo.commits[h] === undefined ? 'merge' : 'commit');
    }
    if (fresh.some((l) => l.kind === 'cmd')) play('send');
  }, [lines, repo]);

  return (
    <div className="stage">
      <div className="stage-top">
        <div className="stats">
          <Stat
            label="HEAD"
            icon={<path d="M12 3v18M5 10l7-7 7 7" />}
            value={!repo.initialized ? '—' : branch ? `→ ${branch}` : `${head?.slice(0, 7)} (solto)`}
            tone={repo.head.kind === 'detached' ? 'warn' : undefined}
          />
          <Stat label="Commits" icon={<><circle cx="12" cy="12" r="4" /><path d="M2 12h6M16 12h6" /></>} value={repo.seen.length} />
          <Stat label="Branches" icon={<><circle cx="6" cy="5" r="2" /><circle cx="6" cy="19" r="2" /><circle cx="18" cy="8" r="2" /><path d="M6 7v10M18 10c0 5-12 3-12 7" /></>} value={Object.keys(repo.branches).length} />
          <Stat label="Preparados" icon={<path d="M4 7h16v12H4zM8 7V4h8v3" />} value={staged} tone={staged ? 'good' : undefined} />
          <Stat
            label={conflicts ? 'Conflitos' : 'Alterados'}
            icon={<path d="M4 20l4-1 11-11-3-3L5 16zM14 6l3 3" />}
            value={conflicts || changed}
            tone={conflicts ? 'bad' : changed ? 'warn' : undefined}
          />
          {sync && <Stat label="Remoto" icon={<path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.5 3.5 0 0 0 7 18z" />} value={sync.text} tone={sync.tone} />}
        </div>
        <div className="stage-ctl">{controls}</div>
      </div>

      <div className="view-tabs" role="tablist">
        {([['areas', 'Áreas'], ['graph', 'Grafo'], ['split', 'Ambos'], ['remote', 'Remotos'], ['objects', 'Objetos']] as [View, string][]).map(([v, l]) => (
          <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => { if (v !== view) play('tab'); onView(v); }}>
            {l}
          </button>
        ))}
        {repo.merging && <span className="merge-flag">MERGING — resolva os conflitos</span>}
        {repo.bisect && (
          <span className="merge-flag bisect">
            BISECTING{repo.bisect.found ? ` — culpado: ${repo.bisect.found.slice(0, 7)}` : ` — ${repo.bisect.good.length} bom · ${repo.bisect.bad ? '1 ruim' : 'falta o ruim'}`}
          </span>
        )}
        {repo.stash.length > 0 && <span className="stash-flag">stash: {repo.stash.length}</span>}
      </div>

      <div className={`viz v-${view}`}>
        {pulse.current.n > 0 && <div className="viz-scan" key={pulse.current.n} aria-hidden />}
        {banner}
        {repo.todo && (
          <TodoEditor
            req={repo.todo}
            preview={todoPreview}
            readOnly={inputDisabled || !onCommand || !!todoPreview}
            onApply={(items) => onCommand?.(todoLine(items))}
            onAbort={() => onCommand?.('git rebase --abort')}
          />
        )}
        {(view === 'areas' || view === 'split') && <Areas repo={repo} compact={view === 'split'} />}
        {(view === 'graph' || view === 'split') && (
          <div className="viz-graph">
            <Graph layout={local} emptyText={repo.initialized ? 'Nenhum commit ainda: o primeiro commit aparece aqui' : 'Ainda não é um repositório (git init)'} />
          </div>
        )}
        {view === 'remote' && <RemoteView repo={repo} />}
        {view === 'objects' && <div className="viz-scroll"><Objects repo={repo} /></div>}
      </div>

      <Terminal lines={lines} repo={repo} onCommand={onCommand} onClear={onClear} disabled={inputDisabled} tall={tallTerminal} />
    </div>
  );
}
