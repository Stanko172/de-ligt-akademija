import { QuestionEditor } from '../../QuestionEditor';
import { PageHeader, SectionTitle } from '../../_components/ui';
import { AiCreate } from './AiCreate';

export default function NovoPitanje() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader back={{ href: '/admin/pitanja', label: 'Baza pitanja' }} title="Novo pitanje" description="Neka ga AI napravi po tvojoj uputi, ili ga upiši sam." />
      <AiCreate />
      <SectionTitle>Ili ručno</SectionTitle>
      <div className="card"><QuestionEditor back="/admin/pitanja" /></div>
    </div>
  );
}
