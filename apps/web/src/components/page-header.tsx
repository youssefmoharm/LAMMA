export function PageHeader({ title, intro }: { title: string; intro?: string }) {
  return (
    <header className="pt-10 pb-8 sm:pt-16 sm:pb-12">
      <h1 className="display text-display">{title}</h1>
      {intro && <p className="mt-3 max-w-xl text-lg text-text-muted">{intro}</p>}
    </header>
  );
}
