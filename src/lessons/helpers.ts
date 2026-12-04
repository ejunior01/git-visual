import { headId, isClean, resolve } from '../git/engine';
import type { Repo, Server } from '../git/types';

export const tip = (r: Repo) => (headId(r) ? r.commits[headId(r)!] : null);
export const clean = (r: Repo) => isClean(r) && !r.merging;
export const origin = (r: Repo): Server | undefined => (r.remotes.origin ? r.servers[r.remotes.origin] : undefined);
export const remoteOf = (r: Repo, name: string): Server | undefined => (r.remotes[name] ? r.servers[r.remotes[name]] : undefined);
export const linear = (r: Repo, ref: string, stop: string) => {
  let id = resolve(r, ref);
  while (id && id !== stop) {
    if (r.commits[id].parents.length > 1) return false;
    id = r.commits[id].parents[0] ?? null;
  }
  return true;
};
/** mensagens do primeiro-pai a partir de ref, do mais novo para o mais antigo */
export const messages = (r: Repo, ref = 'HEAD', n = 50): string[] => {
  const out: string[] = [];
  for (let id = resolve(r, ref); id && out.length < n; id = r.commits[id].parents[0] ?? null) out.push(r.commits[id].message);
  return out;
};

export const BASE = ['git init', 'echo "# Loja Online" > README.md', 'git add .', 'git commit -m "Commit inicial"'];
export const TWO = [...BASE, 'echo "<h1>Loja</h1>" > index.html', 'git add .', 'git commit -m "Página inicial"'];
