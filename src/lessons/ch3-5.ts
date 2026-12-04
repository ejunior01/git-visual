import { currentBranch, isAncestor } from '../git/engine';
import { linear, messages, origin, remoteOf, TWO } from './helpers';
import type { Lesson } from './types';

const LOJA = [...TWO, 'git remote add origin github.com/time/loja', 'git push -u origin main'];

export const gerenciandoBranches: Lesson = {
  id: 'gerenciando-branches',
  title: 'Gerenciando branches',
  subtitle: 'Com o tempo, a lista de branches vira um armário bagunçado. Hora de saber o que pode sair.',
  minutes: 7,
  level: 'Intermediário',
  view: 'graph',
  book: ['3.3'],
  learn: ['Listar branches com o último commit', 'Ver o que já foi integrado com --merged', 'Apagar com -d e entender quando o -D é necessário', 'Renomear branches'],
  setup: [
    ...TWO,
    'git switch -c feature/menu', 'echo "menu" > menu.js', 'git add .', 'git commit -m "Menu"', 'git switch main', 'git merge feature/menu',
    'git branch ajustes',
    'git switch -c feature/rodape', 'echo "rodapé" > rodape.js', 'git add .', 'git commit -m "Rodapé"',
    'git switch -c experimento', 'echo "teste" > x.js', 'git add .', 'git commit -m "Experimento"', 'git switch main',
  ],
  steps: [
    {
      label: 'Listar',
      title: 'Quem é quem',
      tag: 'na prática',
      body: '`git branch` lista os branches locais; o `*` marca o atual. Com `-v` aparece o último commit de cada um.',
      run: ['git branch', 'git branch -v'],
    },
    {
      label: '--merged',
      title: 'O que já foi integrado?',
      tag: 'na prática',
      body: '`--merged` lista branches cujos commits **já estão** no branch atual: podem ser apagados sem perder nada. `--no-merged` lista os que ainda têm trabalho exclusivo.',
      run: ['git branch --merged', 'git branch --no-merged'],
      key: 'Branch integrado é só uma etiqueta sobrando. Apagá-lo não apaga commit nenhum.',
    },
    {
      label: '-d e -D',
      title: 'Apagar com segurança',
      tag: 'cuidado',
      body: '`git branch -d` só apaga se o branch estiver integrado. Em `experimento` o Git se recusa, porque o commit dele ficaria órfão.\n\nSe você tem certeza, `-D` força. O commit continua recuperável pelo `reflog` por um tempo.',
      run: ['git branch -d feature/menu', 'git branch -d experimento', 'git branch -D experimento'],
      allowFail: true,
    },
    {
      label: 'Renomear',
      title: 'Renomeando',
      tag: 'na prática',
      body: '`git branch -m antigo novo` renomeia. No remoto não existe "renomear": você envia o branch com o nome novo e apaga o antigo (`git push origin --delete antigo`).',
      run: ['git branch -m ajustes feature/ajustes', 'git branch'],
    },
    {
      label: 'Sua vez',
      title: 'Faça a faxina',
      tag: 'sua vez',
      body: 'Apague todos os branches que já estão integrados ao `main` (menos o próprio `main`) e renomeie `feature/rodape` para `feature/footer`.',
      challenge: {
        goal: 'só main, feature/footer e nada integrado sobrando',
        check: (r) =>
          !!r.branches['feature/footer'] && !r.branches['feature/rodape'] &&
          Object.keys(r.branches).filter((b) => b !== 'main' && isAncestor(r, r.branches[b], r.branches.main)).length === 0,
        hint: 'git branch --merged mostra os candidatos. Depois git branch -d <nome> e git branch -m.',
        solution: ['git branch --merged', 'git branch -d feature/ajustes', 'git branch -m feature/rodape feature/footer'],
      },
    },
  ],
};

