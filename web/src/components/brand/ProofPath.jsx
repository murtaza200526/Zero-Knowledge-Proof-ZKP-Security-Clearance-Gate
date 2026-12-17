import { useEffect, useRef } from 'react';

// A Merkle-tree illustration of what a proof does: one hidden entry on the
// member list lights a path up to the published root, and the gate receives
// only the public facts. Pure SVG + CSS keyframes (see "Proof-path animation"
// in styles/index.css): no timers, no React re-renders, about 40 elements.
// Animations pause when the figure is off-screen or the tab is hidden.

const W = 640;
const H = 330;
const LEAF_Y = 262;
const LEVEL_GAP = 70;
const TREE_X0 = 8;
const TREE_X1 = 372;
const LEAVES = 8;
const MINE = 5; // which leaf is "yours"
const STEP = 0.45; // seconds between levels lighting up

// Node positions per level, leaves first.
const levels = [];
for (let l = 0, n = LEAVES; n >= 1; l++, n /= 2) {
  const span = (TREE_X1 - TREE_X0) / LEAVES;
  levels.push(
    Array.from({ length: n }, (_, i) => ({
      x: TREE_X0 + span * (i * 2 ** l + (2 ** l - 1) / 2) + span / 2,
      y: LEAF_Y - l * LEVEL_GAP,
    }))
  );
}
const pathIndex = levels.map((_, l) => MINE >> l);
const root = levels[levels.length - 1][0];
const GATE_X = 400;

const ROWS = [
  ['Claim', 'level ≥ 3'],
  ['List root', '0x2b7e…91c4'],
  ['One-time code', '0x5ad0…3f18'],
];

export function ProofPath({ className = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let visible = true;
    const apply = () => el.setAttribute('data-paused', String(!visible || document.hidden));
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(([e]) => ((visible = e.isIntersecting), apply())) : null;
    io?.observe(el);
    document.addEventListener('visibilitychange', apply);
    return () => {
      io?.disconnect();
      document.removeEventListener('visibilitychange', apply);
    };
  }, []);

  return (
    <figure ref={ref} className={`pp ${className}`} aria-labelledby="pp-caption">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-labelledby="pp-caption">
        {/* Edges */}
        {levels.slice(0, -1).map((nodes, l) =>
          nodes.map((n, i) => {
            const parent = levels[l + 1][i >> 1];
            const live = i === pathIndex[l];
            return (
              <g key={`e${l}-${i}`}>
                <line x1={n.x} y1={n.y} x2={parent.x} y2={parent.y} stroke="var(--color-line-strong)" strokeWidth="1.25" />
                {live && (
                  <line
                    className="pp-edge-live"
                    style={{ animationDelay: `${l * STEP}s` }}
                    pathLength="60"
                    x1={n.x}
                    y1={n.y}
                    x2={parent.x}
                    y2={parent.y}
                    stroke="var(--color-violet-500)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                )}
              </g>
            );
          })
        )}

        {/* Root to gate */}
        <path
          d={`M${root.x + 9} ${root.y} H${GATE_X}`}
          stroke="var(--color-line-strong)"
          strokeWidth="1.25"
          strokeDasharray="3 5"
          fill="none"
        />
        <path
          className="pp-edge-live"
          style={{ animationDelay: `${(levels.length - 1) * STEP + 0.2}s` }}
          pathLength="60"
          d={`M${root.x + 9} ${root.y} H${GATE_X}`}
          stroke="var(--color-violet-500)"
          strokeWidth="2.5"
          fill="none"
        />

        {/* Nodes */}
        {levels.map((nodes, l) =>
          nodes.map((n, i) => {
            const onPath = i === pathIndex[l];
            const sibling = l < levels.length - 1 && i === (pathIndex[l] ^ 1);
            if (l === 0) {
              const mine = i === MINE;
              return (
                <g key={`n${l}-${i}`}>
                  <rect
                    x={n.x - 16}
                    y={n.y - 10}
                    width="32"
                    height="20"
                    rx="2"
                    fill="#fff"
                    stroke={sibling ? 'var(--color-violet-500)' : 'var(--color-line-strong)'}
                    strokeDasharray={sibling ? '3 3' : undefined}
                  />
                  {mine ? (
                    <rect className="pp-leaf-secret" x={n.x - 11} y={n.y - 4} width="22" height="8" rx="1" fill="var(--color-redact)" />
                  ) : (
                    <rect x={n.x - 9} y={n.y - 2} width="18" height="4" rx="1" fill="var(--color-line)" />
                  )}
                </g>
              );
            }
            return onPath ? (
              <circle
                key={`n${l}-${i}`}
                className="pp-node-live"
                style={{ animationDelay: `${(l - 1) * STEP}s` }}
                cx={n.x}
                cy={n.y}
                r={l === levels.length - 1 ? 9 : 7}
                fill="#fff"
                stroke="var(--color-line-strong)"
                strokeWidth="1.5"
              />
            ) : (
              <circle
                key={`n${l}-${i}`}
                cx={n.x}
                cy={n.y}
                r="7"
                fill="#fff"
                stroke={sibling ? 'var(--color-violet-500)' : 'var(--color-line-strong)'}
                strokeDasharray={sibling ? '3 3' : undefined}
                strokeWidth="1.5"
              />
            );
          })
        )}

        {/* Labels */}
        <text x={root.x} y={root.y - 16} textAnchor="middle" className="font-mono" fontSize="13" fill="var(--color-fg-muted)">
          published root
        </text>
        <text
          x={levels[0][MINE].x}
          y={LEAF_Y + 32}
          textAnchor="middle"
          className="font-sans"
          fontSize="14"
          fontWeight="600"
          fill="var(--color-fg)"
        >
          your entry
        </text>
        <text x={TREE_X0} y={H - 8} className="font-sans" fontSize="13" fill="var(--color-fg-subtle)">
          Member list. Dashed: the path your browser uses
        </text>

        {/* Gate */}
        <g transform={`translate(${GATE_X} 6)`}>
          <rect width={W - GATE_X - 2} height="262" rx="6" fill="#fff" stroke="var(--color-line)" />
          <text x="16" y="32" className="font-display" fontSize="16" fontWeight="700" fill="var(--color-fg)">
            What the gate receives
          </text>
          {ROWS.map(([k, v], i) => (
            <g key={k} transform={`translate(0 ${70 + i * 44})`}>
              <g className="pp-out" style={{ animationDelay: `${i * 0.25}s` }}>
                <line x1="16" x2={W - GATE_X - 20} y1="-18" y2="-18" stroke="var(--color-line)" />
                <text x="16" y="6" className="font-sans" fontSize="13.5" fill="var(--color-fg-muted)">
                  {k}
                </text>
                <text x={W - GATE_X - 20} y="6" textAnchor="end" className="font-mono" fontSize="13" fill="var(--color-fg)">
                  {v}
                </text>
              </g>
            </g>
          ))}
          <g transform="translate(16 206)">
            <g className="pp-out" style={{ animationDelay: '0.9s' }}>
              <rect width={W - GATE_X - 36} height="36" rx="5" fill="var(--color-ok-700)" />
              <text x={(W - GATE_X - 36) / 2} y="23" textAnchor="middle" className="font-sans" fontSize="14.5" fontWeight="600" fill="#fff">
                Access granted
              </text>
            </g>
          </g>
        </g>
      </svg>
      <figcaption id="pp-caption" className="sr-only">
        Your entry on the member list is hidden. The proof shows a path from it to the published root, and the gate receives only the claim,
        the root and a one-time code before granting access.
      </figcaption>
    </figure>
  );
}
