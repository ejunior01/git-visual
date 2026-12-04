import { useEffect, useState } from 'react';
import type { EditorRequest, TodoItem } from '../git/types';

const ACTIONS: { a: TodoItem['action']; d: string }[] = [
  { a: 'pick', d: 'manter' },
  { a: 'reword', d: 'manter e trocar a mensagem' },
  { a: 'squash', d: 'juntar ao de cima (somando mensagens)' },
  { a: 'fixup', d: 'juntar ao de cima (descartando a mensagem)' },
  { a: 'drop', d: 'remover' },
];

/** Lê a linha "@todo ação[:id][=msg] ..." só para pré-visualizar no editor. */
export function parseTodoPreview(line: string | undefined, req: EditorRequest): TodoItem[] | null {
  if (!line?.startsWith('@todo')) return null;
  const toks = line.slice(5).match(/"[^"]*"|\S+/g) ?? [];
  return toks.map((t, i) => {
    const m = /^(\w+)(?::([0-9a-f]+))?(?:=(.*))?$/.exec(t.replace(/^"|"$/g, ''));
    const orig = (m?.[2] ? req.items.find((x) => x.id.startsWith(m[2])) : req.items[i]) ?? req.items[i];
    return { action: (m?.[1] ?? 'pick') as TodoItem['action'], id: orig?.id ?? '', message: m?.[3] ?? orig?.message ?? '' };
  });
}

interface Props {
  req: EditorRequest;
  /** ações que a lição vai aplicar (modo demonstração, só leitura) */
  preview?: TodoItem[] | null;
  readOnly?: boolean;
  onApply: (items: TodoItem[]) => void;
  onAbort: () => void;
}

export function TodoEditor({ req, preview, readOnly, onApply, onAbort }: Props) {
  const [items, setItems] = useState<TodoItem[]>(req.items);
  useEffect(() => setItems(preview ?? req.items), [req, preview]);

  const set = (i: number, patch: Partial<TodoItem>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) =>
    setItems((xs) => {
      const j = i + d;
      if (j < 0 || j >= xs.length) return xs;
      const c = [...xs];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });
  const firstJoins = items[0] && (items[0].action === 'squash' || items[0].action === 'fixup');

  return (
    <div className="todo-ed" role="dialog" aria-label="Editor do rebase interativo">
      <div className="te-h">
        <span className="te-file">git-rebase-todo</span>
        <span className="muted">{items.length} commit(s) sobre {req.base.slice(0, 7)} · do mais antigo (topo) para o mais novo</span>
      </div>
      <ol className="te-list">
        {items.map((it, i) => (
          <li key={it.id} className={`te-row a-${it.action}`}>
            <select value={it.action} disabled={readOnly} onChange={(e) => set(i, { action: e.target.value as TodoItem['action'] })} aria-label={`Ação para ${it.id.slice(0, 7)}`}>
              {ACTIONS.map((x) => (
                <option key={x.a} value={x.a} title={x.d}>{x.a}</option>
              ))}
            </select>
            <code>{it.id.slice(0, 7)}</code>
            {it.action === 'reword' && !readOnly ? (
              <input value={it.message} onChange={(e) => set(i, { message: e.target.value })} aria-label="Nova mensagem" />
            ) : (
              <span className="te-msg">{it.message}</span>
            )}
            {!readOnly && (
              <span className="te-mv">
                <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Subir">↑</button>
                <button onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Descer">↓</button>
              </span>
            )}
          </li>
        ))}
      </ol>
      <div className="te-legend">
        {ACTIONS.map((x) => (
          <span key={x.a}><b>{x.a}</b> {x.d}</span>
        ))}
      </div>
      {readOnly ? (
        <div className="te-foot muted">A lição vai aplicar estas ações…</div>
      ) : (
        <div className="te-foot">
          {firstJoins && <span className="te-warn">O primeiro commit não pode ser squash/fixup: não há commit acima para juntar.</span>}
          <button className="btn" onClick={onAbort}>Cancelar (rebase --abort)</button>
          <button className="btn primary" disabled={!!firstJoins} onClick={() => onApply(items)}>Aplicar</button>
        </div>
      )}
    </div>
  );
}
