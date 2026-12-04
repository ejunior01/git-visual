import { emptyRepo, run, runAll, headId, fileStatuses, isAncestor } from './engine';

const base = () => runAll(emptyRepo(), ['git init', 'echo "a" > a.txt', 'git add .', 'git commit -m "c1"']);

test('primeiro commit cria main', () => {
  const r = base();
  expect(r.branches.main).toBeTruthy();
  expect(fileStatuses(r).every((f) => f.work === 'clean' && f.staged === 'none')).toBe(true);
});

test('fast-forward merge', () => {
  let r = runAll(base(), ['git switch -c feat', 'echo b > b.txt', 'git add b.txt', 'git commit -m c2', 'git switch main']);
  const res = run(r, 'git merge feat');
  expect(res.ok).toBe(true);
  r = res.repo;
  expect(r.branches.main).toBe(r.branches.feat);
});

test('merge de 3 vias cria commit com dois pais', () => {
  const r = runAll(base(), ['git switch -c feat', 'echo b > b.txt', 'git add .', 'git commit -m c2', 'git switch main', 'echo c > c.txt', 'git add .', 'git commit -m c3', 'git merge feat']);
  expect(r.commits[headId(r)!].parents).toHaveLength(2);
  expect(r.work['b.txt']).toBe('b');
});

test('conflito e resolução', () => {
  let r = runAll(base(), ['git switch -c feat', 'echo x > a.txt', 'git commit -am x', 'git switch main', 'echo y > a.txt', 'git commit -am y']);
  const res = run(r, 'git merge feat');
  expect(res.ok).toBe(false);
  r = res.repo;
  expect(r.merging?.conflicts).toEqual(['a.txt']);
  expect(run(r, 'git commit -m m').ok).toBe(false);
  r = runAll(r, ['echo z > a.txt', 'git add a.txt', 'git commit -m "resolve"']);
  expect(r.merging).toBeNull();
  expect(r.commits[headId(r)!].tree['a.txt']).toBe('z');
});

test('rebase lineariza', () => {
  const r = runAll(base(), ['git switch -c feat', 'echo b > b.txt', 'git add .', 'git commit -m c2', 'git switch main', 'echo c > c.txt', 'git add .', 'git commit -m c3', 'git switch feat', 'git rebase main']);
  expect(isAncestor(r, r.branches.main, r.branches.feat)).toBe(true);
  expect(r.commits[r.branches.feat].parents).toHaveLength(1);
});

test('reset soft/mixed/hard', () => {
  const r0 = runAll(base(), ['echo b > a.txt', 'git commit -am c2']);
  const soft = run(r0, 'git reset --soft HEAD~1').repo;
  expect(fileStatuses(soft).find((f) => f.path === 'a.txt')?.staged).toBe('modified');
  const mixed = run(r0, 'git reset HEAD~1').repo;
  expect(fileStatuses(mixed).find((f) => f.path === 'a.txt')?.work).toBe('modified');
  const hard = run(r0, 'git reset --hard HEAD~1').repo;
  expect(hard.work['a.txt']).toBe('a');
});

test('push rejeitado e pull', () => {
  let r = runAll(base(), ['git remote add origin github.com/x/y', 'git push -u origin main', 'colega main "remoto"', 'echo l > l.txt', 'git add .', 'git commit -m local']);
  expect(run(r, 'git push').ok).toBe(false);
  r = run(r, 'git pull').repo;
  expect(r.commits[headId(r)!].parents).toHaveLength(2);
  expect(run(r, 'git push').ok).toBe(true);
});

test('stash', () => {
  let r = runAll(base(), ['echo mod > a.txt', 'git stash']);
  expect(r.work['a.txt']).toBe('a');
  r = run(r, 'git stash pop').repo;
  expect(r.work['a.txt']).toBe('mod');
});

test('revert e cherry-pick', () => {
  let r = runAll(base(), ['echo b > b.txt', 'git add .', 'git commit -m c2', 'git revert HEAD']);
  expect(r.work['b.txt']).toBeUndefined();
  r = runAll(base(), ['git switch -c f', 'echo b > b.txt', 'git add .', 'git commit -m c2', 'git switch main', 'git cherry-pick f']);
  expect(r.work['b.txt']).toBe('b');
});

test('checkout bloqueado por alteração local', () => {
  const r = runAll(base(), ['git switch -c f', 'echo f > a.txt', 'git commit -am f', 'git switch main', 'echo dirty > a.txt']);
  expect(run(r, 'git switch f').ok).toBe(false);
});
