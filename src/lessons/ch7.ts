import { cfg } from '../git/core';
import { currentBranch, headId, headTree } from '../git/engine';
import type { Repo } from '../git/types';
import { BASE, clean, TWO } from './helpers';
import type { Lesson } from './types';

/** arquivos alterados por um commit em relação ao primeiro pai */
const changed = (r: Repo, id: string | null | undefined): string[] => {
  if (!id) return [];
  const c = r.commits[id];
  const p = c.parents[0] ? r.commits[c.parents[0]].tree : {};
  return [...new Set([...Object.keys(c.tree), ...Object.keys(p)])].filter((k) => c.tree[k] !== p[k]).sort();
};

export const selecaoRevisao: Lesson = {
  id: 'selecao-revisao',
  title: 'Apontando para commits',
  subtitle: 'HEAD~2, main^2, HEAD@{3}, main..feature: a gramática para falar de qualquer commit.',
  minutes: 9,
  level: 'Intermediário',
  view: 'graph',
  book: ['7.1'],
  learn: ['Usar hashes curtos', 'Diferenciar ~ e ^ em commits de merge', 'Voltar no tempo com HEAD@{n}', 'Comparar branches com .. e ...'],
  setup: [
    ...TWO,
    'git switch -c feature/busca', 'echo "busca" > busca.js', 'git add .', 'git commit -m "Busca"', 'echo "filtro" >> busca.js', 'git commit -am "Filtro da busca"',
    'git switch main', 'echo "1.1" > versao.txt', 'git add .', 'git commit -m "Versão 1.1"', 'git merge --no-ff feature/busca -m "Merge da busca"',
    'echo "fim" > final.txt', 'git add .', 'git commit -m "Ajuste final"',
  ],
  steps: [
    {
      label: 'Hash curto',
      title: 'Bastam alguns caracteres',
      tag: 'na prática',
      body: 'O hash completo tem 40 caracteres, mas qualquer prefixo **único** serve (no mínimo 4). Por isso o `log --oneline` mostra só 7. `rev-parse` traduz qualquer nome em hash.',
      run: ['git log --oneline', 'git rev-parse HEAD', 'git rev-parse --short main'],
    },
    {
      label: '~ e ^',
      title: 'Ancestrais: til e circunflexo',
      tag: 'conceito',
      body: '1. `HEAD~` ou `HEAD^`: o pai\n2. `HEAD~2`: o avô (sempre seguindo o **primeiro** pai)\n3. `HEAD^2`: o **segundo** pai, que só existe em commits de merge\n\nAqui, `HEAD~1` é o merge; o primeiro pai dele é `Versão 1.1` e o segundo é o último commit da busca.',
      run: ['git log --oneline -n 1 HEAD~1', 'git log --oneline -n 1 HEAD~1^1', 'git log --oneline -n 1 HEAD~1^2'],
      key: '`~` anda para trás na linha principal; `^n` escolhe qual pai seguir num merge.',
    },
    {
      label: 'HEAD@{n}',
      title: 'Onde o HEAD estava',
      tag: 'na prática',
      body: '`HEAD@{n}` usa o **reflog**: é "onde o HEAD estava n movimentos atrás", não um ancestral. Serve para desfazer qualquer coisa, inclusive um reset.',
      run: ['git reflog -n 5', 'git show HEAD@{2} --stat'],
    },
    {
      label: 'Intervalos',
      title: 'Dois e três pontos',
      tag: 'na prática',
      body: '1. `main..feature`: o que está em `feature` e não está no `main` (o que um merge traria)\n2. `feature..main`: o contrário\n3. `main...feature`: o que está em um **ou** no outro, mas não nos dois',
      run: ['git switch feature/busca', 'echo "ordena" >> busca.js', 'git commit -am "Ordena resultados"', 'git log main..feature/busca --oneline', 'git log feature/busca..main --oneline', 'git log main...feature/busca --oneline'],
    },
    {
      label: 'Sua vez',
      title: 'Um branch no segundo pai',
      tag: 'sua vez',
      body: 'Crie o branch `revisao` apontando para o **segundo pai** do commit de merge do `main`, sem usar o hash.',
      challenge: {
        goal: 'revisao aponta para "Filtro da busca"',
        check: (r) => !!r.branches.revisao && r.commits[r.branches.revisao].message === 'Filtro da busca',
        hint: 'O merge é main~1. O segundo pai dele é main~1^2. Use git branch <nome> <commit>.',
        solution: ['git branch revisao main~1^2', 'git log --oneline -n 1 revisao'],
      },
    },
  ],
};

