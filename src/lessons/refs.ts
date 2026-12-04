/* Referências externas: o livro Pro Git (2ª ed., tradução pt-br) e os cursos do GitHub Skills.
   O conteúdo das lições é original; o livro é a referência de estrutura e aprofundamento. */

export const BOOK_HOME = 'https://git-scm.com/book/pt-br/v2';
export const BOOK_LICENSE = 'https://creativecommons.org/licenses/by-nc-sa/3.0/';
const B = 'https://git-scm.com/book/pt-br/v2/';

export interface BookSection { id: string; title: string; url: string }
export interface BookChapter { n: number; title: string; sections: BookSection[] }

const s = (id: string, title: string, slug: string): BookSection => ({ id, title, url: B + slug });

export const BOOK: BookChapter[] = [
  { n: 1, title: 'Primeiros passos', sections: [
    s('1.1', 'Sobre controle de versão', 'Primeiros-Passos-Sobre-Controle-de-Vers%c3%a3o'),
    s('1.3', 'O que é Git?', 'Primeiros-Passos-O-que-%c3%a9-Git%3F'),
    s('1.6', 'Configuração inicial do Git', 'Primeiros-Passos-Configura%c3%a7%c3%a3o-inicial-do-Git'),
    s('1.7', 'Obtendo ajuda', 'Primeiros-Passos-Obtendo-Ajuda'),
  ] },
  { n: 2, title: 'Fundamentos do Git', sections: [
    s('2.1', 'Obtendo um repositório', 'Fundamentos-do-Git-Obtendo-um-Reposit%c3%b3rio-Git'),
    s('2.2', 'Gravando alterações', 'Fundamentos-do-Git-Gravando-Altera%c3%a7%c3%b5es-no-Reposit%c3%b3rio'),
    s('2.3', 'Visualizando o histórico', 'Fundamentos-do-Git-Visualizando-o-Hist%c3%b3rico-de-Commits'),
    s('2.4', 'Desfazendo coisas', 'Fundamentos-do-Git-Desfazendo-Coisas'),
    s('2.5', 'Repositórios remotos', 'Fundamentos-do-Git-Trabalhando-com-Reposit%c3%b3rios-Remotos'),
    s('2.6', 'Criando tags', 'Fundamentos-do-Git-Criando-Tags'),
    s('2.7', 'Aliases', 'Fundamentos-do-Git-Aliases-Apelidos-no-Git'),
  ] },
  { n: 3, title: 'Branches no Git', sections: [
    s('3.1', 'Branches em poucas palavras', 'Ramifica%c3%a7%c3%a3o-Branching-no-Git-Branches-em-Poucas-Palavras'),
    s('3.2', 'Branching e merging básicos', 'Ramifica%c3%a7%c3%a3o-Branching-no-Git-Ramifica%c3%a7%c3%a3o-Branching-e-Mesclagem-Merging-B%c3%a1sicas'),
    s('3.3', 'Gerenciando branches', 'Ramifica%c3%a7%c3%a3o-Branching-no-Git-Gerenciamento-de-Branches'),
    s('3.4', 'Fluxos de trabalho com branches', 'Ramifica%c3%a7%c3%a3o-Branching-no-Git-Fluxos-de-Trabalho-de-Branches-Branching-Workflows'),
    s('3.5', 'Branches remotos', 'Ramifica%c3%a7%c3%a3o-Branching-no-Git-Branches-Remotos-Remote-Branches'),
    s('3.6', 'Rebase', 'Ramifica%c3%a7%c3%a3o-Branching-no-Git-Rebase-Rebasing'),
  ] },
  { n: 4, title: 'Git no servidor', sections: [
    s('4.1', 'Os protocolos', 'Git-no-Servidor-Os-Protocolos'),
    s('4.2', 'Colocando o Git em um servidor', 'Git-no-Servidor-Colocando-o-Git-em-um-Servidor'),
    s('4.3', 'Gerando sua chave SSH', 'Git-no-Servidor-Gerando-a-sua-Chave-P%c3%bablica-SSH'),
    s('4.9', 'Hospedagem de terceiros', 'Git-no-Servidor-Op%c3%a7%c3%b5es-de-Hospedagem-de-Terceiros'),
  ] },
  { n: 5, title: 'Git distribuído', sections: [
    s('5.1', 'Fluxos de trabalho distribuídos', 'Git-Distribu%c3%addo-Fluxos-de-Trabalho-Distribu%c3%addos'),
    s('5.2', 'Contribuindo com um projeto', 'Git-Distribu%c3%addo-Contribuindo-com-um-Projeto'),
    s('5.3', 'Mantendo um projeto', 'Git-Distribu%c3%addo-Mantendo-um-Projeto'),
  ] },
  { n: 6, title: 'GitHub', sections: [
    s('6.1', 'Configuração da conta', 'GitHub-Configura%c3%a7%c3%a3o-e-Ajustes-de-Conta'),
    s('6.2', 'Contribuindo para um projeto', 'GitHub-Contribuindo-para-um-Projeto'),
    s('6.3', 'Mantendo um projeto', 'GitHub-Mantendo-um-Projeto'),
    s('6.4', 'Gerenciando uma organização', 'GitHub-Gerenciando-uma-Organiza%c3%a7%c3%a3o'),
    s('6.5', 'Scripts para o GitHub', 'GitHub-Criando-Scripts-para-o-GitHub'),
  ] },
  { n: 7, title: 'Ferramentas do Git', sections: [
    s('7.1', 'Seleção de revisão', 'Ferramentas-do-Git-Sele%c3%a7%c3%a3o-de-Revis%c3%a3o'),
    s('7.2', 'Staging interativo', 'Ferramentas-do-Git-%c3%81rea-de-Stage-Interativa'),
    s('7.3', 'Stash e clean', 'Ferramentas-do-Git-Fazendo-Stash-e-Limpando'),
    s('7.4', 'Assinando seu trabalho', 'Ferramentas-do-Git-Assinando-Seu-Trabalho'),
    s('7.5', 'Pesquisando', 'Ferramentas-do-Git-Pesquisando-Searching'),
    s('7.6', 'Reescrevendo o histórico', 'Ferramentas-do-Git-Reescrevendo-o-Hist%c3%b3rico'),
    s('7.7', 'Reset desmistificado', 'Ferramentas-do-Git-Reset-Desmistificado'),
    s('7.8', 'Merge avançado', 'Ferramentas-do-Git-Merging-Avan%c3%a7ado'),
    s('7.9', 'Rerere', 'Ferramentas-do-Git-Rerere'),
    s('7.10', 'Depurando com Git', 'Ferramentas-do-Git-Depurando-com-Git'),
    s('7.11', 'Submódulos', 'Ferramentas-do-Git-Subm%c3%b3dulos'),
    s('7.12', 'Bundling', 'Ferramentas-do-Git-Empacotando-Bundling'),
    s('7.13', 'Replace', 'Ferramentas-do-Git-Substituir-Replace'),
    s('7.14', 'Armazenamento de credenciais', 'Ferramentas-do-Git-Armazenamento-de-Credenciais'),
  ] },
  { n: 8, title: 'Customizando o Git', sections: [
    s('8.1', 'Configuração do Git', 'Customizando-o-Git-Configura%c3%a7%c3%a3o-do-Git'),
    s('8.2', 'Atributos do Git', 'Customizando-o-Git-Atributos-do-Git'),
    s('8.3', 'Hooks do Git', 'Customizando-o-Git-Hooks-do-Git'),
    s('8.4', 'Política imposta pelo Git', 'Customizando-o-Git-Uma-Pol%c3%adtica-de-Exemplo-Imposta-pelo-Git'),
  ] },
  { n: 9, title: 'Git e outros sistemas', sections: [
    s('9.1', 'Git como cliente', 'Git-e-Outros-Sistemas-Git-como-Cliente'),
    s('9.2', 'Migrando para o Git', 'Git-e-Outros-Sistemas-Migrando-para-o-Git'),
  ] },
  { n: 10, title: 'Por dentro do Git', sections: [
    s('10.1', 'Encanamento e porcelana', 'Git-Internals-Por-Dentro-do-Git-Encanamento-e-Porcelana-Plumbing-and-Porcelain'),
    s('10.2', 'Objetos do Git', 'Git-Internals-Por-Dentro-do-Git-Objetos-do-Git'),
    s('10.3', 'Referências do Git', 'Git-Internals-Por-Dentro-do-Git-Refer%c3%aancias-do-Git'),
    s('10.4', 'Packfiles', 'Git-Internals-Por-Dentro-do-Git-Arquivos-de-pacote-Packfiles'),
    s('10.5', 'Refspec', 'Git-Internals-Por-Dentro-do-Git-Refspec'),
    s('10.6', 'Protocolos de transferência', 'Git-Internals-Por-Dentro-do-Git-Protocolos-de-Transfer%c3%aancia'),
    s('10.7', 'Manutenção e recuperação', 'Git-Internals-Por-Dentro-do-Git-Manuten%c3%a7%c3%a3o-e-Recupera%c3%a7%c3%a3o-de-Dados'),
    s('10.8', 'Variáveis de ambiente', 'Git-Internals-Por-Dentro-do-Git-Vari%c3%a1veis-de-Ambiente'),
  ] },
];

