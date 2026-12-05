import { Pager, pageParam } from '@/components/Pager';
import { requireAdmin, type Profile } from '@/lib/auth';
import { TOPICS } from '@/lib/topics';
import { updateMember } from '../actions';
import { AddMember, ResetPassword } from './MemberForms';
import { PageHeader, Pill, SectionTitle } from '../_components/ui';

const PER = 10;

export default async function Clanovi({ searchParams }: { searchParams: Promise<{ str?: string }> }) {
  const page = pageParam((await searchParams).str);
  const { supabase, profile: me } = await requireAdmin();
  const { data, count } = await supabase.from('profiles').select('*', { count: 'exact' }).order('display_name').range(page * PER, page * PER + PER - 1);
  const members = (data ?? []) as Profile[];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Članovi" description="Dodaj člana, resetiraj lozinku i dodijeli teme koje pokriva. Nepoznata pitanja iz tih tema idu prvo njemu." />
      <section className="flex flex-col gap-3">
        <SectionTitle>Novi član</SectionTitle>
        <AddMember />
      </section>
      <section className="flex flex-col gap-3">
        <SectionTitle count={count ?? 0}>Ekipa</SectionTitle>
        <ul className="flex flex-col gap-3">
          {members.map((m) => (
            <li key={m.id} className="card flex flex-col gap-4">
              <form id={`m-${m.id}`} action={updateMember} className="flex flex-col gap-4">
                <input type="hidden" name="id" value={m.id} />
                <div className="flex flex-wrap items-center gap-3">
                  <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[16px] font-bold text-text-soft">{m.display_name.charAt(0).toUpperCase()}</span>
                  <input name="display_name" defaultValue={m.display_name} aria-label="Ime" className="min-h-11 w-44 rounded-[10px] border border-transparent bg-transparent px-2 text-[17px] font-semibold hover:border-line-strong focus:border-red-text focus:outline-none" />
                  <span className="text-[14px] text-muted">@{m.username}</span>
                  {m.role === 'admin' && <Pill tone="info">Admin</Pill>}
                  {m.must_change_password && <Pill tone="warn">Još nije postavio lozinku</Pill>}
                  {m.id !== me.id && (
                    <select name="role" defaultValue={m.role} aria-label="Uloga" className="ml-auto min-h-10 rounded-[10px] border border-line-strong bg-bg px-3 text-[14px]">
                      <option value="member">Član</option>
                      <option value="admin">Admin</option>
                    </select>
                  )}
                </div>
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 text-[13px] text-muted">Teme koje pokriva</legend>
                  <div className="flex flex-wrap gap-2">
                    {TOPICS.map((t) => (
                      <label key={t} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-full border border-line-strong px-3 text-[13px] text-text-soft transition-colors has-[:checked]:border-red-text has-[:checked]:bg-red/10 has-[:checked]:text-text has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-red-text">
                        <input type="checkbox" name="focus" value={t} defaultChecked={m.focus_topics.includes(t)} className="sr-only" />{t}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </form>
              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <button form={`m-${m.id}`} className="btn-primary btn-xs">Spremi</button>
                <ResetPassword id={m.id} name={m.display_name} />
              </div>
            </li>
          ))}
        </ul>
        <Pager page={page} total={count ?? 0} perPage={PER} href={(p) => `/admin/clanovi?str=${p}`} />
      </section>
    </div>
  );
}