export const commitsAtomicos: Lesson = {
  id: 'commits-atomicos',
  title: 'Staging seletivo e commits atômicos',
  subtitle: 'Você mexeu em três coisas. Elas merecem três commits.',
  minutes: 7,
  level: 'Intermediário',
  view: 'areas',
  book: ['7.2'],
  learn: ['Separar mudanças em commits diferentes', 'Tirar arquivos do stage', 'Conhecer o git add -p e o git add -i'],
  setup: [...TWO, 'echo "body {}" > style.css', 'git add .', 'git commit -m "Estilos"', 'echo "body { color: red }" > style.css', 'echo "alert(1)" > app.js', 'echo "Veja a documentação" >> README.md'],
  steps: [
    {
      label: 'Atômico',
      title: 'Um commit, uma ideia',
      tag: 'conceito',
      body: 'Um commit atômico faz **uma** coisa. Fica fácil de revisar, de reverter sozinho e de encontrar com `bisect`. O stage existe justamente para isso: você escolhe o que entra em cada commit.',
      run: ['git status -s'],
    },
    {
      label: 'Escolher',
      title: 'Só o CSS primeiro',
      tag: 'na prática',
      body: 'Adicione só o que pertence a esta mudança e faça o commit. O resto continua esperando no diretório de trabalho.',
      run: ['git add style.css', 'git status -s', 'git commit -m "Texto em vermelho"'],
    },
    {
      label: 'Voltar',
      title: 'Adicionou demais?',
      tag: 'na prática',
      body: '`git restore --staged` tira do stage sem perder a alteração.',
      run: ['git add .', 'git status -s', 'git restore --staged README.md', 'git status -s'],
    },
    {
      label: 'add -p',
      title: 'Partes de um arquivo',
      tag: 'conceito',
      body: 'E se as duas mudanças estiverem no **mesmo** arquivo? `git add -p` mostra cada bloco alterado (*hunk*) e pergunta: `y` adiciona, `n` pula, `s` divide em blocos menores, `e` edita à mão. `git add -i` abre um menu com as mesmas opções.\n\nVS Code, Visual Studio e Rider fazem o mesmo com um clique em "Stage selected ranges". O simulador trabalha com arquivos inteiros.',
    },
    {
      label: 'Sua vez',
      title: 'Dois commits separados',
      tag: 'sua vez',
      body: 'Faça um commit **só** com o `app.js` e outro **só** com o `README.md`, em qualquer ordem.',
      challenge: {
        goal: 'os dois últimos commits mexem em um arquivo cada (app.js e README.md)',
        check: (r) => {
          const a = changed(r, headId(r));
          const b = changed(r, r.commits[headId(r)!]?.parents[0]);
          return clean(r) && a.length === 1 && b.length === 1 && [a[0], b[0]].sort().join() === 'README.md,app.js';
        },
        hint: 'O app.js já está no stage: commit. Depois git add README.md e commit.',
        solution: ['git commit -m "Alerta de teste"', 'git add README.md', 'git commit -m "Aponta para a documentação"'],
      },
    },
  ],
};

