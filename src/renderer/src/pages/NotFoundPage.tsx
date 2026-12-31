import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { hashForRoute } from '../navigation/routes';

/** Shown when the hash does not match any known route. */
export function NotFoundPage() {
  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="Not found"
        title="This page does not exist"
        description="The address does not match a Mau Cube section. Choose a section from the sidebar, or go back to Home."
      />
      <div>
        <Button href={hashForRoute('home')} variant="primary" icon="home">
          Back to Home
        </Button>
      </div>
    </div>
  );
}
