import { Out, tokenize } from './core';
import { dotGit } from './internals';
import { printHelp } from './commands';
import type { Repo } from './types';

/** Comandos de terminal fora do Git: só o necessário para mexer em arquivos. */
export function shell(r: Repo, toks: string[], raw: string, o: Out): boolean {
  const [cmd, ...args] = toks;
  switch (cmd) {
    case 'ls': {
      const target = args.find((a) => !a.startsWith('-'));
      const all = args.some((a) => /^-\w*a/.test(a));
      if (target && (target === '.git' || target.startsWith('.git/'))) {
        if (!r.initialized) { o.err(`ls: cannot access '${target}': No such file or directory`); return true; }
        const d = dotGit(r, target);
        if (!d?.dir) { o.err(`ls: cannot access '${target}': Not a directory`); return true; }
        o.out(d.dir.join('   ') || '(vazio)');
        return true;
      }
      const prefix = target ? target.replace(/\/?$/, '/') : '';
      const names = new Set<string>();
      for (const p of Object.keys(r.work).sort()) {
        if (!p.startsWith(prefix)) continue;
        const rest = p.slice(prefix.length);
        const i = rest.indexOf('/');
        const name = i < 0 ? rest : rest.slice(0, i + 1);
        if (!all && name.startsWith('.') && name !== '.gitignore') continue;
        names.add(name);
      }
      if (all && !prefix && r.initialized) names.add('.git/');
      if (!names.size) o.hint('(diretório vazio)');
      else o.out([...names].join('   '));
      return true;
    }
    case 'cat':
      for (const p of args) {
        if (p === '.git' || p.startsWith('.git/')) {
          const d = r.initialized ? dotGit(r, p) : null;
          if (d?.file !== undefined) d.file.split('\n').forEach((l) => o.out(l));
          else o.err(`cat: ${p}: ${d?.dir ? 'Is a directory' : 'No such file or directory'}`);
        } else if (p in r.work) r.work[p].split('\n').forEach((l) => o.out(l));
        else o.err(`cat: ${p}: No such file or directory`);
      }
      return true;
    case 'touch':
      for (const p of args) if (!(p in r.work)) r.work[p] = '';
      return true;
    case 'mkdir':
      o.hint('(no simulador as pastas existem quando há arquivos dentro: crie direto, ex.: echo "x" > src/app.js)');
      return true;
    case 'rm': {
      const rec = args.some((a) => /^-\w*r/.test(a));
      for (const p of args.filter((a) => !a.startsWith('-'))) {
        if (p in r.work) delete r.work[p];
        else if (rec && Object.keys(r.work).some((w) => w.startsWith(p.replace(/\/?$/, '/')))) {
          for (const w of Object.keys(r.work)) if (w.startsWith(p.replace(/\/?$/, '/'))) delete r.work[w];
        } else o.err(`rm: cannot remove '${p}': No such file or directory`);
      }
      return true;
    }
    case 'echo': {
      const m = /^echo\s+(.*?)\s*(>>?)\s*(\S+)\s*$/.exec(raw.trim());
      if (!m) { o.out(tokenize(raw).slice(1).join(' ')); return true; }
      const text = tokenize(m[1]).join(' ').replace(/\\n/g, '\n');
      const path = m[3];
      if (path.startsWith('.git/')) { o.err('Melhor não mexer na pasta .git à mão. Use os comandos do Git.'); return true; }
      if (m[2] === '>>' && r.work[path]) r.work[path] = `${r.work[path]}\n${text}`;
      else r.work[path] = text;
      return true;
    }
    case 'pwd': o.out('/projeto'); return true;
    case 'cd': o.hint('(o simulador trabalha sempre na raiz do projeto: /projeto)'); return true;
    case 'help': printHelp(o); return true;
    case 'nano': case 'vim': case 'vi': case 'code':
      o.hint('Não há editor aqui: escreva com  echo "conteúdo" > arquivo  (ou >> para acrescentar uma linha).');
      return true;
    case 'ssh-keygen':
      o.out('Generating public/private ed25519 key pair.');
      o.out('Your identification has been saved in ~/.ssh/id_ed25519');
      o.out('Your public key has been saved in ~/.ssh/id_ed25519.pub');
      o.good('The key fingerprint is: SHA256:Qm3b6v7S0dE1x2t4yZ9pA… voce@notebook');
      o.hint('Copie o conteúdo de ~/.ssh/id_ed25519.pub em GitHub → Settings → SSH and GPG keys.');
      return true;
    case 'ssh':
      if (args.join(' ').includes('git@github.com')) { o.out("Hi voce! You've successfully authenticated, but GitHub does not provide shell access."); return true; }
      o.err('ssh: simulador só conhece  ssh -T git@github.com');
      return true;
    default:
      return false;
  }
}
