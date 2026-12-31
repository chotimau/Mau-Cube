import { ComingSoonPanel } from '../components/layout/ComingSoonPanel';
import { CubePanel } from '../components/cube/CubePanel';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { getRoute, hashForRoute } from '../navigation/routes';

const DESIGN_ITEMS = [
  'Two input methods: one face at a time, or the full unfolded net.',
  'Validation of colour counts, pieces and orientations.',
  'Clear messages when a layout is incomplete or not a legal cube.',
  'Named saved designs and automatic work-in-progress (needs local accounts).',
];

/** Own Design section intro with the shared interactive cube. Tools arrive in Phase 5. */
export function DesignPage() {
  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={getRoute('design').label}
        title="Create a cube from your own colours"
        description="Set each sticker yourself, then check that the cube is physically possible before you solve it."
      />

      <div className="section-layout">
        <ComingSoonPanel
          badge="Planned for Phase 5"
          title="Design tools arrive in Phase 5"
          description="This page is the entrance to Own Design. The sticker editor, validation and saving are not part of the current build. The cube stage is available now for view rotation and face turns."
          items={DESIGN_ITEMS}
          actions={
            <Button href={hashForRoute('home')} icon="home">
              Back to Home
            </Button>
          }
        />
        <CubePanel caption="Shared cube stage. Design tools arrive in Phase 5." />
      </div>
    </div>
  );
}
