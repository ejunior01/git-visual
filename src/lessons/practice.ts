import { headId, isAncestor, isClean } from '../git/engine';
import type { Repo } from '../git/types';
import { origin } from './helpers';

export interface Scenario {
  id: string;
  title: string;
  desc: string;
  setup: string[];
}

export interface Exercise extends Scenario {
  goal: string;
  check: (r: Repo) => boolean;
  hint: string;
}

const BASE = ['git init', 'echo "# App" > README.md', 'git add .', 'git commit -m "Commit inicial"'];

export const SCENARIOS: Scenario[] = [
  { id: 'vazio', title: 'Pasta vazia', desc: 'Nada de Git ainda. Comece com git init ou git clone.', setup: [] },
  { id: 'historico', title: 'Projeto com histórico', desc: 'Três commits no main, pronto para branches.', setup: [...BASE, 'echo "<h1>App</h1>" > index.html', 'git add .', 'git commit -m "Página inicial"', 'echo "h1 { color: teal }" > style.css', 'git add .', 'git commit -m "Estilos"'] },
  { id: 'divergente', title: 'Branches divergentes', desc: 'main e feature andaram cada um para um lado.', setup: [...BASE, 'git switch -c feature', 'echo "login" > login.js', 'git add .', 'git commit -m "Login"', 'echo "login v2" > login.js', 'git commit -am "Valida senha"', 'git switch main', 'echo "1.1" > versao.txt', 'git add .', 'git commit -m "Versão 1.1"'] },
  { id: 'github', title: 'Projeto no GitHub', desc: 'Repositório criado com gh. Abra PRs, peça aprovação (colega aprova <n>) e faça merge.', setup: [...BASE, 'echo "<h1>App</h1>" > index.html', 'git add .', 'git commit -m "Página inicial"', 'gh repo create app --public --source=. --push', 'colega issue "Adicionar página de contato"'] },
  { id: 'fork', title: 'Contribuindo com open source', desc: 'Clone de github.com/oss/biblioteca, sem permissão de push. Comece com gh repo fork.', setup: ['git clone github.com/oss/biblioteca'] },
  { id: 'equipe', title: 'Com remoto e colega', desc: 'origin configurado. Use o botão "Commit de um colega".', setup: [...BASE, 'git remote add origin github.com/time/app', 'git push -u origin main'] },
];

