import { requireAdmin } from '@/lib/auth';
import { AdminNav } from './AdminNav';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="min-h-dvh lg:flex">
      <AdminNav />
      <main className="mx-auto w-full max-w-[1040px] flex-1 px-5 pb-16 pt-6 lg:px-10 lg:pt-10">{children}</main>
    </div>
  );
}
