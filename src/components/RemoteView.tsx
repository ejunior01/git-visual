import { useMemo } from 'react';
import { checks } from '../git/github';
import { layoutLocal, layoutServer, remoteList } from '../git/layout';
import type { Repo, Server } from '../git/types';
import { Graph } from './Graph';

const CLOUD = <path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.5 3.5 0 0 0 7 18z" />;

function ServerBox({ repo, name, server }: { repo: Repo; name: string; server: Server }) {
  const layout = useMemo(() => layoutServer(repo, server.url), [repo, server.url]);
  const openPrs = server.pulls.filter((p) => p.state === 'open');
  const recent = [...server.pulls].reverse().slice(0, 4);
  const issues = server.issues.slice(-3).reverse();
  return (
    <div className="rs rs-remote">
      <div className="rs-h">
        <svg viewBox="0 0 24 24" aria-hidden>{CLOUD}</svg>
        {name} <span className="muted">· {server.url}</span>
        {server.forkOf && <span className="mini-badge">fork de {server.forkOf.replace(/^github\.com\//, '')}</span>}
        {server.rules && (
          <span className="mini-badge warn" title="Branch protection no branch padrão">
            🔒 {server.defaultBranch}
            {server.rules.reviews ? ' · review' : ''}
            {server.rules.checks ? ' · CI' : ''}
          </span>
        )}
      </div>
      {layout && layout.nodes.length ? (
        <Graph layout={layout} headLabel={false} compact emptyText="Repositório remoto vazio" />
      ) : (
        <div className="graph-empty">Repositório remoto vazio — use git push</div>
      )}
      {(recent.length > 0 || issues.length > 0) && (
        <div className="gh-list">
          {recent.map((p) => {
            const ck = p.state === 'open' ? checks(repo, p) : 'none';
            return (
              <span key={`pr${p.number}`} className={`gh-item pr-${p.state}`} title={`${p.head} → ${p.base} · por ${p.author}`}>
                <b>PR #{p.number}</b> {p.title}
                <em>
                  {p.state === 'open' ? 'aberto' : p.state === 'merged' ? `merged${p.method && p.method !== 'merge' ? ` (${p.method})` : ''}` : 'fechado'}
                  {p.approvals.length > 0 && ` · ✓${p.approvals.length}`}
                  {ck === 'pass' && ' · CI ✓'}
                  {ck === 'fail' && ' · CI ✗'}
                </em>
              </span>
            );
          })}
          {issues.map((i) => (
            <span key={`is${i.number}`} className={`gh-item is-${i.state}`}>
              <b>#{i.number}</b> {i.title}
              <em>{i.state === 'open' ? 'issue aberta' : i.closedBy ? `fechada pelo PR #${i.closedBy}` : 'fechada'}</em>
            </span>
          ))}
          {openPrs.length === 0 && recent.length > 0 && null}
        </div>
      )}
    </div>
  );
}

export function RemoteView({ repo }: { repo: Repo }) {
  const local = useMemo(() => layoutLocal(repo), [repo]);
  const remotes = remoteList(repo);
  return (
    <div className="remote-split">
      {remotes.length ? (
        <div className={`rs-servers n${Math.min(remotes.length, 2)}`}>
          {remotes.map((r) => (
            <ServerBox key={r.name} repo={repo} name={r.name} server={repo.servers[r.url]} />
          ))}
        </div>
      ) : (
        <div className="rs rs-remote">
          <div className="rs-h">
            <svg viewBox="0 0 24 24" aria-hidden>{CLOUD}</svg>Nenhum remoto configurado
          </div>
          <div className="graph-empty">Use git remote add origin &lt;url&gt;, git clone ou gh repo create</div>
        </div>
      )}
      <div className="rs-arrows" aria-hidden>
        <span>push ↑</span>
        <span>↓ fetch / pull</span>
      </div>
      <div className="rs rs-local">
        <div className="rs-h">
          <svg viewBox="0 0 24 24" aria-hidden><path d="M3 5h18v11H3zM8 20h8M12 16v4" /></svg>
          Seu computador
        </div>
        <Graph layout={local} compact emptyText="Nenhum commit local" />
      </div>
    </div>
  );
}