export const limpeza: Lesson = {
  id: 'stash-e-clean',
  title: 'Stash avançado e git clean',
  subtitle: 'Vários trabalhos guardados, arquivos novos que precisam ir junto e lixo que precisa sair.',
  minutes: 8,
  level: 'Intermediário',
  view: 'areas',
  book: ['7.3'],
  learn: ['Guardar também arquivos novos com stash -u', 'Gerenciar vários stashes', 'Apagar arquivos não rastreados com segurança'],
  setup: TWO,
  steps: [
    {
      label: 'Novos ficam',
      title: 'O stash ignora arquivos novos',
      tag: 'cuidado',
      body: 'Por padrão o `git stash` guarda só o que o Git já rastreia. O `rascunho.js`, que é novo, ficou para trás.',
      run: ['echo "<p>vitrine</p>" >> index.html', 'echo "rascunho" > rascunho.js', 'git stash -m "Vitrine"', 'git status -s'],
    },
    {
      label: '-u',
      title: 'Incluindo os não rastreados',
      tag: 'na prática',
      body: '`-u` (`--include-untracked`) leva os arquivos novos junto. Agora há dois stashes: o mais recente é sempre o `stash@{0}`.',
      run: ['git stash -u -m "Rascunho do carrossel"', 'git status -s', 'git stash list'],
    },
    {
      label: 'Escolher',
      title: 'Aplicando um stash específico',
      tag: 'na prática',
      body: '`apply` aplica e mantém o stash na lista; `pop` aplica e remove; `drop` só remove. Todos aceitam `stash@{n}`.',
      run: ['git stash show stash@{1}', 'git stash apply stash@{1}', 'git stash drop stash@{1}', 'git stash list'],
    },
    {
      label: 'clean',
      title: 'Limpando arquivos não rastreados',
      tag: 'cuidado',
      body: '`git clean` apaga arquivos que o Git não rastreia, e eles **não** vão para lugar nenhum: não há como desfazer. Por isso, sempre primeiro `-n` (simulação) e depois `-f`. Com `-x` ele apaga também os ignorados, como `bin/` e `obj/`.',
      run: ['echo "tmp" > cache.tmp', 'echo "tmp" > saida.tmp', 'git clean -n', 'git clean -f', 'git status -s'],
    },
    {
      label: 'Sua vez',
      title: 'Recupere o rascunho',
      tag: 'sua vez',
      body: 'Traga de volta o stash com o `rascunho.js` e faça um commit com tudo. No fim a lista de stashes deve estar vazia.',
      challenge: {
        goal: 'rascunho.js commitado, stash vazio e nada pendente',
        check: (r) => r.stash.length === 0 && 'rascunho.js' in headTree(r) && clean(r),
        hint: 'git stash pop, git add ., git commit',
        solution: ['git stash pop', 'git add .', 'git commit -m "Vitrine e carrossel"'],
      },
    },
  ],
};

export const pesquisando: Lesson = {
  id: 'pesquisando',
  title: 'Pesquisando no código e no histórico',
  subtitle: 'Onde isso é usado? Quando essa linha apareceu? Quem tirou aquela constante?',
  minutes: 8,
  level: 'Intermediário',
  view: 'graph',
  book: ['7.5'],
  learn: ['Buscar no código com git grep', 'Filtrar commits pela mensagem', 'Achar quando um texto entrou ou saiu com -S', 'Ver o histórico de um arquivo'],
  setup: [
    ...BASE,
    'echo "function frete() { return 10 }" > frete.js', 'git add .', 'git commit -m "Frete fixo"',
    'echo "const CUPOM = PROMO10" > cupom.js', 'git add .', 'git commit -m "Cupom de lançamento"',
    'echo "function frete() { return 0 }" > frete.js', 'git commit -am "Frete grátis"',
    'echo "TODO: validar CEP" > cep.js', 'git add .', 'git commit -m "Campo de CEP"',
    'git rm cupom.js', 'git commit -m "Limpeza de arquivos antigos"',
    'echo "2.0" > versao.txt', 'git add .', 'git commit -m "Versão 2.0"',
  ],
  steps: [
    {
      label: 'grep',
      title: 'Buscando no código',
      tag: 'na prática',
      body: '`git grep` procura nos arquivos rastreados, é rápido e já ignora `node_modules`, `bin` e companhia. `-n` mostra o número da linha e `-c` a contagem por arquivo. Também busca em versões antigas: basta passar um commit.',
      run: ['git grep -n frete', 'git grep -c TODO', 'git grep PROMO10 HEAD~3'],
    },
    {
      label: '--grep',
      title: 'Pela mensagem do commit',
      tag: 'na prática',
      body: '`--grep` filtra commits pela mensagem; `--author` pelo autor.',
      run: ['git log --grep=Frete --oneline'],
    },
    {
      label: '-S',
      title: 'Quando esse texto apareceu ou sumiu?',
      tag: 'na prática',
      body: 'O *pickaxe* (`-S texto`) lista os commits em que a quantidade de ocorrências do texto mudou, ou seja, onde ele **entrou** ou **saiu**. Mensagem nenhuma diz "removi o cupom", mas o `-S` encontra.',
      run: ['git log -S PROMO10 --oneline'],
      key: '`--grep` busca nas mensagens. `-S` busca no conteúdo das mudanças.',
    },
    {
      label: 'Arquivo',
      title: 'O histórico de um arquivo',
      tag: 'na prática',
      body: 'Depois de `--`, um caminho limita o log aos commits que mexeram nele.',
      run: ['git log --oneline -- frete.js'],
    },
    {
      label: 'Sua vez',
      title: 'Ache quem removeu o cupom',
      tag: 'sua vez',
      body: 'Crie a tag `cupom-removido` no commit que removeu o texto `PROMO10`.',
      challenge: {
        goal: 'tag cupom-removido no commit da remoção',
        check: (r) => !!r.tags['cupom-removido'] && r.commits[r.tags['cupom-removido']].message === 'Limpeza de arquivos antigos',
        hint: 'git log -S PROMO10 --oneline mostra dois commits: o mais recente é a remoção. git tag <nome> <hash>.',
        solution: ['git log -S PROMO10 --oneline', 'git tag cupom-removido HEAD~1'],
      },
    },
  ],
};

