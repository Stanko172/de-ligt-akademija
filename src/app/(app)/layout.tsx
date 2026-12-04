import { BottomNav, SideNav } from '@/components/Nav';
import { requireMember } from '@/lib/auth';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireMember();
  return (
    <div className="flex min-h-dvh">
      <SideNav isAdmin={profile.role === 'admin'} name={profile.display_name} />
      <main className="mx-auto w-full max-w-[720px] flex-1 px-6 pb-32 pt-8 md:pb-12 md:pt-12">{children}</main>
      <BottomNav />
    </div>
  );
}
