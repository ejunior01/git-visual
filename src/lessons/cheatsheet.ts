export interface Cmd {
  cmd: string;
  desc: string;
  lesson?: string;
  danger?: boolean;
}

export const CHEATSHEET: { title: string; color: string; items: Cmd[] }[] = [
  {
    title: 'Começar',
    color: 'peach',
    items: [
      { cmd: 'git init', desc: 'Transforma a pasta atual em repositório.', lesson: 'o-que-e-git' },
      { cmd: 'git clone <url>', desc: 'Copia um repositório remoto inteiro, com histórico.', lesson: 'remotos' },
      { cmd: 'git config --global user.name "Nome"', desc: 'Define o nome que vai nos seus commits (faça uma vez).', lesson: 'configuracao' },
      { cmd: 'git config --list --show-origin', desc: 'Mostra todas as configurações e de qual arquivo veio cada uma.', lesson: 'configuracao' },
      { cmd: 'git <comando> -h', desc: 'Resumo das opções de um comando.', lesson: 'configuracao' },
      { cmd: 'git status', desc: 'Mostra branch atual e a situação de cada arquivo.', lesson: 'o-que-e-git' },
    ],
  },
  {
    title: 'Gravar mudanças',
    color: 'green',
    items: [
      { cmd: 'git add <arquivo>', desc: 'Prepara o arquivo para o próximo commit.', lesson: 'primeiro-commit' },
      { cmd: 'git add .', desc: 'Prepara todos os arquivos novos e modificados.', lesson: 'primeiro-commit' },
      { cmd: 'git commit -m "msg"', desc: 'Grava o que está na staging area.', lesson: 'primeiro-commit' },
      { cmd: 'git commit -am "msg"', desc: 'Prepara os arquivos já rastreados e grava, num passo só.', lesson: 'primeiro-commit' },
      { cmd: 'git diff', desc: 'O que mudou e ainda não foi preparado.', lesson: 'historico' },
      { cmd: 'git diff --staged', desc: 'O que está preparado para o próximo commit.', lesson: 'ignorar-e-diff' },
      { cmd: 'echo "*.log" >> .gitignore', desc: 'Faz o Git ignorar um padrão de arquivos.', lesson: 'ignorar-e-diff' },
      { cmd: 'git rm --cached <arquivo>', desc: 'Para de versionar o arquivo sem apagá-lo do disco.', lesson: 'ignorar-e-diff' },
      { cmd: 'git mv <antigo> <novo>', desc: 'Renomeia e já prepara a mudança.', lesson: 'ignorar-e-diff' },
    ],
  },
  {
    title: 'Histórico',
    color: 'yellow',
    items: [
      { cmd: 'git log --oneline', desc: 'Histórico compacto: hash curto e mensagem.', lesson: 'historico' },
      { cmd: 'git log --oneline --all', desc: 'Inclui todos os branches, não só o atual.' },
      { cmd: 'git show <commit>', desc: 'Detalhes e mudanças de um commit.' },
      { cmd: 'git checkout <commit>', desc: 'Visita um commit antigo (detached HEAD).', lesson: 'historico' },
      { cmd: 'HEAD~1, HEAD~2, main^', desc: 'Formas de citar o pai, o avô… de um commit.', lesson: 'historico' },
    ],
  },
  {
    title: 'Branches',
    color: 'blue',
    items: [
      { cmd: 'git branch', desc: 'Lista os branches locais (* marca o atual).', lesson: 'branches' },
      { cmd: 'git branch <nome>', desc: 'Cria um branch no commit atual, sem trocar.', lesson: 'branches' },
      { cmd: 'git switch <nome>', desc: 'Troca de branch.', lesson: 'branches' },
      { cmd: 'git switch -c <nome>', desc: 'Cria e troca (o mesmo que checkout -b).', lesson: 'branches' },
      { cmd: 'git branch -d <nome>', desc: 'Apaga um branch já integrado.', lesson: 'merge' },
      { cmd: 'git branch -m <novo>', desc: 'Renomeia o branch atual.' },
    ],
  },
  {
    title: 'Integrar',
    color: 'purple',
    items: [
      { cmd: 'git merge <branch>', desc: 'Traz o branch para dentro do atual (fast-forward ou commit de merge).', lesson: 'merge' },
      { cmd: 'git merge --no-ff <branch>', desc: 'Sempre cria commit de merge.', lesson: 'merge' },
      { cmd: 'git merge --abort', desc: 'Desiste de um merge com conflito.', lesson: 'conflitos' },
      { cmd: 'git rebase <base>', desc: 'Reaplica seus commits em cima de outro branch.', lesson: 'rebase' },
      { cmd: 'git cherry-pick <commit>', desc: 'Copia um commit específico para o branch atual.', lesson: 'amend-cherry-pick' },
    ],
  },
  {
    title: 'Desfazer',
    color: 'pink',
    items: [
      { cmd: 'git restore <arquivo>', desc: 'Descarta alterações não preparadas do arquivo.', lesson: 'restore', danger: true },
      { cmd: 'git restore --staged <arquivo>', desc: 'Tira da staging area, mantendo a alteração.', lesson: 'restore' },
      { cmd: 'git commit --amend', desc: 'Refaz o último commit (mensagem ou conteúdo).', lesson: 'amend-cherry-pick' },
      { cmd: 'git reset --soft HEAD~1', desc: 'Desfaz o commit, mantém as mudanças preparadas.', lesson: 'reset' },
      { cmd: 'git reset HEAD~1', desc: 'Desfaz o commit, mudanças voltam ao diretório.', lesson: 'reset' },
      { cmd: 'git reset --hard <commit>', desc: 'Volta tudo para o commit. Descarta alterações.', lesson: 'reset', danger: true },
      { cmd: 'git revert <commit>', desc: 'Cria um commit que desfaz outro. Seguro em branch público.', lesson: 'revert' },
      { cmd: 'git stash / git stash pop', desc: 'Guarda alterações pela metade e as traz de volta.', lesson: 'stash' },
    ],
  },
  {
    title: 'Remotos',
    color: 'teal',
    items: [
      { cmd: 'git remote add origin <url>', desc: 'Registra o remoto principal.', lesson: 'remotos' },
      { cmd: 'git push -u origin <branch>', desc: 'Envia o branch e define o upstream.', lesson: 'remotos' },
      { cmd: 'git push', desc: 'Envia commits para o upstream.', lesson: 'remotos' },
      { cmd: 'git fetch', desc: 'Baixa novidades sem mexer nos seus branches.', lesson: 'fetch-pull' },
      { cmd: 'git pull', desc: 'fetch + merge do upstream.', lesson: 'fetch-pull' },
      { cmd: 'git pull --rebase', desc: 'fetch + rebase: histórico linear.', lesson: 'fetch-pull' },
      { cmd: 'git push --force-with-lease', desc: 'Sobrescreve o remoto (só se ninguém mais enviou nada).', danger: true },
      { cmd: 'git tag v1.0.0 && git push origin v1.0.0', desc: 'Marca e publica uma versão.', lesson: 'tags' },
    ],
  },
  {
    title: 'GitHub (gh)',
    color: 'blue',
    items: [
      { cmd: 'gh auth login', desc: 'Autentica a CLI e o Git na sua conta do GitHub.', lesson: 'github-conta' },
      { cmd: 'gh repo create <nome> --source=. --push', desc: 'Cria o repositório no GitHub a partir da pasta atual e publica.', lesson: 'github-conta' },
      { cmd: 'gh repo fork', desc: 'Cria um fork e configura origin (seu) e upstream (original).', lesson: 'contribuindo' },
      { cmd: 'gh pr create --fill', desc: 'Abre um pull request do branch atual.', lesson: 'github-flow' },
      { cmd: 'gh pr checks <n>', desc: 'Mostra o resultado da CI no PR.', lesson: 'protecao-ci' },
      { cmd: 'gh pr merge <n> --squash --delete-branch', desc: 'Faz o merge no GitHub (--merge, --squash ou --rebase) e limpa o branch.', lesson: 'github-flow' },
      { cmd: 'gh issue create --title "..."', desc: 'Abre uma issue. "Closes #n" no PR fecha a issue no merge.', lesson: 'issues-merge' },
      { cmd: 'gh repo sync', desc: 'Atualiza o seu fork com o repositório original.', lesson: 'contribuindo' },
    ],
  },
  {
    title: 'Ferramentas',
    color: 'pink',
    items: [
      { cmd: 'git log main..feature', desc: 'Commits que estão em feature e não no main.', lesson: 'selecao-revisao' },
      { cmd: 'git show HEAD~2  /  HEAD^2', desc: '~ segue o primeiro pai; ^2 escolhe o segundo pai de um merge.', lesson: 'selecao-revisao' },
      { cmd: 'git grep -n <texto>', desc: 'Busca nos arquivos rastreados.', lesson: 'pesquisando' },
      { cmd: 'git log -S <texto> --oneline', desc: 'Commits em que o texto entrou ou saiu.', lesson: 'pesquisando' },
      { cmd: 'git rebase -i HEAD~3', desc: 'Reescreve os últimos commits: squash, fixup, reword, drop.', lesson: 'reescrevendo' },
      { cmd: 'git stash -u', desc: 'Guarda também os arquivos não rastreados.', lesson: 'stash-e-clean' },
      { cmd: 'git clean -n  /  -f', desc: 'Simula e depois apaga arquivos não rastreados.', lesson: 'stash-e-clean', danger: true },
      { cmd: 'git merge -X ours|theirs <branch>', desc: 'Em conflito, prevalece um dos lados.', lesson: 'merge-avancado' },
      { cmd: 'git revert -m 1 <merge>', desc: 'Desfaz um merge já publicado.', lesson: 'merge-avancado' },
      { cmd: 'git blame <arquivo>', desc: 'Commit e autor de cada linha.', lesson: 'depurando' },
      { cmd: 'git bisect start / good / bad / reset', desc: 'Busca binária pelo commit que introduziu um bug.', lesson: 'depurando' },
      { cmd: 'git push --force-with-lease', desc: 'Força o push só se ninguém mais tiver enviado nada.', lesson: 'rebase-perigos', danger: true },
    ],
  },
  {
    title: 'Configuração e internos',
    color: 'purple',
    items: [
      { cmd: 'git config --global alias.lg "log --oneline --graph --all"', desc: 'Cria um atalho: git lg.', lesson: 'aliases' },
      { cmd: 'git config --global pull.rebase true', desc: 'Todo pull passa a usar rebase.', lesson: 'configuracao-avancada' },
      { cmd: 'git config --global push.autoSetupRemote true', desc: 'O primeiro push de um branch já configura o upstream.', lesson: 'configuracao-avancada' },
      { cmd: 'echo "* text=auto" > .gitattributes', desc: 'Normaliza fins de linha para o time todo.', lesson: 'atributos-hooks' },
      { cmd: 'git cat-file -p <objeto>', desc: 'Mostra o conteúdo cru de um commit, tree ou blob.', lesson: 'objetos' },
      { cmd: 'git update-ref refs/heads/<nome> <commit>', desc: 'Cria ou move uma referência pelo encanamento.', lesson: 'referencias' },
      { cmd: 'git push origin local:remoto', desc: 'Envia um branch com outro nome (refspec).', lesson: 'refspec' },
      { cmd: 'git reflog', desc: 'Por onde o HEAD passou: o caminho para recuperar commits perdidos.', lesson: 'recuperacao' },
      { cmd: 'git push origin --all && git push origin --tags', desc: 'Envia todos os branches e tags (migração).', lesson: 'migrando' },
    ],
  },
];
