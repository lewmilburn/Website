import { Icon } from '../components/Icon';
import { PageHeader } from '../components/PageHeader';
import { TopBar } from '../components/TopBar';

export function NotFound({ onMenuClick }: { onMenuClick: () => void }) {
  return (
    <>
      <TopBar onMenuClick={onMenuClick} />
      <main className="p-std">
        <PageHeader title="Page not found" subtitle="That page doesn't exist." />
        <div className="flex justify-center pb-8">
          <a href="/" className="button card-content txt-2xl no-underline">
            <Icon name="fa-house" /> Back to home
          </a>
        </div>
      </main>
    </>
  );
}
