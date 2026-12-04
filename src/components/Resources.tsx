import { ALL_LESSONS } from '../lessons/course';
import { BOOK, BOOK_HOME, BOOK_LICENSE, SKILL_GROUPS, SKILLS_HOME, skillUrl } from '../lessons/refs';

const ext = <svg className="ext" viewBox="0 0 24 24" aria-hidden><path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5" /></svg>;

export function Resources({ go }: { go: (id: string, step: number) => void }) {
  const bySection = new Map<string, typeof ALL_LESSONS>();
  for (const l of ALL_LESSONS) for (const b of l.book ?? []) bySection.set(b, [...(bySection.get(b) ?? []), l]);
  const bySkill = new Map<string, typeof ALL_LESSONS>();
  for (const l of ALL_LESSONS) for (const s of l.skills ?? []) bySkill.set(s, [...(bySkill.get(s) ?? []), l]);

  return (
    <div className="resources">
      <header className="lesson-head">
        <div className="crumbs">Livro e cursos</div>
        <div className="lh-row"><h1>Recursos</h1></div>
        <p className="subtitle">
          O curso segue os capítulos do livro <b>Pro Git</b> e termina no GitHub. Use este mapa para ler a seção do livro de cada aula e para continuar nos cursos práticos do <b>GitHub Skills</b>.
        </p>
      </header>

      <section className="res-block">
        <div className="res-h">
          <h2>Pro Git, 2ª edição</h2>
          <a className="btn" href={BOOK_HOME} target="_blank" rel="noreferrer">Ler o livro (pt-br) {ext}</a>
        </div>
        <p className="muted small">Scott Chacon e Ben Straub. Gratuito em git-scm.com. Ao lado de cada seção, as aulas daqui que a praticam.</p>
        <div className="book-grid">
          {BOOK.map((ch) => (
            <div className="book-ch" key={ch.n}>
              <h3><span className="ch-n">{ch.n}</span>{ch.title}</h3>
              <ul>
                {ch.sections.map((s) => {
                  const ls = bySection.get(s.id) ?? [];
                  return (
                    <li key={s.id}>
                      <a href={s.url} target="_blank" rel="noreferrer"><span className="sec-n">{s.id}</span> {s.title}</a>
                      {ls.length > 0 && (
                        <span className="sec-ls">
                          {ls.map((l) => (
                            <button key={l.id} className="lesson-pill" onClick={() => go(l.id, 0)} title={l.subtitle}>{l.title}</button>
                          ))}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="res-block">
        <div className="res-h">
          <h2>GitHub Skills</h2>
          <a className="btn" href={SKILLS_HOME} target="_blank" rel="noreferrer">Ver todos os cursos {ext}</a>
        </div>
        <p className="muted small">
          Cursos gratuitos e práticos, em inglês: cada um cria um repositório na sua conta e um bot guia os passos por issues e pull requests. Bons para repetir no GitHub de verdade o que você treinou aqui.
        </p>
        <div className="skill-grid">
          {SKILL_GROUPS.map((g) => (
            <div className="skill-g" key={g.title}>
              <h3>{g.title}</h3>
              <ul>
                {g.courses.map((c) => {
                  const ls = bySkill.get(c.slug) ?? [];
                  return (
                    <li key={c.slug}>
                      <a href={skillUrl(c.slug)} target="_blank" rel="noreferrer"><b>{c.title}</b> {ext}</a>
                      <span className="muted small">{c.desc}</span>
                      {ls.length > 0 && (
                        <span className="sec-ls">
                          <span className="muted small">Antes, aqui:</span>
                          {ls.map((l) => (
                            <button key={l.id} className="lesson-pill" onClick={() => go(l.id, 0)}>{l.title}</button>
                          ))}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <footer className="res-foot muted small">
        Estrutura do curso baseada em <a href={BOOK_HOME} target="_blank" rel="noreferrer"><i>Pro Git</i></a>, de Scott Chacon e Ben Straub (Apress), licenciado sob{' '}
        <a href={BOOK_LICENSE} target="_blank" rel="noreferrer">CC BY-NC-SA 3.0</a>. Os textos e exemplos deste site são originais. GitHub e GitHub Skills são marcas da GitHub, Inc.; este site não tem vínculo com a empresa.
      </footer>
    </div>
  );
}
