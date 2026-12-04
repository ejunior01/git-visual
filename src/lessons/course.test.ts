import { emptyRepo, run } from '../git/engine';
import { ALL_LESSONS } from './course';
import { SECTIONS, SKILLS } from './refs';
import { CHEATSHEET } from './cheatsheet';

// passos das lições da primeira versão que falham de propósito
const EXPECTED_FAIL = /git merge (tema)|git push$/;

test('ids únicos e referências válidas', () => {
  const ids = ALL_LESSONS.map((l) => l.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const l of ALL_LESSONS) {
    expect(l.book?.length, `${l.id} sem seção do livro`).toBeGreaterThan(0);
    for (const b of l.book ?? []) expect(SECTIONS[b], `${l.id}: seção ${b}`).toBeTruthy();
    for (const s of l.skills ?? []) expect(SKILLS[s], `${l.id}: curso ${s}`).toBeTruthy();
  }
  for (const g of CHEATSHEET) for (const c of g.items) if (c.lesson) expect(ids, `cola: ${c.cmd}`).toContain(c.lesson);
});

for (const lesson of ALL_LESSONS) {
  test(`aula ${lesson.id}`, () => {
    let r = emptyRepo();
    for (const c of lesson.setup) {
      const res = run(r, c);
      if (!res.ok) throw new Error(`setup "${c}": ${res.lines.map((l) => l.text).join(' | ')}`);
      r = res.repo;
    }
    lesson.steps.forEach((step, i) => {
      let failed = false;
      for (const c of step.run ?? []) {
        const res = run(r, c);
        if (!res.ok) {
          failed = true;
          if (!step.allowFail && !EXPECTED_FAIL.test(c)) throw new Error(`passo ${i + 1} "${c}": ${res.lines.map((l) => l.text).join(' | ')}`);
        }
        r = res.repo;
      }
      if (step.allowFail) expect(failed, `passo ${i + 1} marcado allowFail mas nada falhou`).toBe(true);
      if (step.challenge) {
        expect(step.challenge.check(r), `desafio ${i + 1} já resolvido antes`).toBe(false);
        let s = r;
        for (const c of step.challenge.solution) {
          const res = run(s, c);
          if (!res.ok && !res.repo.merging) throw new Error(`solução passo ${i + 1} "${c}": ${res.lines.map((l) => l.text).join(' | ')}`);
          s = res.repo;
        }
        expect(step.challenge.check(s), `solução do passo ${i + 1}`).toBe(true);
      }
    });
  });
}
