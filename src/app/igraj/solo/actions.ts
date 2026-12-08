'use server';

import { redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { bingoMove, bingoView, chainMove, chainView, holGuess, holView, oddPick, oddView, orderSubmit, orderView, vezeTry, vezeView } from '@/lib/minigames';
import { answerSurvival, careerGuess, careerReveal, careerView, lineupFinish, lineupStart, lineupTry, lineupView, openSurvival, SOLO_GAMES, startSolo, type SoloGame } from '@/lib/solo';

export async function startSoloGame(game: SoloGame) {
  const { profile } = await requireMember();
  if (!SOLO_GAMES.includes(game)) redirect('/igre');
  const r = await startSolo(profile.id, profile.team_id, game);
  if (r.error || !r.id) redirect(`/igre?greska=${encodeURIComponent(r.error ?? 'Nije uspjelo.')}`);
  redirect(`/igraj/solo/${r.id}`);
}

const me = async () => (await requireMember()).profile.id;

export async function survivalOpen(runId: number, _i: number) { return openSurvival(await me(), runId); }
export async function survivalAnswer(runId: number, i: number, typed: string, slots?: string[]) { return answerSurvival(await me(), runId, i, typed, slots); }
export async function careerGet(runId: number) { return careerView(await me(), runId); }
export async function careerMore(runId: number, i: number) { return careerReveal(await me(), runId, i); }
export async function careerTry(runId: number, i: number, typed: string) { return careerGuess(await me(), runId, i, typed); }
export async function lineupGet(runId: number) { return lineupView(await me(), runId); }
export async function lineupGo(runId: number) { return lineupStart(await me(), runId); }
export async function lineupType(runId: number, typed: string) { return lineupTry(await me(), runId, typed.slice(0, 80)); }
export async function lineupEnd(runId: number) { return lineupFinish(await me(), runId); }

// Viša ili niža, Redoslijed, Uljez, Veze
export async function holGet(runId: number) { return holView(await me(), runId); }
export async function holTry(runId: number, i: number, g: 'vise' | 'manje' | 'isteklo') { return holGuess(await me(), runId, i, g); }
export async function orderGet(runId: number) { return orderView(await me(), runId); }
export async function orderSend(runId: number, round: number, order: number[]) { return orderSubmit(await me(), runId, round, order.map(Number).slice(0, 4)); }
export async function oddGet(runId: number) { return oddView(await me(), runId); }
export async function oddTry(runId: number, i: number, pick: number) { return oddPick(await me(), runId, i, Number(pick)); }
export async function vezeGet(runId: number) { return vezeView(await me(), runId); }
export async function vezeSend(runId: number, picks: string[]) { return vezeTry(await me(), runId, picks.map(String).slice(0, 4)); }
export async function bingoGet(runId: number) { return bingoView(await me(), runId); }
export async function bingoPlay(runId: number, pos: number, cell: number) { return bingoMove(await me(), runId, Number(pos), Number(cell)); }
export async function chainGet(runId: number) { return chainView(await me(), runId); }
export async function chainPlay(runId: number, round: number, typed: string) { return chainMove(await me(), runId, Number(round), String(typed).slice(0, 60)); }
