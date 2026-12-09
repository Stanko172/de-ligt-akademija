import { redirect } from 'next/navigation';

/** Analitika je sada u Pregledu (kartice). Stara adresa vodi tamo. */
export default function Analitika() {
  redirect('/admin?tab=koristenje');
}
