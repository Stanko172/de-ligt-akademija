'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { askJson, hasAi, MODELS } from '@/lib/ai';
import { learnFromFeedback } from '@/lib/learning';

export async function learnNow(): Promise<{ message: string }> {
  await requireAdmin();
  try {
    const r = await learnFromFeedback();
    revalidatePath('/admin/pamcenje');
    if (!r) return { message: 'AI nije dostupan.' };
    return { message: r.learned ? `Obrađeno ${r.learned} povratnih informacija. ${r.summary}` : r.summary };
  } catch (e) {
    return { message: `Nije uspjelo: ${e instanceof Error ? e.message : 'greška'}` };
  }
}

/** Admin odbacuje pravilo: više se ne koristi i AI ga ne smije ponovno dodati. */
export async function rejectRule(id: number) {
  const { supabase } = await requireAdmin();
  await supabase.from('ai_rules').update({ status: 'rejected' }).eq('id', id);
  revalidatePath('/admin/pamcenje');
}

export async function addRule(rule: string) {
  const { supabase } = await requireAdmin();
  const text = rule.trim().slice(0, 300);
  if (text) await supabase.from('ai_rules').insert({ rule: text });
  revalidatePath('/admin/pamcenje');
}

/** Admin napiše pravilo svojim riječima, AI ga preoblikuje u stilu ostalih pravila (ne sprema ga). */
export async function polishRule(text: string): Promise<{ rule?: string; error?: string }> {
  const { supabase } = await requireAdmin();
  const raw = text.trim().slice(0, 500);
  if (!raw) return { error: 'Napiši što želiš.' };
  if (!hasAi()) return { error: 'AI nije dostupan.' };
  const { data: rules } = await supabase.from('ai_rules').select('rule').eq('status', 'active').order('id').limit(20);
  try {
    const out = await askJson<{ rule: string }>({
      model: MODELS.extract,
      schema: { type: 'object', additionalProperties: false, required: ['rule'], properties: { rule: { type: 'string' } } },
      maxTokens: 600,
      system: `Preoblikuješ adminovu bilješku u jedno pravilo za AI koji piše pitanja za nogometni pub kviz.
Pravilo: jedna kratka, jasna rečenica na hrvatskom, u obliku upute (npr. "Ne pitaj…", "Kad pitaš o…, …"), konkretno, po mogućnosti s primjerom u zagradi, u istom stilu kao postojeća pravila.
Zadrži točno ono što admin želi, ništa ne dodaj ni ne ublaži.`,
      content: `Postojeća pravila (za stil):\n${(rules ?? []).map((r) => `- ${r.rule}`).join('\n') || '(nema)'}\n\nAdminova bilješka:\n${raw}`,
    });
    return { rule: out.rule.trim().slice(0, 300) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'AI nije uspio.' };
  }
}