export const rebasePerigos: Lesson = {
  id: 'rebase-perigos',
  title: 'A regra de ouro do rebase',
  subtitle: 'Rebase reescreve commits. Isso é ótimo no seu branch e um desastre no branch dos outros.',
  minutes: 9,
  level: 'Avançado',
  view: 'remote',
  book: ['3.6'],
  learn: ['Entender por que o push é rejeitado depois de um rebase', 'Usar --force-with-lease em vez de --force', 'Ver o lease proteger o trabalho de um colega', 'Integrar sem sobrescrever ninguém'],
  setup: [
    ...LOJA,
    'git switch -c feature/cupom', 'echo "cupom" > cupom.js', 'git add .', 'git commit -m "Cupom"', 'git push -u origin feature/cupom',
    'git switch main', 'echo "1.1" > versao.txt', 'git add .', 'git commit -m "Versão 1.1"', 'git push', 'git switch feature/cupom',
  ],
  steps: [
    {
      label: 'Regra',
      title: 'Não faça rebase de commits que outras pessoas já têm',
      tag: 'conceito',
      body: 'Rebase cria commits **novos** (hashes novos) e abandona os antigos. Se alguém já baixou os antigos e trabalhou em cima deles, a próxima integração traz os dois conjuntos de volta e o histórico vira uma confusão.\n\nNo seu branch de feature, que só você usa, rebase é seguro e deixa o histórico limpo.',
      key: 'Rebase no que é só seu. Merge no que é compartilhado.',
    },
    {
      label: 'Rebase',
      title: 'Atualizando a feature com rebase',
      tag: 'na prática',
      body: 'A feature foi rebaseada em cima do `main` novo. O `git status` agora diz que o local e o `origin/feature/cupom` **divergiram**: o commit `Cupom` antigo está no remoto e o novo, só aqui.',
      run: ['git rebase main', 'git status'],
    },
    {
      label: 'Rejeitado',
      title: 'O push é recusado',
      tag: 'cuidado',
      body: 'O remoto não aceita: isso apagaria o commit antigo de lá. É a proteção funcionando.',
      run: ['git push'],
      allowFail: true,
    },
    {
      label: 'Lease',
      title: '--force-with-lease',
      tag: 'na prática',
      body: '`--force` sobrescreve o remoto sem perguntar nada. `--force-with-lease` só sobrescreve se o remoto ainda estiver **exatamente** onde o seu `origin/feature/cupom` diz. Se alguém enviou algo que você não viu, ele recusa.',
      run: ['git push --force-with-lease'],
      key: 'Esqueça o `--force` puro. Use sempre `--force-with-lease`.',
    },
    {
      label: 'Protegido',
      title: 'O lease salvando um colega',
      tag: 'na prática',
      body: 'Uma colega enviou um commit no mesmo branch, e você, sem saber, fez outro commit e tentou forçar. O lease percebe que o remoto andou e recusa.\n\nRepare: se você rodasse `git fetch` agora, o lease passaria e o commit dela seria apagado. Forçar logo depois de um fetch é tão perigoso quanto `--force`.',
      run: ['colega feature/cupom "Testes do cupom" cupom.test.js=ok', 'echo "desconto" > desconto.js', 'git add .', 'git commit -m "Desconto"', 'git push --force-with-lease'],
      allowFail: true,
    },
    {
      label: 'Sua vez',
      title: 'Integre sem apagar ninguém',
      tag: 'sua vez',
      body: 'Traga o commit da colega para o seu branch, mantendo o histórico linear, e publique sem forçar nada.',
      challenge: {
        goal: 'origin/feature/cupom = local, com os commits "Testes do cupom" e "Desconto"',
        check: (r) => {
          const b = r.branches['feature/cupom'];
          const m = messages(r, 'feature/cupom');
          return !!b && origin(r)?.branches['feature/cupom'] === b && m.includes('Testes do cupom') && m.includes('Desconto') && linear(r, 'feature/cupom', r.branches.main);
        },
        hint: 'git pull --rebase traz o commit dela e reaplica o seu por cima. Depois um git push normal.',
        solution: ['git pull --rebase', 'git push'],
      },
    },
  ],
};

