import { blobId, treeEntries, treeId } from '../git/internals';
import { currentBranch, headId } from '../git/engine';
import type { Repo, Tree } from '../git/types';

/** Vista "por dentro do Git": commits → trees → blobs, com objetos compartilhados. */
export function Objects({ repo }: { repo: Repo }) {
  const head = headId(repo);
  if (!head) return <div className="graph-empty">Nenhum commit ainda: faça um commit para ver os objetos</div>;
  // os últimos 3 commits da primeira linha de pais do HEAD
  const chain: string[] = [];
  for (let c: string | undefined = head; c && chain.length < 3; c = repo.commits[c].parents[0]) chain.push(c);
  const seenBlob = new Map<string, number>();
  const seenTree = new Map<string, number>();
  chain.forEach((c, i) => {
    const walk = (tree: Tree, prefix: string) => {
      const tid = treeId(tree, prefix);
      seenTree.set(tid, Math.max(seenTree.get(tid) ?? i, i));
      for (const e of treeEntries(tree, prefix)) {
        if (e.type === 'blob') seenBlob.set(e.id, Math.max(seenBlob.get(e.id) ?? i, i));
        else walk(tree, prefix + e.name + '/');
      }
    };
    walk(repo.commits[c].tree, '');
  });
  const ownTree = (c: string) => {
    const t = repo.commits[c].tree;
    const rows: { depth: number; type: 'tree' | 'blob'; name: string; id: string }[] = [];
    const walk = (prefix: string, depth: number) => {
      for (const e of treeEntries(t, prefix)) {
        rows.push({ depth, type: e.type, name: e.name, id: e.id });
        if (e.type === 'tree') walk(prefix + e.name + '/', depth + 1);
      }
    };
    walk('', 0);
    return rows;
  };
  const branch = currentBranch(repo);
  return (
    <div className="objects">
      <p className="obj-legend">
        <span className="ob ob-commit">commit</span>
        <span className="ob ob-tree">tree</span>
        <span className="ob ob-blob">blob</span>
        <span className="ob ob-shared">mesmo id = mesmo objeto (reaproveitado)</span>
      </p>
      <div className="obj-cols">
        {chain.map((c, i) => ({ c, i })).reverse().map(({ c, i }) => {
          const cm = repo.commits[c];
          const rows = ownTree(c);
          return (
            <div className="obj-col" key={c}>
              <div className="ob ob-commit big">
                <code>{c.slice(0, 7)}</code>
                {i === 0 && <span className="obj-ref">{branch ? `HEAD → ${branch}` : 'HEAD'}</span>}
                <small>{cm.message}</small>
                {cm.parents[0] && <small className="muted">parent {cm.parents[0].slice(0, 7)}</small>}
              </div>
              <div className="obj-link" aria-hidden>↓ tree</div>
              <div className={`ob ob-tree${(seenTree.get(treeId(cm.tree)) ?? i) > i ? ' shared' : ''}`}>
                <code>{treeId(cm.tree).slice(0, 7)}</code> <small>/ (raiz)</small>
              </div>
              <ul className="obj-rows">
                {rows.map((r) => {
                  const older = (r.type === 'blob' ? seenBlob : seenTree).get(r.id)! > i;
                  return (
                    <li key={r.name + r.depth + r.id} style={{ paddingLeft: 8 + r.depth * 14 }} className={`ob ob-${r.type}${older ? ' shared' : ''}`}>
                      <code>{r.id.slice(0, 7)}</code> {r.name}
                      {r.type === 'tree' ? '/' : ''}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="obj-foot">
        Cada arquivo vira um <b>blob</b> identificado pelo hash do conteúdo, por exemplo <code>{blobId('').slice(0, 7)}</code> para um arquivo vazio. Se o conteúdo não muda entre commits, o blob é o mesmo e não é copiado. Os itens tracejados já existiam em um commit mais antigo.
      </p>
    </div>
  );
}