export const reescrevendo: Lesson = {
  id: 'reescrevendo',
  title: 'Reescrevendo o histórico com rebase -i',
  subtitle: 'Antes de abrir o PR, transforme "wip", "typo" e "debug" em uma história que faça sentido.',
  minutes: 11,
  level: 'Avançado',
  view: 'graph',
  book: ['7.6'],
  learn: ['Corrigir o último commit com --amend', 'Juntar commits com squash e fixup', 'Apagar e renomear commits', 'Saber quando não reescrever'],
  setup: [
    ...BASE,
    'echo "itens" > carrinho.js', 'git add .', 'git commit -m "Adiciona carrinho"',
    'echo "itens e total" > carrinho.js', 'git commit -am "wip"',
    'echo "itens e total!" > carrinho.js', 'git commit -am "corrige typo"',
    'echo "console.log(1)" > debug.js', 'git add .', 'git commit -m "debug temporário"',
    'echo "pagar" > checkout.js', 'git add .', 'git commit -m "Adiciona checkout"',
  ],
  steps: [
    {
      label: 'Quando',
      title: 'Só o que ainda não foi publicado',
      tag: 'cuidado',
      body: 'Reescrever cria commits novos. No seu branch local, ou num branch de PR que só você usa, tudo bem. Em `main` ou em branches compartilhados, não (lembre da regra de ouro do rebase).',
    },
    {
      label: '--amend',
      title: 'O último commit',
      tag: 'na prática',
      body: '`--amend` substitui o último commit: com `-m` troca a mensagem; com arquivos no stage, inclui as mudanças. Repare no grafo: o commit antigo fica órfão.',
      run: ['git commit --amend -m "Adiciona checkout com pagamento"'],
    },
    {
      label: 'O editor',
      title: 'A lista de tarefas do rebase -i',
      tag: 'conceito',
      body: '`git rebase -i HEAD~5` abre um editor com os 5 últimos commits, do **mais antigo** para o mais novo. Para cada linha você escolhe uma ação:\n\n1. `pick`: mantém\n2. `reword`: mantém e troca a mensagem\n3. `squash`: junta ao commit de cima, somando as mensagens\n4. `fixup`: junta ao de cima, descartando a mensagem\n5. `drop`: remove o commit\n\nMudar a ordem das linhas reordena os commits. Aqui o editor aparece sobre o grafo.',
    },
    {
      label: 'Faxina',
      title: 'Squash, fixup e drop',
      tag: 'na prática',
      body: 'O "wip" e o "corrige typo" viram parte de "Adiciona carrinho"; o commit de debug sai. Cinco commits viram dois.',
      run: ['git rebase -i HEAD~5', '@todo pick fixup fixup drop pick', 'git log --oneline'],
    },
    {
      label: 'reword',
      title: 'Uma mensagem melhor',
      tag: 'na prática',
      body: 'Para mudar a mensagem de um commit que não é o último, use `reword`.',
      run: ['git rebase -i HEAD~2', '@todo "reword=Cria o carrinho de compras" pick', 'git log --oneline'],
    },
    {
      label: 'Além',
      title: 'Reescrevendo tudo',
      tag: 'conceito',
      body: 'Para mudanças em massa, como tirar um arquivo de **todos** os commits (uma senha, um binário enorme), a ferramenta recomendada hoje é o `git filter-repo`. O antigo `git filter-branch` ainda aparece em tutoriais, mas é lento e cheio de armadilhas.',
    },
    {
      label: 'Sua vez',
      title: 'Três commits em um',
      tag: 'sua vez',
      body: 'Junte os três últimos commits ("Parte 1", "Parte 2", "Parte 3") em um só. Rode `git rebase -i HEAD~3` e escolha as ações no editor.',
      run: ['echo "a" > a.txt', 'git add .', 'git commit -m "Parte 1"', 'echo "b" > b.txt', 'git add .', 'git commit -m "Parte 2"', 'echo "c" > c.txt', 'git add .', 'git commit -m "Parte 3"'],
      challenge: {
        goal: 'um commit com a.txt, b.txt e c.txt; o anterior sem nenhum deles',
        check: (r) => {
          const t = headTree(r);
          const p = r.commits[headId(r)!]?.parents[0];
          const pt = p ? r.commits[p].tree : {};
          return 'a.txt' in t && 'b.txt' in t && 'c.txt' in t && !('a.txt' in pt) && !('c.txt' in pt) && !r.todo && currentBranch(r) === 'main';
        },
        hint: 'No editor: pick no primeiro, squash (ou fixup) nos outros dois.',
        solution: ['git rebase -i HEAD~3', '@todo pick squash squash'],
      },
    },
  ],
};

