import {
  clone,
  currentBranch,
  emptyRepo,
  fileStatuses,
  headId,
  headTree,
  isAncestor,
  isClean,
  mergeBase,
  Out,
  reachable,
  resolve,
  tokenize,
  cfg,
} from './core';
import { applyTodo, git, HELP, printHelp } from './commands';
import { colega, gh, protege } from './github';
import { shell } from './shell';
import type { Line, Repo, RunResult, TodoItem } from './types';

export type RefKind = 'branch' | 'tag' | 'remote' | 'head';
export interface Ref { name: string; id: string; kind: RefKind }

export function localRefs(r: Repo): Ref[] {
  const refs: Ref[] = [];
  const order = [...r.branchOrder].sort((a, b) => (a === 'main' || a === 'master' ? -1 : b === 'main' || b === 'master' ? 1 : 0));
  for (const b of order) if (r.branches[b]) refs.push({ name: b, id: r.branches[b], kind: 'branch' });
  for (const [n, id] of Object.entries(r.tracking)) refs.push({ name: n, id, kind: 'remote' });
  for (const [n, id] of Object.entries(r.tags)) refs.push({ name: n, id, kind: 'tag' });
  if (r.head.kind === 'detached') refs.push({ name: 'HEAD', id: r.head.id, kind: 'head' });
  for (const s of r.stash) if (s.base) refs.push({ name: 'stash', id: s.base, kind: 'head' });
  return refs;
}

const NO_REPO = new Set(['init', 'clone', 'help', 'version']);
const MAX_REFLOG = 60;

function expandAlias(r: Repo, toks: string[], o: Out): string[] | null {
  const seen = new Set<string>();
  let t = toks;
  while (t[1] && !git[t[1]] && !seen.has(t[1])) {
    const a = cfg(r, `alias.${t[1]}`);
    if (!a) return t;
    seen.add(t[1]);
    if (a.startsWith('!')) {
      o.err(`Alias de shell (${a}) não é suportado no simulador.`);
      return null;
    }
    o.note(`# alias: git ${t[1]} → git ${a}`);
    t = ['git', ...tokenize(a), ...t.slice(2)];
  }
  return t;
}

function runGit(r: Repo, toks: string[], o: Out) {
  const ex = expandAlias(r, toks, o);
  if (!ex) return;
  const [, sub, ...args] = ex;
  if (!sub || sub === '--help') { printHelp(o); return; }
  if (sub === '--version' || sub === 'version') { o.out('git version 2.47.0 (simulador)'); return; }
  const h = git[sub];
  if (!h) {
    const near = Object.keys(git).filter((k) => k[0] === sub[0] && Math.abs(k.length - sub.length) <= 2).slice(0, 3);
    o.err(`git: '${sub}' is not a git command. See 'git --help'.`);
    if (near.length) o.hint(`Você quis dizer: ${near.join(', ')}?`);
    return;
  }
  if (args[0] === '-h' || args[0] === '--help') {
    o.out(`git ${sub}: ${HELP[sub] ?? 'sem descrição.'}`);
    return;
  }
  const globalCfg = sub === 'config' && (args.includes('--global') || args.includes('--system'));
  if (!r.initialized && !NO_REPO.has(sub) && !globalCfg && sub !== 'config') {
    o.err('fatal: not a git repository (or any of the parent directories): .git');
    o.hint('Comece com  git init  ou  git clone <url>.');
    return;
  }
  if (!r.initialized && sub === 'config' && !globalCfg && !args.includes('--list') && !args.includes('-l')) {
    o.err('fatal: not in a git directory  (use --global fora de um repositório)');
    return;
  }
  h(r, args, o);
}

