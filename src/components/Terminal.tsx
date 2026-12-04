import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { currentBranch, GIT_COMMANDS, headId } from '../git/engine';
import type { Line, Repo } from '../git/types';
import { KEYS, read, write } from '../storage';
import { play } from '../sound';

interface Props {
  lines: Line[];
  repo: Repo;
  onCommand?: (cmd: string) => void;
  onClear?: () => void;
  disabled?: boolean;
  placeholder?: string;
  tall?: boolean;
}

const SHELL = ['ls', 'cat', 'touch', 'rm', 'echo', 'clear', 'help', 'pwd', 'ssh-keygen'];

export function Terminal({ lines, repo, onCommand, onClear, disabled, placeholder, tall }: Props) {
  const [value, setValue] = useState('');
  const [hist, setHist] = useState<string[]>(() => read<string[]>(KEYS.history, []).filter((x) => typeof x === 'string'));
  const [hi, setHi] = useState(-1);
  const body = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = body.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const prompt = `loja${repo.initialized ? ` (${currentBranch(repo) ?? (headId(repo)?.slice(0, 7) ?? '?')})` : ''} $`;

  const complete = () => {
    const parts = value.split(' ');
    const last = parts[parts.length - 1];
    let pool: string[];
    if (parts.length === 1) pool = [...SHELL, 'git', 'gh', 'colega', 'protege'];
    else if (parts[0] === 'git' && parts.length === 2) pool = GIT_COMMANDS;
    else if (parts[0] === 'gh' && parts.length === 2) pool = ['auth', 'repo', 'pr', 'issue'];
    else if (parts[0] === 'gh' && parts.length === 3) pool = ({ auth: ['login', 'status'], repo: ['create', 'fork', 'sync', 'view'], pr: ['create', 'list', 'view', 'checks', 'review', 'merge', 'checkout', 'close'], issue: ['create', 'list', 'view', 'close', 'reopen'] } as Record<string, string[]>)[parts[1]] ?? [];
    else if (parts[0] === 'colega' && parts.length === 2) pool = ['aprova', 'comenta', 'merge', 'issue', 'pr', 'fork', ...Object.keys(repo.servers[repo.remotes.origin]?.branches ?? {})];
    else pool = [...Object.keys(repo.branches), ...Object.keys(repo.tracking), ...Object.keys(repo.tags), ...Object.keys(repo.work), ...Object.keys(repo.remotes)];
    const hits = [...new Set(pool)].filter((p) => p.startsWith(last));
    if (hits.length === 1) {
      parts[parts.length - 1] = hits[0];
      setValue(parts.join(' ') + ' ');
      return true;
    }
    return false;
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    // som de tecla (o Enter tem o som do próprio comando)
    if (!e.nativeEvent.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === ' ') play('key-space');
      else if (e.key.length === 1) play('key');
      else if ((e.key === 'Backspace' || e.key === 'Delete') && value) play('key-back');
    }
    if (e.key === 'Enter') {
      const cmd = value.trim();
      if (!cmd) return;
      setHist((h) => {
        const next = [...h.filter((x) => x !== cmd), cmd].slice(-80);
        write(KEYS.history, next);
        return next;
      });
      setHi(-1);
      setValue('');
      if (cmd === 'clear') onClear?.();
      else onCommand?.(cmd);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!hist.length) return;
      const n = hi < 0 ? hist.length - 1 : Math.max(0, hi - 1);
      setHi(n);
      setValue(hist[n]);
      play('key-tab');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (hi < 0) return;
      const n = hi + 1;
      if (n >= hist.length) { setHi(-1); setValue(''); } else { setHi(n); setValue(hist[n]); }
      play('key-tab');
    } else if (e.key === 'Tab') {
      e.preventDefault();
      play(complete() ? 'key-tab' : 'key-back');
    }
    e.stopPropagation();
  };

  return (
    <div className={`term${tall ? ' tall' : ''}`} onClick={() => input.current?.focus()}>
      <div className="term-body" ref={body}>
        {lines.map((l, i) => (
          <div key={i} className={`tl t-${l.kind}`}>
            {l.kind === 'cmd' && <span className="tp">{l.text.startsWith('colega') ? '#' : '$'}</span>}
            <span className="tt" style={l.kind === 'cmd' ? ({ '--n': l.text.length } as CSSProperties) : undefined}>{l.text}</span>
          </div>
        ))}
        {!lines.length && <div className="tl t-hint">{placeholder ?? 'Digite um comando. help lista todos.'}</div>}
      </div>
      <label className={`term-input${disabled ? ' off' : ''}`}>
        <span className="tp">{prompt}</span>
        <input
          ref={input}
          value={value}
          disabled={disabled}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKey}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          aria-label="Comando"
          placeholder={disabled ? 'aguarde a animação…' : 'git …'}
        />
      </label>
    </div>
  );
}
