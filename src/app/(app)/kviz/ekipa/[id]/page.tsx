import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ShareButton } from '@/components/ShareButton';
import { PageHeader, SectionTitle } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { canPlay, getTeamQuiz } from '@/lib/team-quiz';
import { siteUrl } from '@/lib/teams';
import { rateQuiz } from '../../actions';

export const dynamic = 'force-dynamic';

export default async function KvizEkipe({ params }: { params: Promise<{ id: string }> }) {
  const { profile } = await requireMember();
  const id = Number((await params).id);
  const { quiz, questions } = await getTeamQuiz(id);
  if (!quiz || (!canPlay(quiz, profile.team_id) && quiz.created_by !== profile.id && profile.role !== 'admin')) notFound();
  const admin = createAdminClient();
  const { data: plays } = await admin.from('team_quiz_plays').select('user_id,score,correct,finished_at').eq('quiz_id', id);
  const ids = [...new Set([...(plays ?? []).map((p) => p.user_id), quiz.created_by].filter(Boolean))] as string[];
  const { data: people } = await admin.from('profiles').select('id,display_name,team_id').in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);
  const teamIds = [...new Set((people ?? []).map((p) => p.team_id).filter(Boolean))] as number[];
  const { data: teamRows } = quiz.visibility === 'public' && teamIds.length ? await admin.from('teams').select('id,name').in('id', teamIds) : { data: [] as { id: number; name: string }[] };
  const teamOf = new Map((people ?? []).map((p) => [p.id, teamRows?.find((t) => t.id === p.team_id)?.name]));
  const { data: rs } = await admin.from('quiz_ratings').select('user_id,value,reported').eq('quiz_id', id);
  const myRating = (rs ?? []).find((r) => r.user_id === profile.id);
  const likes = (rs ?? []).filter((r) => r.value > 0).length;
  const dislikes = (rs ?? []).filter((r) => r.value < 0).length;
  const name = new Map((people ?? []).map((p) => [p.id, p.display_name]));
  const done = (plays ?? []).filter((p) => p.finished_at).sort((a, b) => b.score - a.score || a.finished_at!.localeCompare(b.finished_at!));
  const mine = (plays ?? []).find((p) => p.user_id === profile.id);
  const author = quiz.created_by === profile.id;
  const avg = done.length ? Math.round(done.reduce((s, p) => s + p.correct, 0) / done.length * 10) / 10 : null;

  return (
    <div className="stagger flex flex-col gap-7">
      <PageHeader title={quiz.title} back={{ href: '/kviz/kvizovi', label: 'Kvizovi' }} description={`${quiz.visibility === 'public' ? '🌍 Javni · ' : '👥 Ekipa · '}${quiz.created_by ? `Autor: ${name.get(quiz.created_by) ?? '?'} · ` : ''}${questions.length} pitanja · jedan pokušaj`} />

      <section className="card flex flex-col gap-4 p-6">
        {author ? (
          <>
            <span className="eyebrow">Tvoj kviz</span>
            <p className="text-[17px]">{done.length ? <>Igralo <strong>{done.length}</strong> {done.length === 1 ? 'igrač' : 'igrača'}, prosjek {avg}/{questions.length} točno.</> : 'Još ga nitko nije odigrao.'}</p>
            {(likes > 0 || dislikes > 0) && <p className="text-[14px] text-text-soft">👍 {likes} · 👎 {dislikes}</p>}
            {quiz.hidden_reason && <p className="text-[14px] text-warn">Kviz je skriven iz javnog popisa ({quiz.hidden_reason}). Ekipa ga i dalje vidi.</p>}
            <ShareButton text={`Napravio sam kviz „${quiz.title}” u De Ligt Akademiji. Tko će najbolje?`} url={`${siteUrl()}/kviz/ekipa/${id}`} label="Javi ekipi" />
          </>
        ) : mine?.finished_at ? (
          <>
            <span className="eyebrow text-ok">✓ Odigrano</span>
            <p className="h-display text-[34px] leading-none">{mine.score} <span className="text-[18px] text-muted">b · {mine.correct}/{questions.length}</span></p>
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <span className="mr-auto text-[14px] text-text-soft">{myRating ? 'Hvala na ocjeni!' : 'Kako ti se svidio?'}</span>
              <form action={rateQuiz.bind(null, id, 1, false)}><button aria-label="Sviđa mi se" aria-pressed={myRating?.value === 1} className={`btn-ghost btn-sm ${myRating?.value === 1 ? 'border-ok bg-ok/15' : ''}`}>👍 {likes || ''}</button></form>
              <form action={rateQuiz.bind(null, id, -1, false)}><button aria-label="Ne sviđa mi se" aria-pressed={myRating?.value === -1} className={`btn-ghost btn-sm ${myRating?.value === -1 ? 'border-red bg-red/15' : ''}`}>👎 {dislikes || ''}</button></form>
            </div>
            {quiz.visibility === 'public' && !myRating?.reported && (
              <form action={rateQuiz.bind(null, id, -1, true)}><button className="text-[12px] text-muted underline">Prijavi kviz (netočno ili neprimjereno)</button></form>
            )}
          </>
        ) : (
          <>
            <span className="eyebrow">Spreman?</span>
            <p className="text-[15px] text-text-soft">Sat teče po pitanju, brži točan odgovor nosi više bodova.</p>
            <Link href={`/igraj/kviz/${id}`} className="btn-primary">{mine ? 'Nastavi' : 'Igraj'}</Link>
          </>
        )}
      </section>

      {(done.length > 0 && (author || mine?.finished_at)) && (
        <section className="flex flex-col gap-3">
          <SectionTitle count={done.length}>Ljestvica</SectionTitle>
          <ol className="card flex flex-col p-0">
            {done.map((p, i) => (
              <li key={p.user_id} className={`flex min-h-[50px] items-center gap-3 border-b border-line px-4 py-2 last:border-b-0 ${p.user_id === profile.id ? 'bg-red/8' : ''}`}>
                <span className="w-6 text-[15px] font-bold text-muted">{i + 1}.</span>
                <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-[15px] font-semibold">{name.get(p.user_id) ?? '?'}</span>{teamOf.get(p.user_id) && <span className="truncate text-[12px] text-muted">{teamOf.get(p.user_id)}</span>}</span>
                <span className="text-[13px] text-muted">{p.correct}/{questions.length}</span>
                <span className="w-12 text-right text-[15px] font-bold tabular-nums">{p.score}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