export function run(repo: Repo, input: string): RunResult {
  const r = clone(repo);
  const o = new Out();
  const raw = input.trim();
  if (!raw) return { repo: r, lines: [], ok: true };
  if (raw.startsWith('#')) return { repo: r, lines: [{ kind: 'comment', text: raw }], ok: true };
  const toks = tokenize(raw);
  if (toks[0] === '@todo') return runTodo(repo, toks.slice(1));
  if (repo.todo && !(toks[0] === 'git' && toks[1] === 'rebase' && toks.includes('--abort')) && toks[0] !== 'help') {
    o.err('Há um rebase interativo esperando no editor: escolha as ações e clique em Aplicar, ou rode git rebase --abort.');
    return { repo, lines: o.lines, ok: false, editor: repo.todo };
  }
  const beforeId = headId(repo);
  const beforeBranch = currentBranch(repo);
  try {
    switch (toks[0]) {
      case 'git': runGit(r, toks, o); break;
      case 'gh': gh(r, toks.slice(1), o); break;
      case 'colega': colega(r, toks.slice(1), o); break;
      case 'protege': protege(r, toks.slice(1), o); break;
      default:
        if (!shell(r, toks, raw, o)) o.err(`${toks[0]}: command not found  (digite help para ver os comandos)`);
    }
  } catch (e) {
    o.err(`erro interno do simulador: ${(e as Error).message}`);
  }
  const keep = o.ok || o.keep;
  const result = keep ? r : repo;
  if (keep && r.initialized) {
    const id = headId(r);
    if (id && (id !== beforeId || currentBranch(r) !== beforeBranch || o.reflogMsg)) {
      const msg = o.reflogMsg ?? `${toks[1] ?? toks[0]}: ${toks.slice(2).join(' ')}`.trim();
      if (!(r.reflog[0] && r.reflog[0].id === id && r.reflog[0].msg === msg)) {
        r.reflog.unshift({ id, msg });
        if (r.reflog.length > MAX_REFLOG) r.reflog.length = MAX_REFLOG;
      }
    }
  }
  if (keep && o.editor) r.todo = o.editor;
  return { repo: result, lines: o.lines, ok: o.ok, editor: o.editor };
}

const ACTIONS = ['pick', 'reword', 'squash', 'fixup', 'drop'] as const;

/** Formata a lista de tarefas como a linha @todo (o inverso de runTodo). */
export function todoLine(items: TodoItem[]): string {
  return '@todo ' + items.map((it) => {
    const t = `${it.action}:${it.id.slice(0, 7)}${it.action === 'reword' ? `=${it.message}` : ''}`;
    return /\s|"/.test(t) ? `"${t.replace(/"/g, "'")}"` : t;
  }).join(' ');
}

/**
 * Aplica o editor do rebase -i. Cada item: ação[:id][=mensagem].
 * Sem id, os itens seguem a ordem original; com id, a ordem é a escrita.
 */
function runTodo(repo: Repo, specs: string[]): RunResult {
  const req = repo.todo;
  const o = new Out();
  if (!req) { o.err('Nenhum editor de rebase aberto. Comece com  git rebase -i <base>'); return { repo, lines: o.lines, ok: false }; }
  const items: TodoItem[] = [];
  for (const [i, spec] of specs.entries()) {
    const m = /^(\w+)(?::([0-9a-f]+))?(?:=(.*))?$/.exec(spec);
    const action = m?.[1] as TodoItem['action'];
    if (!m || !ACTIONS.includes(action)) { o.err(`ação inválida: ${spec}  (use pick, reword, squash, fixup ou drop)`); return { repo, lines: o.lines, ok: false, editor: req }; }
    const orig = m[2] ? req.items.find((x) => x.id.startsWith(m[2])) : req.items[i];
    if (!orig) { o.err(`commit não está na lista: ${spec}`); return { repo, lines: o.lines, ok: false, editor: req }; }
    items.push({ action, id: orig.id, message: action === 'reword' && m[3] ? m[3] : orig.message });
  }
  if (items.length !== req.items.length || new Set(items.map((x) => x.id)).size !== items.length) {
    o.err('A lista precisa ter cada commit exatamente uma vez (use drop para remover).');
    return { repo, lines: o.lines, ok: false, editor: req };
  }
  const base = clone(repo);
  base.todo = null;
  const lines = [{ kind: 'comment' as const, text: `# editor: ${items.map((x) => `${x.action} ${x.id.slice(0, 7)}`).join(' · ')}` }];
  const res = applyTodo(base, req.base, items);
  if (!res.out.ok) return { repo: base, lines: [...lines, ...res.out.lines], ok: false };
  const r = res.repo;
  const id = headId(r);
  if (id) r.reflog.unshift({ id, msg: 'rebase -i (finish)' });
  return { repo: r, lines: [...lines, ...res.out.lines], ok: true };
}

/** Linha de eco do comando no terminal (o editor do rebase -i não aparece como comando). */
export const echoCmd = (cmd: string): Line[] => (cmd.startsWith('@todo') ? [] : [{ kind: 'cmd', text: cmd }]);

export function runAll(repo: Repo, commands: string[]): Repo {
  let r = repo;
  for (const c of commands) r = run(r, c).repo;
  return r;
}

export const GIT_COMMANDS = Object.keys(git);
export const TOP_COMMANDS = ['@todo', 'git', 'gh', 'colega', 'protege', 'ls', 'cat', 'echo', 'touch', 'rm', 'pwd', 'help', 'clear', 'ssh-keygen', 'ssh'];

export {
  emptyRepo,
  headId,
  headTree,
  currentBranch,
  fileStatuses,
  isAncestor,
  isClean,
  resolve,
  reachable,
  mergeBase,
  tokenize,
  applyTodo,
};
export type { Commit, Repo } from './types';