export const SECTIONS: Record<string, BookSection & { chapter: number }> = Object.fromEntries(
  BOOK.flatMap((c) => c.sections.map((x) => [x.id, { ...x, chapter: c.n }])),
);

export interface SkillCourse { slug: string; title: string; desc: string }
export interface SkillGroup { title: string; courses: SkillCourse[] }

export const SKILLS_HOME = 'https://learn.github.com/skills';
export const skillUrl = (slug: string) => `https://github.com/skills/${slug}`;

export const SKILL_GROUPS: SkillGroup[] = [
  { title: 'Primeiro dia no GitHub', courses: [
    { slug: 'introduction-to-github', title: 'Introduction to GitHub', desc: 'Branch, commit e pull request direto no GitHub, em menos de uma hora.' },
    { slug: 'communicate-using-markdown', title: 'Communicate using Markdown', desc: 'Formatar issues, PRs e READMEs com Markdown.' },
    { slug: 'github-pages', title: 'GitHub Pages', desc: 'Publicar um site estático a partir de um repositório.' },
  ] },
  { title: 'Primeira semana', courses: [
    { slug: 'introduction-to-git', title: 'Introduction to Git', desc: 'O Git na linha de comando, do clone ao push.' },
    { slug: 'review-pull-requests', title: 'Review pull requests', desc: 'Comentar, sugerir mudanças e aprovar PRs.' },
    { slug: 'resolve-merge-conflicts', title: 'Resolve merge conflicts', desc: 'Resolver conflitos dentro de um pull request.' },
    { slug: 'introduction-to-repository-management', title: 'Introduction to repository management', desc: 'Branch protection, templates, labels e regras do repositório.' },
    { slug: 'code-with-codespaces', title: 'Code with Codespaces', desc: 'Ambiente de desenvolvimento na nuvem com dev containers.' },
  ] },
  { title: 'GitHub Actions (CI/CD)', courses: [
    { slug: 'hello-github-actions', title: 'Hello GitHub Actions', desc: 'O primeiro workflow: eventos, jobs e steps.' },
    { slug: 'test-with-actions', title: 'Test with Actions', desc: 'Rodar testes a cada push e PR (CI).' },
    { slug: 'reusable-workflows', title: 'Reusable workflows', desc: 'Workflows reutilizáveis e matrizes.' },
    { slug: 'workflow-artifacts', title: 'Workflow artifacts', desc: 'Guardar e compartilhar artefatos de build.' },
    { slug: 'write-javascript-actions', title: 'Write JavaScript actions', desc: 'Criar sua própria action.' },
    { slug: 'publish-docker-images', title: 'Publish Docker images', desc: 'Build e publicação de imagens no GitHub Packages.' },
  ] },
  { title: 'Segurança', courses: [
    { slug: 'secure-repository-supply-chain', title: 'Secure your repository supply chain', desc: 'Dependabot, alertas e grafo de dependências.' },
    { slug: 'introduction-to-codeql', title: 'Introduction to CodeQL', desc: 'Análise estática de código (code scanning).' },
    { slug: 'introduction-to-secret-scanning', title: 'Introduction to secret scanning', desc: 'Detectar e bloquear segredos no push.' },
    { slug: 'secure-code-game', title: 'Secure Code Game', desc: 'Encontrar e corrigir vulnerabilidades jogando.' },
  ] },
  { title: 'GitHub Copilot', courses: [
    { slug: 'getting-started-with-github-copilot', title: 'Getting started with GitHub Copilot', desc: 'Sugestões, chat e modo agente no editor.' },
    { slug: 'copilot-code-review', title: 'Copilot code review', desc: 'Revisão de PR assistida por IA.' },
    { slug: 'customize-your-github-copilot-experience', title: 'Customize your GitHub Copilot experience', desc: 'Instruções e prompts do repositório.' },
    { slug: 'integrate-mcp-with-copilot', title: 'Integrate MCP with Copilot', desc: 'Conectar ferramentas externas via MCP.' },
    { slug: 'modernize-your-legacy-code-with-github-copilot', title: 'Modernize legacy code', desc: 'Modernizar código legado com o Copilot.' },
  ] },
  { title: 'Migração e qualidade', courses: [
    { slug: 'migrate-ado-repository', title: 'Migrate an Azure DevOps repository', desc: 'Trazer repositórios do Azure Repos para o GitHub.' },
    { slug: 'ship-with-quality', title: 'Ship with quality', desc: 'Boas práticas para entregar com segurança.' },
  ] },
];

export const SKILLS: Record<string, SkillCourse> = Object.fromEntries(SKILL_GROUPS.flatMap((g) => g.courses.map((c) => [c.slug, c])));