export const servidor: Lesson = {
  id: 'git-no-servidor',
  title: 'Protocolos, SSH e hospedagem',
  subtitle: 'O que existe do outro lado de um git push, e as formas de chegar até lá.',
  minutes: 8,
  level: 'Intermediário',
  view: 'remote',
  book: ['4.1', '4.2', '4.3', '4.9'],
  learn: ['Reconhecer os protocolos local, HTTPS e SSH', 'Entender o que é um repositório bare', 'Gerar e testar uma chave SSH', 'Usar mais de um serviço de hospedagem'],
  setup: [],
  steps: [
    {
      label: 'Protocolos',
      title: 'Quatro jeitos de conversar com um remoto',
      tag: 'conceito',
      body: '1. **Local**: outra pasta ou um compartilhamento de rede (`/srv/git/app.git`)\n2. **HTTPS**: `https://github.com/time/loja.git`. Passa por qualquer firewall e autentica com token\n3. **SSH**: `git@github.com:time/loja.git`. Autentica com chave, sem digitar senha\n4. **Git** (`git://`): rápido, sem autenticação, praticamente abandonado\n\nNo dia a dia você vai usar HTTPS ou SSH.',
    },
    {
      label: 'Bare',
      title: 'O repositório do servidor não tem arquivos',
      tag: 'conceito',
      body: 'No servidor fica um repositório **bare**: só o conteúdo da pasta `.git`, sem diretório de trabalho, porque ninguém edita arquivos lá. É criado com `git init --bare` ou `git clone --bare`.\n\nGitHub, GitLab, Bitbucket e Azure DevOps guardam exatamente isso, com interface web, permissões, pull requests e CI em volta.',
      key: 'Um servidor Git é só um repositório bare acessível pela rede.',
    },
    {
      label: 'SSH',
      title: 'Gerando sua chave',
      tag: 'na prática',
      body: 'A chave tem duas partes: a **privada** fica no seu computador e a **pública** (`.pub`) você cadastra no GitHub. Depois disso, `ssh -T` confirma que a autenticação funciona.',
      run: ['ssh-keygen -t ed25519 -C "voce@exemplo.com"', 'ssh -T git@github.com'],
      key: 'No Windows, o Git Credential Manager (instalado com o Git for Windows) cuida dos tokens HTTPS para você.',
    },
    {
      label: 'Clone',
      title: 'Clonando por SSH',
      tag: 'na prática',
      body: 'O endereço muda, o resultado é o mesmo: um repositório local com o remoto `origin` configurado e o `main` acompanhando o `origin/main`.',
      run: ['git clone git@github.com:time/loja.git', 'git remote -v', 'git branch -vv'],
    },
    {
      label: 'Hospedagem',
      title: 'Hospedagem de terceiros',
      tag: 'conceito',
      body: 'Manter servidor próprio quase nunca compensa. As opções mais comuns: **GitHub**, **GitLab** (também em versão para instalar), **Bitbucket** e **Azure Repos** (Azure DevOps).\n\nComo todos falam Git, nada impede ter o mesmo repositório em mais de um lugar: basta adicionar outro remoto.',
    },
    {
      label: 'Sua vez',
      title: 'Um espelho em outro serviço',
      tag: 'sua vez',
      body: 'Adicione um remoto chamado `backup` apontando para `gitlab.com/voce/loja` e envie o `main` para ele.',
      challenge: {
        goal: 'remoto backup no GitLab com o mesmo main',
        check: (r) => (r.remotes.backup ?? '').startsWith('gitlab.com') && remoteOf(r, 'backup')?.branches.main === r.branches.main,
        hint: 'git remote add backup gitlab.com/voce/loja  e  git push backup main',
        solution: ['git remote add backup gitlab.com/voce/loja', 'git push backup main', 'git remote -v'],
      },
    },
  ],
};

