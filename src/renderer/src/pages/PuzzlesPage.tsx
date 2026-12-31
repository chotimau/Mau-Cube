import { ComingSoonPanel, Showcase } from '../components/layout/ComingSoonPanel';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { CubeFaceArt } from '../components/visuals/CubeVisuals';
import { getRoute, hashForRoute } from '../navigation/routes';

const PUZZLE_ITEMS = [
  'Easy, Medium and Hard categories with fixed scrambles.',
  'A small visual preview for every puzzle.',
  'Manual solving, or automatic solving once the cube engine is ready.',
  'Partial progress saving and restoring the original scramble (needs local accounts).',
];

/** Puzzles section intro. Puzzle content and progress are built in Phase 6. */
export function PuzzlesPage() {
  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={getRoute('puzzles').label}
        title="Pick a puzzle by difficulty"
        description="Predefined scrambles are grouped by how they feel to solve, not by move count. Each puzzle keeps its original configuration."
      />

      <div className="section-layout">
        <ComingSoonPanel
          badge="Planned for Phase 6"
          title="Puzzle library arrives in Phase 6"
          description="This page is the entrance to Puzzles. The predefined scrambles, previews and progress tracking are not part of the current build."
          items={PUZZLE_ITEMS}
          actions={
            <>
              <Button href={hashForRoute('home')} variant="primary" icon="home">
                Back to Home
              </Button>
              <Button href={hashForRoute('scramble')} variant="secondary">
                View Random Scramble
              </Button>
            </>
          }
        />
        <Showcase caption="Sample preview of a scrambled face">
          <div className="showcase__stack">
            <CubeFaceArt variant="puzzle" size="lg" />
            <div className="difficulty-preview" aria-hidden="true">
              <span className="difficulty difficulty--easy">Easy</span>
              <span className="difficulty difficulty--medium">Medium</span>
              <span className="difficulty difficulty--hard">Hard</span>
            </div>
          </div>
        </Showcase>
      </div>
    </div>
  );
}
