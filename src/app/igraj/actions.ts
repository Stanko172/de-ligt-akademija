'use server';

import { getMe } from '@/lib/auth';
import { answerDailyQuestion, openDailyQuestion } from '@/lib/daily-quiz';
import { answerDuelQuestion, openDuelQuestion } from '@/lib/duels';
import { answerTeamQuizQuestion, openTeamQuizQuestion } from '@/lib/team-quiz';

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
  const { profile } = await me();
  return answerDailyQuestion(profile.id, index, typed, slots);
}

export async function openDuel(duelId: number, index: number) {
  const { profile } = await me();
  return openDuelQuestion(profile.id, duelId, index);
}

export async function answerDuel(duelId: number, index: number, typed: string, slots?: string[]) {
  const { profile } = await me();
  return answerDuelQuestion(profile.id, duelId, index, typed, slots);
}

export async function openTeamQuiz(quizId: number, index: number) {
  const { profile } = await me();
  return openTeamQuizQuestion(profile.id, profile.team_id, quizId, index);
}

export async function answerTeamQuiz(quizId: number, index: number, typed: string, slots?: string[]) {
  const { profile } = await me();
  return answerTeamQuizQuestion(profile.id, profile.team_id, quizId, index, typed, slots);
}

/** Stanje igre uživo: koliko je tko odigrao i koliko golova (za traku tijekom igre). */
export async function liveStatus(duelId: number) {
  const { profile } = await me();
  const { getDuel, duelPlays } = await import('@/lib/duels');
  const d = await getDuel(duelId);
  if (!d || (d.challenger !== profile.id && d.opponent !== profile.id)) return null;
  const plays = await duelPlays(duelId);
  const view = (uid: string | null) => {
    const p = plays.find((x) => x.user_id === uid);
    const answers = (p?.answers ?? []) as { verdict?: string }[];
    return { played: answers.length, score: p?.score ?? 0, done: !!p?.finished_at };
  };
  const other = d.challenger === profile.id ? d.opponent : d.challenger;
  return { me: view(profile.id), opp: view(other), status: d.status };
}
