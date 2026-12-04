import { doFetch, git, replay, switchTo } from './commands';
import {
  ancestors,
  authorName,
  bySeq,
  currentBranch,
  flag,
  hardTo,
  isAncestor,
  isClean,
  mergeBase,
  mergeTrees,
  newCommit,
  newServer,
  Out,
  positional,
  repoName,
  seeHistory,
  server,
  short,
  valueOf,
} from './core';
import type { PullRequest, Repo, Server } from './types';

/* Simulação do GitHub: servidores com Pull Requests, issues, forks, regras de proteção
   e checks de CI (GitHub Actions) — controlados pelo GitHub CLI (`gh`). */

const ME = 'voce';

/** Repositório onde PRs e issues são abertos: o upstream (projeto original) se houver, senão o origin. */
export function target(r: Repo): { name: string; s: Server } | null {
  for (const name of ['upstream', 'origin']) {
    const s = server(r, name);
    if (s) return { name, s };
  }
  const first = Object.keys(r.remotes)[0];
  return first ? { name: first, s: server(r, first)! } : null;
}

export function prHead(r: Repo, pr: PullRequest): string | null {
  return r.servers[pr.headUrl]?.branches[pr.head] ?? null;
}

export function checks(r: Repo, pr: PullRequest): 'none' | 'pass' | 'fail' {
  const h = prHead(r, pr);
  if (!h) return 'none';
  const tree = r.commits[h].tree;
  if (!Object.keys(tree).some((p) => p.startsWith('.github/workflows/'))) return 'none';
  return Object.values(tree).some((v) => v.includes('FALHA')) ? 'fail' : 'pass';
}

function remoteNameFor(r: Repo, url: string): string | null {
  return Object.entries(r.remotes).find(([, u]) => u === url)?.[0] ?? null;
}

const CLOSES = /\b(close[sd]?|fix(?:e[sd])?|resolve[sd]?|fecha|corrige|resolve)\s+#(\d+)/gi;

function mergePR(r: Repo, t: Server, pr: PullRequest, method: 'merge' | 'squash' | 'rebase', o: Out, merger: string): boolean {
  const head = prHead(r, pr);
  const base = t.branches[pr.base];
  if (!head || !base) { o.err(`X Pull request #${pr.number}: o branch ${!head ? pr.head : pr.base} não existe mais.`); return false; }
  if (t.rules?.reviews && !pr.approvals.length) {
    o.err(`X Pull request #${pr.number} is not mergeable: the base branch policy prohibits the merge.`);
    o.hint('A regra de proteção exige pelo menos 1 aprovação. Peça uma revisão (colega aprova <n>).');
    return false;
  }
  const ck = checks(r, pr);
  if (t.rules?.checks && ck !== 'pass') {
    o.err(`X Pull request #${pr.number} is not mergeable: required status check ${ck === 'fail' ? 'failed' : 'is missing'}.`);
    return false;
  }
  let tip: string;
  if (isAncestor(r, head, base)) tip = base;
  else {
    const mb = mergeBase(r, base, head);
    const res = mergeTrees(mb ? r.commits[mb].tree : {}, r.commits[base].tree, r.commits[head].tree, pr.base, pr.head);
    if (res.conflicts.length) {
      o.err(`X Pull request #${pr.number} is not mergeable: the merge commit cannot be cleanly created.`);
      o.hint(`Conflito em ${res.conflicts.join(', ')}. Atualize o branch (git merge ${pr.base} ou rebase), resolva e faça push.`);
      return false;
    }
    if (method === 'merge') {
      const owner = r.servers[pr.headUrl]?.owner ?? ME;
      tip = newCommit(r, [base, head], `Merge pull request #${pr.number} from ${owner}/${pr.head}\n${pr.title}`, res.tree, merger);
    } else if (method === 'squash') {
      tip = newCommit(r, [base], `${pr.title} (#${pr.number})`, res.tree, pr.author);
    } else {
      const ex = ancestors(r, base);
      const list = [...ancestors(r, head)].filter((c) => !ex.has(c) && r.commits[c].parents.length <= 1).sort(bySeq(r));
      const t2 = replay(r, list, base, new Out());
      if (!t2) { o.err(`X Pull request #${pr.number}: rebase gerou conflito.`); return false; }
      tip = t2;
    }
  }
  const msgs = [pr.title, pr.body, ...[...ancestors(r, head)].filter((c) => !ancestors(r, base).has(c)).map((c) => r.commits[c].message)].join('\n');
  t.branches[pr.base] = tip;
  pr.state = 'merged';
  pr.method = method;
  o.good(`✓ ${method === 'merge' ? 'Merged' : method === 'squash' ? 'Squashed and merged' : 'Rebased and merged'} pull request #${pr.number} (${pr.title})`);
  for (const m of msgs.matchAll(CLOSES)) {
    const issue = t.issues.find((i) => i.number === +m[2] && i.state === 'open');
    if (issue) { issue.state = 'closed'; issue.closedBy = pr.number; o.good(`✓ Issue #${issue.number} fechada automaticamente ("${issue.title}")`); }
  }
  return true;
}

