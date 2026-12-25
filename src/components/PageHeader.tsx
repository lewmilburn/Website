import type { ComponentChildren } from 'preact';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  children?: ComponentChildren;
}

// The -mt classes cancel <main>'s responsive top padding (p-std), so the title always has the same
// space above and below it: py-8 on every screen size.
export function PageHeader({ title, subtitle, children }: PageHeaderProps) {
  return (
    <header className="-mt-2 py-8 text-center sm:-mt-4 md:-mt-6 lg:-mt-10">
      <h1 className={subtitle || children ? undefined : 'pb-0'}>{title}</h1>
      {subtitle && <p className="txt-3xl font-heading text-neutral-400">{subtitle}</p>}
      {children}
    </header>
  );
}
