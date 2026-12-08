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