export const fluxosDistribuidos: Lesson = {
  id: 'fluxos-distribuidos',
  title: 'Fluxos de trabalho distribuídos',
  subtitle: 'Centralizado, gerente de integração, ditador e tenentes: como os times organizam quem envia o quê.',
  minutes: 8,
  level: 'Intermediário',
  view: 'remote',
  book: ['5.1'],
  learn: ['Trabalhar no fluxo centralizado', 'Entender o modelo de forks (gerente de integração)', 'Conhecer o modelo ditador e tenentes', 'Escolher o fluxo certo para o time'],
  setup: LOJA,
  steps: [
    {
      label: 'Centralizado',
      title: 'Todo mundo no mesmo repositório',
      tag: 'conceito',
      body: 'O fluxo mais simples: um repositório central e todos com permissão de push. Quem envia primeiro "ganha"; quem chega depois precisa integrar antes de enviar.\n\nÉ o modelo de quem vem do SVN ou do TFVC, e funciona bem para times pequenos.',
    },
    {
      label: 'Corrida',
      title: 'Quem chega depois integra',
      tag: 'na prática',
      body: 'O Bruno enviou antes. Seu push é rejeitado porque o remoto tem um commit que você não tem.',
      run: ['colega main "Commit do Bruno" bruno.txt=oi', 'echo "meu trabalho" > meu.txt', 'git add .', 'git commit -m "Meu commit"', 'git push'],
      allowFail: true,
    },
    {
      label: 'Integrar',
      title: 'Pull e push de novo',
      tag: 'na prática',
      body: 'Com `pull --rebase` seu commit vai para cima do commit do Bruno e o histórico continua linear.',
      run: ['git pull --rebase', 'git push'],
    },
    {
      label: 'Integração',
      title: 'Gerente de integração (forks)',
      tag: 'conceito',
      body: 'Cada colaborador tem **o seu** repositório público (um fork) e só lê o repositório oficial. Para contribuir, publica no fork e pede ao mantenedor que puxe as mudanças.\n\nÉ o modelo do GitHub: o fork é o seu repositório, e o **pull request** é o pedido de integração.',
      key: 'No GitHub, "pull request" quer dizer literalmente: por favor, faça pull do meu branch.',
    },
    {
      label: 'Tenentes',
      title: 'Ditador e tenentes',
      tag: 'conceito',
      body: 'Em projetos enormes, como o kernel do Linux, há camadas: **tenentes** cuidam de áreas e integram as contribuições delas; o **ditador benevolente** integra só o trabalho dos tenentes no repositório de referência.\n\nRaramente você vai precisar disso, mas é a prova de que o Git escala do time de dois ao projeto de milhares.',
    },
    {
      label: 'Sua vez',
      title: 'Mais uma corrida',
      tag: 'sua vez',
      body: 'A Carla também enviou um commit enquanto você trabalhava. Publique o seu sem criar commit de merge.',
      run: ['colega main "Commit da Carla" carla.txt=oi', 'echo "outro" > outro.txt', 'git add .', 'git commit -m "Outro commit meu"'],
      challenge: {
        goal: 'origin/main = main, com o commit da Carla e histórico linear',
        check: (r) => origin(r)?.branches.main === r.branches.main && messages(r).includes('Commit da Carla') && linear(r, 'main', ''),
        hint: 'O mesmo de antes: git pull --rebase e git push.',
        solution: ['git pull --rebase', 'git push'],
      },
    },
  ],
};

