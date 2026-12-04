import { cfg, currentBranch, headId, resolve, sha, short } from './core';
import type { Repo, Tree } from './types';

/* O modelo do simulador guarda cada commit com um mapa caminho→conteúdo.
   Aqui derivamos os objetos que o Git real teria (blobs e trees), com ids estáveis,
   para os comandos de "encanamento" e para a vista de objetos. */

export const blobId = (content: string) => sha(`blob ${content.length}\0${content}`);

export interface TreeEntry {
  mode: '100644' | '040000';
  type: 'blob' | 'tree';
  id: string;
  name: string;
}

export function treeEntries(tree: Tree, prefix = ''): TreeEntry[] {
  const names = new Map<string, 'blob' | 'tree'>();
  for (const p of Object.keys(tree)) {
    if (!p.startsWith(prefix)) continue;
    const rest = p.slice(prefix.length);
    const i = rest.indexOf('/');
    if (i < 0) names.set(rest, 'blob');
    else names.set(rest.slice(0, i), 'tree');
  }
  return [...names.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, type]) => ({
      mode: type === 'blob' ? '100644' : '040000',
      type,
      name,
      id: type === 'blob' ? blobId(tree[prefix + name]) : treeId(tree, prefix + name + '/'),
    }));
}

export function treeId(tree: Tree, prefix = ''): string {
  return sha(`tree ${treeEntries(tree, prefix).map((e) => `${e.mode} ${e.name} ${e.id}`).join('\n')}`);
}

export type GitObject =
  | { type: 'commit'; id: string }
  | { type: 'tree'; id: string; tree: Tree; prefix: string }
  | { type: 'blob'; id: string; content: string };

/** Todos os objetos conhecidos localmente (commits vistos + suas árvores e blobs + index). */
export function objectIndex(r: Repo): Map<string, GitObject> {
  const m = new Map<string, GitObject>();
  const addTree = (tree: Tree, prefix: string) => {
    const id = treeId(tree, prefix);
    if (m.has(id)) return;
    m.set(id, { type: 'tree', id, tree, prefix });
    for (const e of treeEntries(tree, prefix)) {
      if (e.type === 'blob') m.set(e.id, { type: 'blob', id: e.id, content: tree[prefix + e.name] });
      else addTree(tree, prefix + e.name + '/');
    }
  };
  for (const id of r.seen) {
    m.set(id, { type: 'commit', id });
    addTree(r.commits[id].tree, '');
  }
  for (const content of Object.values(r.index)) {
    const id = blobId(content);
    if (!m.has(id)) m.set(id, { type: 'blob', id, content });
  }
  return m;
}

/** Aceita: id (ou prefixo) de qualquer objeto, <rev>, <rev>^{tree}, <rev>:<caminho>. */
export function resolveObject(r: Repo, spec: string): GitObject | null {
  const colon = /^(.*?):(.*)$/.exec(spec);
  if (colon) {
    const c = resolve(r, colon[1] || 'HEAD');
    if (!c) return null;
    const tree = r.commits[c].tree;
    const path = colon[2].replace(/\/$/, '');
    if (!path) return { type: 'tree', id: treeId(tree), tree, prefix: '' };
    if (path in tree) return { type: 'blob', id: blobId(tree[path]), content: tree[path] };
    if (Object.keys(tree).some((p) => p.startsWith(path + '/'))) return { type: 'tree', id: treeId(tree, path + '/'), tree, prefix: path + '/' };
    return null;
  }
  const t = /^(.*)\^\{tree\}$/.exec(spec);
  if (t) {
    const c = resolve(r, t[1]);
    return c ? { type: 'tree', id: treeId(r.commits[c].tree), tree: r.commits[c].tree, prefix: '' } : null;
  }
  const c = resolve(r, spec);
  if (c) return { type: 'commit', id: c };
  if (/^[0-9a-f]{4,40}$/.test(spec)) {
    const hits = [...objectIndex(r).values()].filter((o) => o.id.startsWith(spec));
    if (hits.length === 1) return hits[0];
  }
  return null;
}

export function catFile(r: Repo, o: GitObject): string[] {
  if (o.type === 'blob') return o.content.split('\n');
  if (o.type === 'tree') return treeEntries(o.tree, o.prefix).map((e) => `${e.mode} ${e.type} ${e.id}\t${e.name}`);
  const c = r.commits[o.id];
  const lines = [`tree ${treeId(c.tree)}`];
  for (const p of c.parents) lines.push(`parent ${p}`);
  const email = c.author === 'você' ? 'voce@exemplo.com' : `${c.author.toLowerCase().replace(/\s+/g, '.')}@exemplo.com`;
  lines.push(`author ${c.author} <${email}> ${1700000000 + c.seq * 3600} -0300`);
  lines.push(`committer ${c.author} <${email}> ${1700000000 + c.seq * 3600} -0300`, '', c.message);
  return lines;
}

