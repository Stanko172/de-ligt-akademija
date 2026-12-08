import { BottomNav, SideNav } from '@/components/Nav';
import { requireMember } from '@/lib/auth';
import { teamById } from '@/lib/teams';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireMember();
  const team = await teamById(profile.team_id);
  return (
    <div className="flex min-h-dvh">
      <SideNav isAdmin={profile.role === 'admin'} name={profile.display_name} team={team?.name} />
      <main className="mx-auto w-full max-w-[920px] flex-1 px-5 pb-32 pt-7 sm:px-6 md:px-10 md:pb-14 md:pt-11">{children}</main>
      <BottomNav />
    </div>
  );
}
