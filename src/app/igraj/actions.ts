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
  const { getDuel, duelPlays, isRunKind } = await import('@/lib/duels');
  const { createAdminClient } = await import('@/lib/supabase/admin');
  // polling svake 2 s: dvoboj i igre paralelno, bez upita za profil
  const [d, plays, runs] = await Promise.all([
    getDuel(duelId),
    duelPlays(duelId),
    createAdminClient().from('solo_runs').select('user_id,score,current_index,finished_at').eq('duel_id', duelId).then((r) => r.data ?? []),
  ]);
  if (!d || (d.challenger !== profile.id && d.opponent !== profile.id)) return null;
  const view = (uid: string | null) => {
    // run-igre (Preživljavanje, Veze, Viša ili niža…) imaju napredak u solo_runs
    if (isRunKind(d.kind)) {
      const r = runs.find((x) => x.user_id === uid);
      return { played: r?.current_index ?? 0, score: r?.score ?? 0, done: !!r?.finished_at, started: !!r };
    }
    const p = plays.find((x) => x.user_id === uid);
    const sudden = d.status === 'sudden' && !!p?.finished_at;
    const list = ((sudden ? p?.sudden : p?.answers) ?? []) as { verdict?: string }[];
    // raspucavanje: broje se golovi iz raspucavanja; 60 sekundi: bodovi se znaju tek na kraju
    const score = sudden ? list.filter((x) => x.verdict === 'correct').length : p?.score ?? 0;
    const done = sudden ? list.length >= 5 || d.status !== 'sudden' : !!p?.finished_at;
    return { played: list.length, score, done, started: !!p };
  };
  const other = d.challenger === profile.id ? d.opponent : d.challenger;
  return { me: view(profile.id), opp: view(other), status: d.status };
}
