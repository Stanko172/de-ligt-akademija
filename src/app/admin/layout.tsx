import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { AdminNav } from './AdminNav';
import { AutoCalibrate } from './AutoCalibrate';
import { pendingCalibration } from '@/lib/calibrate';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { supabase } = await requireAdmin();
  // brojke uz izbornik: što čeka tvoj pogled
  const [{ count: flags }, { count: drafts }, { count: proposals }, { count: gameDrafts }, { count: feedback }, calib] = await Promise.all([
    supabase.from('question_flags').select('id', { count: 'exact', head: true }).not('ai_action', 'is', null).is('reviewed_at', null),
    supabase.from('questions').select('id', { count: 'exact', head: true }).eq('status', 'draft'),
    supabase.from('questions').select('id', { count: 'exact', head: true }).not('pending_edit', 'is', null),
    // skice igara korisniku nisu vidljive (pravila pristupa) – broji ih server nakon provjere da je admin
    createAdminClient().from('game_items').select('id', { count: 'exact', head: true }).eq('status', 'draft'),
    createAdminClient().from('feedback').select('id', { count: 'exact', head: true }).is('seen_at', null),
    pendingCalibration(),
  ]);
  return (
    <div className="min-h-dvh lg:flex">
      <AdminNav counts={{ flags: flags ?? 0, drafts: (drafts ?? 0) + (proposals ?? 0), games: gameDrafts ?? 0, feedback: feedback ?? 0 }} />
      <AutoCalibrate pending={calib.questions + calib.items} />
      <main className="mx-auto w-full max-w-[980px] flex-1 px-5 pb-20 pt-6 lg:px-12 lg:pt-10">{children}</main>
    </div>
  );
}
