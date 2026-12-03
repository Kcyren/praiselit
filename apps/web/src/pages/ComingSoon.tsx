import type { ReactNode } from 'react';
import { PageHeader, EmptyState } from '../components/ui';

export function ComingSoon({ title, icon, body }: { title: string; icon: ReactNode; body: string }) {
  return (
    <div className="max-w-3xl mx-auto">
      <PageHeader title={title} />
      <EmptyState icon={icon} title="Coming very soon" body={body} />
    </div>
  );
}
