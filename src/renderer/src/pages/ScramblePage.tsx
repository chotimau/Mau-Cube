import { ComingSoonPanel, Showcase } from '../components/layout/ComingSoonPanel';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { CubeFaceArt } from '../components/visuals/CubeVisuals';
import { getRoute, hashForRoute } from '../navigation/routes';

const SCRAMBLE_ITEMS = [
  'A new random scramble whenever you ask for one.',
  'No difficulty category: easy and hard mixes both appear.',
  'Manual solving, or automatic solving once the cube engine is ready.',
  'Reset to the original scramble at any time.',
  'Optional saving with a custom name (needs local accounts).',
];

/** Random Scramble section intro. Generation is built in Phase 6. */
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
          badge="Planned for Phase 6"
          title="Scramble generation arrives in Phase 6"
          description="This page is the entrance to Random Scramble. Generating, resetting and saving scrambles are not part of the current build."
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
        <Showcase caption="Sample preview of one scrambled face">
          <CubeFaceArt variant="scramble" size="lg" />
        </Showcase>
      </div>
    </div>
  );
}