export const EXERCISES: Exercise[] = [
  {
    id: 'ex-push',
    title: 'Do zero ao primeiro push',
    desc: 'Crie o repositório, faça um commit e publique no remoto.',
    setup: ['echo "# Meu app" > README.md'],
    goal: 'main publicado em origin',
    hint: 'git init → git add . → git commit -m "..." → git remote add origin github.com/eu/app → git push -u origin main',
    check: (r) => !!origin(r)?.branches.main && origin(r)!.branches.main === r.branches.main,
  },
  {
    id: 'ex-noff',
    title: 'Feature com merge explícito',
    desc: 'Crie feature/perfil com 2 commits e integre no main com um commit de merge (mesmo sendo possível fast-forward).',
    setup: [...BASE],
    goal: 'main com commit de merge de feature/perfil',
    hint: 'git switch -c feature/perfil, dois commits, git switch main, git merge --no-ff feature/perfil',
    check: (r) => {
      const h = headId(r);
      const f = r.branches['feature/perfil'];
      return !!h && !!f && r.commits[h].parents.length === 2 && isAncestor(r, f, h) && r.commits[f].parents.length === 1 && r.commits[r.commits[f].parents[0]].message !== 'Commit inicial';
    },
  },
  {
    id: 'ex-conflito',
    title: 'Resolva o conflito',
    desc: 'main e ajustes mudaram o mesmo arquivo. Integre ajustes no main.',
    setup: [...BASE, 'echo "timeout=30" > config.ini', 'git add .', 'git commit -m "Config"', 'git switch -c ajustes', 'echo "timeout=60" > config.ini', 'git commit -am "Aumenta timeout"', 'git switch main', 'echo "timeout=10" > config.ini', 'git commit -am "Reduz timeout"'],
    goal: 'merge concluído, sem marcadores de conflito',
    hint: 'git merge ajustes → edite config.ini com echo → git add config.ini → git commit',
    check: (r) => !r.merging && !!headId(r) && isAncestor(r, r.branches.ajustes, headId(r)!) && !(r.commits[headId(r)!].tree['config.ini'] ?? '').includes('<<<'),
  },
  {
    id: 'ex-orfao',
    title: 'Recupere o commit perdido',
    desc: 'Alguém rodou git reset --hard HEAD~2 por engano. Traga o main de volta para "Relatório final".',
    setup: [...BASE, 'echo "rascunho" > relatorio.txt', 'git add .', 'git commit -m "Rascunho"', 'echo "final" > relatorio.txt', 'git commit -am "Relatório final"', 'git reset --hard HEAD~2'],
    goal: 'main apontando para "Relatório final"',
    hint: 'O commit órfão aparece em cinza no grafo; passe o mouse para ver o hash. git reset --hard <hash>',
    check: (r) => !!r.branches.main && r.commits[r.branches.main].message === 'Relatório final',
  },
  {
    id: 'ex-squash',
    title: 'Três commits viram um',
    desc: 'Os três últimos commits são "wip". Junte-os em um único commit chamado "Checkout completo".',
    setup: [...BASE, 'echo 1 > a.txt', 'git add .', 'git commit -m "wip"', 'echo 2 > b.txt', 'git add .', 'git commit -m "wip"', 'echo 3 > c.txt', 'git add .', 'git commit -m "wip"'],
    goal: 'um commit "Checkout completo" logo após "Commit inicial"',
    hint: 'git reset --soft HEAD~3 e git commit -m "Checkout completo"',
    check: (r) => {
      const h = headId(r);
      if (!h) return false;
      const c = r.commits[h];
      return c.message === 'Checkout completo' && r.commits[c.parents[0]]?.message === 'Commit inicial' && ['a.txt', 'b.txt', 'c.txt'].every((f) => f in c.tree);
    },
  },
  {
    id: 'ex-sync',
    title: 'Sincronize com a equipe',
    desc: 'Um colega fez push e você tem um commit local. Deixe o remoto com os dois, em histórico linear.',
    setup: [...BASE, 'git remote add origin github.com/time/app', 'git push -u origin main', 'colega main "Ajuste do colega" colega.txt=oi', 'echo "meu" > meu.txt', 'git add .', 'git commit -m "Meu commit"'],
    goal: 'origin/main = main, sem commit de merge',
    hint: 'git pull --rebase e git push',
    check: (r) => !!origin(r) && origin(r)!.branches.main === r.branches.main && r.commits[r.branches.main].parents.length === 1 && 'colega.txt' in r.commits[r.branches.main].tree && isClean(r),
  },
  {
    id: 'ex-hotfix',
    title: 'Hotfix com cherry-pick',
    desc: 'A correção "Corrige XSS" está no meio do branch dev. Leve só ela para o main.',
    setup: [...BASE, 'git switch -c dev', 'echo "beta" > beta.js', 'git add .', 'git commit -m "Recurso beta"', 'echo "escape()" > seguranca.js', 'git add .', 'git commit -m "Corrige XSS"', 'echo "beta 2" > beta.js', 'git commit -am "Beta 2"', 'git switch main'],
    goal: 'main com "Corrige XSS" e sem beta.js',
    hint: 'Estando no main: git cherry-pick dev~1',
    check: (r) => !!r.branches.main && r.commits[r.branches.main].message === 'Corrige XSS' && !('beta.js' in r.commits[r.branches.main].tree),
  },
  {
    id: 'ex-pr',
    title: 'Pull request que fecha uma issue',
    desc: 'Há uma issue aberta pedindo uma página de contato. Entregue pelo GitHub Flow.',
    setup: [...BASE, 'gh repo create app --public --source=. --push', 'colega issue "Adicionar página de contato"'],
    goal: 'PR integrado no GitHub e issue #1 fechada por ele',
    hint: 'Branch → commit → push -u → gh pr create com "Closes #1" no corpo → gh pr merge',
    check: (r) => !!origin(r) && origin(r)!.issues.some((i) => i.number === 1 && i.state === 'closed' && !!i.closedBy),
  },
  {
    id: 'ex-faxina',
    title: 'Faxina antes do PR',
    desc: 'Quatro commits: "Formulário", "wip", "typo" e "debug". Deixe só um commit "Formulário", sem o debug.js.',
    setup: [...BASE, 'echo "form" > form.html', 'git add .', 'git commit -m "Formulário"', 'echo "form + campos" > form.html', 'git commit -am "wip"', 'echo "form + campos!" > form.html', 'git commit -am "typo"', 'echo "console.log(1)" > debug.js', 'git add .', 'git commit -m "debug"'],
    goal: 'um único commit "Formulário" acima do inicial, com o form final e sem debug.js',
    hint: 'git rebase -i HEAD~4 e, no editor: pick, fixup, fixup, drop',
    check: (r) => {
      const c = r.commits[r.branches.main];
      return !!c && c.message === 'Formulário' && c.tree['form.html'] === 'form + campos!' && !('debug.js' in c.tree) && r.commits[c.parents[0]]?.message === 'Commit inicial';
    },
  },
];
