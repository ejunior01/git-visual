import { useEffect, useMemo, useRef, useState } from 'react';
import { colorFor, type GraphLayout } from '../git/layout';

const COL = 92;
const PILL = 26;
const PAD_X = 64;
const R = 16;

interface Props {
  layout: GraphLayout;
  headLabel?: boolean;
  emptyText?: string;
  compact?: boolean;
}

export function Graph({ layout, headLabel = true, emptyText = 'Nenhum commit ainda', compact }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const col = compact ? 74 : COL;

  // rótulos empilhados acima de cada commit
  const stacks = useMemo(() => {
    const m = new Map<string, { key: string; text: string; kind: string; current?: boolean; color: string }[]>();
    const push = (id: string, v: { key: string; text: string; kind: string; current?: boolean; color: string }) => {
      if (!m.has(id)) m.set(id, []);
      m.get(id)!.push(v);
    };
    for (const r of layout.refs) {
      if (r.kind === 'head') continue;
      push(r.id, { key: `${r.kind}:${r.name}`, text: r.kind === 'tag' ? `◆ ${r.name}` : r.name, kind: r.kind, current: r.current, color: colorFor(r.name) });
    }
    for (const [id, list] of m) {
      list.sort((a, b) => Number(!!b.current) - Number(!!a.current) || (a.kind === 'branch' ? -1 : 1));
      const cur = list.find((x) => x.current);
      if (cur && headLabel) list.unshift({ key: 'HEAD', text: 'HEAD', kind: 'head', color: 'head' });
      m.set(id, list);
    }
    if (layout.detachedHead && headLabel) {
      const l = m.get(layout.detachedHead) ?? [];
      l.unshift({ key: 'HEAD', text: 'HEAD', kind: 'head detached', color: 'head' });
      m.set(layout.detachedHead, l);
    }
    return m;
  }, [layout, headLabel]);

  const headNode = useMemo(() => [...stacks.entries()].find(([, l]) => l.some((x) => x.key === 'HEAD'))?.[0] ?? null, [stacks]);
  const byId = useMemo(() => new Map(layout.nodes.map((n) => [n.id, n])), [layout]);

  // altura de cada trilha = espaço para a maior pilha de rótulos daquela trilha
  const laneTop = useMemo(() => {
    const need = Array.from({ length: Math.max(layout.lanes, 1) }, () => 0);
    for (const n of layout.nodes) need[n.lane] = Math.max(need[n.lane], stacks.get(n.id)?.length ?? 0);
    const tops: number[] = [];
    let y = 18;
    for (let i = 0; i < need.length; i++) {
      y += need[i] * PILL + 10;
      tops.push(y + R);
      y += R * 2 + (compact ? 30 : 40);
    }
    return { tops, height: y };
  }, [layout, stacks, compact]);

  const width = PAD_X * 2 + Math.max(0, layout.cols - 1) * col;
  const pos = (id: string) => {
    const n = byId.get(id)!;
    return { x: PAD_X + n.col * col, y: laneTop.tops[n.lane] };
  };

  useEffect(() => {
    const el = wrap.current;
    if (el) el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
  }, [layout.cols]);

  if (!layout.nodes.length) return <div className="graph-empty">{emptyText}</div>;

  const hovered = hover ? byId.get(hover) : null;

  return (
    <div className="graph-wrap" ref={wrap}>
      <svg className="graph" width={width} height={laneTop.height} role="img" aria-label="Grafo de commits">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,1 L9,5 L0,9 z" className="arrow-head" />
          </marker>
        </defs>
        {layout.nodes.flatMap((n) =>
          n.parents.map((p) => {
            if (!byId.has(p)) return null;
            const a = pos(n.id);
            const b = pos(p);
            const d =
              a.y === b.y
                ? `M${a.x - R - 2},${a.y} L${b.x + R + 4},${b.y}`
                : `M${a.x - R - 2},${a.y} C${b.x + col * 0.55},${a.y} ${b.x + col * 0.3},${b.y} ${b.x + R + 4},${b.y}`;
            return <path key={`${n.id}-${p}`} d={d} className={`edge${n.ghost ? ' ghost' : ''}`} markerEnd="url(#arrow)" />;
          }),
        )}
        {layout.nodes.map((n) => {
          const { x, y } = pos(n.id);
          const c = n.ghost ? 'ghost' : colorFor(n.colorKey);
          return (
            <g
              key={n.id}
              className={`node c-${c}${n.ghost ? ' ghost' : ''}${n.parents.length > 1 ? ' merge' : ''}${n.id === headNode ? ' is-head' : ''}`}
              style={{ transform: `translate(${x}px, ${y}px)` }}
              onMouseEnter={() => setHover(n.id)}
              onMouseLeave={() => setHover(null)}
              tabIndex={0}
              onFocus={() => setHover(n.id)}
              onBlur={() => setHover(null)}
            >
              <g className="node-pop">
                <circle r={R + 7} className="node-halo" />
                <circle r={R} className="node-body" />
                {n.parents.length > 1 && <circle r={R - 6} className="inner" />}
                <text y={R + 17} className="hash">{n.id.slice(0, 7)}</text>
              </g>
            </g>
          );
        })}
        {[...stacks.entries()].flatMap(([id, list]) => {
          if (!byId.has(id)) return [];
          const { x, y } = pos(id);
          return list.map((l, i) => {
            const ty = y - R - 10 - (list.length - i) * PILL + 4;
            const w = Math.max(46, l.text.length * 7.8 + 20);
            return (
              <g key={l.key} className={`pill k-${l.kind.replace(' ', '-')} c-${l.color}${l.current ? ' current' : ''}`} style={{ transform: `translate(${x - w / 2}px, ${ty}px)` }}>
                <rect width={w} height={PILL - 5} rx={6} />
                <text x={w / 2} y={(PILL - 5) / 2 + 4.5}>{l.text}</text>
              </g>
            );
          });
        })}
      </svg>
      {hovered && (
        <div className="graph-tip">
          <code>{hovered.id.slice(0, 7)}</code> {hovered.message}
          <span className="muted"> · {hovered.author}{hovered.parents.length > 1 ? ' · merge (2 pais)' : ''}{hovered.ghost ? ' · órfão' : ''}</span>
        </div>
      )}
    </div>
  );
}
