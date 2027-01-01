import { ComingSoonPanel } from '../components/layout/ComingSoonPanel';
import { CubePanel } from '../components/cube/CubePanel';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { getRoute, hashForRoute } from '../navigation/routes';

const SCRAMBLE_ITEMS = [
  'A new random scramble whenever you ask for one.',
  'No difficulty category: easy and hard mixes both appear.',
  'Manual solving, or automatic solving once the solver is ready.',
  'Reset to the original scramble at any time.',
  'Optional saving with a custom name (needs local accounts).',
];

/** Random Scramble section intro with the shared interactive cube. Generation arrives in a later phase. */
export function ScramblePage() {
  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={getRoute('scramble').label}
        title="A fresh scramble, on demand"
        description="Let chance mix the cube. A new scramble replaces the current one unless you choose to save it."
      />

      <div className="section-layout">
        <ComingSoonPanel
          badge="Planned for a later phase"
          title="Scramble generation arrives later"
          description="This page is the entrance to Random Scramble. Generating, resetting and saving scrambles are not part of the current build. The cube stage is available now for view rotation and face turns."
          items={SCRAMBLE_ITEMS}
          actions={
            <>
              <Button href={hashForRoute('home')} variant="primary" icon="home">
                Back to Home
              </Button>
              <Button href={hashForRoute('puzzles')} variant="secondary">
                View Puzzles
              </Button>
            </>
          }
        />
        <CubePanel caption="Shared cube stage. Scramble generation arrives later." />
      </div>
    </div>
  );
}
