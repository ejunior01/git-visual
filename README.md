# Git Visual

Curso interativo de Git e GitHub, em português. A estrutura segue os 10 capítulos do livro **Pro Git** e inclui um módulo de GitHub ligado aos cursos práticos do **GitHub Skills**. Cada aula é uma sequência de passos: os comandos rodam num **Git simulado** e o resultado aparece animado (as três áreas, o grafo de commits, os remotos com PRs e issues, e os objetos internos).

## Rodando

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # motor do git + validação de todas as aulas, exercícios e links
npm run build    # gera dist/ (estático, base relativa)
```

## Publicação

Cada push na `main` roda `.github/workflows/pages.yml`: instala, roda os testes, gera o build e publica o `dist/` no GitHub Pages (`https://ejunior01.github.io/git-visual/`). Se um teste falhar, nada é publicado. Para ativar, uma vez: **Settings → Pages → Source: GitHub Actions**. Também dá para rodar à mão em **Actions → Publicar no GitHub Pages → Run workflow**.

## Currículo (45 aulas)

| Módulo | Pro Git | Aulas |
| --- | --- | --- |
| Primeiros passos | cap. 1 | o que é o Git, configuração e ajuda |
| Fundamentos | cap. 2 | commit, .gitignore e diff, histórico, desfazer, remotos, tags, aliases |
| Branches | cap. 3 | branches, merge, conflitos, gerenciamento, feature branches, fetch/pull, rebase e a regra de ouro |
| Servidor e Git distribuído | cap. 4–5 | protocolos e SSH, fluxos distribuídos, contribuir (fork + upstream), manter um projeto |
| GitHub | cap. 6 | conta e `gh`, GitHub Flow, issues e os três botões de merge, branch protection + Actions, conflitos em PR |
| Ferramentas | cap. 7 | seleção de revisão, commits atômicos, stash e clean, pesquisa, `rebase -i`, reset, merge avançado, blame e bisect, assinaturas e outras |
| Customização e migração | cap. 8–9 | configurações úteis, `.gitattributes` e hooks, migração (SVN, TFVC, Azure Repos) |
| Por dentro do Git | cap. 10 | objetos, referências, refspec e packfiles, recuperação com reflog |

Cada aula aponta para as seções do livro (`book`) e para cursos do GitHub Skills (`skills`). A página `#recursos` mostra o mapa completo.

## Estrutura

| Pasta | O que tem |
| --- | --- |
| `src/git/core.ts` | Estado, hashes, resolução de revisões (`HEAD~2`, `main^2`, `HEAD@{1}`, `rev:path`…), `.gitignore`, merge de árvores. |
| `src/git/commands.ts` | Os comandos `git` (cerca de 50, de `init` a `bisect`, `reflog`, `gc`, `cat-file`, `update-ref`, `ls-remote`). |
| `src/git/github.ts` | Simulação do GitHub via CLI `gh` (repo, pr, issue), e os pseudo-comandos `colega` (ações de outra pessoa: push, aprovar, comentar, abrir PR/issue, fork) e `protege` (branch protection). |
| `src/git/internals.ts` | Blobs, trees, ids de objetos e o conteúdo simulado da pasta `.git`. |
| `src/git/shell.ts` | `ls`, `cat` (inclusive `.git/...`), `echo >`, `touch`, `rm`, `ssh-keygen`… |
| `src/git/engine.ts` | `run(repo, comando)` → `{ repo, lines, ok, editor }`: despacha, expande aliases e grava o reflog. `@todo pick squash drop` aplica o editor do `rebase -i`. |
| `src/lessons/` | `course.ts` (módulos), `ch*.ts` (aulas novas), `legacy.ts` (aulas da v1), `refs.ts` (livro e GitHub Skills), `practice.ts`, `cheatsheet.ts`. |
| `src/components/` | `LessonView`, `Stage`, `Graph`, `Areas`, `RemoteView`, `Objects`, `TodoEditor`, `Terminal`, `Practice`, `Cheatsheet`, `Resources`, `Search`, `Sidebar`. |

## Adicionando uma aula

Crie um objeto `Lesson` e inclua-o num módulo em `src/lessons/course.ts`. O `course.test.ts` executa todos os passos, confere que cada desafio **não** está resolvido antes e **está** depois da solução, que passos marcados com `allowFail` de fato falham e que as referências ao livro e à cola existem.

Rotas: `#<id-da-aula>-<passo>` (ex.: `#merge-4`), `#pratica`, `#cola` e `#recursos`.

## Visual

Identidade "Futuro", um console de nave: cerâmica branca de dia e cabine grafite à noite (botão no topo), cantoneiras e sinal laranja, grade de planta técnica. `src/styles.css` tem as variáveis e a estrutura; `src/theme.css` tem a identidade e as animações: painéis que ligam em sequência, arestas traçadas, mira que trava nos commits novos e gira no HEAD, varredura no palco a cada comando e radar no fundo. Tudo some com `prefers-reduced-motion`.

**Sons.** `src/sound.ts` sintetiza os efeitos com a Web Audio API (sem arquivos de áudio): estalo de tecla ao digitar no terminal (com variação para espaço, apagar e autocompletar/histórico), bipe de comando aceito, zumbido grave de erro, "trava" da mira quando nasce um commit (acorde no merge), varredura ao trocar de passo, clique de aba, arpejo de desafio concluído e liga/desliga no modo dia/noite. O botão de alto-falante no topo liga e desliga; a escolha fica salva. Nada toca antes do primeiro clique ou tecla.

## O que fica salvo

Tudo no `localStorage` do navegador (`src/storage.ts`), em chaves `git-visual:*`: progresso das aulas e desafios, última aula aberta (o curso reabre nela), a sessão da Prática (cenário, repositório simulado e terminal), o histórico de comandos (seta ↑), o modo dia/noite e o som ligado/desligado. A barra lateral exporta e importa um backup em JSON.

## Créditos

Estrutura baseada em *Pro Git* (Scott Chacon e Ben Straub, Apress), licenciado sob CC BY-NC-SA 3.0. Os textos e exemplos deste projeto são originais.
