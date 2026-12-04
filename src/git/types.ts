export type Tree = Record<string, string>;

export interface Commit {
  id: string;
  parents: string[];
  message: string;
  tree: Tree;
  seq: number;
  author: string;
}

export type Head = { kind: 'branch'; name: string } | { kind: 'detached'; id: string };

export interface MergeState {
  theirs: string;
  label: string;
  conflicts: string[];
  ours: Tree;
  theirsTree: Tree;
}

export interface StashEntry {
  message: string;
  base: string | null;
  index: Tree;
  work: Tree;
}

export interface PullRequest {
  number: number;
  title: string;
  body: string;
  /** branch de origem e o servidor (url) onde ele vive */
  head: string;
  headUrl: string;
  base: string;
  author: string;
  state: 'open' | 'merged' | 'closed';
  approvals: string[];
  comments: string[];
  method?: 'merge' | 'squash' | 'rebase';
}

export interface Issue {
  number: number;
  title: string;
  state: 'open' | 'closed';
  closedBy?: number;
}

/** Um repositório hospedado (GitHub). Vários remotos locais podem apontar para servidores diferentes. */
export interface Server {
  url: string;
  owner: string;
  branches: Record<string, string>;
  tags: Record<string, string>;
  defaultBranch: string;
  pulls: PullRequest[];
  issues: Issue[];
  next: number;
  forkOf?: string;
  rules?: { reviews: boolean; checks: boolean };
}

export interface ReflogEntry {
  id: string;
  msg: string;
}

export interface Bisect {
  orig: Head;
  bad: string | null;
  good: string[];
  found: string | null;
}

export interface Repo {
  initialized: boolean;
  /** Armazém global de objetos (inclui commits que só existem em servidores). */
  commits: Record<string, Commit>;
  /** Commits que este clone local conhece (criados aqui ou baixados). */
  seen: string[];
  branches: Record<string, string>;
  branchOrder: string[];
  head: Head;
  prevBranch: string | null;
  index: Tree;
  work: Tree;
  tags: Record<string, string>;
  tagInfo: Record<string, { message: string; tagger: string }>;
  stash: StashEntry[];
  servers: Record<string, Server>;
  /** nome do remoto → url */
  remotes: Record<string, string>;
  tracking: Record<string, string>;
  upstream: Record<string, string>;
  merging: MergeState | null;
  bisect: Bisect | null;
  reflog: ReflogEntry[];
  /** rebase -i com o editor aberto, esperando a lista de tarefas */
  todo: EditorRequest | null;
  config: { global: Record<string, string>; local: Record<string, string> };
  seq: number;
}

export type LineKind = 'cmd' | 'out' | 'err' | 'ok' | 'hint' | 'comment';

export interface Line {
  kind: LineKind;
  text: string;
}

export interface TodoItem {
  action: 'pick' | 'reword' | 'squash' | 'fixup' | 'drop';
  id: string;
  message: string;
}

export interface EditorRequest {
  kind: 'rebase';
  base: string;
  items: TodoItem[];
}

export interface RunResult {
  repo: Repo;
  lines: Line[];
  ok: boolean;
  editor?: EditorRequest;
}

export interface FileStatus {
  path: string;
  /** situação no diretório de trabalho */
  work: 'untracked' | 'modified' | 'deleted' | 'conflict' | 'ignored' | 'clean';
  /** situação na staging area em relação ao HEAD */
  staged: 'added' | 'modified' | 'deleted' | 'none';
}
