import type { Repo } from '../git/types';

export type View = 'areas' | 'graph' | 'split' | 'remote' | 'objects';

export interface Challenge {
  goal: string;
  check: (r: Repo) => boolean;
  hint: string;
  solution: string[];
}

export interface Step {
  label: string;
  title: string;
  tag?: 'conceito' | 'na prática' | 'sua vez' | 'resumo' | 'cuidado';
  body: string;
  key?: string;
  run?: string[];
  /** a sequência de run inclui um comando que falha de propósito (para ensinar o erro) */
  allowFail?: boolean;
  view?: View;
  challenge?: Challenge;
}

export interface Lesson {
  id: string;
  title: string;
  subtitle: string;
  minutes: number;
  level: 'Iniciante' | 'Intermediário' | 'Avançado';
  view: View;
  learn: string[];
  setup: string[];
  steps: Step[];
  /** seções do Pro Git (ex.: '2.2') */
  book?: string[];
  /** cursos do GitHub Skills (slug) */
  skills?: string[];
}

export interface Module {
  title: string;
  /** capítulo(s) correspondente(s) do Pro Git */
  chapter?: string;
  color: string;
  lessons: Lesson[];
}
