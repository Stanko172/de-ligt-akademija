import { Pager, pageParam } from '@/components/Pager';
import { requireAdmin, type Profile } from '@/lib/auth';
import { TOPICS } from '@/lib/topics';
import { updateMember } from '../actions';
import { AddMember, ResetPassword } from './MemberForms';

const PER = 10;

export default async function Clanovi({ searchParams }: { searchParams: Promise<{ str?: string }> }) {
  const page = pageParam((await searchParams).str);
  const { supabase, profile: me } = await requireAdmin();
  const { data, count } = await supabase.from('profiles').select('*', { count: 'exact' }).order('display_name').range(page * PER, page * PER + PER - 1);
  const members = (data ?? []) as Profile[];

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="h-display text-[28px]">Članovi</h1>
        <p className="mt-1 text-[15px] text-muted">Dodaj člana, resetiraj lozinku i dodijeli teme koje pokriva. Nepoznata pitanja iz tih tema idu prvo njemu.</p>
      </div>
      <AddMember />
      <ul className="flex flex-col gap-4">
        {members.map((m) => (
          <li key={m.id} className="card flex flex-col gap-4">
            <form action={updateMember} className="flex flex-col gap-4">
              <input type="hidden" name="id" value={m.id} />
              <div className="flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-2"><span className="label">Ime</span><input name="display_name" defaultValue={m.display_name} className="field w-48" /></label>
                <span className="pb-3 text-[14px] text-muted">@{m.username}{m.must_change_password ? ' · još nije postavio lozinku' : ''}</span>
                {m.id !== me.id && (
                  <label className="flex flex-col gap-2"><span className="label">Uloga</span>
                    <select name="role" defaultValue={m.role} className="field w-36"><option value="member">Član</option><option value="admin">Admin</option></select>
                  </label>
                )}
              </div>
              <fieldset className="flex flex-col gap-2">
                <legend className="label mb-2">Teme koje pokriva</legend>
                <div className="flex flex-wrap gap-2">
                  {TOPICS.map((t) => (
                    <label key={t} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-line-strong px-3 text-[14px] has-[:checked]:border-red-text has-[:checked]:text-red-text">
                      <input type="checkbox" name="focus" value={t} defaultChecked={m.focus_topics.includes(t)} className="accent-red" />{t}
                    </label>
                  ))}
                </div>
              </fieldset>
              <button className="btn-ghost btn-sm self-start">Spremi</button>
            </form>
            <ResetPassword id={m.id} name={m.display_name} />
          </li>
        ))}
      </ul>
      <Pager page={page} total={count ?? 0} perPage={PER} href={(p) => `/admin/clanovi?str=${p}`} />
    </div>
  );
}
