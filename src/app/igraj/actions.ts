'use server';

import { revalidatePath } from 'next/cache';
import { getMe, getMyId } from '@/lib/auth';
import { answerDailyQuestion, openDailyQuestion } from '@/lib/daily-quiz';
import { answerDuelQuestion, openDuelQuestion } from '@/lib/duels';
import { answerTeamQuizQuestion, openTeamQuizQuestion } from '@/lib/team-quiz';

/** Kad igra završi, zapamćene stranice (rezultati, ljestvice) se osvježe. */
function fresh<T extends { finished?: boolean } | null>(r: T): T {
  if (r?.finished) {
    revalidatePath('/', 'layout');
  }
  return r;
}

async function myId() {
  const id = await getMyId();
  if (!id) throw new Error('Nisi prijavljen');
  return id;
}

async function me() {
  const m = await getMe();
  if (!m) throw new Error('Nisi prijavljen');
  return m;
}

export async function openDaily(index: number) {
  const { profile } = await me();
  return openDailyQuestion(profile.id, profile.team_id, index);
}

export async function answerDaily(index: number, typed: string, slots?: string[]) {
  return fresh(await answerDailyQuestion(await myId(), index, typed, slots));
}

export async function openDuel(duelId: number, index: number) {
  return openDuelQuestion(await myId(), duelId, index);
}

export async function answerDuel(duelId: number, index: number, typed: string, slots?: string[]) {
  return fresh(await answerDuelQuestion(await myId(), duelId, index, typed, slots));
}

export async function openTeamQuiz(quizId: number, index: number) {
  const { profile } = await me();
  return openTeamQuizQuestion(profile.id, profile.team_id, quizId, index);
}

export async function answerTeamQuiz(quizId: number, index: number, typed: string, slots?: string[]) {
  const { profile } = await me();
  return fresh(await answerTeamQuizQuestion(profile.id, profile.team_id, quizId, index, typed, slots));
}

/** Stanje igre uživo: koliko je tko odigrao i koliko golova (za traku tijekom igre). */
export async function liveStatus(duelId: number) {
  const id = await myId();
  const profile = { id };
  const { getDuel, duelPlays } = await import('@/lib/duels');
  // polling svake 2 s: dvoboj i igre paralelno, bez upita za profil
  const [d, plays] = await Promise.all([getDuel(duelId), duelPlays(duelId)]);
  if (!d || (d.challenger !== profile.id && d.opponent !== profile.id)) return null;
  const view = (uid: string | null) => {
    const p = plays.find((x) => x.user_id === uid);
    const answers = (p?.answers ?? []) as { verdict?: string }[];
    return { played: answers.length, score: p?.score ?? 0, done: !!p?.finished_at };
  };
  const other = d.challenger === profile.id ? d.opponent : d.challenger;
  return { me: view(profile.id), opp: view(other), status: d.status };
}