export function objectSize(r: Repo, o: GitObject): number {
  return catFile(r, o).join('\n').length;
}

/* ------------------------------------------------------------------ */
/* A pasta .git (para cat / ls)                                        */
/* ------------------------------------------------------------------ */

export function gitConfigFile(r: Repo): string {
  const lines = ['[core]', '\trepositoryformatversion = 0', '\tbare = false'];
  for (const [name, url] of Object.entries(r.remotes)) {
    lines.push(`[remote "${name}"]`, `\turl = https://${url}.git`, `\tfetch = +refs/heads/*:refs/remotes/${name}/*`);
  }
  for (const [b, up] of Object.entries(r.upstream)) {
    const [rem, ...rest] = up.split('/');
    lines.push(`[branch "${b}"]`, `\tremote = ${rem}`, `\tmerge = refs/heads/${rest.join('/')}`);
  }
  const local = Object.entries(r.config.local);
  const groups = new Map<string, string[]>();
  for (const [k, v] of local) {
    const i = k.lastIndexOf('.');
    const sec = k.slice(0, i);
    if (!groups.has(sec)) groups.set(sec, []);
    groups.get(sec)!.push(`\t${k.slice(i + 1)} = ${v}`);
  }
  for (const [sec, ls] of groups) {
    const d = sec.indexOf('.');
    lines.push(d < 0 ? `[${sec}]` : `[${sec.slice(0, d)} "${sec.slice(d + 1)}"]`, ...ls);
  }
  return lines.join('\n');
}

export function dotGit(r: Repo, path: string): { file?: string; dir?: string[] } | null {
  const p = path.replace(/^\.git\/?/, '').replace(/\/$/, '');
  if (p === '') return { dir: ['HEAD', 'config', 'description', 'hooks/', 'index', 'info/', 'logs/', 'objects/', 'refs/'] };
  if (p === 'HEAD') return { file: r.head.kind === 'branch' ? `ref: refs/heads/${r.head.name}` : r.head.id };
  if (p === 'config') return { file: gitConfigFile(r) };
  if (p === 'description') return { file: "Unnamed repository; edit this file 'description' to name the repository." };
  if (p === 'hooks') return { dir: ['applypatch-msg.sample', 'commit-msg.sample', 'pre-commit.sample', 'pre-push.sample', 'pre-rebase.sample', 'prepare-commit-msg.sample', 'update.sample'] };
  if (p === 'refs') return { dir: ['heads/', 'remotes/', 'tags/'] };
  if (p === 'refs/heads') return { dir: Object.keys(r.branches).sort() };
  if (p === 'refs/tags') return { dir: Object.keys(r.tags).sort() };
  if (p === 'refs/remotes') return { dir: Object.keys(r.remotes).map((n) => n + '/') };
  if (p === 'logs/HEAD') return { file: [...r.reflog].reverse().map((e, i, a) => `${i ? a[i - 1].id : '0'.repeat(40)} ${e.id} ${e.msg}`).join('\n') };
  if (p === 'objects') {
    const ids = [...objectIndex(r).keys()];
    return { dir: [...new Set(ids.map((i) => i.slice(0, 2) + '/'))].sort().concat(['info/', 'pack/']) };
  }
  const od = /^objects\/([0-9a-f]{2})$/.exec(p);
  if (od) return { dir: [...objectIndex(r).keys()].filter((i) => i.startsWith(od[1])).map((i) => i.slice(2)) };
  const rh = /^refs\/heads\/(.+)$/.exec(p);
  if (rh && r.branches[rh[1]]) return { file: r.branches[rh[1]] };
  const rt = /^refs\/tags\/(.+)$/.exec(p);
  if (rt && r.tags[rt[1]]) return { file: r.tags[rt[1]] };
  const rr = /^refs\/remotes\/(.+)$/.exec(p);
  if (rr) {
    if (r.tracking[rr[1]]) return { file: r.tracking[rr[1]] };
    const list = Object.keys(r.tracking).filter((k) => k.startsWith(rr[1] + '/')).map((k) => k.slice(rr[1].length + 1));
    if (list.length) return { dir: list };
  }
  return null;
}

export function describeHead(r: Repo): string {
  const b = currentBranch(r);
  const id = headId(r);
  return b ? `refs/heads/${b}` : id ? short(id) : '(nenhum)';
}

export { cfg };