export const contribuindo: Lesson = {
  id: 'contribuindo',
  title: 'Contribuindo com um projeto',
  subtitle: 'Do clone de um projeto open source ao pull request aceito, com commits que dá gosto revisar.',
  minutes: 11,
  level: 'Intermediário',
  view: 'remote',
  book: ['5.2', '6.2'],
  skills: ['introduction-to-github'],
  learn: ['Escrever boas mensagens de commit', 'Fazer fork e configurar o upstream', 'Abrir um pull request entre repositórios', 'Manter o branch atualizado com o projeto original'],
  setup: ['git clone github.com/oss/biblioteca'],
  steps: [
    {
      label: 'Mensagens',
      title: 'Commits que contam uma história',
      tag: 'conceito',
      body: 'Quem revisa lê o seu histórico. Algumas convenções:\n\n1. Primeira linha curta (até ~50 caracteres), no imperativo: "Adiciona", "Corrige"\n2. Uma linha em branco e, se precisar, um corpo explicando **por quê**\n3. Um assunto por commit: se a mensagem tem "e", talvez sejam dois commits\n\n`git diff --check` avisa sobre espaços sobrando antes de você commitar.',
    },
    {
      label: 'Branch',
      title: 'Um branch por contribuição',
      tag: 'na prática',
      body: 'Nunca trabalhe no `main` de um projeto alheio. O branch de tópico isola a sua mudança e vira o pull request.',
      run: ['git switch -c docs/instalacao', 'echo "## Instalação" > INSTALL.md', 'git add INSTALL.md', 'git commit -m "Adiciona guia de instalação"'],
    },
    {
      label: 'Fork',
      title: 'Seu próprio repositório',
      tag: 'na prática',
      body: 'Você não tem permissão de push no `oss/biblioteca`. O `gh repo fork` cria uma cópia na sua conta e ajusta os remotos: o original vira `upstream` e o seu fork vira `origin`.',
      run: ['gh repo fork', 'git remote -v'],
      key: '`origin` = seu fork (você escreve). `upstream` = projeto original (você só lê).',
    },
    {
      label: 'PR',
      title: 'Pedido de integração',
      tag: 'na prática',
      body: 'Envie o branch para o fork e abra o pull request apontando para o `main` do projeto original.',
      run: ['git push -u origin docs/instalacao', 'gh pr create --title "Guia de instalação" --body "Explica como instalar o projeto."', 'gh pr list'],
    },
    {
      label: 'Atualizar',
      title: 'O projeto andou',
      tag: 'na prática',
      body: 'Enquanto o PR espera revisão, o `main` do projeto recebeu commits. Busque no `upstream` e rebaseie o seu branch: como o branch é só seu, reescrever é seguro. O PR se atualiza sozinho.',
      run: ['colega upstream/main "Atualiza dependências" deps.txt=v2', 'git fetch upstream', 'git rebase upstream/main', 'git push --force-with-lease'],
    },
    {
      label: 'E-mail',
      title: 'Contribuindo por e-mail',
      tag: 'conceito',
      body: 'Alguns projetos (o kernel, o próprio Git) não usam pull requests: os commits viram **patches** com `git format-patch`, são enviados por e-mail (`git send-email`) e aplicados pelo mantenedor com `git am`. O raciocínio é o mesmo: commits pequenos, bem descritos, em cima do branch atual do projeto.',
    },
    {
      label: 'Sua vez',
      title: 'Segunda contribuição',
      tag: 'sua vez',
      body: 'Crie o branch `fix/typo` a partir de `upstream/main`, faça um commit, envie para o seu fork e abra um pull request.',
      challenge: {
        goal: 'PR aberto no projeto original vindo de fix/typo do seu fork',
        check: (r) => {
          const up = remoteOf(r, 'upstream');
          return !!up && up.pulls.some((p) => p.head === 'fix/typo' && p.headUrl === r.remotes.origin && p.state === 'open');
        },
        hint: 'git switch -c fix/typo upstream/main → commit → git push -u origin fix/typo → gh pr create --fill',
        solution: ['git switch -c fix/typo upstream/main', 'echo "Biblioteca de exemplo" > README.md', 'git commit -am "Corrige erro de digitação no README"', 'git push -u origin fix/typo', 'gh pr create --fill'],
      },
    },
  ],
};

