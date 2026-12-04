import { useCallback, useEffect, useState } from 'react';
import { Cheatsheet } from './components/Cheatsheet';
import { LessonView } from './components/LessonView';
import { Practice } from './components/Practice';
import { Resources } from './components/Resources';
import { Search } from './components/Search';
import { Sidebar } from './components/Sidebar';
import { ALL_LESSONS } from './lessons/course';
import { useProgress } from './useProgress';
import { KEYS, dropLegacy, readRaw } from './storage';
import { onSoundChange, play, setSound, soundOn } from './sound';

type Route = { page: 'learn'; lesson: string; step: number } | { page: 'pratica' } | { page: 'cola' } | { page: 'recursos' };

function parse(hash: string): Route {
  const h = hash.replace(/^#\/?/, '');
  if (h === 'pratica') return { page: 'pratica' };
  if (h === 'cola') return { page: 'cola' };
  if (h === 'recursos') return { page: 'recursos' };
  const m = /^(.+)-(\d+)$/.exec(h);
  if (m && ALL_LESSONS.some((l) => l.id === m[1])) {
    const l = ALL_LESSONS.find((x) => x.id === m[1])!;
    return { page: 'learn', lesson: l.id, step: Math.min(l.steps.length - 1, Math.max(0, +m[2] - 1)) };
  }
  if (ALL_LESSONS.some((l) => l.id === h)) return { page: 'learn', lesson: h, step: 0 };
  return { page: 'learn', lesson: ALL_LESSONS[0].id, step: 0 };
}

function initialTheme(): 'light' | 'dark' {
  const attr = document.documentElement.dataset.theme;
  if (attr === 'dark' || attr === 'light') return attr;
  try {
    const saved = localStorage.getItem('git-visual:theme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch { /* ignora */ }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function App() {
  const [route, setRoute] = useState<Route>(() => {
    // sem endereço: volta para onde a pessoa parou da última vez
    if (!location.hash.replace(/^#\/?/, '')) {
      const last = readRaw(KEYS.last);
      if (last) history.replaceState(null, '', `#${last}`);
    }
    return parse(location.hash);
  });
  const [search, setSearch] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [theme, setTheme] = useState(initialTheme);
  const [sound, setSoundState] = useState(soundOn);
  useEffect(() => onSoundChange(setSoundState), []);
  const { progress, visit, solve, reset } = useProgress();

  useEffect(() => {
    const on = () => setRoute(parse(location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(dropLegacy, []);

  useEffect(() => {
    const h = route.page === 'learn' ? `${route.lesson}-${route.step + 1}` : route.page;
    try { localStorage.setItem(KEYS.last, h); } catch { /* ignora */ }
  }, [route]);

  const nav = useCallback((hash: string) => {
    if (location.hash !== `#${hash}`) location.hash = hash;
    else setRoute(parse(hash));
    setDrawer(false);
  }, []);
  const go = useCallback((id: string, step: number) => nav(`${id}-${step + 1}`), [nav]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearch((s) => !s);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const lesson = route.page === 'learn' ? ALL_LESSONS.find((l) => l.id === route.lesson)! : null;

  useEffect(() => {
    document.title = lesson ? `${lesson.title} · Git Visual` : route.page === 'pratica' ? 'Prática · Git Visual' : route.page === 'cola' ? 'Cola · Git Visual' : route.page === 'recursos' ? 'Recursos · Git Visual' : 'Git Visual';
  }, [lesson, route.page]);

  const toggleTheme = () => {
    const t = theme === 'dark' ? 'light' : 'dark';
    play(t === 'dark' ? 'power-off' : 'power-on');
    setTheme(t);
    try { localStorage.setItem('git-visual:theme', t); } catch { /* ignora */ }
  };

  return (
    <div className={`app page-${route.page}${drawer ? ' drawer-open' : ''}`}>
      <header className="topbar">
        <button className="icon-btn menu" onClick={() => setDrawer((d) => !d)} aria-label="Abrir menu do curso">
          <svg viewBox="0 0 24 24" aria-hidden><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
        <a className="logo" href={`#${ALL_LESSONS[0].id}-1`}>
          <svg viewBox="0 0 32 32" aria-hidden>
            <rect x="1.5" y="1.5" width="29" height="29" rx="8" className="lg-bg" />
            <path d="M11 8v16M11 13c0 4 10 2 10 7" className="lg-line" />
            <circle cx="11" cy="8.5" r="2.6" className="lg-dot" />
            <circle cx="11" cy="23.5" r="2.6" className="lg-dot" />
            <circle cx="21" cy="20.5" r="2.6" className="lg-dot2" />
          </svg>
          <span>Git <b>Visual</b></span>
        </a>
        <nav className="tabs" onClick={(e) => { if ((e.target as HTMLElement).closest('a:not(.on)')) play('tab'); }}>
          <a className={route.page === 'learn' ? 'on' : ''} href={lesson ? `#${lesson.id}-${route.page === 'learn' ? route.step + 1 : 1}` : `#${ALL_LESSONS[0].id}-1`}>
            <svg viewBox="0 0 24 24" aria-hidden><path d="M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z" /></svg>
            Aprender
          </a>
          <a className={route.page === 'pratica' ? 'on' : ''} href="#pratica">
            <svg viewBox="0 0 24 24" aria-hidden><path d="M4 5h16v14H4zM7 10l3 2-3 2M12 15h5" /></svg>
            Prática
          </a>
          <a className={route.page === 'cola' ? 'on' : ''} href="#cola">
            <svg viewBox="0 0 24 24" aria-hidden><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></svg>
            Cola
          </a>
          <a className={route.page === 'recursos' ? 'on' : ''} href="#recursos">
            <svg viewBox="0 0 24 24" aria-hidden><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11" /></svg>
            Recursos
          </a>
        </nav>
        <button className="search-btn" onClick={() => { play('open'); setSearch(true); }}>
          <svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          <span>Buscar aulas e comandos…</span>
          <kbd>Ctrl K</kbd>
        </button>
        <button className={`icon-btn sound-btn${sound ? ' on' : ''}`} onClick={() => setSound(!sound)} aria-pressed={sound} aria-label={sound ? 'Desligar sons' : 'Ligar sons'} title={sound ? 'Sons ligados' : 'Sons desligados'}>
          {sound ? (
            <svg viewBox="0 0 24 24" aria-hidden><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></svg>
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M17 9.5l5 5M22 9.5l-5 5" /></svg>
          )}
        </button>
        <button className="icon-btn" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}>
          {theme === 'dark' ? (
            <svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>
          )}
        </button>
      </header>

      <div className="body">
        {route.page !== 'pratica' && (
          <>
            <Sidebar currentLesson={lesson?.id ?? null} go={go} progress={progress} onReset={reset} />
            <div className="scrim" onClick={() => setDrawer(false)} />
          </>
        )}
        <main className="content">
          {route.page === 'learn' && lesson && <LessonView key={lesson.id} lesson={lesson} step={route.step} go={go} progress={progress} visit={visit} solve={solve} />}
          {route.page === 'pratica' && <Practice progress={progress} solve={solve} />}
          {route.page === 'cola' && <Cheatsheet go={go} />}
          {route.page === 'recursos' && <Resources go={go} />}
        </main>
      </div>
      {search && <Search onClose={() => setSearch(false)} go={go} nav={nav} />}
    </div>
  );
}
