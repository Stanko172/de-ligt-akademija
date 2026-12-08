import { LiveProvider } from '@/components/LiveProvider';
import { BottomNav, SideNav } from '@/components/Nav';
import { requireMember } from '@/lib/auth';
import { channelName } from '@/lib/live';
import { teamById } from '@/lib/teams';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireMember();
  const team = await teamById(profile.team_id);
  return (
    <LiveProvider channel={team ? channelName('team', team.id) : null} me={{ id: profile.id, name: profile.display_name }}>
      <div className="flex min-h-dvh">
        <SideNav isAdmin={profile.role === 'admin'} name={profile.display_name} team={team?.name} />
        <main className="mx-auto w-full max-w-[920px] flex-1 px-5 pb-32 pt-7 sm:px-6 md:px-10 md:pb-14 md:pt-11">{children}</main>
        <BottomNav />
      </div>
    </LiveProvider>
  );
}
