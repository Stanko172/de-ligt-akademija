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
        {greska && <p role="alert" className="text-[14px] text-red-text">Upiši naslov kviza.</p>}
        <button className="btn-primary">Dalje – dodaj pitanja</button>
      </form>
    </div>
  );
}