export const mergeAvancado: Lesson = {
  id: 'merge-avancado',
  title: 'Merge avançado',
  subtitle: 'Abortar, escolher um lado, desfazer um merge e até reverter um merge já publicado.',
  minutes: 11,
  level: 'Avançado',
  view: 'graph',
  book: ['7.8', '7.9'],
  learn: ['Abortar um merge com conflito', 'Resolver tudo a favor de um lado com -X', 'Escolher a versão de um arquivo com --ours/--theirs', 'Reverter um merge publicado com -m 1'],
  setup: [...BASE, 'echo "preço: 10" > preco.txt', 'git add .', 'git commit -m "Preço base"', 'git switch -c promo', 'echo "preço: 8" > preco.txt', 'git commit -am "Promoção"', 'git switch main', 'echo "preço: 12" > preco.txt', 'git commit -am "Reajuste"'],
  steps: [
    {
      label: '--abort',
      title: 'Desistindo no meio',
      tag: 'na prática',
      body: 'Conflito na hora errada? `git merge --abort` volta tudo para antes do merge, como se nada tivesse acontecido.',
      run: ['git merge promo', 'git status', 'git merge --abort', 'git status -s'],
      allowFail: true,
    },
    {
      label: '-X',
      title: 'Em conflito, vence um lado',
      tag: 'na prática',
      body: '`-X theirs` resolve **os trechos em conflito** a favor do branch que está entrando; `-X ours`, a favor do atual. Trechos sem conflito continuam sendo mesclados normalmente.\n\nNão confunda com `-s ours`, uma estratégia que ignora o outro branch inteiro.',
      run: ['git merge -X theirs promo', 'cat preco.txt'],
    },
    {
      label: 'Desfazer',
      title: 'Desfazendo um merge local',
      tag: 'na prática',
      body: 'O merge ainda não foi enviado para ninguém: `reset --hard HEAD~1` volta o `main` para antes dele.',
      run: ['git reset --hard HEAD~1', 'git log --oneline'],
    },
    {
      label: '--theirs',
      title: 'Escolhendo arquivo por arquivo',
      tag: 'na prática',
      body: 'Durante um conflito, `git checkout --ours arquivo` ou `--theirs arquivo` coloca no disco uma das versões inteiras. Depois é só `add` e `commit`.',
      run: ['git merge promo', 'git checkout --theirs preco.txt', 'cat preco.txt', 'git add preco.txt', 'git commit -m "Merge da promoção"'],
      allowFail: true,
    },
    {
      label: 'revert -m',
      title: 'Revertendo um merge publicado',
      tag: 'cuidado',
      body: 'Se o merge já foi enviado, não reescreva: crie um commit que o desfaz. Num merge, o Git precisa saber qual pai é a "linha principal": `-m 1` é o branch em que você estava.\n\nArmadilha: depois disso, fazer merge de `promo` de novo não traz nada, porque o Git acha que aqueles commits já entraram. Para reintroduzir, reverta o revert.',
      run: ['git revert -m 1 HEAD', 'cat preco.txt', 'git log --oneline'],
    },
    {
      label: 'rerere',
      title: 'O Git lembrando resoluções',
      tag: 'conceito',
      body: 'Com `rerere.enabled` (*reuse recorded resolution*), o Git grava como você resolveu cada conflito e, se o mesmo conflito aparecer de novo (num rebase longo, por exemplo), aplica a mesma resolução sozinho.',
      run: ['git config --global rerere.enabled true'],
    },
    {
      label: 'Sua vez',
      title: 'Em conflito, fica o nosso',
      tag: 'sua vez',
      body: 'Faça merge do branch `frete` no `main` de forma que, nos conflitos, prevaleça a versão do `main`, sem editar arquivos à mão.',
      run: ['git switch -c frete', 'echo "frete: 5" > frete.txt', 'echo "cep" > cep.txt', 'git add .', 'git commit -m "Frete 5"', 'git switch main', 'echo "frete: 7" > frete.txt', 'git add .', 'git commit -m "Frete 7"'],
      challenge: {
        goal: 'commit de merge com frete.txt = "frete: 7" e cep.txt presente',
        check: (r) => {
          const c = r.commits[headId(r)!];
          const t = headTree(r);
          return c.parents.length === 2 && c.parents.includes(r.branches.frete) && t['frete.txt'] === 'frete: 7' && 'cep.txt' in t && clean(r);
        },
        hint: 'git merge -X ours frete',
        solution: ['git merge -X ours frete'],
      },
    },
  ],
};

