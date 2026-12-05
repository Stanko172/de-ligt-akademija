import { QuestionEditor } from '../../QuestionEditor';
import { PageHeader } from '../../_components/ui';

export default function NovoPitanje() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader back={{ href: '/admin/pitanja', label: 'Baza pitanja' }} title="Novo pitanje" description="AI ga ocijeni čim ga spremiš." />
      <div className="card"><QuestionEditor back="/admin/pitanja" /></div>
    </div>
  );
}