export const mantendo: Lesson = {
  id: 'mantendo',
  title: 'Mantendo um projeto',
  subtitle: 'Agora você é quem recebe contribuições: testar, integrar, gerar a versão.',
  minutes: 10,
  level: 'Intermediário',
  view: 'graph',
  book: ['5.3'],
  learn: ['Buscar o branch de um contribuidor', 'Revisar com log e diff de intervalo', 'Integrar com merge ou cherry-pick', 'Preparar a release com tag e shortlog'],
  setup: [...LOJA.slice(0, -2), 'git remote add origin github.com/voce/loja', 'git push -u origin main', 'colega fork ana', 'colega fork bruno'],
  steps: [
    {
      label: 'Tópicos',
      title: 'Cada contribuição no seu canto',
      tag: 'conceito',
      body: 'Antes de colocar algo no `main`, o mantenedor testa a contribuição num branch próprio. Se não servir, apaga o branch e nada sujou o projeto.',
    },
    {
      label: 'Remoto',
      title: 'Trazendo o fork da Ana',
      tag: 'na prática',
      body: 'A Ana tem um branch `frete` no fork dela. Adicione o fork como remoto e busque. O branch aparece como `ana/frete`.',
      run: ['git remote add ana github.com/ana/loja', 'colega ana/frete "Calcula frete por CEP" frete.js=cep', 'git fetch ana'],
    },
    {
      label: 'Revisar',
      title: 'O que exatamente vai entrar?',
      tag: 'na prática',
      body: '`main..ana/frete` quer dizer: commits que estão em `ana/frete` e não estão no `main`. É o conteúdo da contribuição. Com `git diff main...ana/frete` (três pontos) você vê só as mudanças dela, desde o ponto em que o branch saiu.',
      run: ['git log main..ana/frete --oneline', 'git diff main...ana/frete --stat'],
    },
    {
      label: 'Integrar',
      title: 'Merge da contribuição',
      tag: 'na prática',
      body: 'Está boa? Merge com `--no-ff` deixa registrado no histórico que aquilo foi uma contribuição separada.',
      run: ['git merge --no-ff ana/frete -m "Merge da contribuição da Ana: frete"'],
    },
    {
      label: 'Cherry-pick',
      title: 'Só um commit, por favor',
      tag: 'na prática',
      body: 'O Bruno mandou dois commits, mas só um interessa. `cherry-pick` copia um commit específico para o branch atual.',
      run: ['git remote add bruno github.com/bruno/loja', 'colega bruno/extras "Ajusta cor do botão" botao.css=azul', 'colega bruno/extras "Muda fonte para Comic Sans" fonte.css=comic', 'git fetch bruno', 'git log main..bruno/extras --oneline', 'git cherry-pick bruno/extras~1'],
    },
    {
      label: 'Release',
      title: 'Preparando a versão',
      tag: 'na prática',
      body: '`git shortlog` agrupa os commits por autor, o que é um bom rascunho de notas de versão. Depois, a tag anotada marca a release.',
      run: ['git shortlog -s -n', 'git tag -a v1.1 -m "Frete por CEP e botão azul"', 'git describe'],
    },
    {
      label: 'Sua vez',
      title: 'Publique a release',
      tag: 'sua vez',
      body: 'Envie o `main` e a tag `v1.1` para o `origin` e remova os remotos `ana` e `bruno`, que não são mais necessários.',
      challenge: {
        goal: 'origin com main e v1.1; só o remoto origin configurado',
        check: (r) => origin(r)?.branches.main === r.branches.main && origin(r)?.tags['v1.1'] === r.tags['v1.1'] && Object.keys(r.remotes).join() === 'origin' && currentBranch(r) === 'main',
        hint: 'git push, git push origin v1.1, git remote remove ana (e bruno).',
        solution: ['git push', 'git push origin v1.1', 'git remote remove ana', 'git remote remove bruno'],
      },
    },
  ],
};
