import { currentBranch, localRefs, reachable } from './engine';
import type { Repo } from './types';

export interface GNode {
  id: string;
  col: number;
  lane: number;
  ghost: boolean;
  message: string;
  parents: string[];
  colorKey: string;
  author: string;
}

export interface GRef {
  name: string;
  id: string;
  kind: 'branch' | 'tag' | 'remote' | 'head';
  current: boolean;
}

export interface GraphLayout {
  nodes: GNode[];
  refs: GRef[];
  lanes: number;
  cols: number;
  detachedHead: string | null;
}

/**
 * Dispõe os commits em colunas (ordem de criação) e trilhas (lanes).
 * Cada ref, em ordem de prioridade, "reivindica" a cadeia de primeiros-pais
 * que ainda não pertence a nenhuma trilha — o clássico layout de git log --graph.
 */
function assign(repo: Repo, visible: string[], tips: { name: string; id: string }[], ghosts: Set<string>): GraphLayout['nodes'] & { lanes?: number } {
  const ordered = [...visible].sort((a, b) => repo.commits[a].seq - repo.commits[b].seq);
  const col = new Map(ordered.map((id, i) => [id, i]));
  const laneOf = new Map<string, { lane: number; key: string }>();
  let lanes = 0;
  const visibleSet = new Set(visible);
  const claim = (start: string, key: string) => {
    let cur: string | undefined = start;
    let claimed = false;
    while (cur && visibleSet.has(cur) && !laneOf.has(cur)) {
      laneOf.set(cur, { lane: lanes, key });
      claimed = true;
      cur = repo.commits[cur].parents[0];
    }
    if (claimed) lanes++;
  };
  for (const t of tips) claim(t.id, t.name);
  for (const id of [...ordered].reverse()) if (!laneOf.has(id)) claim(id, ghosts.has(id) ? 'ghost' : 'merged');
  const nodes = ordered.map((id) => {
    const c = repo.commits[id];
    const l = laneOf.get(id)!;
    return { id, col: col.get(id)!, lane: l.lane, ghost: ghosts.has(id), message: c.message, parents: c.parents.filter((p) => visibleSet.has(p)), colorKey: l.key, author: c.author };
  }) as GNode[] & { lanes?: number };
  nodes.lanes = lanes;
  return nodes;
}

export function layoutLocal(repo: Repo): GraphLayout {
  const refs = localRefs(repo);
  const live = reachable(repo, refs.map((r) => r.id));
  const ghosts = new Set(repo.seen.filter((id) => !live.has(id)));
  const visible = repo.seen.filter((id) => repo.commits[id]);
  const cur = currentBranch(repo);
  const tips = [
    ...(cur && repo.branches[cur] && cur !== 'main' && !repo.branches.main ? [{ name: cur, id: repo.branches[cur] }] : []),
    ...refs.filter((r) => r.kind === 'branch'),
    ...refs.filter((r) => r.kind === 'remote'),
    ...refs.filter((r) => r.kind === 'tag' || r.kind === 'head'),
  ];
  const nodes = assign(repo, visible, tips, ghosts);
  return {
    nodes,
    lanes: nodes.lanes ?? 0,
    cols: nodes.length,
    refs: refs.filter((r) => r.name !== 'stash').map((r) => ({ ...r, current: r.kind === 'branch' && r.name === cur })),
    detachedHead: repo.head.kind === 'detached' ? repo.head.id : null,
  };
}

export function layoutServer(repo: Repo, url: string): GraphLayout | null {
  const sv = repo.servers[url];
  if (!sv) return null;
  const tips = Object.entries(sv.branches)
    .sort(([a], [b]) => (a === sv.defaultBranch ? -1 : b === sv.defaultBranch ? 1 : 0))
    .map(([name, id]) => ({ name, id }));
  const visible = [...reachable(repo, tips.map((t) => t.id))];
  const nodes = assign(repo, visible, tips, new Set());
  return {
    nodes,
    lanes: nodes.lanes ?? 0,
    cols: nodes.length,
    refs: [
      ...tips.map((t) => ({ name: t.name, id: t.id, kind: 'branch' as const, current: false })),
      ...Object.entries(sv.tags).map(([name, id]) => ({ name, id, kind: 'tag' as const, current: false })),
    ],
    detachedHead: null,
  };
}

/** Remotos configurados (nome → url) com servidor existente, origin primeiro. */
export function remoteList(repo: Repo): { name: string; url: string }[] {
  return Object.entries(repo.remotes)
    .filter(([, url]) => repo.servers[url])
    .sort(([a], [b]) => (a === 'origin' ? -1 : b === 'origin' ? 1 : a.localeCompare(b)))
    .map(([name, url]) => ({ name, url }));
}

const PALETTE = ['blue', 'green', 'purple', 'peach', 'pink', 'yellow', 'teal'];

export function colorFor(name: string): string {
  if (name === 'ghost') return 'ghost';
  const n = name.replace(/^(origin|upstream)\//, '');
  if (n === 'main' || n === 'master') return 'blue';
  let h = 0;
  for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[1 + (h % (PALETTE.length - 1))];
}
