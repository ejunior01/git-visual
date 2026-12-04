import { currentBranch, fileStatuses, headId, headTree } from '../git/engine';
import type { Repo } from '../git/types';

const WORK_LABEL = { untracked: 'novo', modified: 'modificado', deleted: 'apagado', conflict: 'conflito', ignored: 'ignorado', clean: '' } as const;
const STAGED_LABEL = { added: 'novo', modified: 'modificado', deleted: 'remoção', none: '' } as const;

export function Areas({ repo, compact }: { repo: Repo; compact?: boolean }) {
  const st = fileStatuses(repo);
  const ht = headTree(repo);
  const head = headId(repo);
  const branch = currentBranch(repo);
  const work = st.filter((f) => f.path in repo.work || f.work === 'deleted');
  const staged = st.filter((f) => f.path in repo.index || f.staged === 'deleted');
  const committed = Object.keys(ht).sort();

  return (
    <div className={`areas${compact ? ' compact' : ''}`}>
      <section className="area a-work">
        <header>
          <span className="area-ico" aria-hidden>
            <svg viewBox="0 0 24 24"><path d="M3 6h7l2 2h9v11H3z" /></svg>
          </span>
          <div>
            <h4>Diretório de trabalho</h4>
            <small>seus arquivos no editor</small>
          </div>
        </header>
        <ul>
          {work.map((f) => (
            <li key={f.path} className={`file w-${f.work}`} title={repo.work[f.path] ?? '(apagado)'}>
              <span className="fname">{f.path}</span>
              {f.work !== 'clean' && <span className="badge">{WORK_LABEL[f.work]}</span>}
            </li>
          ))}
          {!work.length && <li className="empty">pasta vazia</li>}
        </ul>
      </section>

      <div className="area-arrow" aria-hidden>
        <span>git add</span>
        <svg viewBox="0 0 40 12"><path d="M0 6h34M28 1l6 5-6 5" /></svg>
        <svg viewBox="0 0 40 12" className="back"><path d="M40 6H6M12 1L6 6l6 5" /></svg>
        <span className="muted">restore</span>
      </div>

      <section className="area a-stage">
        <header>
          <span className="area-ico" aria-hidden>
            <svg viewBox="0 0 24 24"><path d="M4 7h16v12H4zM8 7V4h8v3" /></svg>
          </span>
          <div>
            <h4>Staging area</h4>
            <small>o que vai no próximo commit</small>
          </div>
        </header>
        <ul>
          {staged.map((f) => (
            <li key={f.path} className={`file s-${f.staged}${f.work === 'conflict' ? ' w-conflict' : ''}`}>
              <span className="fname">{f.path}</span>
              {f.staged !== 'none' && <span className="badge">{STAGED_LABEL[f.staged]}</span>}
            </li>
          ))}
          {!staged.length && <li className="empty">vazia</li>}
        </ul>
      </section>

      <div className="area-arrow" aria-hidden>
        <span>git commit</span>
        <svg viewBox="0 0 40 12"><path d="M0 6h34M28 1l6 5-6 5" /></svg>
      </div>

      <section className={`area a-repo${repo.initialized ? '' : ' off'}`}>
        <header>
          <span className="area-ico" aria-hidden>
            <svg viewBox="0 0 24 24"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z M4 7.5l8 4.5 8-4.5M12 12v9" /></svg>
          </span>
          <div>
            <h4>Repositório <code>.git</code></h4>
            <small>{repo.initialized ? (head ? `${repo.seen.length} commit(s) guardado(s)` : 'nenhum commit ainda') : 'ainda não existe: rode git init'}</small>
          </div>
        </header>
        {head && (
          <div className="commit-card" key={head}>
            <div className="cc-top">
              <code>{head.slice(0, 7)}</code>
              <span className="pill-mini">{branch ? `HEAD → ${branch}` : 'HEAD'}</span>
            </div>
            <div className="cc-msg">{repo.commits[head].message}</div>
          </div>
        )}
        <ul>
          {committed.map((p) => (
            <li key={p} className="file s-none">
              <span className="fname">{p}</span>
            </li>
          ))}
        </ul>
        {repo.stash.length > 0 && <div className="stash-box">stash: {repo.stash.length} alteração(ões) guardada(s)</div>}
      </section>
    </div>
  );
}