function findPR(t: Server, arg: string | undefined, o: Out): PullRequest | null {
  const n = parseInt((arg ?? '').replace('#', ''), 10);
  const pr = t.pulls.find((p) => p.number === n);
  if (!pr) { o.err(`GraphQL: Could not resolve to a PullRequest with the number of ${arg ?? '?'}.`); return null; }
  return pr;
}

export function gh(r: Repo, args: string[], o: Out) {
  const [area, sub, ...rest] = args;
  if (!area || area === 'help' || area === '--help') {
    o.out('gh — o GitHub na linha de comando');
    o.out('  gh repo create|fork|sync|view   gh pr create|list|view|checks|review|merge|checkout|close   gh issue create|list|view|close');
    return;
  }
  if (area === 'auth') { o.good('✓ Logged in to github.com account voce (keyring)'); o.out('  - Git operations protocol: https'); return; }
  if (!r.initialized) { o.err('failed to run git: fatal: not a git repository'); return; }

  if (area === 'repo') {
    if (sub === 'create') {
      const name = positional(rest)[0] ?? 'projeto';
      const url = `github.com/${ME}/${name}`;
      if (r.servers[url] && Object.keys(r.servers[url].branches).length) { o.err(`GraphQL: Name already exists on this account (createRepository)`); return; }
      r.servers[url] = newServer(url);
      o.good(`✓ Created repository ${ME}/${name} on GitHub`);
      o.out(`  https://${url}`);
      if (rest.some((a) => a.startsWith('--source'))) {
        const remote = valueOf(rest, '--remote') ?? 'origin';
        r.remotes[remote] = url;
        o.good(`✓ Added remote https://${url}.git`);
        if (flag(rest, '--push') && currentBranch(r)) git.push(r, ['-u', remote, currentBranch(r)!], o);
      }
      return;
    }
    if (sub === 'fork') {
      const orig = server(r, 'origin');
      if (!orig) { o.err('não há remoto origin para fazer fork'); return; }
      if (orig.owner === ME) { o.err(`X ${ME}/${repoName(orig.url)} já é seu: não dá para fazer fork do próprio repositório.`); return; }
      const url = `github.com/${ME}/${repoName(orig.url)}`;
      r.servers[url] = { ...newServer(url), branches: { ...orig.branches }, tags: { ...orig.tags }, defaultBranch: orig.defaultBranch, forkOf: orig.url };
      o.good(`✓ Created fork ${ME}/${repoName(orig.url)}`);
      git.remote(r, ['rename', 'origin', 'upstream'], o);
      o.good('✓ Renamed remote origin to upstream');
      r.remotes.origin = url;
      o.good(`✓ Added remote origin`);
      doFetch(r, new Out(), 'origin');
      return;
    }
    if (sub === 'sync') {
      const fork = server(r, 'origin');
      const up = fork?.forkOf ? r.servers[fork.forkOf] : null;
      if (!fork || !up) { o.err('X o origin não é um fork; nada para sincronizar.'); return; }
      const b = fork.defaultBranch;
      const from = up.branches[b];
      const to = fork.branches[b];
      if (to && from && !isAncestor(r, to, from) && !flag(rest, '--force')) { o.err(`X can't sync because there are diverging changes; you can use --force to overwrite the destination branch`); return; }
      fork.branches[b] = from;
      o.good(`✓ Synced the "${ME}:${b}" branch from "${up.owner}:${b}"`);
      o.hint('O fork no GitHub está em dia. Traga para o seu computador com  git pull');
      return;
    }
    if (sub === 'view') {
      const t = server(r, 'origin');
      if (!t) { o.err('no git remotes found'); return; }
      o.out(`${t.owner}/${repoName(t.url)}${t.forkOf ? `  (fork de ${t.forkOf.replace('github.com/', '')})` : ''}`);
      o.out(`branches: ${Object.keys(t.branches).join(', ') || '(vazio)'} · padrão: ${t.defaultBranch}`);
      o.out(`pull requests abertos: ${t.pulls.filter((p) => p.state === 'open').length} · issues abertas: ${t.issues.filter((i) => i.state === 'open').length}`);
      if (t.rules) o.out(`regras em ${t.defaultBranch}: ${[t.rules.reviews && 'revisão obrigatória', t.rules.checks && 'checks obrigatórios'].filter(Boolean).join(', ')}`);
      return;
    }
    o.err(`unknown command "${sub}" for "gh repo"`);
    return;
  }

  const tg = target(r);
  if (!tg) { o.err('X no git remotes found'); o.hint('Crie o repositório no GitHub (gh repo create) ou adicione um remoto.'); return; }
  const t = tg.s;

  if (area === 'pr') {
    if (sub === 'create') {
      const b = currentBranch(r);
      const origin = server(r, 'origin');
      if (!b || !origin) { o.err('X não há branch atual ou remoto origin'); return; }
      const baseB = valueOf(rest, '--base', '-B') ?? t.defaultBranch;
      if (b === baseB && origin.url === t.url) { o.err(`X must be on a branch different from ${baseB}`); o.hint('Crie um branch para a mudança: git switch -c minha-mudanca'); return; }
      if (origin.branches[b] !== r.branches[b]) {
        o.err(`X aborted: you must first push the current branch to a remote, or use the --head flag`);
        o.hint(`git push -u origin ${b}`);
        return;
      }
      if (t.pulls.some((p) => p.head === b && p.headUrl === origin.url && p.state === 'open')) { o.err(`X a pull request for branch "${b}" into branch "${baseB}" already exists`); return; }
      let title = valueOf(rest, '--title', '-t');
      if (!title && flag(rest, '--fill', '-f')) title = r.commits[r.branches[b]].message.split('\n')[0];
      if (!title) { o.err('X must provide --title and --body (or --fill) when not running interactively'); return; }
      const pr: PullRequest = { number: t.next++, title, body: valueOf(rest, '--body', '-b') ?? '', head: b, headUrl: origin.url, base: baseB, author: authorName(r), state: 'open', approvals: [], comments: [] };
      t.pulls.push(pr);
      o.out(`Creating pull request for ${origin.url === t.url ? '' : ME + ':'}${b} into ${baseB} in ${t.owner}/${repoName(t.url)}`);
      o.good(`https://${t.url}/pull/${pr.number}`);
      const ck = checks(r, pr);
      if (ck !== 'none') o.hint(`GitHub Actions rodou os checks: ${ck === 'pass' ? '✓ todos passaram' : '✗ falhou'}`);
      return;
    }
    if (sub === 'list') {
      const all = flag(rest, '--state') && valueOf(rest, '--state') === 'all';
      const list = t.pulls.filter((p) => all || p.state === 'open');
      if (!list.length) { o.out(`no open pull requests in ${t.owner}/${repoName(t.url)}`); return; }
      for (const p of list) o.out(`#${p.number}\t${p.title}\t${p.head}\t${p.state.toUpperCase()}`);
      return;
    }
    const pr = findPR(t, positional(rest)[0], o);
    if (!pr) return;
    if (sub === 'view') {
      const ck = checks(r, pr);
      o.good(`${pr.title} #${pr.number}`);
      o.out(`${pr.state.toUpperCase()} • ${pr.author} quer fazer merge de ${pr.head} em ${pr.base}`);
      o.out(`Revisões: ${pr.approvals.length ? pr.approvals.map((a) => `${a} (aprovado)`).join(', ') : 'nenhuma'} · Checks: ${ck === 'none' ? '—' : ck === 'pass' ? '✓ passaram' : '✗ falharam'}`);
      if (pr.body) o.out(`\n  ${pr.body}\n`);
      for (const c of pr.comments) o.out(`  > ${c}`);
      return;
    }
    if (sub === 'checks') {
      const ck = checks(r, pr);
      if (ck === 'none') o.out('no checks reported on the \'' + pr.head + '\' branch');
      else if (ck === 'pass') o.good('✓  CI / build-e-testes (push)   ✓ passou');
      else { o.red('X  CI / build-e-testes (push)   ✗ falhou'); o.hint('Algum arquivo contém "FALHA": o workflow de testes não passa.'); }
      return;
    }
    if (sub === 'review') {
      if (flag(rest, '--approve', '-a')) {
        if (pr.author === authorName(r)) { o.err('failed to create review: GraphQL: Can not approve your own pull request (addPullRequestReview)'); o.hint('No GitHub ninguém aprova o próprio PR: peça a alguém do time (aqui: colega aprova ' + pr.number + ').'); return; }
        pr.approvals.push(authorName(r));
        o.good(`✓ Approved pull request #${pr.number}`);
        return;
      }
      const body = valueOf(rest, '--body', '-b') ?? 'comentário';
      pr.comments.push(`${authorName(r)}: ${body}`);
      o.good(`✓ ${flag(rest, '--request-changes', '-r') ? 'Requested changes to' : 'Reviewed'} pull request #${pr.number}`);
      return;
    }
    if (sub === 'close') { pr.state = 'closed'; o.good(`✓ Closed pull request #${pr.number} (${pr.title})`); return; }
    if (sub === 'checkout') {
      const h = prHead(r, pr);
      if (!h) { o.err('X o branch do PR não existe mais'); return; }
      seeHistory(r, h);
      if (!r.branches[pr.head]) { r.branches[pr.head] = h; r.branchOrder.push(pr.head); }
      else if (isAncestor(r, r.branches[pr.head], h)) r.branches[pr.head] = h;
      const rn = remoteNameFor(r, pr.headUrl);
      if (rn) { r.tracking[`${rn}/${pr.head}`] = h; r.upstream[pr.head] = `${rn}/${pr.head}`; }
      switchTo(r, { branch: pr.head, id: r.branches[pr.head] }, o);
      return;
    }
    if (sub === 'merge') {
      if (pr.state !== 'open') { o.err(`X Pull request #${pr.number} is ${pr.state}`); return; }
      const method = flag(rest, '--squash', '-s') ? 'squash' : flag(rest, '--rebase', '-r') ? 'rebase' : 'merge';
      if (!mergePR(r, t, pr, method, o, authorName(r))) return;
      if (flag(rest, '--delete-branch', '-d')) {
        const hs = r.servers[pr.headUrl];
        if (hs) delete hs.branches[pr.head];
        const rn = remoteNameFor(r, pr.headUrl);
        if (rn) delete r.tracking[`${rn}/${pr.head}`];
        o.good(`✓ Deleted remote branch ${pr.head}`);
        if (r.branches[pr.head]) {
          if (currentBranch(r) === pr.head) {
            if (!isClean(r) || !r.branches[pr.base]) { o.hint('Branch local mantido (alterações pendentes ou sem o branch base local).'); return; }
            switchTo(r, { branch: pr.base, id: r.branches[pr.base] }, new Out(), true);
            o.good(`✓ Switched to branch ${pr.base}`);
          }
          delete r.branches[pr.head];
          delete r.upstream[pr.head];
          r.branchOrder = r.branchOrder.filter((b) => b !== pr.head);
          o.good(`✓ Deleted local branch ${pr.head}`);
          if (currentBranch(r) === pr.base && tg.name) {
            const tmp = new Out();
            doFetch(r, tmp, tg.name);
            const upId = r.tracking[`${tg.name}/${pr.base}`];
            if (upId && isAncestor(r, r.branches[pr.base], upId)) {
              r.branches[pr.base] = upId;
              hardTo(r, r.commits[upId].tree);
              o.good(`✓ Pulled ${pr.base} (fast-forward)`);
            }
          }
        }
      } else o.hint(`O merge aconteceu no GitHub. Seu ${pr.base} local ainda não sabe: git switch ${pr.base} && git pull`);
      return;
    }
    o.err(`unknown command "${sub}" for "gh pr"`);
    return;
  }

  if (area === 'issue') {
    if (sub === 'create') {
      const title = valueOf(rest, '--title', '-t');
      if (!title) { o.err('X must provide --title'); return; }
      const n = t.next++;
      t.issues.push({ number: n, title, state: 'open' });
      o.good(`https://${t.url}/issues/${n}`);
      return;
    }
    if (sub === 'list') {
      const list = t.issues.filter((i) => i.state === 'open' || valueOf(rest, '--state') === 'all');
      if (!list.length) { o.out('no open issues'); return; }
      for (const i of list) o.out(`#${i.number}\t${i.title}\t${i.state.toUpperCase()}`);
      return;
    }
    const n = parseInt((positional(rest)[0] ?? '').replace('#', ''), 10);
    const issue = t.issues.find((i) => i.number === n);
    if (!issue) { o.err(`GraphQL: Could not resolve to an issue with the number of ${n}.`); return; }
    if (sub === 'close') { issue.state = 'closed'; o.good(`✓ Closed issue #${n} (${issue.title})`); return; }
    if (sub === 'reopen') { issue.state = 'open'; o.good(`✓ Reopened issue #${n}`); return; }
    if (sub === 'view') { o.good(`${issue.title} #${n}`); o.out(`${issue.state.toUpperCase()}${issue.closedBy ? ` · fechada pelo PR #${issue.closedBy}` : ''}`); return; }
    o.err(`unknown command "${sub}" for "gh issue"`);
    return;
  }
  o.err(`unknown command "${area}" for "gh"`);
}

/** Ações de outras pessoas (só existem no simulador). */
export function colega(r: Repo, args: string[], o: Out) {
  const [first, ...rest] = args;
  const tg = target(r);
  if (first === 'aprova' || first === 'comenta' || first === 'merge') {
    if (!tg) { o.err('colega: não há remoto.'); return; }
    const pr = findPR(tg.s, rest[0], o);
    if (!pr) return;
    if (first === 'aprova') { pr.approvals.push('colega'); o.note(`# colega aprovou o PR #${pr.number} ✓`); return; }
    if (first === 'comenta') { pr.comments.push(`colega: ${rest[1] ?? 'Parece bom!'}`); o.note(`# colega comentou no PR #${pr.number}: "${rest[1] ?? 'Parece bom!'}"`); return; }
    const mo = new Out();
    if (mergePR(r, tg.s, pr, 'merge', mo, 'mantenedora')) o.note(`# a mantenedora fez merge do PR #${pr.number} em ${tg.s.owner}/${pr.base}`);
    else { o.lines.push(...mo.lines); o.ok = false; }
    return;
  }
  if (first === 'fork') {
    // colega fork <usuário>: alguém cria um fork do origin (para lições de manutenção)
    const who = rest[0] ?? 'ana';
    const base = server(r, 'origin');
    if (!base) { o.err('colega: não há origin para fazer fork.'); return; }
    const url = `github.com/${who}/${repoName(base.url)}`;
    r.servers[url] = { ...newServer(url), branches: { ...base.branches }, tags: { ...base.tags }, defaultBranch: base.defaultBranch, forkOf: base.url };
    o.note(`# ${who} fez um fork: ${url}`);
    return;
  }
  if (first === 'issue') {
    if (!tg) { o.err('colega: não há remoto.'); return; }
    const n = tg.s.next++;
    tg.s.issues.push({ number: n, title: rest[0] ?? 'Bug encontrado', state: 'open' });
    o.note(`# colega abriu a issue #${n}: "${rest[0] ?? 'Bug encontrado'}"`);
    return;
  }
  if (first === 'pr') {
    const [branch, title = 'Melhoria', ...files] = rest;
    const s = server(r, 'origin');
    if (!s || !branch) { o.err('colega: uso: colega pr <branch> "título" [arquivo=conteúdo]'); return; }
    let headId = s.branches[branch];
    if (!headId) {
      const parent = s.branches[s.defaultBranch];
      const tree = { ...r.commits[parent].tree };
      for (const f of files.length ? files : [`${branch.replace(/\W+/g, '-')}.txt=${title}`]) { const [k, ...v] = f.split('='); tree[k] = v.join('='); }
      headId = newCommit(r, [parent], title, tree, 'colega');
      s.branches[branch] = headId;
    }
    const pr: PullRequest = { number: s.next++, title, body: '', head: branch, headUrl: s.url, base: s.defaultBranch, author: 'colega', state: 'open', approvals: [], comments: [] };
    s.pulls.push(pr);
    o.note(`# colega abriu o PR #${pr.number} "${title}" (${branch} → ${pr.base}) e pediu sua revisão`);
    return;
  }
  // colega [remoto/]branch "mensagem" [arquivo=conteúdo ...]
  let remote = 'origin';
  let branch = first;
  if (first?.includes('/') && r.remotes[first.split('/')[0]]) { remote = first.split('/')[0]; branch = first.split('/').slice(1).join('/'); }
  if (!r.remotes[remote]) remote = Object.keys(r.remotes)[0];
  const s = remote ? server(r, remote) : null;
  if (!s) { o.err('colega: não há remoto configurado.'); return; }
  const [msg = 'Ajuste feito por um colega', ...files] = rest;
  const parent = s.branches[branch] ?? (s.forkOf ? s.branches[s.defaultBranch] : undefined);
  if (!parent) { o.err(`colega: o remoto não tem o branch '${branch}'.`); return; }
  const tree = { ...r.commits[parent].tree };
  if (!files.length) tree[`notas-${r.seq + 1}.txt`] = msg;
  for (const f of files) { const [k, ...v] = f.split('='); tree[k] = v.join('='); }
  const author = s.forkOf && s.owner !== ME ? s.owner : 'colega';
  const id = newCommit(r, [parent], msg, tree, author);
  s.branches[branch] = id;
  o.note(`# um colega fez push de "${msg}" em ${remote}/${branch} (${short(id)})`);
}

/** Regras de proteção de branch (no GitHub real: Settings → Rules → Rulesets). */
export function protege(r: Repo, args: string[], o: Out) {
  const s = server(r, 'origin');
  if (!s) { o.err('protege: não há remoto origin.'); return; }
  const reviews = !flag(args, '--sem-revisao');
  const checksReq = flag(args, '--ci', '--checks');
  s.rules = { reviews, checks: checksReq };
  o.note(`# regra criada em ${s.owner}/${repoName(s.url)}:${s.defaultBranch} — ${[reviews && 'exige PR com 1 aprovação', checksReq && 'exige checks verdes'].filter(Boolean).join(' e ')}`);
  o.hint('No GitHub real isso fica em Settings → Rules → Rulesets (ou Branch protection rules).');
}
