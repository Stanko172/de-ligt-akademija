import { PageHeader } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { createTeamQuiz } from '../actions';

export default async function NoviKviz({ searchParams }: { searchParams: Promise<{ greska?: string }> }) {
  await requireMember();
  const { greska } = await searchParams;
  return (
    <div className="flex max-w-[560px] flex-col gap-6">
      <PageHeader title="Novi kviz za ekipu" back={{ href: '/kviz', label: 'Kviz' }} description="Složi 3–15 pitanja: otvoreno, ABC, nabrajanje ili slika. Prije objave AI provjeri činjenice." />
      <form action={createTeamQuiz} className="card flex flex-col gap-4">
        <label className="flex flex-col gap-2 text-[14px] text-muted">
          Naslov
          <input name="title" required maxLength={80} placeholder="npr. Kultni igrači Serie A 2000-ih" className="field min-h-[54px] bg-bg" />
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[14px] text-muted">Tko ga vidi?</legend>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex cursor-pointer flex-col gap-1 rounded-[14px] border border-line-strong p-3 has-[:checked]:border-red-text has-[:checked]:bg-red/10">
              <input type="radio" name="visibility" value="team" defaultChecked className="sr-only" />
              <span className="text-[15px] font-semibold">👥 Samo ekipa</span>
              <span className="text-[12px] text-muted">Interno, za vašu ekipu</span>
            </label>
            <label className="flex cursor-pointer flex-col gap-1 rounded-[14px] border border-line-strong p-3 has-[:checked]:border-red-text has-[:checked]:bg-red/10">
              <input type="radio" name="visibility" value="public" className="sr-only" />
              <span className="text-[15px] font-semibold">🌍 Javno</span>
              <span className="text-[12px] text-muted">Svi igrači svih ekipa</span>
            </label>
          </div>
        </fieldset>
        {greska && <p role="alert" className="text-[14px] text-red-text">Upiši naslov kviza.</p>}
        <button className="btn-primary">Dalje – dodaj pitanja</button>
      </form>
    </div>
  );
}
