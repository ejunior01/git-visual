import { emptyRepo, run, runAll } from '../git/engine';
import { EXERCISES, SCENARIOS } from './practice';

const SOLUTIONS: Record<string, string[]> = {
  'ex-push': ['git init', 'git add .', 'git commit -m "Início"', 'git remote add origin github.com/eu/app', 'git push -u origin main'],
  'ex-noff': ['git switch -c feature/perfil', 'echo a > p.txt', 'git add .', 'git commit -m p1', 'echo b > p.txt', 'git commit -am p2', 'git switch main', 'git merge --no-ff feature/perfil'],
  'ex-conflito': ['git merge ajustes', 'echo "timeout=45" > config.ini', 'git add config.ini', 'git commit -m "Merge ajustes"'],
  'ex-squash': ['git reset --soft HEAD~3', 'git commit -m "Checkout completo"'],
  'ex-sync': ['git pull --rebase', 'git push'],
  'ex-hotfix': ['git cherry-pick dev~1'],
  'ex-pr': ['git switch -c contato', 'echo "contato" > contato.html', 'git add .', 'git commit -m "Página de contato"', 'git push -u origin contato', 'gh pr create --title "Página de contato" --body "Closes #1"', 'gh pr merge 2 --merge --delete-branch'],
  'ex-faxina': ['git rebase -i HEAD~4', '@todo pick fixup fixup drop'],
};

test('cenários carregam sem erro', () => {
  for (const s of SCENARIOS) {
    let r = emptyRepo();
    for (const c of s.setup) { const res = run(r, c); expect(res.ok, `${s.id}: ${c}`).toBe(true); r = res.repo; }
  }
});

for (const ex of EXERCISES) {
  test(`exercício ${ex.id}`, () => {
    let r = emptyRepo();
    for (const c of ex.setup) { const res = run(r, c); expect(res.ok, `${ex.id}: ${c}`).toBe(true); r = res.repo; }
    expect(ex.check(r)).toBe(false);
    let sol = SOLUTIONS[ex.id];
    if (ex.id === 'ex-orfao') {
      const lost = r.seen.find((id) => r.commits[id].message === 'Relatório final')!;
      sol = [`git reset --hard ${lost.slice(0, 7)}`];
    }
    r = runAll(r, sol);
    expect(ex.check(r)).toBe(true);
  });
}
