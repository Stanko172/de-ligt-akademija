'use server';

import { redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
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
