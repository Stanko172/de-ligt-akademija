import Link from 'next/link';
import { QuestionEditor } from '../../QuestionEditor';

export default function NovoPitanje() {
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/pitanja" className="text-[14px] text-muted">← Baza pitanja</Link>
      <h1 className="h-display text-[26px]">Novo pitanje</h1>
      <QuestionEditor back="/admin/pitanja" />
    </div>
  );
}
