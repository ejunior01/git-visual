import { aliases, configuracao, ignorarDiff, tags } from './ch1-2';
import { contribuindo, fluxosDistribuidos, gerenciandoBranches, mantendo, rebasePerigos, servidor } from './ch3-5';
import { conflitoPr, githubConta, githubFlow, issuesMerge, protecaoCi } from './ch6';
import { commitsAtomicos, depurando, limpeza, mergeAvancado, outrasFerramentas, pesquisando, reescrevendo, selecaoRevisao } from './ch7';
import { atributosHooks, configAvancada, migrando, objetos, recuperacao, referencias, refspec } from './ch8-10';
import { LEGACY_BY_ID } from './legacy';
import type { Lesson, Module } from './types';

/** Reaproveita uma lição da primeira versão, acrescentando referências (e ajustes opcionais). */
const L = (id: string, extra: Partial<Lesson>): Lesson => ({ ...LEGACY_BY_ID[id], ...extra });

export const COURSE: Module[] = [
  {
    title: 'Primeiros passos',
    chapter: '1',
    color: 'peach',
    lessons: [L('o-que-e-git', { book: ['1.1', '1.3'] }), configuracao],
  },
  {
    title: 'Fundamentos do Git',
    chapter: '2',
    color: 'yellow',
    lessons: [
      L('primeiro-commit', { book: ['2.1', '2.2'], skills: ['introduction-to-git'] }),
      ignorarDiff,
      L('historico', { book: ['2.3'] }),
      L('restore', { book: ['2.4'] }),
      L('amend-cherry-pick', { book: ['2.4', '7.6'] }),
      L('revert', { book: ['2.4', '7.8'] }),
      L('remotos', { book: ['2.5'], skills: ['introduction-to-git'] }),
      tags,
      aliases,
    ],
  },
  {
    title: 'Branches',
    chapter: '3',
    color: 'green',
    lessons: [
      L('branches', { book: ['3.1'] }),
      L('merge', { book: ['3.2'] }),
      L('conflitos', { book: ['3.2'], skills: ['resolve-merge-conflicts'] }),
      gerenciandoBranches,
      L('pull-request', { id: 'feature-branches', title: 'Fluxo de feature branches', book: ['3.4'] }),
      L('fetch-pull', { book: ['3.5'] }),
      L('rebase', { book: ['3.6'] }),
      rebasePerigos,
    ],
  },
  {
    title: 'Servidor e Git distribuído',
    chapter: '4–5',
    color: 'teal',
    lessons: [servidor, fluxosDistribuidos, contribuindo, mantendo],
  },
  {
    title: 'GitHub',
    chapter: '6',
    color: 'blue',
    lessons: [githubConta, githubFlow, issuesMerge, protecaoCi, conflitoPr],
  },
  {
    title: 'Ferramentas do Git',
    chapter: '7',
    color: 'pink',
    lessons: [
      selecaoRevisao,
      commitsAtomicos,
      L('stash', { book: ['7.3'] }),
      limpeza,
      pesquisando,
      reescrevendo,
      L('reset', { book: ['7.7'] }),
      mergeAvancado,
      depurando,
      outrasFerramentas,
    ],
  },
  {
    title: 'Customização e migração',
    chapter: '8–9',
    color: 'purple',
    lessons: [configAvancada, atributosHooks, migrando],
  },
  {
    title: 'Por dentro do Git',
    chapter: '10',
    color: 'teal',
    lessons: [objetos, referencias, refspec, recuperacao],
  },
];

export const ALL_LESSONS = COURSE.flatMap((m, mi) => m.lessons.map((l, li) => ({ ...l, moduleIndex: mi, lessonIndex: li, module: m })));
