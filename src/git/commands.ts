import {
  afterDashes,
  ancestors,
  authorName,
  bySeq,
  cfg,
  clone,
  currentBranch,
  fileStatuses,
  flag,
  hardTo,
  headId,
  headTree,
  ignoredBy,
  isAncestor,
  isClean,
  keys,
  mergeBase,
  mergeTrees,
  moveHead,
  newCommit,
  newServer,
  Out,
  positional,
  reachable,
  resolve,
  sameTree,
  see,
  seeHistory,
  server,
  short,
  tokenize,
  untrackedFiles,
  valueOf,
} from './core';
import { blobId, catFile, objectIndex, objectSize, resolveObject, treeEntries } from './internals';
import type { Repo, Tree, TodoItem } from './types';

export type Handler = (r: Repo, args: string[], o: Out) => void;

/* ------------------------------------------------------------------ */
/* Ajuda                                                               */
/* ------------------------------------------------------------------ */

export const HELP: Record<string, string> = {
  init: 'Cria um repositório vazio (a pasta .git).',
  clone: 'Copia um repositório remoto, com todo o histórico.',
  config: 'Lê e grava configurações (--global para o usuário, --local para o repositório).',
  help: 'Mostra ajuda sobre um comando: git help <comando>.',
  status: 'Mostra o estado do diretório de trabalho e da staging area (-s para formato curto).',
  add: 'Adiciona conteúdo à staging area (-f força arquivos ignorados).',
  rm: 'Remove arquivos do diretório e do index (--cached mantém no disco).',
  mv: 'Move ou renomeia um arquivo rastreado.',
  commit: 'Grava a staging area como um novo commit (-m, -a, --amend).',
  log: 'Mostra o histórico (--oneline, --all, -p, --stat, -S, --grep, --author, A..B).',
  shortlog: 'Resume o histórico por autor (-s conta, -n ordena).',
  show: 'Mostra um objeto: commit, tag, <rev>:<arquivo>.',
  diff: 'Mostra diferenças (--staged, A..B, --stat, --check, --name-only).',
  branch: 'Lista, cria, renomeia (-m) ou apaga (-d/-D) branches. --merged / --no-merged.',
  switch: 'Troca de branch (-c cria, --detach vai a um commit, - volta ao anterior).',
  checkout: 'Comando antigo: troca de branch, visita commits ou restaura arquivos.',
  restore: 'Restaura arquivos (--staged tira da staging, --source escolhe a versão).',
  merge: 'Junta outro histórico ao branch atual (--no-ff, --ff-only, --squash, -X ours|theirs, --abort).',
  rebase: 'Reaplica commits sobre outra base (-i abre o editor de tarefas).',
  reset: 'Move o branch atual (--soft, --mixed, --hard) ou tira arquivos da staging.',
  revert: 'Cria um commit que desfaz outro.',
  'cherry-pick': 'Aplica a mudança de um commit no branch atual.',
  tag: 'Cria (-a anotada), lista (-l) ou apaga (-d) tags.',
  describe: 'Descreve um commit a partir da tag mais próxima.',
  stash: 'Guarda alterações numa pilha (push, -u, list, show, pop, apply, drop, clear).',
  clean: 'Remove arquivos não rastreados (-n simula, -f executa, -x inclui ignorados).',
  grep: 'Procura texto nos arquivos rastreados (-n mostra a linha).',
  blame: 'Mostra que commit mudou cada linha de um arquivo por último.',
  bisect: 'Busca binária pelo commit que introduziu um bug (start, good, bad, reset).',
  reflog: 'Histórico de por onde o HEAD passou (HEAD@{n}).',
  'ls-remote': 'Lista as referências que existem num repositório remoto.',
  gc: 'Coleta de lixo: compacta e remove objetos inalcançáveis (--prune=now).',
  remote: 'Gerencia remotos (add, -v, rename, remove, show).',
  fetch: 'Baixa objetos e atualiza os branches remotos (--all, --prune).',
  pull: 'fetch + merge (ou --rebase) do upstream.',
  push: 'Envia commits (-u, --force-with-lease, --tags, --delete).',
  'cat-file': 'Encanamento: mostra tipo (-t), tamanho (-s) ou conteúdo (-p) de um objeto.',
  'ls-tree': 'Encanamento: lista o conteúdo de uma árvore (-r recursivo).',
  'hash-object': 'Encanamento: calcula o id de blob de um arquivo.',
  'rev-parse': 'Encanamento: converte uma revisão no id completo (--abbrev-ref HEAD).',
  'show-ref': 'Encanamento: lista as referências e seus ids.',
  'symbolic-ref': 'Encanamento: lê para onde HEAD aponta.',
  'update-ref': 'Encanamento: grava um id numa referência.',
  'count-objects': 'Conta objetos soltos no repositório.',
  'check-ignore': 'Diz qual regra do .gitignore ignora um caminho (-v).',
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function needClean(r: Repo, o: Out, what: string) {
  if (r.merging) { o.err(`error: você está no meio de um merge. Resolva-o (ou use git merge --abort) antes de ${what}.`); return false; }
  if (!isClean(r)) {
    o.err(`error: suas alterações locais seriam sobrescritas por ${what}.`);
    o.hint('Faça commit das alterações ou guarde-as com  git stash  antes.');
    return false;
  }
  return true;
}

export function refLabels(r: Repo, id: string): string {
  const labels: string[] = [];
  if (r.head.kind === 'detached' && r.head.id === id) labels.push('HEAD');
  for (const b of r.branchOrder) {
    if (r.branches[b] !== id) continue;
    labels.push(r.head.kind === 'branch' && r.head.name === b ? `HEAD -> ${b}` : b);
  }
  for (const [n, c] of Object.entries(r.tracking)) if (c === id) labels.push(n);
  for (const [n, c] of Object.entries(r.tags)) if (c === id) labels.push(`tag: ${n}`);
  return labels.length ? ` (${labels.join(', ')})` : '';
}

const firstLine = (m: string) => m.split('\n')[0];

function aheadBehind(r: Repo, a: string, b: string) {
  const A = ancestors(r, a), B = ancestors(r, b);
  return { ahead: [...A].filter((x) => !B.has(x)).length, behind: [...B].filter((x) => !A.has(x)).length };
}

function printStatus(r: Repo, o: Out, short = false) {
  const st = fileStatuses(r);
  if (short) {
    for (const f of st) {
      if (f.work === 'ignored' || (f.work === 'clean' && f.staged === 'none')) continue;
      if (f.work === 'conflict') { o.red(`UU ${f.path}`); continue; }
      if (f.work === 'untracked') { o.red(`?? ${f.path}`); continue; }
      const x = { added: 'A', modified: 'M', deleted: 'D', none: ' ' }[f.staged];
      const y = { modified: 'M', deleted: 'D', clean: ' ', untracked: '?', conflict: 'U', ignored: '!' }[f.work];
      o.out(`${x}${y} ${f.path}`);
    }
    return;
  }
  const b = currentBranch(r);
  o.out(b ? `On branch ${b}` : `HEAD detached at ${short_(headId(r))}`);
  if (r.bisect) o.out('You are currently bisecting.');
  if (b && r.upstream[b]) {
    const up = r.tracking[r.upstream[b]];
    const mine = r.branches[b];
    if (up && mine) {
      const { ahead, behind } = aheadBehind(r, mine, up);
      if (!ahead && !behind) o.out(`Your branch is up to date with '${r.upstream[b]}'.`);
      else if (ahead && !behind) o.out(`Your branch is ahead of '${r.upstream[b]}' by ${ahead} commit(s).\n  (use "git push" to publish your local commits)`);
      else if (!ahead && behind) o.out(`Your branch is behind '${r.upstream[b]}' by ${behind} commit(s), and can be fast-forwarded.\n  (use "git pull" to update your local branch)`);
      else o.out(`Your branch and '${r.upstream[b]}' have diverged,\nand have ${ahead} and ${behind} different commits each, respectively.`);
    }
  }
  if (!headId(r)) o.out('\nNo commits yet');
  const staged = st.filter((f) => f.staged !== 'none');
  const conflicted = st.filter((f) => f.work === 'conflict');
  const changed = st.filter((f) => f.work === 'modified' || f.work === 'deleted');
  const untracked = st.filter((f) => f.work === 'untracked');
  if (r.merging) o.out(`\nYou have unmerged paths.\n  (fix conflicts and run "git commit")\n  (use "git merge --abort" to abort the merge)`);
  if (staged.length) {
    o.out('\nChanges to be committed:');
    // o Git detecta renomeações comparando conteúdo: um arquivo removido + um novo com o mesmo conteúdo
    const ht = headTree(r);
    const renamed = new Map<string, string>();
    for (const a of staged.filter((f) => f.staged === 'added')) {
      const d = staged.find((f) => f.staged === 'deleted' && !renamed.has(f.path) && ht[f.path] === r.index[a.path]);
      if (d) { renamed.set(d.path, a.path); renamed.set(a.path, ''); }
    }
    for (const f of staged) {
      if (renamed.get(f.path) === '') continue;
      if (renamed.has(f.path)) o.good(`\trenamed:    ${f.path} -> ${renamed.get(f.path)}`);
      else o.good(`\t${({ added: 'new file:  ', modified: 'modified:  ', deleted: 'deleted:   ' } as const)[f.staged as 'added']} ${f.path}`);
    }
  }
  if (conflicted.length) {
    o.out('\nUnmerged paths:');
    for (const f of conflicted) o.red(`\tboth modified:   ${f.path}`);
  }
  if (changed.length) {
    o.out('\nChanges not staged for commit:');
    for (const f of changed) o.red(`\t${f.work === 'deleted' ? 'deleted:   ' : 'modified:  '} ${f.path}`);
  }
  if (untracked.length) {
    o.out('\nUntracked files:\n  (use "git add <file>..." to include in what will be committed)');
    for (const f of untracked) o.red(`\t${f.path}`);
  }
  if (!staged.length && !changed.length && !untracked.length && !conflicted.length)
    o.out(headId(r) ? '\nnothing to commit, working tree clean' : '\nnothing to commit (create/copy files and use "git add" to track)');
}

const short_ = (id: string | null) => (id ? short(id) : '?');

function commitIndex(r: Repo, parents: string[], message: string, o: Out, reflog = 'commit') {
  const id = newCommit(r, parents, message, r.index, authorName(r));
  moveHead(r, id);
  see(r, [id]);
  const b = currentBranch(r);
  const root = parents.length === 0 ? ' (root-commit)' : '';
  o.good(`[${b ?? 'detached HEAD'}${root} ${short(id)}] ${firstLine(message)}`);
  o.reflogMsg = `${parents.length === 0 ? 'commit (initial)' : reflog}: ${firstLine(message)}`;
  return id;
}

export function switchTo(r: Repo, target: { branch?: string; id: string }, o: Out, quiet = false): boolean {
  const ht = headTree(r);
  const tt = r.commits[target.id].tree;
  const blocked: string[] = [];
  const index: Tree = {};
  const work: Tree = {};
  for (const p of keys(ht, tt, r.index, r.work)) {
    const dirtyIdx = r.index[p] !== ht[p];
    const dirtyWork = r.work[p] !== r.index[p];
    const changed = tt[p] !== ht[p];
    if (changed && (dirtyIdx || dirtyWork) && !(r.work[p] === tt[p] && r.index[p] === tt[p])) blocked.push(p);
    const iv = dirtyIdx ? r.index[p] : tt[p];
    const wv = dirtyIdx || dirtyWork ? r.work[p] : tt[p];
    if (iv !== undefined) index[p] = iv;
    if (wv !== undefined) work[p] = wv;
  }
  if (blocked.length) {
    o.err('error: Your local changes to the following files would be overwritten by checkout:');
    for (const p of blocked) o.red(`\t${p}`);
    o.hint('Faça commit das alterações ou use  git stash  antes de trocar de branch.');
    return false;
  }
  const from = currentBranch(r) ?? short_(headId(r));
  if (currentBranch(r)) r.prevBranch = currentBranch(r);
  r.index = index;
  r.work = work;
  if (target.branch) {
    r.head = { kind: 'branch', name: target.branch };
    if (!quiet) o.out(`Switched to branch '${target.branch}'`);
  } else {
    r.head = { kind: 'detached', id: target.id };
    if (!quiet) {
      o.out(`Note: switching to '${short(target.id)}'.`);
      o.hint('Você está em "detached HEAD": HEAD aponta direto para um commit, não para um branch.');
      o.hint('Commits feitos aqui ficam órfãos ao sair, a menos que você crie um branch:  git switch -c <nome>');
    }
  }
  o.reflogMsg = `checkout: moving from ${from} to ${target.branch ?? short(target.id)}`;
  return true;
}

function createBranch(r: Repo, name: string, start: string | undefined, o: Out): boolean {
  if (!/^[\w./-]+$/.test(name) || name.startsWith('-') || name.endsWith('/') || name.includes('..')) { o.err(`fatal: '${name}' is not a valid branch name`); return false; }
  if (r.branches[name]) { o.err(`fatal: a branch named '${name}' already exists`); return false; }
  const id = start ? resolve(r, start) : headId(r);
  if (!id) {
    o.err(start ? `fatal: not a valid object name: '${start}'` : `fatal: not a valid object name: '${currentBranch(r)}'`);
    if (!start) o.hint('Faça o primeiro commit antes de criar branches: um branch precisa apontar para um commit.');
    return false;
  }
  r.branches[name] = id;
  if (!r.branchOrder.includes(name)) r.branchOrder.push(name);
  return true;
}

function doMerge(r: Repo, theirsRef: string, o: Out, opts: { noFf?: boolean; ffOnly?: boolean; squash?: boolean; favor?: 'ours' | 'theirs'; label?: string; reflog?: string; message?: string } = {}) {
  const theirs = resolve(r, theirsRef);
  const ours = headId(r);
  if (!theirs) { o.err(`merge: ${theirsRef} - not something we can merge`); return; }
  if (!ours) { o.err('fatal: não há commits no branch atual.'); return; }
  if (!needClean(r, o, 'merge')) return;
  if (isAncestor(r, theirs, ours)) { o.out('Already up to date.'); return; }
  const label = opts.label ?? theirsRef;
  const tag = opts.reflog ?? `merge ${label}`;
  if (isAncestor(r, ours, theirs) && !opts.noFf && !opts.squash) {
    o.out(`Updating ${short(ours)}..${short(theirs)}`);
    o.good('Fast-forward');
    moveHead(r, theirs);
    hardTo(r, r.commits[theirs].tree);
    o.reflogMsg = `${tag}: Fast-forward`;
    o.hint(`O branch atual só "andou para frente" até ${label}: nenhum commit novo foi necessário.`);
    return;
  }
  if (opts.ffOnly) { o.err('fatal: Not possible to fast-forward, aborting.'); return; }
  const base = mergeBase(r, ours, theirs);
  const res = mergeTrees(base ? r.commits[base].tree : {}, r.commits[ours].tree, r.commits[theirs].tree, 'HEAD', label, opts.favor);
  const into = currentBranch(r) ?? 'HEAD';
  if (res.conflicts.length) {
    const untracked = untrackedFiles(r);
    r.index = res.tree;
    r.work = { ...untracked, ...res.work };
    r.merging = { theirs, label, conflicts: res.conflicts, ours: r.commits[ours].tree, theirsTree: r.commits[theirs].tree };
    o.keep = true;
    for (const p of res.conflicts) {
      o.out(`Auto-merging ${p}`);
      o.err(`CONFLICT (content): Merge conflict in ${p}`);
    }
    o.err('Automatic merge failed; fix conflicts and then commit the result.');
    o.hint('Edite o arquivo (ex.:  echo "versão final" > arquivo), depois  git add <arquivo>  e  git commit.');
    if (opts.squash) r.merging = null;
    return;
  }
  hardTo(r, res.tree);
  if (opts.squash) {
    o.out('Squash commit -- not updating HEAD');
    o.hint('As mudanças foram combinadas e estão na staging area. Agora faça um único  git commit.');
    return;
  }
  o.out(`Merge made by the 'ort' strategy.${opts.favor ? ` (-X ${opts.favor})` : ''}`);
  commitIndex(r, [ours, theirs], opts.message ?? (r.tracking[label] ? `Merge remote-tracking branch '${label}' into ${into}` : `Merge branch '${label}' into ${into}`), o, tag);
  o.reflogMsg = `${tag}: Merge made by the 'ort' strategy.`;
}

/** Reaplica a lista de commits sobre `onto`. Retorna o novo topo ou null em conflito. */
export function replay(r: Repo, list: string[], onto: string, o: Out, messages?: Record<string, string>): string | null {
  let tip = onto;
  for (const c of list) {
    const commit = r.commits[c];
    const parent = commit.parents[0];
    const res = mergeTrees(parent ? r.commits[parent].tree : {}, r.commits[tip].tree, commit.tree, 'HEAD', short(c));
    if (res.conflicts.length) {
      o.err(`CONFLICT (content): Merge conflict in ${res.conflicts.join(', ')}`);
      o.err(`error: could not apply ${short(c)}... ${firstLine(commit.message)}`);
      return null;
    }
    tip = newCommit(r, [tip], messages?.[c] ?? commit.message, res.tree, commit.author);
  }
  return tip;
}

function doRebase(r: Repo, upstreamRef: string, o: Out) {
  const onto = resolve(r, upstreamRef);
  const head = headId(r);
  if (!onto) { o.err(`fatal: invalid upstream '${upstreamRef}'`); return; }
  if (!head) { o.err('fatal: não há commits para fazer rebase.'); return; }
  if (!needClean(r, o, 'rebase')) return;
  const where = currentBranch(r) ? 'refs/heads/' + currentBranch(r) : 'HEAD';
  if (isAncestor(r, onto, head)) { o.out(`Current branch ${currentBranch(r) ?? 'HEAD'} is up to date.`); return; }
  if (isAncestor(r, head, onto)) {
    moveHead(r, onto);
    hardTo(r, r.commits[onto].tree);
    o.good(`Successfully rebased and updated ${where} (fast-forward).`);
    o.reflogMsg = `rebase (finish): returning to ${where}`;
    return;
  }
  const B = ancestors(r, onto);
  const list = [...ancestors(r, head)].filter((c) => !B.has(c) && r.commits[c].parents.length <= 1).sort(bySeq(r));
  const snapshot = clone(r);
  const tip = replay(r, list, onto, o);
  if (!tip) {
    Object.assign(r, snapshot);
    o.hint('Este simulador cancela o rebase quando há conflito (como um git rebase --abort automático).');
    o.hint('Num repositório real você resolveria o arquivo, faria git add e git rebase --continue.');
    o.ok = false;
    return;
  }
  seeHistory(r, tip);
  moveHead(r, tip);
  hardTo(r, r.commits[tip].tree);
  o.good(`Successfully rebased and updated ${where}.`);
  o.reflogMsg = `rebase (finish): returning to ${where}`;
  o.hint(`${list.length} commit(s) recriado(s) com novos hashes; os antigos ficam órfãos (em cinza).`);
}

/** Executa a lista de tarefas de um rebase interativo. */
export function applyTodo(repo: Repo, base: string, items: TodoItem[]): { repo: Repo; out: Out } {
  const r = clone(repo);
  const o = new Out();
  if (items[0] && (items[0].action === 'squash' || items[0].action === 'fixup')) {
    o.err('error: cannot \'squash\' without a previous commit');
    return { repo, out: o };
  }
  let tip = base;
  let lastWasNew = false;
  for (const it of items) {
    if (it.action === 'drop') continue;
    const c = r.commits[it.id];
    const parent = c.parents[0];
    const res = mergeTrees(parent ? r.commits[parent].tree : {}, r.commits[tip].tree, c.tree, 'HEAD', short(it.id));
    if (res.conflicts.length) {
      o.err(`CONFLICT (content): Merge conflict in ${res.conflicts.join(', ')}`);
      o.err(`error: could not apply ${short(it.id)}... ${firstLine(c.message)}`);
      o.hint('Reordenar commits que mexem no mesmo arquivo pode gerar conflito. Rebase cancelado.');
      return { repo, out: o };
    }
    if ((it.action === 'squash' || it.action === 'fixup') && lastWasNew) {
      const prev = r.commits[tip];
      const msg = it.action === 'squash' ? `${prev.message}\n${it.message}` : prev.message;
      tip = newCommit(r, prev.parents, msg, res.tree, prev.author);
    } else {
      tip = newCommit(r, [tip], it.action === 'reword' ? it.message : c.message, res.tree, c.author);
    }
    lastWasNew = true;
  }
  seeHistory(r, tip);
  moveHead(r, tip);
  hardTo(r, r.commits[tip].tree);
  o.good(`Successfully rebased and updated ${currentBranch(r) ? 'refs/heads/' + currentBranch(r) : 'HEAD'}.`);
  const counts = items.reduce<Record<string, number>>((m, i) => ({ ...m, [i.action]: (m[i.action] ?? 0) + 1 }), {});
  o.hint(Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(' · '));
  o.reflogMsg = 'rebase -i (finish)';
  return { repo: r, out: o };
}

export function doFetch(r: Repo, o: Out, remote: string, prune = false) {
  const s = server(r, remote);
  if (!s) { o.err(`fatal: '${remote}' does not appear to be a git repository`); return false; }
  const lines: string[] = [];
  for (const [b, id] of Object.entries(s.branches)) {
    const key = `${remote}/${b}`;
    const prev = r.tracking[key];
    if (prev === id) continue;
    lines.push(!prev ? ` * [new branch]      ${b} -> ${key}` : isAncestor(r, prev, id) ? `   ${short(prev)}..${short(id)}  ${b} -> ${key}` : ` + ${short(prev)}...${short(id)} ${b} -> ${key}  (forced update)`);
    r.tracking[key] = id;
    seeHistory(r, id);
  }
  for (const [t, id] of Object.entries(s.tags)) {
    if (r.tags[t]) continue;
    r.tags[t] = id;
    seeHistory(r, id);
    lines.push(` * [new tag]         ${t} -> ${t}`);
  }
  for (const key of Object.keys(r.tracking)) {
    if (key.startsWith(remote + '/') && !(key.slice(remote.length + 1) in s.branches) && prune) {
      delete r.tracking[key];
      lines.push(` - [deleted]         (none) -> ${key}`);
    }
  }
  if (lines.length) { o.out(`From ${s.url}`); lines.forEach((l) => o.out(l)); }
  else o.note(`# (nada novo em ${remote})`);
  return true;
}

function diffTrees(a: Tree, b: Tree, o: Out, opts: { stat?: boolean; names?: boolean; paths?: string[] } = {}): number {
  let n = 0;
  const ps = keys(a, b).filter((p) => a[p] !== b[p] && (!opts.paths?.length || opts.paths.includes(p)));
  for (const p of ps) {
    n++;
    if (opts.names) { o.out(p); continue; }
    const al = a[p] === undefined ? [] : a[p].split('\n');
    const bl = b[p] === undefined ? [] : b[p].split('\n');
    const removed = al.filter((l) => !bl.includes(l));
    const added = bl.filter((l) => !al.includes(l));
    if (opts.stat) { o.out(` ${p} | ${removed.length + added.length} ${'+'.repeat(added.length)}${'-'.repeat(removed.length)}`); continue; }
    o.out(`diff --git a/${p} b/${p}`);
    if (a[p] === undefined) o.out('new file mode 100644');
    if (b[p] === undefined) o.out('deleted file mode 100644');
    o.out(`--- ${a[p] === undefined ? '/dev/null' : 'a/' + p}\n+++ ${b[p] === undefined ? '/dev/null' : 'b/' + p}`);
    for (const l of al) if (removed.includes(l)) o.red(`-${l}`); else o.out(` ${l}`);
    for (const l of added) o.good(`+${l}`);
  }
  if (opts.stat && n) o.out(` ${n} file(s) changed`);
  return n;
}

function commitDiffParent(r: Repo, id: string): Tree {
  const p = r.commits[id].parents[0];
  return p ? r.commits[p].tree : {};
}

function printCommit(r: Repo, id: string, o: Out, opts: { oneline?: boolean; patch?: boolean; stat?: boolean; graph?: boolean } = {}) {
  const c = r.commits[id];
  if (opts.oneline) {
    o.out(`${opts.graph ? (c.parents.length > 1 ? '*   ' : '* ') : ''}${short(id)}${refLabels(r, id)} ${firstLine(c.message)}`);
  } else {
    o.good(`commit ${id}${refLabels(r, id)}`);
    if (c.parents.length > 1) o.out(`Merge: ${c.parents.map(short).join(' ')}`);
    o.out(`Author: ${c.author}`);
    o.out(`Date:   ${dateOf(c.seq)}`);
    o.out('');
    for (const l of c.message.split('\n')) o.out(`    ${l}`);
    o.out('');
  }
  if (opts.patch) diffTrees(commitDiffParent(r, id), c.tree, o);
  if (opts.stat) diffTrees(commitDiffParent(r, id), c.tree, o, { stat: true });
}

const dateOf = (seq: number) => {
  const d = new Date(Date.UTC(2026, 2, 2, 9) + seq * 3_600_000 * 5);
  return d.toUTCString().replace('GMT', '-0300');
};

function logSet(r: Repo, args: string[], o: Out): string[] | null {
  const revs = positional(args, ['-n', '-S', '-G']).filter((a) => !afterDashes(args).includes(a) || args.indexOf('--') < 0);
  const include: string[] = [];
  const exclude: string[] = [];
  for (const rev of revs) {
    const three = /^(.*)\.\.\.(.*)$/.exec(rev);
    const two = /^(.*)\.\.(.*)$/.exec(rev);
    if (three) {
      const a = resolve(r, three[1] || 'HEAD'), b = resolve(r, three[2] || 'HEAD');
      if (!a || !b) { o.err(`fatal: ambiguous argument '${rev}': unknown revision`); return null; }
      include.push(a, b);
      const base = mergeBase(r, a, b);
      if (base) exclude.push(base);
    } else if (two) {
      const a = resolve(r, two[1] || 'HEAD'), b = resolve(r, two[2] || 'HEAD');
      if (!a || !b) { o.err(`fatal: ambiguous argument '${rev}': unknown revision`); return null; }
      include.push(b);
      exclude.push(a);
    } else if (rev.startsWith('^')) {
      const a = resolve(r, rev.slice(1));
      if (!a) { o.err(`fatal: bad revision '${rev}'`); return null; }
      exclude.push(a);
    } else {
      const a = resolve(r, rev);
      if (!a) {
        if (rev in r.work || rev in headTree(r)) continue;
        o.err(`fatal: ambiguous argument '${rev}': unknown revision or path not in the working tree.`);
        return null;
      }
      include.push(a);
    }
  }
  if (flag(args, '--all')) {
    include.push(...Object.values(r.branches), ...Object.values(r.tracking), ...Object.values(r.tags));
    if (headId(r)) include.push(headId(r)!);
  }
  if (!include.length) {
    const h = headId(r);
    if (!h) { o.err(`fatal: your current branch '${currentBranch(r)}' does not have any commits yet`); return null; }
    include.push(h);
  }
  let set: Set<string>;
  if (flag(args, '--first-parent')) {
    set = new Set();
    for (const t of include) { let c: string | undefined = t; while (c) { set.add(c); c = r.commits[c].parents[0]; } }
  } else set = reachable(r, include);
  const ex = reachable(r, exclude);
  let list = [...set].filter((c) => !ex.has(c)).sort((a, b) => r.commits[b].seq - r.commits[a].seq);
  const author = valueOf(args, '--author');
  if (author) list = list.filter((c) => r.commits[c].author.toLowerCase().includes(author.toLowerCase()));
  const grep = valueOf(args, '--grep');
  if (grep) list = list.filter((c) => r.commits[c].message.toLowerCase().includes(grep.toLowerCase()));
  const sArg = args.find((a) => a.startsWith('-S') && a.length > 2)?.slice(2) ?? valueOf(args, '-S');
  if (sArg) {
    const count = (t: Tree) => Object.values(t).reduce((n, v) => n + v.split(sArg).length - 1, 0);
    list = list.filter((c) => count(r.commits[c].tree) !== count(commitDiffParent(r, c)));
  }
  const paths = afterDashes(args).concat(revs.filter((p) => !resolve(r, p) && (p in r.work || p in headTree(r))));
  if (paths.length) list = list.filter((c) => paths.some((p) => r.commits[c].tree[p] !== commitDiffParent(r, c)[p]));
  if (flag(args, '--merges')) list = list.filter((c) => r.commits[c].parents.length > 1);
  if (flag(args, '--no-merges')) list = list.filter((c) => r.commits[c].parents.length <= 1);
  const nArg = valueOf(args, '-n') ?? args.find((a) => /^-\d+$/.test(a))?.slice(1);
  if (nArg) list = list.slice(0, parseInt(nArg, 10));
  return list;
}

function blame(r: Repo, path: string, o: Out) {
  const h = headId(r);
  if (!h || !(path in r.commits[h].tree)) { o.err(`fatal: no such path '${path}' in HEAD`); return; }
  const lines = r.commits[h].tree[path].split('\n');
  lines.forEach((line, i) => {
    let c = h;
    for (;;) {
      const p = r.commits[c].parents.find((pp) => (r.commits[pp].tree[path] ?? '').split('\n').includes(line));
      if (!p) break;
      c = p;
    }
    const cm = r.commits[c];
    o.out(`${short(c)} (${cm.author.padEnd(7)} ${dateOf(cm.seq).slice(5, 16)} ${String(i + 1).padStart(2)}) ${line}`);
  });
}

/* ---------- bisect ---------- */

function bisectStep(r: Repo, o: Out) {
  const b = r.bisect!;
  if (!b.bad || !b.good.length) {
    o.out(`status: waiting for ${!b.bad ? 'bad' : 'good'} commit(s)${b.good.length ? `, ${b.good.length} good commit(s) known` : ''}`);
    return;
  }
  const goodSet = reachable(r, b.good);
  const cands = [...ancestors(r, b.bad)].filter((c) => !goodSet.has(c)).sort(bySeq(r));
  if (cands.length <= 1) {
    const found = cands[0] ?? b.bad;
    b.found = found;
    const c = r.commits[found];
    o.good(`${found} is the first bad commit`);
    o.out(`commit ${found}\nAuthor: ${c.author}\n\n    ${firstLine(c.message)}`);
    o.hint('Encontrado! Use  git bisect reset  para voltar ao branch original.');
    return;
  }
  const test = cands.filter((c) => c !== b.bad);
  const pick = test[Math.floor((test.length - 1) / 2)];
  const left = cands.length - 1;
  switchTo(r, { id: pick }, o, true);
  o.out(`Bisecting: ${Math.floor(left / 2)} revision(s) left to test after this (roughly ${Math.max(1, Math.ceil(Math.log2(left + 1)) - 1)} step(s))`);
  o.out(`[${pick}] ${firstLine(r.commits[pick].message)}`);
  o.reflogMsg = `checkout: moving to ${short(pick)} (bisect)`;
}

/* ------------------------------------------------------------------ */
/* Comandos                                                            */
/* ------------------------------------------------------------------ */

const DEMO_FILES: Tree[] = [
  { 'README.md': '# Projeto' },
  { 'README.md': '# Projeto', 'index.html': '<h1>Olá</h1>' },
  { 'README.md': '# Projeto', 'index.html': '<h1>Olá</h1>', 'style.css': 'h1 { color: tomato }' },
];

export function ensureDemoServer(r: Repo, url: string) {
  if (r.servers[url]) return r.servers[url];
  const s = newServer(url);
  let parent: string[] = [];
  const msgs = ['Commit inicial', 'Adiciona página inicial', 'Adiciona estilos'];
  const authors = ['ana', 'ana', 'bruno'];
  DEMO_FILES.forEach((t, i) => { const id = newCommit(r, parent, msgs[i], t, authors[i]); parent = [id]; });
  s.branches.main = parent[0];
  r.servers[url] = s;
  return s;
}

export const git: Record<string, Handler> = {
  init(r, args, o) {
    if (r.initialized) { o.out('Reinitialized existing Git repository in /projeto/.git/'); return; }
    r.initialized = true;
    const b = valueOf(args, '-b', '--initial-branch') ?? cfg(r, 'init.defaultBranch') ?? 'main';
    r.head = { kind: 'branch', name: b };
    if (flag(args, '--bare')) o.hint('(repositório "bare": só a pasta .git, sem diretório de trabalho; é o formato usado em servidores)');
    o.good('Initialized empty Git repository in /projeto/.git/');
    if (b !== 'main') o.hint(`Branch inicial: ${b}`);
  },

  clone(r, args, o) {
    const url = positional(args)[0]?.replace(/^https?:\/\//, '').replace(/^git@([^:]+):/, '$1/').replace(/\.git$/, '');
    if (!url) { o.err('fatal: You must specify a repository to clone.'); return; }
    if (r.initialized) { o.err('fatal: este diretório já é um repositório. (Use "Reiniciar" para começar do zero.)'); return; }
    const s = ensureDemoServer(r, url);
    r.initialized = true;
    r.remotes = { origin: url };
    const def = s.defaultBranch in s.branches ? s.defaultBranch : Object.keys(s.branches)[0];
    r.branches = def ? { [def]: s.branches[def] } : {};
    r.branchOrder = def ? [def] : [];
    r.head = { kind: 'branch', name: def ?? 'main' };
    r.tracking = Object.fromEntries(Object.entries(s.branches).map(([b, id]) => [`origin/${b}`, id]));
    r.tags = { ...s.tags };
    if (def) r.upstream = { [def]: `origin/${def}` };
    for (const id of Object.values(s.branches)) seeHistory(r, id);
    if (def) hardTo(r, r.commits[s.branches[def]].tree);
    const n = objectIndex(r).size;
    o.out(`Cloning into '${url.split('/').pop()}'...`);
    o.out(`remote: Enumerating objects: ${n}, done.`);
    o.good(`Receiving objects: 100% (${n}/${n}), done.`);
    if (def) o.reflogMsg = `clone: from ${url}`;
  },

  config(r, args, o) {
    const global = flag(args, '--global', '--system');
    const scope = global ? r.config.global : r.config.local;
    if (!global && !r.initialized && !flag(args, '--list', '-l')) { o.err('fatal: --local can only be used inside a git repository'); o.hint('Use --global para configurar seu usuário.'); return; }
    if (flag(args, '--list', '-l')) {
      const show = flag(args, '--show-origin');
      for (const [k, v] of Object.entries(r.config.global)) o.out(`${show ? 'file:~/.gitconfig\t' : ''}${k}=${v}`);
      for (const [k, v] of Object.entries(r.config.local)) o.out(`${show ? 'file:.git/config\t' : ''}${k}=${v}`);
      if (!Object.keys(r.config.global).length && !Object.keys(r.config.local).length) o.hint('(nenhuma configuração ainda)');
      return;
    }
    const pos = positional(args);
    if (flag(args, '--unset')) { delete scope[pos[0]]; return; }
    if (!pos[0]) { o.err('error: key does not contain a section'); return; }
    if (pos.length === 1) {
      const v = global ? r.config.global[pos[0]] : cfg(r, pos[0]);
      if (v === undefined) { o.ok = false; return; }
      o.out(v);
      return;
    }
    if (!pos[0].includes('.')) { o.err(`error: key does not contain a section: ${pos[0]}`); return; }
    scope[pos[0]] = pos.slice(1).join(' ');
  },

  help(_r, args, o) {
    const c = positional(args)[0];
    if (c && HELP[c]) { o.out(`git ${c}: ${HELP[c]}`); o.hint(`Manual completo: git help ${c} (abre a página de manual no Git real)`); return; }
    printHelp(o);
  },

  status(r, args, o) { printStatus(r, o, flag(args, '-s', '--short')); },

  add(r, args, o) {
    const paths = positional(args);
    const all = flag(args, '-A', '--all') || paths.includes('.');
    const force = flag(args, '-f', '--force');
    if (flag(args, '-p', '-i', '--patch', '--interactive')) {
      o.err('Este simulador trabalha com arquivos inteiros: git add -p (escolher trechos) não é suportado.');
      o.hint('No Git real, -p mostra cada trecho alterado e pergunta y/n para cada um.');
      return;
    }
    if (!paths.length && !all) { o.err('Nothing specified, nothing added.'); o.hint('Talvez você quisesse dizer  git add .'); return; }
    const targets = all ? keys(r.index, r.work).filter((p) => p in r.index || !ignoredBy(r, p)) : paths.flatMap((p) => (p.endsWith('/') ? Object.keys(r.work).filter((w) => w.startsWith(p)) : [p]));
    const ignored: string[] = [];
    for (const p of targets) {
      if (p in r.work) {
        if (!(p in r.index) && ignoredBy(r, p) && !force) { ignored.push(p); continue; }
        r.index[p] = r.work[p];
      } else if (p in r.index) delete r.index[p];
      else { o.err(`fatal: pathspec '${p}' did not match any files`); return; }
      if (r.merging) r.merging.conflicts = r.merging.conflicts.filter((c) => c !== p);
    }
    if (ignored.length) {
      o.err(`The following paths are ignored by one of your .gitignore files:\n${ignored.join('\n')}`);
      o.hint('Use -f se quiser mesmo adicioná-los.');
      o.keep = true;
    }
  },

  rm(r, args, o) {
    const paths = positional(args);
    const cached = flag(args, '--cached');
    if (!paths.length) { o.err('usage: git rm [--cached] <file>...'); return; }
    for (const p of paths) {
      if (!(p in r.index)) { o.err(`fatal: pathspec '${p}' did not match any files`); return; }
      delete r.index[p];
      if (!cached) delete r.work[p];
      o.out(`rm '${p}'`);
    }
    if (cached) o.hint('O arquivo saiu do repositório (no próximo commit) mas continua no disco, agora como não rastreado.');
  },

  mv(r, args, o) {
    const [from, to] = positional(args);
    if (!from || !to || !(from in r.index)) { o.err(`fatal: bad source, source=${from}, destination=${to}`); return; }
    r.index[to] = r.index[from]; delete r.index[from];
    r.work[to] = r.work[from] ?? r.index[to]; delete r.work[from];
    o.hint('O Git não guarda "renomeações": ele percebe que o conteúdo é o mesmo com outro nome.');
  },

  commit(r, args, o) {
    const amend = flag(args, '--amend');
    if (flag(args, '-a', '--all', '-am')) {
      for (const p of keys(r.index)) {
        if (p in r.work) r.index[p] = r.work[p];
        else delete r.index[p];
      }
    }
    let msg = valueOf(args, '-m', '-am', '--message');
    const head = headId(r);
    if (amend) {
      if (!head) { o.err('fatal: You have nothing to amend.'); return; }
      const old = r.commits[head];
      msg = msg ?? old.message;
      const id = newCommit(r, old.parents, msg, r.index, authorName(r));
      moveHead(r, id);
      see(r, [id]);
      o.good(`[${currentBranch(r) ?? 'detached HEAD'} ${short(id)}] ${firstLine(msg)}`);
      o.hint(`O commit ${short(head)} foi substituído por um novo (${short(id)}). O antigo ficou órfão.`);
      o.reflogMsg = `commit (amend): ${firstLine(msg)}`;
      return;
    }
    if (r.merging) {
      if (r.merging.conflicts.length) {
        o.err('error: Committing is not possible because you have unmerged files.');
        o.hint(`Resolva: ${r.merging.conflicts.join(', ')} e use git add em cada um.`);
        return;
      }
      const m = r.merging;
      r.merging = null;
      if (Object.values(r.index).some((v) => v.includes('<<<<<<<'))) o.hint('Atenção: ainda há marcadores <<<<<<< em algum arquivo.');
      commitIndex(r, [head!, m.theirs], msg ?? `Merge branch '${m.label}' into ${currentBranch(r) ?? 'HEAD'}`, o, 'commit (merge)');
      return;
    }
    if (msg === undefined) { o.err('error: falta a mensagem. Use  git commit -m "sua mensagem"'); o.hint('(no Git real, sem -m ele abre o editor configurado em core.editor)'); return; }
    if (!msg.trim()) { o.err('Aborting commit due to empty commit message.'); return; }
    if (sameTree(r.index, headTree(r)) && !flag(args, '--allow-empty')) {
      const dirty = fileStatuses(r).some((f) => f.work === 'modified' || f.work === 'untracked' || f.work === 'deleted');
      o.err(dirty ? 'no changes added to commit (use "git add" and/or "git commit -a")' : 'nothing to commit, working tree clean');
      return;
    }
    if (!cfg(r, 'user.name') && !r.seen.length) o.hint('Dica: configure seu nome com  git config --global user.name "Seu Nome"');
    commitIndex(r, head ? [head] : [], msg, o);
  },

  log(r, args, o) {
    const list = logSet(r, args, o);
    if (!list) return;
    const oneline = flag(args, '--oneline') || flag(args, '--graph');
    for (const id of list) printCommit(r, id, o, { oneline, patch: flag(args, '-p', '--patch'), stat: flag(args, '--stat'), graph: flag(args, '--graph') });
    if (flag(args, '--graph')) o.hint('O desenho completo do grafo está no painel ao lado.');
    if (!list.length) o.hint('(nenhum commit corresponde)');
  },

  shortlog(r, args, o) {
    const list = logSet(r, args.filter((a) => !['-s', '-n', '-sn', '-ns', '-e'].includes(a)), o);
    if (!list) return;
    const groups = new Map<string, string[]>();
    for (const id of list) {
      const a = r.commits[id].author;
      if (!groups.has(a)) groups.set(a, []);
      groups.get(a)!.push(firstLine(r.commits[id].message));
    }
    let entries = [...groups.entries()];
    if (flag(args, '-n', '-sn', '-ns')) entries = entries.sort((a, b) => b[1].length - a[1].length);
    for (const [a, msgs] of entries) {
      if (flag(args, '-s', '-sn', '-ns')) o.out(`${String(msgs.length).padStart(6)}\t${a}`);
      else { o.out(`${a} (${msgs.length}):`); for (const m of msgs.reverse()) o.out(`      ${m}`); o.out(''); }
    }
  },

  describe(r, args, o) {
    const id = resolve(r, positional(args)[0] ?? 'HEAD');
    if (!id) { o.err('fatal: Not a valid object name'); return; }
    const anc = ancestors(r, id);
    const tags = Object.entries(r.tags).filter(([t, c]) => anc.has(c) && (flag(args, '--tags') || r.tagInfo[t]));
    if (!tags.length) { o.err('fatal: No names found, cannot describe anything.'); o.hint('describe usa tags anotadas (git tag -a). Para incluir leves: --tags'); return; }
    tags.sort((a, b) => r.commits[b[1]].seq - r.commits[a[1]].seq);
    const [t, c] = tags[0];
    const dist = [...anc].filter((x) => !ancestors(r, c).has(x)).length;
    o.out(dist ? `${t}-${dist}-g${short(id)}` : t);
  },

  show(r, args, o) {
    const spec = positional(args)[0] ?? 'HEAD';
    if (r.tagInfo[spec]) {
      const ti = r.tagInfo[spec];
      o.good(`tag ${spec}`);
      o.out(`Tagger: ${ti.tagger}\n\n${ti.message}\n`);
    }
    if (spec.includes(':')) {
      const ob = resolveObject(r, spec);
      if (!ob) { o.err(`fatal: path '${spec.split(':')[1]}' does not exist in '${spec.split(':')[0] || 'HEAD'}'`); return; }
      catFile(r, ob).forEach((l) => o.out(l));
      return;
    }
    const id = resolve(r, spec);
    if (!id) { o.err(`fatal: bad revision '${spec}'`); return; }
    printCommit(r, id, o, { stat: flag(args, '--stat') });
    if (!flag(args, '--stat')) diffTrees(commitDiffParent(r, id), r.commits[id].tree, o);
  },

  diff(r, args, o) {
    const staged = flag(args, '--staged', '--cached');
    const paths = afterDashes(args);
    const refs = positional(args).filter((p) => !paths.includes(p));
    const opts = { stat: flag(args, '--stat'), names: flag(args, '--name-only'), paths };
    if (flag(args, '--check')) {
      let n = 0;
      for (const [p, v] of Object.entries(r.work)) {
        if (!(p in r.index) || r.index[p] === v) continue;
        v.split('\n').forEach((l, i) => { if (/[ \t]+$/.test(l)) { n++; o.red(`${p}:${i + 1}: trailing whitespace.\n+${l}`); } });
      }
      if (!n) o.hint('(nenhum problema de espaço em branco)');
      return;
    }
    const range = refs.length === 1 ? /^(.*?)\.{2,3}(.*)$/.exec(refs[0]) : null;
    const pair = range ? [range[1] || 'HEAD', range[2] || 'HEAD'] : refs.length === 2 ? refs : null;
    if (pair) {
      const a = resolve(r, pair[0]), b = resolve(r, pair[1]);
      if (!a || !b) { o.err('fatal: ambiguous argument'); return; }
      diffTrees(r.commits[a].tree, r.commits[b].tree, o, opts);
      return;
    }
    if (refs.length === 1) {
      const a = resolve(r, refs[0]);
      if (!a) { o.err(`fatal: ambiguous argument '${refs[0]}'`); return; }
      const tracked: Tree = {};
      for (const p of Object.keys(r.work)) if (p in r.index || p in r.commits[a].tree) tracked[p] = r.work[p];
      diffTrees(r.commits[a].tree, staged ? r.index : tracked, o, opts);
      return;
    }
    const tracked: Tree = {};
    for (const p of Object.keys(r.work)) if (p in r.index) tracked[p] = r.work[p];
    for (const p of Object.keys(r.index)) if (!(p in r.work)) delete tracked[p];
    const n = staged ? diffTrees(headTree(r), r.index, o, opts) : diffTrees(r.index, tracked, o, opts);
    if (!n) o.hint(staged ? '(nada na staging area diferente do último commit)' : '(nenhuma alteração fora da staging area)');
  },

  branch(r, args, o) {
    const pos = positional(args);
    if (flag(args, '-d', '-D', '--delete')) {
      for (const name of pos) {
        if (!r.branches[name]) { o.err(`error: branch '${name}' not found.`); continue; }
        if (currentBranch(r) === name) { o.err(`error: Cannot delete branch '${name}' checked out at '/projeto'`); continue; }
        const head = headId(r);
        const up = r.upstream[name] ? r.tracking[r.upstream[name]] : undefined;
        const merged = (head && isAncestor(r, r.branches[name], head)) || (up && isAncestor(r, r.branches[name], up));
        if (!flag(args, '-D') && !merged) {
          o.err(`error: The branch '${name}' is not fully merged.`);
          o.hint(`Use  git branch -D ${name}  para apagar mesmo assim (os commits ficarão órfãos).`);
          continue;
        }
        o.out(`Deleted branch ${name} (was ${short(r.branches[name])}).`);
        delete r.branches[name];
        delete r.upstream[name];
        r.branchOrder = r.branchOrder.filter((b) => b !== name);
      }
      return;
    }
    if (flag(args, '-m', '-M', '--move')) {
      const [a, b] = pos.length === 2 ? pos : [currentBranch(r) ?? '', pos[0]];
      if (!b || !(a in r.branches || currentBranch(r) === a)) { o.err(`error: refname refs/heads/${a} not found`); return; }
      if (r.branches[b] && !flag(args, '-M')) { o.err(`fatal: a branch named '${b}' already exists`); return; }
      if (a in r.branches) r.branches[b] = r.branches[a];
      delete r.branches[a];
      if (r.upstream[a]) { r.upstream[b] = r.upstream[a]; delete r.upstream[a]; }
      r.branchOrder = r.branchOrder.map((x) => (x === a ? b : x));
      if (currentBranch(r) === a) r.head = { kind: 'branch', name: b };
      return;
    }
    if (flag(args, '-u', '--set-upstream-to')) {
      const up = valueOf(args, '-u', '--set-upstream-to');
      const b = pos.find((p) => p !== up) ?? currentBranch(r);
      if (!up || !r.tracking[up] || !b) { o.err(`error: the requested upstream branch '${up}' does not exist`); return; }
      r.upstream[b] = up;
      o.out(`branch '${b}' set up to track '${up}'.`);
      return;
    }
    const merged = flag(args, '--merged'), notMerged = flag(args, '--no-merged');
    const listing = flag(args, '-a', '-r', '-v', '-vv', '--list') || merged || notMerged || !pos.length;
    if (listing) {
      const ref = (merged ? valueOf(args, '--merged') : notMerged ? valueOf(args, '--no-merged') : undefined) ?? 'HEAD';
      const target = resolve(r, ref.startsWith('-') ? 'HEAD' : ref);
      const names = flag(args, '-r') ? [] : r.branchOrder.filter((b) => r.branches[b]);
      for (const b of names) {
        if (merged && target && !isAncestor(r, r.branches[b], target)) continue;
        if (notMerged && target && isAncestor(r, r.branches[b], target)) continue;
        const cur = currentBranch(r) === b;
        let extra = '';
        if (flag(args, '-v', '-vv')) {
          let up = '';
          if (flag(args, '-vv') && r.upstream[b]) {
            const t = r.tracking[r.upstream[b]];
            const ab = t ? aheadBehind(r, r.branches[b], t) : null;
            up = ` [${r.upstream[b]}${ab && (ab.ahead || ab.behind) ? `: ${[ab.ahead && `ahead ${ab.ahead}`, ab.behind && `behind ${ab.behind}`].filter(Boolean).join(', ')}` : ''}]`;
          }
          extra = ` ${short(r.branches[b])}${up} ${firstLine(r.commits[r.branches[b]].message)}`;
        }
        const line = `${cur ? '* ' : '  '}${b}${extra}`;
        if (cur) o.good(line); else o.out(line);
      }
      if (r.head.kind === 'detached' && !flag(args, '-r')) o.good(`* (HEAD detached at ${short(r.head.id)})`);
      if (flag(args, '-a', '-r')) for (const n of Object.keys(r.tracking)) o.red(`  ${flag(args, '-a') ? 'remotes/' : ''}${n}`);
      if (!r.branchOrder.some((b) => r.branches[b]) && !flag(args, '-r')) o.hint('(nenhum branch ainda: o primeiro commit cria o branch)');
      return;
    }
    createBranch(r, pos[0], pos[1], o);
  },

  switch(r, args, o) {
    const pos = positional(args, ['-c', '-C', '--create']);
    if (flag(args, '-c', '-C', '--create')) {
      const name = valueOf(args, '-c', '-C', '--create');
      if (!name) { o.err('error: switch -c requer um nome'); return; }
      if (!headId(r) && !pos[0]) { r.head = { kind: 'branch', name }; o.out(`Switched to a new branch '${name}'`); return; }
      if (!createBranch(r, name, pos[0], o)) return;
      if (switchTo(r, { branch: name, id: r.branches[name] }, o, true)) o.out(`Switched to a new branch '${name}'`);
      else { delete r.branches[name]; r.branchOrder = r.branchOrder.filter((b) => b !== name); }
      return;
    }
    if (flag(args, '--detach', '-d')) {
      const id = resolve(r, pos[0] ?? 'HEAD');
      if (!id) { o.err(`fatal: invalid reference: ${pos[0]}`); return; }
      switchTo(r, { id }, o);
      return;
    }
    let name = pos[0] ?? (args.includes('-') ? '-' : undefined);
    if (name === '-') {
      if (!r.prevBranch) { o.err('fatal: não há branch anterior.'); return; }
      name = r.prevBranch;
    }
    if (!name) { o.err('fatal: missing branch or commit argument'); return; }
    if (!r.branches[name]) {
      const remoteKey = Object.keys(r.tracking).find((k) => k.split('/').slice(1).join('/') === name);
      if (remoteKey) {
        createBranch(r, name, remoteKey, o);
        r.upstream[name] = remoteKey;
        o.out(`branch '${name}' set up to track '${remoteKey}'.`);
        switchTo(r, { branch: name, id: r.tracking[remoteKey] }, o);
        return;
      }
      if (resolve(r, name)) { o.err(`fatal: a branch is expected, got commit '${name}'`); o.hint(`Para ir até um commit, use  git switch --detach ${name}  ou  git checkout ${name}`); return; }
      o.err(`fatal: invalid reference: ${name}`);
      return;
    }
    if (currentBranch(r) === name) { o.out(`Already on '${name}'`); return; }
    switchTo(r, { branch: name, id: r.branches[name] }, o);
  },

  checkout(r, args, o) {
    if (flag(args, '--ours', '--theirs')) {
      if (!r.merging) { o.err('error: --ours/--theirs só funcionam durante um merge com conflito.'); return; }
      const side = flag(args, '--ours') ? r.merging.ours : r.merging.theirsTree;
      for (const p of positional(args)) {
        if (side[p] === undefined) delete r.work[p];
        else r.work[p] = side[p];
        o.out(`Updated ${p} from ${flag(args, '--ours') ? 'ours (HEAD)' : `theirs (${r.merging.label})`}`);
      }
      o.hint('O arquivo ainda conta como em conflito até você fazer git add.');
      return;
    }
    const dd = args.indexOf('--');
    if (dd >= 0) return git.restore(r, args.slice(dd + 1), o);
    if (flag(args, '-b', '-B')) {
      const name = valueOf(args, '-b', '-B')!;
      return git.switch(r, ['-c', name, ...positional(args, ['-b', '-B'])], o);
    }
    const target = positional(args)[0] ?? (args.includes('-') ? '-' : undefined);
    if (!target) { o.err('error: informe um branch ou commit'); return; }
    if (target === '-' || r.branches[target] || Object.keys(r.tracking).some((k) => k.split('/').slice(1).join('/') === target)) return git.switch(r, [target], o);
    const id = resolve(r, target);
    if (id) { switchTo(r, { id }, o); return; }
    if (target in r.index) return git.restore(r, [target], o);
    o.err(`error: pathspec '${target}' did not match any file(s) known to git`);
  },

  restore(r, args, o) {
    const paths = positional(args, ['--source', '-s']);
    const staged = flag(args, '--staged', '-S');
    const srcRef = valueOf(args, '--source', '-s');
    if (!paths.length) { o.err('fatal: you must specify path(s) to restore'); return; }
    const srcId = srcRef ? resolve(r, srcRef) : null;
    if (srcRef && !srcId) { o.err(`fatal: could not resolve ${srcRef}`); return; }
    const ht = headTree(r);
    const all = paths.includes('.');
    const targets = all ? keys(r.index, r.work, ht) : paths;
    for (const p of targets) {
      if (srcId) {
        const v = r.commits[srcId].tree[p];
        if (v === undefined && !all) { o.err(`error: pathspec '${p}' did not match any file(s) known to git`); return; }
        if (staged) { if (v === undefined) delete r.index[p]; else r.index[p] = v; }
        else if (v !== undefined) r.work[p] = v;
      } else if (staged) {
        if (p in ht) r.index[p] = ht[p];
        else if (p in r.index) delete r.index[p];
        else if (!all) { o.err(`error: pathspec '${p}' did not match any file(s) known to git`); return; }
      } else {
        if (p in r.index) r.work[p] = r.index[p];
        else if (!all) { o.err(`error: pathspec '${p}' did not match any file(s) known to git`); return; }
      }
    }
  },

  merge(r, args, o) {
    if (flag(args, '--abort')) {
      if (!r.merging) { o.err('fatal: There is no merge to abort (MERGE_HEAD missing).'); return; }
      r.merging = null;
      hardTo(r, headTree(r));
      o.out('Merge cancelado. Tudo voltou ao estado anterior ao merge.');
      return;
    }
    if (flag(args, '--continue')) return git.commit(r, [], o);
    const x = valueOf(args, '-X', '--strategy-option');
    const target = positional(args, ['-X', '--strategy-option', '-m'])[0];
    if (!target) { o.err('fatal: No remote for the current branch.'); return; }
    if (x && x !== 'ours' && x !== 'theirs') { o.err(`fatal: estratégia -X ${x} não suportada no simulador (use ours ou theirs)`); return; }
    doMerge(r, target, o, { message: valueOf(args, '-m'), noFf: flag(args, '--no-ff'), ffOnly: flag(args, '--ff-only'), squash: flag(args, '--squash'), favor: x as 'ours' | 'theirs' | undefined });
  },

  rebase(r, args, o) {
    if (flag(args, '--abort') && r.todo) { r.todo = null; o.out('Rebase interativo cancelado: nada mudou.'); return; }
    if (flag(args, '--abort', '--continue', '--skip')) { o.out('Não há rebase em andamento (o simulador conclui ou cancela na hora).'); return; }
    const target = positional(args)[0];
    if (!target) { o.err('fatal: informe a base. Ex.: git rebase main  ou  git rebase -i HEAD~3'); return; }
    if (flag(args, '-i', '--interactive')) {
      const base = resolve(r, target);
      const head = headId(r);
      if (!base || !head) { o.err(`fatal: invalid upstream '${target}'`); return; }
      if (!needClean(r, o, 'rebase')) return;
      const B = ancestors(r, base);
      const list = [...ancestors(r, head)].filter((c) => !B.has(c)).sort(bySeq(r));
      if (list.some((c) => r.commits[c].parents.length > 1)) { o.err('Há commits de merge nesse intervalo; o editor do simulador só lida com histórico linear.'); return; }
      if (!list.length) { o.out('Nada a fazer: nenhum commit depois da base.'); return; }
      o.editor = { kind: 'rebase', base, items: list.map((id) => ({ action: 'pick', id, message: firstLine(r.commits[id].message) })) };
      o.note(`# editor aberto com ${list.length} commit(s) de ${short(base)}..HEAD: escolha as ações e clique em Aplicar (ou git rebase --abort)`);
      return;
    }
    doRebase(r, target, o);
  },

  reset(r, args, o) {
    const mode = flag(args, '--hard') ? 'hard' : flag(args, '--soft') ? 'soft' : 'mixed';
    const pos = positional(args);
    const ht = headTree(r);
    const untracked = untrackedFiles(r);
    const files = pos.filter((p) => (p in r.index || p in ht || p in r.work) && !resolve(r, p));
    if (files.length) {
      for (const p of files) { if (p in ht) r.index[p] = ht[p]; else delete r.index[p]; }
      o.out('Unstaged changes after reset:');
      for (const p of files) o.out(`M\t${p}`);
      return;
    }
    const target = pos[0] ?? 'HEAD';
    const id = resolve(r, target);
    if (!id) { o.err(`fatal: ambiguous argument '${target}': unknown revision or path not in the working tree.`); return; }
    const old = headId(r);
    moveHead(r, id);
    const tree = r.commits[id].tree;
    if (mode !== 'soft') r.index = { ...tree };
    if (mode === 'hard') { r.work = { ...untracked, ...tree }; r.merging = null; }
    o.reflogMsg = `reset: moving to ${target}`;
    if (mode === 'hard') o.out(`HEAD is now at ${short(id)} ${firstLine(r.commits[id].message)}`);
    else if (old !== id) o.out(`(--${mode}) ${currentBranch(r) ?? 'HEAD'} agora aponta para ${short(id)}`);
    if (mode === 'soft' && old !== id) o.hint('As alterações dos commits desfeitos continuam na staging area.');
    if (mode === 'mixed' && old !== id) o.hint('As alterações dos commits desfeitos voltaram para o diretório de trabalho (fora da staging).');
    if (mode === 'hard' && old !== id) o.hint('Cuidado: alterações não commitadas foram descartadas. Commits perdidos ainda estão no git reflog.');
  },

  revert(r, args, o) {
    const ref = positional(args, ['-m', '--mainline'])[0];
    const id = ref ? resolve(r, ref) : null;
    if (!id) { o.err(`fatal: bad revision '${ref ?? ''}'`); return; }
    const c = r.commits[id];
    const mainline = valueOf(args, '-m', '--mainline');
    if (c.parents.length > 1 && !mainline) { o.err(`error: commit ${short(id)} is a merge but no -m option was given.`); o.hint('Diga qual pai é a "linha principal":  git revert -m 1 <commit>  (1 = o branch onde o merge foi feito).'); return; }
    const parent = c.parents[mainline ? parseInt(mainline, 10) - 1 : 0];
    if (mainline && !parent) { o.err(`error: commit ${short(id)} does not have parent ${mainline}`); return; }
    if (!needClean(r, o, 'revert')) return;
    const head = headId(r)!;
    const res = mergeTrees(c.tree, r.commits[head].tree, parent ? r.commits[parent].tree : {}, 'HEAD', `parent of ${short(id)}`);
    if (res.conflicts.length) { o.err(`error: could not revert ${short(id)}... conflito em ${res.conflicts.join(', ')}`); return; }
    hardTo(r, res.tree);
    commitIndex(r, [head], `Revert "${firstLine(c.message)}"`, o, 'revert');
  },

  'cherry-pick'(r, args, o) {
    const refs = positional(args);
    if (!refs.length) { o.err('fatal: informe um commit'); return; }
    if (!needClean(r, o, 'cherry-pick')) return;
    const head = headId(r);
    if (!head) { o.err('fatal: não há commits no branch atual.'); return; }
    const ids: string[] = [];
    for (const ref of refs) {
      const two = /^(.*)\.\.(.*)$/.exec(ref);
      if (two) {
        const a = resolve(r, two[1]), b = resolve(r, two[2]);
        if (!a || !b) { o.err(`fatal: bad revision '${ref}'`); return; }
        const ex = ancestors(r, a);
        ids.push(...[...ancestors(r, b)].filter((c) => !ex.has(c)).sort(bySeq(r)));
      } else {
        const id = resolve(r, ref);
        if (!id) { o.err(`fatal: bad revision '${ref}'`); return; }
        ids.push(id);
      }
    }
    const tip = replay(r, ids, head, o);
    if (!tip) { o.hint('Este simulador cancela o cherry-pick quando há conflito.'); return; }
    seeHistory(r, tip);
    moveHead(r, tip);
    hardTo(r, r.commits[tip].tree);
    o.good(`[${currentBranch(r) ?? 'detached HEAD'} ${short(tip)}] ${firstLine(r.commits[tip].message)}`);
    o.hint(ids.length > 1 ? `${ids.length} commits copiados, com hashes novos.` : `Mesmo conteúdo de ${short(ids[0])}, mas é um commit novo, com outro hash.`);
    o.reflogMsg = `cherry-pick: ${firstLine(r.commits[tip].message)}`;
  },

  tag(r, args, o) {
    const pos = positional(args, ['-m']);
    if (flag(args, '-d', '--delete')) {
      for (const t of pos) { if (r.tags[t]) { o.out(`Deleted tag '${t}' (was ${short(r.tags[t])})`); delete r.tags[t]; delete r.tagInfo[t]; } else o.err(`error: tag '${t}' not found.`); }
      return;
    }
    if (!pos.length || flag(args, '-l', '--list')) {
      const pat = pos[0];
      const re = pat ? new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$') : null;
      for (const t of Object.keys(r.tags).sort()) if (!re || re.test(t)) o.out(t);
      if (!Object.keys(r.tags).length) o.hint('(nenhuma tag)');
      return;
    }
    const id = resolve(r, pos[1] ?? 'HEAD');
    if (!id) { o.err('fatal: Failed to resolve as a valid ref.'); return; }
    if (r.tags[pos[0]] && !flag(args, '-f')) { o.err(`fatal: tag '${pos[0]}' already exists`); return; }
    r.tags[pos[0]] = id;
    const msg = valueOf(args, '-m');
    if (flag(args, '-a', '-s') || msg) {
      if (!msg) { o.err('error: tag anotada precisa de mensagem: git tag -a v1.0 -m "mensagem"'); delete r.tags[pos[0]]; return; }
      r.tagInfo[pos[0]] = { message: msg, tagger: authorName(r) };
    } else delete r.tagInfo[pos[0]];
  },

  stash(r, args, o) {
    const sub = args[0] && !args[0].startsWith('-') ? args[0] : 'push';
    const which = /stash@\{(\d+)\}/.exec(args.join(' '));
    const n = which ? +which[1] : 0;
    if (sub === 'list') { r.stash.forEach((s, i) => o.out(`stash@{${i}}: ${s.message}`)); if (!r.stash.length) o.hint('(nenhum stash)'); return; }
    if (sub === 'clear') { r.stash = []; return; }
    if (sub === 'drop') { if (!r.stash[n]) { o.err('No stash entries found.'); return; } r.stash.splice(n, 1); o.out(`Dropped stash@{${n}}`); return; }
    if (sub === 'show') {
      const s = r.stash[n];
      if (!s) { o.err('No stash entries found.'); return; }
      const base = s.base ? r.commits[s.base].tree : {};
      diffTrees(base, s.work, o, { stat: true });
      return;
    }
    if (sub === 'pop' || sub === 'apply') {
      const s = r.stash[n];
      if (!s) { o.err('No stash entries found.'); return; }
      const base = s.base ? r.commits[s.base].tree : {};
      const blocked = keys(s.work, base).filter((p) => s.work[p] !== base[p] && r.work[p] !== undefined && r.work[p] !== headTree(r)[p]);
      if (blocked.length) { o.err(`error: Your local changes to the following files would be overwritten: ${blocked.join(', ')}`); return; }
      for (const p of keys(s.index, base)) if (s.index[p] !== base[p]) { if (s.index[p] === undefined) delete r.index[p]; else r.index[p] = s.index[p]; }
      for (const p of keys(s.work, base)) if (s.work[p] !== base[p]) { if (s.work[p] === undefined) delete r.work[p]; else r.work[p] = s.work[p]; }
      if (sub === 'pop') { r.stash.splice(n, 1); o.out(`Dropped refs/stash@{${n}}`); }
      printStatus(r, o);
      return;
    }
    if (sub === 'push' || sub === 'save') {
      if (!headId(r)) { o.err('You do not have the initial commit yet'); return; }
      const withUntracked = flag(args, '-u', '--include-untracked');
      const st = fileStatuses(r);
      const hasChanges = st.some((f) => f.staged !== 'none' || f.work === 'modified' || f.work === 'deleted' || (withUntracked && f.work === 'untracked'));
      if (!hasChanges) { o.out('No local changes to save'); if (st.some((f) => f.work === 'untracked')) o.hint('Arquivos não rastreados não entram no stash por padrão. Use  git stash -u'); return; }
      const saved: Tree = {};
      for (const p of Object.keys(r.work)) if (p in r.index || p in headTree(r) || (withUntracked && !ignoredBy(r, p))) saved[p] = r.work[p];
      const msg = valueOf(args, '-m') ?? `WIP on ${currentBranch(r) ?? 'HEAD'}: ${short(headId(r)!)} ${firstLine(r.commits[headId(r)!].message)}`;
      r.stash.unshift({ message: msg, base: headId(r), index: { ...r.index }, work: saved });
      hardTo(r, headTree(r));
      if (withUntracked) for (const p of Object.keys(saved)) if (!(p in headTree(r))) delete r.work[p];
      o.out(`Saved working directory and index state ${msg}`);
      return;
    }
    o.err(`error: subcomando desconhecido: stash ${sub}`);
  },

  clean(r, args, o) {
    const dry = flag(args, '-n', '--dry-run') || args.some((a) => /^-[a-z]*n/.test(a));
    const force = flag(args, '-f', '--force') || args.some((a) => /^-[a-z]*f/.test(a));
    const withIgnored = args.some((a) => /^-[a-z]*x/.test(a));
    if (!dry && !force) { o.err('fatal: clean.requireForce defaults to true and neither -i, -n, nor -f given; refusing to clean'); o.hint('Primeiro simule com  git clean -n  e depois rode  git clean -f'); return; }
    const victims = fileStatuses(r).filter((f) => f.work === 'untracked' || (withIgnored && f.work === 'ignored')).map((f) => f.path);
    for (const p of victims) {
      o.out(`${dry ? 'Would remove' : 'Removing'} ${p}`);
      if (!dry) delete r.work[p];
    }
    if (!victims.length) o.hint('(nada para limpar)');
  },

  grep(r, args, o) {
    const pos = positional(args);
    const pat = pos[0];
    if (!pat) { o.err('fatal: no pattern given'); return; }
    const refId = pos[1] ? resolve(r, pos[1]) : null;
    const src: Tree = refId ? r.commits[refId].tree : Object.fromEntries(Object.entries(r.work).filter(([p]) => p in r.index));
    const ci = flag(args, '-i');
    let count = 0;
    for (const [p, v] of Object.entries(src).sort()) {
      const hits = v.split('\n').map((l, i) => [l, i] as const).filter(([l]) => (ci ? l.toLowerCase().includes(pat.toLowerCase()) : l.includes(pat)));
      if (!hits.length) continue;
      if (flag(args, '-c', '--count')) { o.out(`${refId ? pos[1] + ':' : ''}${p}:${hits.length}`); continue; }
      for (const [l, i] of hits) { count++; o.out(`${refId ? pos[1] + ':' : ''}${p}:${flag(args, '-n') ? `${i + 1}:` : ''}${l}`); }
    }
    if (!count && !flag(args, '-c', '--count')) o.ok = false;
  },

  blame(r, args, o) {
    const p = positional(args)[0];
    if (!p) { o.err('usage: git blame <file>'); return; }
    blame(r, p, o);
  },

  bisect(r, args, o) {
    const [sub, ...rest] = args;
    if (sub === 'start') {
      if (r.bisect) { o.err('Já existe um bisect em andamento (git bisect reset para sair).'); return; }
      if (!needClean(r, o, 'bisect')) return;
      r.bisect = { orig: { ...r.head }, bad: null, good: [], found: null };
      if (rest[0]) { const b = resolve(r, rest[0]); if (b) r.bisect.bad = b; }
      for (const g of rest.slice(1)) { const id = resolve(r, g); if (id) r.bisect.good.push(id); }
      bisectStep(r, o);
      return;
    }
    if (!r.bisect) { o.err('You need to start by "git bisect start"'); return; }
    if (sub === 'bad' || sub === 'new' || sub === 'good' || sub === 'old') {
      if (r.bisect.found) { o.out(`Já encontrado: ${short(r.bisect.found)}. Use git bisect reset.`); return; }
      const id = resolve(r, rest[0] ?? 'HEAD');
      if (!id) { o.err(`fatal: bad revision '${rest[0]}'`); return; }
      if (sub === 'bad' || sub === 'new') r.bisect.bad = id; else r.bisect.good.push(id);
      bisectStep(r, o);
      return;
    }
    if (sub === 'reset') {
      const orig = r.bisect.orig;
      r.bisect = null;
      if (orig.kind === 'branch') switchTo(r, { branch: orig.name, id: r.branches[orig.name] }, o);
      else switchTo(r, { id: orig.id }, o);
      return;
    }
    if (sub === 'log') { o.out(`bad: ${r.bisect.bad ? short(r.bisect.bad) : '-'}  good: ${r.bisect.good.map(short).join(', ') || '-'}`); return; }
    if (sub === 'run') { o.err('git bisect run <script> automatiza os testes; não é suportado no simulador.'); return; }
    o.err('usage: git bisect [start|bad|good|reset|log]');
  },

  reflog(r, args, o) {
    if (args[0] === 'expire') {
      if (flag(args, '--expire=now') || args.includes('--expire=now')) { r.reflog = r.reflog.slice(0, 1); o.hint('Reflog esvaziado: commits órfãos agora podem ser coletados pelo git gc --prune=now.'); }
      return;
    }
    if (!r.reflog.length) { o.hint('(reflog vazio)'); return; }
    const n = valueOf(args, '-n');
    const lim = n ? parseInt(n, 10) : /^-\d+$/.test(args[0] ?? '') ? parseInt(args[0].slice(1), 10) : r.reflog.length;
    r.reflog.slice(0, lim).forEach((e, i) => o.out(`${short(e.id)}${i === 0 ? refLabels(r, e.id) : ''} HEAD@{${i}}: ${e.msg}`));
  },

  gc(r, args, o) {
    const live = reachable(r, [...Object.values(r.branches), ...Object.values(r.tracking), ...Object.values(r.tags), ...(headId(r) ? [headId(r)!] : []), ...r.stash.map((s) => s.base!).filter(Boolean)]);
    const inReflog = reachable(r, r.reflog.map((e) => e.id));
    const orphans = r.seen.filter((id) => !live.has(id));
    const prune = args.some((a) => a.startsWith('--prune=now') || a === '--aggressive');
    const removable = orphans.filter((id) => !inReflog.has(id));
    o.out(`Enumerating objects: ${objectIndex(r).size}, done.`);
    o.out('Counting objects: 100%, done.');
    if (!prune || !removable.length) {
      o.hint(orphans.length ? `${orphans.length} commit(s) órfão(s) ainda protegido(s) pelo reflog / período de carência (2 semanas).` : 'Nenhum objeto inalcançável.');
      if (orphans.length && !prune) o.hint('Para remover agora: git reflog expire --expire=now --all  e  git gc --prune=now');
      return;
    }
    r.seen = r.seen.filter((id) => !removable.includes(id));
    o.good(`${removable.length} commit(s) inalcançável(is) removido(s) definitivamente.`);
  },

  'ls-remote'(r, args, o) {
    const name = positional(args)[0] ?? (r.remotes.origin ? 'origin' : Object.keys(r.remotes)[0]);
    const sv = name ? server(r, name) : null;
    if (!sv) { o.err(`fatal: '${name ?? ''}' does not appear to be a git repository`); return; }
    o.out(`From https://${sv.url}.git`);
    if (sv.branches[sv.defaultBranch]) o.out(`${sv.branches[sv.defaultBranch]}\tHEAD`);
    for (const [b, id] of Object.entries(sv.branches)) o.out(`${id}\trefs/heads/${b}`);
    for (const p of sv.pulls) if (p.headUrl === sv.url && sv.branches[p.head]) o.out(`${sv.branches[p.head]}\trefs/pull/${p.number}/head`);
    for (const [t, id] of Object.entries(sv.tags)) o.out(`${id}\trefs/tags/${t}`);
  },

  remote(r, args, o) {
    const pos = positional(args);
    if (pos[0] === 'add') {
      const [, name, rawUrl] = pos;
      if (!name || !rawUrl) { o.err('usage: git remote add <name> <url>'); return; }
      if (r.remotes[name]) { o.err(`error: remote ${name} already exists.`); return; }
      const url = rawUrl.replace(/^https?:\/\//, '').replace(/^git@([^:]+):/, '$1/').replace(/\.git$/, '');
      r.remotes[name] = url;
      if (!r.servers[url]) r.servers[url] = newServer(url);
      return;
    }
    if (pos[0] === 'remove' || pos[0] === 'rm') {
      const name = pos[1];
      if (!r.remotes[name]) { o.err(`error: No such remote: '${name}'`); return; }
      delete r.remotes[name];
      for (const k of Object.keys(r.tracking)) if (k.startsWith(name + '/')) delete r.tracking[k];
      for (const [b, u] of Object.entries(r.upstream)) if (u.startsWith(name + '/')) delete r.upstream[b];
      return;
    }
    if (pos[0] === 'rename') {
      const [, a, b] = pos;
      if (!r.remotes[a]) { o.err(`error: No such remote: '${a}'`); return; }
      r.remotes[b] = r.remotes[a];
      delete r.remotes[a];
      for (const k of Object.keys(r.tracking)) if (k.startsWith(a + '/')) { r.tracking[b + k.slice(a.length)] = r.tracking[k]; delete r.tracking[k]; }
      for (const [br, u] of Object.entries(r.upstream)) if (u.startsWith(a + '/')) r.upstream[br] = b + u.slice(a.length);
      return;
    }
    if (pos[0] === 'show') {
      const s = server(r, pos[1]);
      if (!s) { o.err(`fatal: '${pos[1]}' does not appear to be a git repository`); return; }
      o.out(`* remote ${pos[1]}\n  Fetch URL: https://${s.url}.git\n  Push  URL: https://${s.url}.git\n  HEAD branch: ${s.defaultBranch}\n  Remote branches:`);
      for (const b of Object.keys(s.branches)) o.out(`    ${b.padEnd(18)} ${r.tracking[`${pos[1]}/${b}`] ? 'tracked' : 'new (next fetch will store in remotes/' + pos[1] + ')'}`);
      return;
    }
    if (pos[0] === 'set-url') { const s = r.remotes[pos[1]]; if (!s) { o.err(`error: No such remote '${pos[1]}'`); return; } o.hint('(URL atualizada — no simulador o servidor continua o mesmo)'); return; }
    for (const [n, u] of Object.entries(r.remotes)) {
      if (flag(args, '-v')) { o.out(`${n}\thttps://${u}.git (fetch)`); o.out(`${n}\thttps://${u}.git (push)`); }
      else o.out(n);
    }
  },

  push(r, args, o) {
    const pos = positional(args);
    const remotes = Object.keys(r.remotes);
    if (!remotes.length) { o.err('fatal: No configured push destination.'); o.hint('Adicione um remoto:  git remote add origin <url>'); return; }
    const lease = flag(args, '--force-with-lease');
    const force = flag(args, '-f', '--force') || lease;
    let setUp = flag(args, '-u', '--set-upstream');
    const cur = currentBranch(r);
    const remote = pos[0] ?? (cur && r.upstream[cur] ? r.upstream[cur].split('/')[0] : 'origin');
    const s = server(r, remote);
    if (!s) { o.err(`fatal: '${remote}' does not appear to be a git repository`); return; }
    if (flag(args, '--tags')) {
      let n = 0;
      for (const [t, id] of Object.entries(r.tags)) { if (!s.tags[t]) { o.out(` * [new tag]         ${t} -> ${t}`); n++; } s.tags[t] = id; }
      if (!n) o.out('Everything up-to-date');
      return;
    }
    if (flag(args, '--all')) {
      const rest = args.filter((a) => a !== '--all' && a !== remote);
      for (const b of Object.keys(r.branches)) git.push(r, [remote, b, ...rest], o);
      return;
    }
    if (pos[1]?.startsWith(':') && pos[1].length > 1) {
      git.push(r, ['--delete', remote, pos[1].slice(1)], o);
      return;
    }
    if (flag(args, '--delete', '-d')) {
      const b = pos[1];
      if (b && s.tags[b] && !s.branches[b]) { delete s.tags[b]; o.out(` - [deleted]         ${b}`); return; }
      if (!b || !s.branches[b]) { o.err(`error: unable to delete '${b}': remote ref does not exist`); return; }
      delete s.branches[b]; delete r.tracking[`${remote}/${b}`];
      for (const pr of s.pulls) if (pr.head === b && pr.headUrl === s.url && pr.state === 'open') pr.state = 'closed';
      o.out(`To https://${s.url}.git\n - [deleted]         ${b}`);
      return;
    }
    let spec = pos[1] ?? null;
    if (!spec) {
      if (!cur) { o.err('fatal: You are not currently on a branch.'); return; }
      if (!pos[0] && !r.upstream[cur] && !setUp && cfg(r, 'push.autoSetupRemote') === 'true') setUp = true;
      if (!pos[0] && !r.upstream[cur] && !setUp) {
        o.err(`fatal: The current branch ${cur} has no upstream branch.`);
        o.hint(`Para enviar e definir o remoto como upstream, use:  git push -u origin ${cur}`);
        return;
      }
      spec = cur;
      if (!pos[0] && r.upstream[cur]) spec = `${cur}:${r.upstream[cur].split('/').slice(1).join('/')}`;
    }
    const [src, dst = src] = spec.split(':');
    if (r.tags[src] && !r.branches[src]) {
      if (s.tags[src] === r.tags[src]) { o.out('Everything up-to-date'); return; }
      s.tags[src] = r.tags[src];
      o.out(`To https://${s.url}.git\n * [new tag]         ${src} -> ${src}`);
      return;
    }
    const local = resolve(r, src);
    if (!local) { o.err(`error: src refspec ${src} does not match any`); return; }
    const remoteId = s.branches[dst];
    if (remoteId === local) { o.out('Everything up-to-date'); if (setUp && r.branches[src]) r.upstream[src] = `${remote}/${dst}`; return; }
    const ff = !remoteId || isAncestor(r, remoteId, local);
    if (!ff && lease && r.tracking[`${remote}/${dst}`] !== remoteId) {
      o.err(`To https://${s.url}.git`);
      o.err(` ! [rejected]        ${src} -> ${dst} (stale info)`);
      o.err(`error: failed to push some refs to 'https://${s.url}.git'`);
      o.hint('--force-with-lease protegeu você: alguém enviou commits que você ainda não viu. Rode git fetch e confira antes de sobrescrever.');
      return;
    }
    if (!ff && !force) {
      o.err(`To https://${s.url}.git`);
      o.err(` ! [rejected]        ${src} -> ${dst} (${r.tracking[`${remote}/${dst}`] === remoteId ? 'non-fast-forward' : 'fetch first'})`);
      o.err(`error: failed to push some refs to 'https://${s.url}.git'`);
      o.hint('O remoto tem commits que você não tem. Integre-os primeiro (git pull) e tente de novo.');
      return;
    }
    if (s.rules?.reviews && dst === s.defaultBranch) {
      o.err(`remote: error: GH006: Protected branch update failed for refs/heads/${dst}.`);
      o.err('remote: Changes must be made through a pull request.');
      o.err(` ! [remote rejected] ${src} -> ${dst} (protected branch hook declined)`);
      return;
    }
    s.branches[dst] = local;
    r.tracking[`${remote}/${dst}`] = local;
    o.out(`To https://${s.url}.git`);
    if (!remoteId) o.good(` * [new branch]      ${src} -> ${dst}`);
    else o.good(`   ${short(remoteId)}${ff ? '..' : '...'}${short(local)}  ${src} -> ${dst}${ff ? '' : ' (forced update)'}`);
    if (setUp && r.branches[src]) { r.upstream[src] = `${remote}/${dst}`; o.out(`branch '${src}' set up to track '${remote}/${dst}'.`); }
    const pr = s.pulls.find((p) => p.head === dst && p.headUrl === s.url && p.state === 'open');
    if (pr) o.hint(`O Pull Request #${pr.number} foi atualizado automaticamente com o novo commit.`);
    else if (!remoteId && dst !== s.defaultBranch) {
      o.out('remote:');
      o.out(`remote: Create a pull request for '${dst}' on GitHub by visiting:`);
      o.out(`remote:      https://${s.url}/pull/new/${dst}`);
    }
  },

  fetch(r, args, o) {
    const pos = positional(args);
    const prune = flag(args, '--prune', '-p');
    const remotes = flag(args, '--all') ? Object.keys(r.remotes) : [pos[0] ?? (currentBranch(r) && r.upstream[currentBranch(r)!]?.split('/')[0]) ?? 'origin'];
    if (!Object.keys(r.remotes).length) { o.err("fatal: 'origin' does not appear to be a git repository"); return; }
    for (const rem of remotes) if (!doFetch(r, o, rem, prune)) return;
  },

  pull(r, args, o) {
    const cur = currentBranch(r);
    if (!cur) { o.err('fatal: You are not currently on a branch.'); return; }
    const pos = positional(args);
    const up = pos[1] ? `${pos[0]}/${pos[1]}` : r.upstream[cur];
    if (!Object.keys(r.remotes).length) { o.err('fatal: No remote repository specified.'); return; }
    if (!up) {
      o.err('There is no tracking information for the current branch.');
      o.hint(`Use  git pull origin ${cur}  ou configure com  git push -u origin ${cur}`);
      return;
    }
    if (!needClean(r, o, 'pull')) return;
    const remote = up.split('/')[0];
    if (!doFetch(r, o, remote)) return;
    if (!r.tracking[up]) { o.err(`fatal: couldn't find remote ref ${up.split('/').slice(1).join('/')}`); return; }
    if (!r.branches[cur]) {
      r.branches[cur] = r.tracking[up];
      if (!r.branchOrder.includes(cur)) r.branchOrder.push(cur);
      hardTo(r, r.commits[r.tracking[up]].tree);
      return;
    }
    const rebase = flag(args, '--rebase', '-r') || cfg(r, 'pull.rebase') === 'true';
    if (rebase) { doRebase(r, up, o); if (o.reflogMsg) o.reflogMsg = `pull --rebase (finish): ${up}`; }
    else if (flag(args, '--ff-only') || cfg(r, 'pull.ff') === 'only') doMerge(r, up, o, { ffOnly: true, label: up, reflog: 'pull' });
    else doMerge(r, up, o, { label: up, reflog: 'pull' });
  },

  /* ---------- encanamento ---------- */

  'cat-file'(r, args, o) {
    const spec = positional(args)[0];
    if (!spec) { o.err('usage: git cat-file (-t | -s | -p) <object>'); return; }
    const ob = resolveObject(r, spec);
    if (!ob) { o.err(`fatal: Not a valid object name ${spec}`); return; }
    if (flag(args, '-t')) o.out(ob.type);
    else if (flag(args, '-s')) o.out(String(objectSize(r, ob)));
    else catFile(r, ob).forEach((l) => o.out(l));
  },

  'ls-tree'(r, args, o) {
    const spec = positional(args)[0] ?? 'HEAD';
    const ob = resolveObject(r, spec);
    if (!ob || ob.type === 'blob') { o.err(`fatal: not a tree object`); return; }
    const tree = ob.type === 'commit' ? r.commits[ob.id].tree : ob.tree;
    const prefix = ob.type === 'tree' ? ob.prefix : '';
    if (flag(args, '-r')) {
      for (const p of Object.keys(tree).filter((x) => x.startsWith(prefix)).sort()) o.out(`100644 blob ${blobId(tree[p])}\t${p}`);
      return;
    }
    for (const e of treeEntries(tree, prefix)) o.out(`${e.mode} ${e.type} ${e.id}\t${e.name}`);
  },

  'hash-object'(r, args, o) {
    const p = positional(args)[0];
    if (!p || !(p in r.work)) { o.err(`fatal: could not open '${p ?? ''}' for reading: No such file or directory`); return; }
    o.out(blobId(r.work[p]));
    if (flag(args, '-w')) o.hint('(-w gravaria o blob em .git/objects)');
  },

  'rev-parse'(r, args, o) {
    if (flag(args, '--show-toplevel')) { o.out('/projeto'); return; }
    if (flag(args, '--git-dir')) { o.out('.git'); return; }
    for (const spec of positional(args)) {
      if (flag(args, '--abbrev-ref')) {
        if (spec === 'HEAD') { o.out(currentBranch(r) ?? 'HEAD'); continue; }
        const up = /^(.*)@\{u(pstream)?\}$/.exec(spec);
        if (up) { const b = up[1] || currentBranch(r)!; if (r.upstream[b]) o.out(r.upstream[b]); else o.err('fatal: no upstream configured'); continue; }
      }
      const ob = resolveObject(r, spec);
      if (!ob) { o.err(`fatal: ambiguous argument '${spec}': unknown revision`); return; }
      o.out(flag(args, '--short') ? short(ob.id) : ob.id);
    }
  },

  'show-ref'(r, _a, o) {
    for (const [b, id] of Object.entries(r.branches)) o.out(`${id} refs/heads/${b}`);
    for (const [k, id] of Object.entries(r.tracking)) o.out(`${id} refs/remotes/${k}`);
    for (const [t, id] of Object.entries(r.tags)) o.out(`${id} refs/tags/${t}`);
  },

  'symbolic-ref'(r, args, o) {
    const pos = positional(args);
    if (pos[1]) {
      const b = pos[1].replace(/^refs\/heads\//, '');
      r.head = { kind: 'branch', name: b };
      return;
    }
    if (r.head.kind === 'detached') { o.err('fatal: ref HEAD is not a symbolic ref'); return; }
    o.out(flag(args, '--short') ? r.head.name : `refs/heads/${r.head.name}`);
  },

  'update-ref'(r, args, o) {
    const [ref, val] = positional(args);
    const id = val ? resolve(r, val) : null;
    if (!ref || !id) { o.err('usage: git update-ref <ref> <newvalue>'); return; }
    const bm = /^refs\/heads\/(.+)$/.exec(ref);
    const tm = /^refs\/tags\/(.+)$/.exec(ref);
    if (bm) { r.branches[bm[1]] = id; if (!r.branchOrder.includes(bm[1])) r.branchOrder.push(bm[1]); }
    else if (tm) r.tags[tm[1]] = id;
    else { o.err('fatal: o simulador só grava refs/heads/* e refs/tags/*'); return; }
    o.hint('Um branch criado "na mão": só um arquivo com um hash dentro.');
  },

  'count-objects'(r, args, o) {
    const idx = objectIndex(r);
    const n = idx.size;
    if (flag(args, '-v')) {
      const kinds = { commit: 0, tree: 0, blob: 0 };
      for (const ob of idx.values()) kinds[ob.type]++;
      o.out(`count: ${n}\nsize: ${Math.ceil(n * 0.18)}\nin-pack: 0\npacks: 0\n(commits ${kinds.commit}, trees ${kinds.tree}, blobs ${kinds.blob})`);
    } else o.out(`${n} objects, ${Math.ceil(n * 0.18)} kilobytes`);
  },

  'check-ignore'(r, args, o) {
    let any = false;
    for (const p of positional(args)) {
      const rule = ignoredBy(r, p);
      if (rule) { any = true; o.out(flag(args, '-v') ? `.gitignore:${(r.work['.gitignore'] ?? '').split('\n').findIndex((l) => l.trim() === rule) + 1}:${rule}\t${p}` : p); }
    }
    if (!any) o.ok = false;
  },

  'format-patch'(_r, _a, o) {
    o.err('format-patch gera arquivos .patch para enviar por e-mail; o simulador não cria arquivos de patch.');
    o.hint('Veja a aula "Contribuindo com um projeto" para o fluxo por e-mail.');
  },

  submodule(_r, _a, o) {
    o.err('Submódulos (um repositório dentro de outro) não são simulados aqui.');
    o.hint('Veja a aula "Mais ferramentas" para entender como funcionam.');
  },
};

export function printHelp(o: Out) {
  o.out('Arquivos:  ls · cat <arq> · touch <arq> · rm <arq> · echo "texto" > <arq> · echo "texto" >> <arq>');
  o.out('Git:  init clone config status add rm mv commit log shortlog show diff branch switch checkout restore');
  o.out('      merge rebase (-i) reset revert cherry-pick tag describe stash clean grep blame bisect reflog gc');
  o.out('      remote fetch pull push · encanamento: cat-file ls-tree hash-object rev-parse show-ref update-ref');
  o.out('GitHub CLI:  gh repo fork|sync|view · gh pr create|list|view|checks|merge|checkout|close · gh issue create|list|close');
  o.out('Simulação:  colega <branch> "msg" [arq=conteúdo] · colega aprova <n> · colega issue "título" · protege <branch>');
  o.out('Ajuda:  git help <comando> · ↑/↓ histórico · Tab completa · clear limpa a tela');
}

export { tokenize };
