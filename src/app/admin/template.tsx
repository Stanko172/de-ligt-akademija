/** Svaka stranica uđe s laganim pomakom prema gore. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-enter">{children}</div>;
}
