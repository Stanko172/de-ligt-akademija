export default function Loading() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[640px] items-center justify-center">
      <span aria-label="Učitavam" className="h-8 w-8 animate-spin rounded-full border-2 border-line-strong border-t-red-text" />
    </div>
  );
}
