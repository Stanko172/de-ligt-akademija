import 'server-only';
import { createAdminClient } from './supabase/admin';

/**
 * Pravilo: AI nikad ne mijenja ono što ekipa vidi bez admina.
 * - nacrt (ili arhiva) se smije mijenjati izravno, ali se nikad sam ne pušta u trening;
 * - aktivno ili prijavljeno pitanje dobije PRIJEDLOG (pending_edit) – admin ga odobri ili odbije.
 */
export type ProposalKind = 'edit' | 'archive' | 'publish';
export type ProposalSource = 'admin_ai' | 'flag' | 'editor' | 'upgrade';
export type Proposal = {
  kind: ProposalKind;
  /** polja koja se upišu kad admin odobri (kod archive/publish samo status) */
  patch: Record<string, unknown>;
  note: string;
  source: ProposalSource;
  at: string;
  before: { prompt: string; answer: string; format: string };
};

type Q = { id: number; status: string; prompt: string; answer: string; format: string };

/** Polja koja AI nikad ne smije sam postaviti na nacrtu (to bi bilo puštanje u trening). */
const PUBLISH_KEYS = ['status', 'published_at'];

/** Što se pamti da se odobrena izmjena može vratiti. */
const SNAP_COLS = 'prompt,answer,accepted,explanation,options,correct_option,list_items,lineup,status,quality,format,source_url,source_label,image_url';

export const isLive = (status: string) => status === 'active' || status === 'flagged';

/**
 * AI želi promijeniti pitanje. Vraća 'applied' (nacrt, izmijenjeno) ili 'proposed' (čeka admina).
 * Kod nacrta se 'publish' ignorira, a 'archive' se odmah primijeni (micanje nacrta nikome ne smeta).
 */
export async function aiChange(
  q: Q,
  change: { kind: ProposalKind; patch?: Record<string, unknown>; note: string; source: ProposalSource; previous?: Record<string, unknown> },
): Promise<'applied' | 'proposed' | 'ignored'> {
  const admin = createAdminClient();
  const patch = change.patch ?? {};
  if (!isLive(q.status)) {
    if (change.kind === 'publish') return 'ignored';
    if (change.kind === 'archive') {
      await admin.from('questions').update({ ...patch, status: 'archived', ...(change.previous ? { previous_version: change.previous } : {}) }).eq('id', q.id);
      return 'applied';
    }
    const safe = Object.fromEntries(Object.entries(patch).filter(([k]) => !PUBLISH_KEYS.includes(k)));
    await admin.from('questions').update({ ...safe, ...(change.previous ? { previous_version: change.previous } : {}) }).eq('id', q.id);
    return 'applied';
  }
  const proposal: Proposal = {
    kind: change.kind,
    patch: change.kind === 'archive' ? { ...patch, status: 'archived' } : change.kind === 'publish' ? { ...patch, status: 'active' } : patch,
    note: change.note.slice(0, 600),
    source: change.source,
    at: new Date().toISOString(),
    before: { prompt: q.prompt, answer: q.answer, format: q.format },
  };
  await admin.from('questions').update({ pending_edit: proposal }).eq('id', q.id);
  return 'proposed';
}

/** Admin odobri prijedlog: izmjena se upiše, stara verzija se pamti (može se vratiti). */
export async function approveProposal(id: number) {
  const admin = createAdminClient();
  const { data: q } = await admin.from('questions').select(`${SNAP_COLS},pending_edit`).eq('id', id).maybeSingle();
  const p = q?.pending_edit as Proposal | null | undefined;
  if (!q || !p) return false;
  const { pending_edit: _p, ...snap } = q as Record<string, unknown>;
  void _p;
  const goesLive = p.patch.status === 'active';
  await admin
    .from('questions')
    .update({ ...p.patch, ...(goesLive ? { published_at: new Date().toISOString() } : {}), previous_version: snap, pending_edit: null })
    .eq('id', id);
  return true;
}

/** Admin odbije prijedlog: pitanje ostaje kakvo jest. Odbijeni prijedlog urednika znači „dobro je” (da ga ne predlaže opet). */
export async function rejectProposal(id: number) {
  const admin = createAdminClient();
  const { data: q } = await admin.from('questions').select('pending_edit').eq('id', id).maybeSingle();
  const p = q?.pending_edit as Proposal | null | undefined;
  if (!p) return false;
  const quality = p.source === 'editor' || p.source === 'upgrade' ? { quality: { verdict: 'ok', note: 'Admin odbio AI prijedlog – pitanje ostaje kakvo jest.', checked_at: new Date().toISOString() } } : {};
  await admin.from('questions').update({ pending_edit: null, ...quality }).eq('id', id);
  return true;
}