export const depurando: Lesson = {
  id: 'depurando',
  title: 'Depurando com blame e bisect',
  subtitle: 'Funcionava na v1.0 e agora não funciona. Qual dos commits quebrou?',
  minutes: 10,
  level: 'Avançado',
  view: 'graph',
  book: ['7.10'],
  learn: ['Ver a origem de cada linha com git blame', 'Achar o commit culpado com busca binária', 'Automatizar com git bisect run'],
  setup: [
    ...BASE,
    'echo "soma = a + b" > calc.js', 'git add .', 'git commit -m "Calculadora"',
    'echo "tela" > tela.js', 'git add .', 'git commit -m "Tela"', 'git tag v1.0',
    'echo "tema escuro" > tema.css', 'git add .', 'git commit -m "Tema escuro"',
    'echo "soma = a - b" > calc.js', 'git commit -am "Refatora cálculo"',
    'echo "ajuda" > ajuda.md', 'git add .', 'git commit -m "Página de ajuda"',
    'echo "atalhos" > atalhos.js', 'git add .', 'git commit -m "Atalhos de teclado"',
    'echo "ícones" > icones.css', 'git add .', 'git commit -m "Ícones"',
  ],
  steps: [
    {
      label: 'blame',
      title: 'Quem mexeu nesta linha?',
      tag: 'na prática',
      body: '`git blame` mostra, para cada linha, o commit, o autor e a data da última alteração. Ótimo quando você **já sabe** qual linha está errada.',
      run: ['git blame calc.js'],
    },
    {
      label: 'Bisect',
      title: 'Busca binária no histórico',
      tag: 'conceito',
      body: 'Quando você só sabe que "na v1.0 funcionava", o `bisect` resolve: você marca um commit bom e um ruim, o Git faz checkout no meio do caminho e você diz se ali está bom ou ruim. A cada resposta, metade dos suspeitos sai. Com 1000 commits, são uns 10 passos.',
      key: 'Bisect não precisa de pista nenhuma, só de um jeito de testar.',
    },
    {
      label: 'Começar',
      title: 'Marcando os extremos',
      tag: 'na prática',
      body: 'O commit atual está ruim e a `v1.0` estava boa. O Git já fez checkout de um commit no meio. Para testar, olhe o `calc.js`: com `a - b`, está quebrado.',
      run: ['git bisect start', 'git bisect bad', 'git bisect good v1.0', 'cat calc.js'],
    },
    {
      label: 'bisect run',
      title: 'Deixando o teste decidir',
      tag: 'conceito',
      body: 'Com um script que retorna 0 quando está tudo certo, o Git conduz a busca sozinho:\n\n```\ngit bisect start HEAD v1.0\ngit bisect run dotnet test\n```\n\nNo simulador, marque cada passo com `git bisect good` ou `git bisect bad`.',
    },
    {
      label: 'Sua vez',
      title: 'Encontre o culpado',
      tag: 'sua vez',
      body: 'Continue a busca: em cada passo rode `cat calc.js` e marque `good` (`a + b`) ou `bad` (`a - b`). Quando o Git apontar o culpado, crie a tag `bug` nele e encerre com `git bisect reset`.',
      challenge: {
        goal: 'tag bug em "Refatora cálculo" e bisect encerrado',
        check: (r) => !!r.tags.bug && r.commits[r.tags.bug].message === 'Refatora cálculo' && !r.bisect && currentBranch(r) === 'main',
        hint: 'Quando o Git disser "is the first bad commit", crie a tag com o hash mostrado (ou com git tag bug refs/bisect/bad) e rode git bisect reset.',
        solution: ['git bisect bad', 'cat calc.js', 'git bisect good', 'git tag bug refs/bisect/bad', 'git bisect reset'],
      },
    },
  ],
};

