import type { EditorRequest, FileStatus, Line, Repo, Server, Tree } from './types';

/* ------------------------------------------------------------------ */
/* Estado inicial                                                      */
/* ------------------------------------------------------------------ */

export function emptyRepo(): Repo {
  return {
    initialized: false,
    commits: {},
    seen: [],
    branches: {},
    branchOrder: [],
    head: { kind: 'branch', name: 'main' },
    prevBranch: null,
    index: {},
    work: {},
    tags: {},
    tagInfo: {},
    stash: [],
    servers: {},
    remotes: {},
    tracking: {},
    upstream: {},
    merging: null,
    bisect: null,
    reflog: [],
    todo: null,
    config: { global: {}, local: {} },
    seq: 0,
  };
}

export const clone = <T,>(v: T): T => structuredClone(v);

/* ------------------------------------------------------------------ */
/* Hash (didático: determinístico, com cara de SHA-1)                  */
/* ------------------------------------------------------------------ */

function h32(input: string, seed: number): string {
  let h = 0x811c9dc5 ^ seed;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0).toString(16).padStart(8, '0');
}

export function sha(input: string): string {
  return [1, 2, 3, 4, 5].map((s) => h32(input, s * 0x9e3779b1)).join('');
}

export const short = (id: string) => id.slice(0, 7);

/* ------------------------------------------------------------------ */
/* Árvores e históricos                                                */
/* ------------------------------------------------------------------ */

export const keys = (...trees: Tree[]) => [...new Set(trees.flatMap((t) => Object.keys(t)))].sort();
export const sameTree = (a: Tree, b: Tree) => keys(a, b).every((k) => a[k] === b[k]);

export function headId(r: Repo): string | null {
  return r.head.kind === 'detached' ? r.head.id : r.branches[r.head.name] ?? null;
}

export function headTree(r: Repo): Tree {
  const id = headId(r);
  return id ? r.commits[id].tree : {};
}

export function currentBranch(r: Repo): string | null {
  return r.head.kind === 'branch' ? r.head.name : null;
}

export function ancestors(r: Repo, id: string): Set<string> {
  const out = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const c = stack.pop()!;
    if (out.has(c) || !r.commits[c]) continue;
    out.add(c);
    stack.push(...r.commits[c].parents);
  }
  return out;
}

export function reachable(r: Repo, tips: string[]): Set<string> {
  const out = new Set<string>();
  for (const t of tips) for (const a of ancestors(r, t)) out.add(a);
  return out;
}

export const isAncestor = (r: Repo, a: string, b: string) => ancestors(r, b).has(a);

export function mergeBase(r: Repo, a: string, b: string): string | null {
  const A = ancestors(r, a);
  const common = [...ancestors(r, b)].filter((x) => A.has(x));
  if (!common.length) return null;
  common.sort((x, y) => r.commits[y].seq - r.commits[x].seq);
  return common[0];
}

export const bySeq = (r: Repo) => (a: string, b: string) => r.commits[a].seq - r.commits[b].seq;

/* ------------------------------------------------------------------ */
/* Configuração                                                        */
/* ------------------------------------------------------------------ */

export function cfg(r: Repo, key: string): string | undefined {
  return r.config.local[key] ?? r.config.global[key];
}

export function authorName(r: Repo): string {
  return cfg(r, 'user.name') ?? 'você';
}

/* ------------------------------------------------------------------ */
/* .gitignore                                                          */
/* ------------------------------------------------------------------ */

function globToRe(glob: string): string {
  let out = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') { out += '.*'; i++; if (glob[i + 1] === '/') i++; }
      else out += '[^/]*';
    } else if (c === '?') out += '[^/]';
    else out += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return out;
}

