'use client';

import { useState } from 'react';
import { Avatar } from '@/components/ui';
import { GAMES } from '@/lib/games';
import type { GameBoard } from '@/lib/game-stats';

/** Tko drži rekord ekipe u kojoj igri; klik na igru → top 5 i tvoje mjesto. */
export function Rekorderi({ boards, names, meId }: { boards: GameBoard[]; names: Record<string, string>; meId: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const crowns = new Map<string, number>();
  for (const b of boards) if (b.rows[0] && b.rows[0].value > 0) crowns.set(b.rows[0].user_id, (crowns.get(b.rows[0].user_id) ?? 0) + 1);
  const king = [...crowns.entries()].sort((a, b) => b[1] - a[1])[0];
  const sel = boards.find((b) => b.game === open);
  const meta = sel ? GAMES.find((g) => g.id === sel.game)! : null;
  const myPos = sel ? sel.rows.findIndex((r) => r.user_id === meId) : -1;

  return (
    <div className="flex flex-col gap-3">
      {king && king[1] > 1 && (
        <p className="text-[14px] text-text-soft">👑 Najviše rekorda: <strong className="text-text">{names[king[0]] ?? '?'}</strong> ({king[1]} igara)</p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {boards.map((b) => {
          const g = GAMES.find((x) => x.id === b.game)!;
          const top = b.rows[0] && b.rows[0].value > 0 ? b.rows[0] : null;
          const me = top?.user_id === meId;
          return (
            <button
              key={b.game}
              type="button"
              aria-expanded={open === b.game}
              onClick={() => setOpen(open === b.game ? null : b.game)}
              className={`flex min-h-[76px] flex-col gap-1.5 rounded-[18px] border p-3 text-left transition-colors ${open === b.game ? 'border-red-text bg-red/10' : me ? 'border-[#f2c14e]/40 bg-surface' : 'border-line bg-surface hover:bg-surface-2'}`}
            >
              <span className="flex items-center gap-1.5 text-[13px] font-semibold text-muted"><span aria-hidden>{g.icon}</span><span className="truncate">{g.label}</span></span>
              {top ? (
                <span className="flex items-center gap-2">
                  <Avatar name={names[top.user_id] ?? '?'} size={24} />
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{me ? 'Ti' : names[top.user_id] ?? '?'}</span>
                  <span className="h-display text-[17px] tabular-nums">{top.value}</span>
                </span>
              ) : (
                <span className="text-[13px] text-muted">Još nitko – budi prvi</span>
              )}
            </button>
          );
        })}
      </div>
      {sel && meta && (
        <div className="card animate-enter flex flex-col gap-2 p-4">
          <span className="flex items-baseline justify-between text-[13px] font-semibold text-muted">
            <span>{meta.icon} {meta.label} · {sel.metric === 'rekord' ? 'najbolji rezultat' : 'pobjede u dvobojima'}</span>
            {myPos >= 0 && <span>ti si {myPos + 1}.</span>}
          </span>
          {sel.rows.length ? (
            <ol className="flex flex-col">
              {sel.rows.slice(0, 5).map((r, i) => (
                <li key={r.user_id} className={`flex min-h-10 items-center gap-3 ${r.user_id === meId ? 'font-bold' : ''}`}>
                  <span className="w-5 text-center text-[14px] tabular-nums text-muted">{i === 0 ? '👑' : i + 1}</span>
                  <Avatar name={names[r.user_id] ?? '?'} size={26} />
                  <span className="min-w-0 flex-1 truncate text-[15px]">{r.user_id === meId ? 'Ti' : names[r.user_id] ?? '?'}</span>
                  <span className="h-display text-[17px] tabular-nums">{r.value}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[14px] text-muted">Još nitko nije igrao.</p>
          )}
          {myPos >= 5 && <p className="text-[13px] text-muted">Ti: {sel.rows[myPos].value} ({myPos + 1}. mjesto)</p>}
        </div>
      )}
    </div>
  );
}
