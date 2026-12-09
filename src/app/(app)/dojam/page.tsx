import { FeedbackForm } from './FeedbackForm';

export const metadata = { title: 'Javi dojam · De Ligt Akademija' };

export default async function Dojam({ searchParams }: { searchParams: Promise<{ od?: string }> }) {
  const { od } = await searchParams;
  const from = od && od.startsWith('/') && !od.startsWith('//') ? od.slice(0, 120) : '/';
  return (
    <div className="mx-auto flex max-w-[520px] flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="h-display text-[28px]">Javi dojam</h1>
        <p className="text-[15px] text-muted">Aplikacija je još u testiranju. Svaka primjedba pomaže – i kratka.</p>
      </div>
      <FeedbackForm from={from} />
    </div>
  );
}