export function ignoreRules(r: Repo): { pattern: string; neg: boolean; re: RegExp }[] {
  const src = r.work['.gitignore'] ?? '';
  return src
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((raw) => {
      const neg = raw.startsWith('!');
      let p = neg ? raw.slice(1) : raw;
      const dir = p.endsWith('/');
      if (dir) p = p.slice(0, -1);
      const anchored = p.startsWith('/') || p.includes('/');
      p = p.replace(/^\//, '');
      const body = globToRe(p);
      const re = new RegExp(`${anchored ? '^' : '(^|/)'}${body}${dir ? '/' : '(/|$)'}`);
      return { pattern: raw, neg, re };
    });
}

export function ignoredBy(r: Repo, path: string): string | null {
  let hit: string | null = null;
  for (const rule of ignoreRules(r)) if (rule.re.test(path)) hit = rule.neg ? null : rule.pattern;
  return hit;
}

/* ------------------------------------------------------------------ */
/* Status                                                              */
/* ------------------------------------------------------------------ */

export function fileStatuses(r: Repo): FileStatus[] {
  const ht = headTree(r);
  const conflicts = new Set(r.merging?.conflicts ?? []);
  return keys(ht, r.index, r.work).map((path) => {
    const inIdx = path in r.index;
    let work: FileStatus['work'] = 'clean';
    if (conflicts.has(path)) work = 'conflict';
    else if (!inIdx && path in r.work) work = ignoredBy(r, path) ? 'ignored' : 'untracked';
    else if (inIdx && !(path in r.work)) work = 'deleted';
    else if (inIdx && r.index[path] !== r.work[path]) work = 'modified';
    let staged: FileStatus['staged'] = 'none';
    if (!conflicts.has(path)) {
      if (inIdx && !(path in ht)) staged = 'added';
      else if (!inIdx && path in ht) staged = 'deleted';
      else if (inIdx && ht[path] !== r.index[path]) staged = 'modified';
    }
    return { path, work, staged };
  });
}

export function isClean(r: Repo): boolean {
  return fileStatuses(r).every((f) => f.staged === 'none' && (f.work === 'clean' || f.work === 'untracked' || f.work === 'ignored'));
}

/* ------------------------------------------------------------------ */
/* Servidores (remotos)                                                */
/* ------------------------------------------------------------------ */

export function server(r: Repo, remote: string): Server | null {
  const url = r.remotes[remote];
  return url ? r.servers[url] ?? null : null;
}

export function ownerOf(url: string): string {
  const parts = url.replace(/^https?:\/\//, '').replace(/\.git$/, '').split('/');
  return parts.length >= 3 ? parts[1] : parts[0];
}

export function repoName(url: string): string {
  return url.replace(/\.git$/, '').split('/').pop() ?? 'repo';
}

export function newServer(url: string): Server {
  return { url, owner: ownerOf(url), branches: {}, tags: {}, defaultBranch: 'main', pulls: [], issues: [], next: 1 };
}

/* ------------------------------------------------------------------ */
/* Resolução de revisões                                               */
/* ------------------------------------------------------------------ */

function baseRef(r: Repo, base: string): string | null {
  if (base === 'HEAD' || base === '@' || base === '') return headId(r);
  const rl = /^(HEAD|@)?@\{(\d+)\}$/.exec(base);
  if (rl) return r.reflog[+rl[2]]?.id ?? null;
  if (base === 'ORIG_HEAD') return null;
  if (base === 'refs/bisect/bad' || base === 'BISECT_BAD') return r.bisect?.bad ?? null;
  if (base === 'MERGE_HEAD') return r.merging?.theirs ?? null;
  const stripped = base.replace(/^refs\/(heads|tags|remotes)\//, '');
  if (r.branches[stripped]) return r.branches[stripped];
  if (r.tags[stripped]) return r.tags[stripped];
  if (r.tracking[stripped]) return r.tracking[stripped];
  if (r.remotes[stripped] && r.tracking[`${stripped}/${server(r, stripped)?.defaultBranch ?? 'main'}`])
    return r.tracking[`${stripped}/${server(r, stripped)?.defaultBranch ?? 'main'}`];
  const st = /^stash(?:@\{(\d+)\})?$/.exec(base);
  if (st) return r.stash[+(st[1] ?? 0)]?.base ?? null;
  if (/^[0-9a-f]{4,40}$/.test(base)) {
    const hits = Object.keys(r.commits).filter((c) => c.startsWith(base) && r.seen.includes(c));
    if (hits.length === 1) return hits[0];
  }
  return null;
}

export function resolve(r: Repo, ref: string): string | null {
  const m = /^(.*?)((?:[~^]\d*)*)$/.exec(ref);
  if (!m) return null;
  let id = baseRef(r, m[1]);
  if (!id) return null;
  for (const op of m[2].match(/[~^]\d*/g) ?? []) {
    const n = op.length > 1 ? parseInt(op.slice(1), 10) : 1;
    if (op[0] === '~') {
      for (let i = 0; i < n; i++) {
        id = r.commits[id!]?.parents[0] ?? null;
        if (!id) return null;
      }
    } else if (n > 0) {
      id = r.commits[id!]?.parents[n - 1] ?? null;
      if (!id) return null;
    }
  }
  return id;
}

/* ------------------------------------------------------------------ */
/* Operações de baixo nível                                            */
/* ------------------------------------------------------------------ */

export function newCommit(r: Repo, parents: string[], message: string, tree: Tree, author: string): string {
  r.seq += 1;
  const id = sha(`commit|${r.seq}|${message}|${parents.join(',')}|${author}|${JSON.stringify(tree)}`);
  r.commits[id] = { id, parents, message, tree: { ...tree }, seq: r.seq, author };
  return id;
}

export function see(r: Repo, ids: Iterable<string>) {
  const s = new Set(r.seen);
  for (const id of ids) if (!s.has(id)) { s.add(id); r.seen.push(id); }
}

export function seeHistory(r: Repo, tip: string) {
  see(r, [...ancestors(r, tip)].sort(bySeq(r)));
}

export function moveHead(r: Repo, id: string) {
  if (r.head.kind === 'branch') {
    if (!(r.head.name in r.branches) && !r.branchOrder.includes(r.head.name)) r.branchOrder.push(r.head.name);
    r.branches[r.head.name] = id;
  } else r.head = { kind: 'detached', id };
}

export interface MergeOutcome {
  tree: Tree;
  conflicts: string[];
  work: Tree;
}

export function mergeTrees(base: Tree, ours: Tree, theirs: Tree, oursLabel: string, theirsLabel: string, favor?: 'ours' | 'theirs'): MergeOutcome {
  const tree: Tree = {};
  const work: Tree = {};
  const conflicts: string[] = [];
  for (const p of keys(base, ours, theirs)) {
    const b = base[p], o = ours[p], t = theirs[p];
    let v: string | undefined;
    if (o === t) v = o;
    else if (o === b) v = t;
    else if (t === b) v = o;
    else if (favor) v = favor === 'ours' ? o : t;
    else {
      conflicts.push(p);
      if (o !== undefined) tree[p] = o;
      work[p] = `<<<<<<< ${oursLabel}\n${o ?? '(arquivo removido)'}\n=======\n${t ?? '(arquivo removido)'}\n>>>>>>> ${theirsLabel}`;
      continue;
    }
    if (v !== undefined) { tree[p] = v; work[p] = v; }
  }
  return { tree, conflicts, work };
}

export function untrackedFiles(r: Repo): Tree {
  const out: Tree = {};
  for (const [p, v] of Object.entries(r.work)) if (!(p in r.index)) out[p] = v;
  return out;
}

/** Atualiza index e work para o tree de destino, preservando arquivos não rastreados. */
export function hardTo(r: Repo, tree: Tree) {
  const untracked = untrackedFiles(r);
  r.index = { ...tree };
  r.work = { ...untracked, ...tree };
}

/* ------------------------------------------------------------------ */
/* Saída                                                               */
/* ------------------------------------------------------------------ */

export class Out {
  lines: Line[] = [];
  ok = true;
  keep = false;
  editor?: EditorRequest;
  reflogMsg?: string;
  out(t: string) { this.lines.push({ kind: 'out', text: t }); }
  red(t: string) { this.lines.push({ kind: 'err', text: t }); }
  good(t: string) { this.lines.push({ kind: 'ok', text: t }); }
  hint(t: string) { this.lines.push({ kind: 'hint', text: t }); }
  note(t: string) { this.lines.push({ kind: 'comment', text: t }); }
  err(t: string) { this.lines.push({ kind: 'err', text: t }); this.ok = false; }
}

export function tokenize(input: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote: string | null = null;
  let has = false;
  for (const ch of input.trim()) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") { quote = ch; has = true; }
    else if (/\s/.test(ch)) { if (cur || has) out.push(cur); cur = ''; has = false; }
    else { cur += ch; has = true; }
  }
  if (cur || has) out.push(cur);
  return out;
}

export const flag = (args: string[], ...names: string[]) => args.some((a) => names.includes(a));

/** argumentos que não são opções; `withValue` lista opções que consomem o próximo argumento */
export const positional = (args: string[], withValue: string[] = []) => {
  const out: string[] = [];
  let afterDD = false;
  for (let i = 0; i < args.length; i++) {
    if (afterDD) { out.push(args[i]); continue; }
    if (args[i] === '--') { afterDD = true; continue; }
    if (withValue.includes(args[i])) { i++; continue; }
    if (!args[i].startsWith('-')) out.push(args[i]);
  }
  return out;
};

export const valueOf = (args: string[], ...names: string[]): string | undefined => {
  for (let i = 0; i < args.length; i++) {
    for (const n of names) {
      if (args[i] === n) return args[i + 1];
      if (n.startsWith('--') && args[i].startsWith(n + '=')) return args[i].slice(n.length + 1);
    }
  }
  return undefined;
};

export const afterDashes = (args: string[]) => {
  const i = args.indexOf('--');
  return i >= 0 ? args.slice(i + 1) : [];
};