export const outrasFerramentas: Lesson = {
  id: 'outras-ferramentas',
  title: 'Assinaturas, submódulos e outras ferramentas',
  subtitle: 'Um passeio pelo resto da caixa de ferramentas: o que existe e quando usar.',
  minutes: 8,
  level: 'Avançado',
  view: 'areas',
  book: ['7.4', '7.11', '7.12', '7.13', '7.14'],
  learn: ['Assinar commits e ganhar o selo "Verified"', 'Entender submódulos', 'Conhecer bundle e replace', 'Configurar o armazenamento de credenciais'],
  setup: BASE,
  steps: [
    {
      label: 'Assinar',
      title: 'Commits assinados',
      tag: 'na prática',
      body: 'O autor de um commit é só um texto: qualquer um pode escrever qualquer nome. Uma **assinatura** (GPG, SSH ou S/MIME) prova quem criou o commit, e o GitHub mostra o selo *Verified*. Com chave SSH é o caminho mais simples, porque você já tem uma.',
      run: ['git config --global gpg.format ssh', 'git config --global user.signingkey ~/.ssh/id_ed25519.pub', 'git config --global commit.gpgsign true'],
    },
    {
      label: 'Submódulos',
      title: 'Um repositório dentro do outro',
      tag: 'conceito',
      body: 'Um submódulo fixa **um commit** de outro repositório dentro do seu (`git submodule add <url>`). Quem clona precisa de `--recurse-submodules`, e atualizar exige passos extras.\n\nNo mundo .NET e JavaScript, quase sempre um pacote (NuGet, npm) resolve melhor. Use submódulos quando precisa do código-fonte e da versão exata.',
      run: ['git submodule add github.com/time/design-system'],
      allowFail: true,
    },
    {
      label: 'Bundle',
      title: 'Um repositório num arquivo',
      tag: 'conceito',
      body: '`git bundle create repo.bundle --all` empacota commits num único arquivo que pode ser copiado num pendrive e clonado do outro lado. Útil em redes isoladas.\n\n`git replace` faz um objeto "fingir" ser outro, por exemplo para enxertar um histórico antigo num repositório novo. É raro, mas existe.',
    },
    {
      label: 'Credenciais',
      title: 'Não digite o token toda vez',
      tag: 'na prática',
      body: 'O `credential.helper` decide onde o Git guarda usuário e token do HTTPS:\n\n1. `cache`: na memória, por alguns minutos\n2. `store`: num arquivo de texto, **sem criptografia**\n3. `manager`: o Git Credential Manager, que usa o cofre do sistema (Windows, macOS, Linux)',
      run: ['git config --global credential.helper manager', 'git config --list --show-origin'],
      key: 'Prefira o `manager`. Evite o `store` em máquinas compartilhadas.',
    },
    {
      label: 'Sua vez',
      title: 'Uma exceção local',
      tag: 'sua vez',
      body: 'Neste repositório você não tem a chave de assinatura. Desative a assinatura obrigatória **só aqui**, mantendo a global ligada.',
      challenge: {
        goal: 'commit.gpgsign = false no nível local, true no global',
        check: (r) => r.config.local['commit.gpgsign'] === 'false' && r.config.global['commit.gpgsign'] === 'true' && cfg(r, 'commit.gpgsign') === 'false',
        hint: 'git config --local commit.gpgsign false',
        solution: ['git config --local commit.gpgsign false', 'git config --list --show-origin'],
      },
    },
  ],
};
