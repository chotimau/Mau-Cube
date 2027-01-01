import { SectionCard } from '../components/ui/SectionCard';
import { CubeFaceArt, CubeNet } from '../components/visuals/CubeVisuals';
import { getRoute, hashForRoute } from '../navigation/routes';

/** Home screen: entrance to the three primary sections. */
export function HomePage() {
  return (
    <div className="page-stack">
      <header className="home-hero">
        <p className="eyebrow">Mau Cube</p>
        <h1 className="home-hero__title">Pick up a cube.</h1>
        <p className="home-hero__lead">
          Build your own colour layout, take on a curated puzzle, or let chance set the scramble.
          All three sections share the same interactive cube.
        </p>
      </header>

      <section className="section-grid" aria-label="Primary sections">
        <SectionCard
          to={hashForRoute('design')}
          title={getRoute('design').label}
          meta="Your colours · Six faces"
          description="Assign a colour to each sticker, one face at a time or on the full unfolded net."
          actionLabel="Start a design"
          visual={
            <span className="visual-stage visual-stage--net">
              <CubeNet />
            </span>
          }
        />
        <SectionCard
          to={hashForRoute('puzzles')}
          title={getRoute('puzzles').label}
          meta="Easy · Medium · Hard"
          description="Choose a fixed scramble from a small curated set and solve it at your own pace."
          actionLabel="Browse puzzles"
          visual={
            <span className="visual-stage">
              <CubeFaceArt variant="puzzle" />
            </span>
          }
        />
        <SectionCard
          to={hashForRoute('scramble')}
          title={getRoute('scramble').label}
          meta="A fresh mix every time"
          description="Generate a new scramble on demand. No difficulty label, no clutter unless you save it."
          actionLabel="Generate a scramble"
          visual={
            <span className="visual-stage">
              <CubeFaceArt variant="scramble" />
            </span>
          }
        />
      </section>

      <p className="home-note">
        The interactive cube is available on each section page. Own Design lets registered sessions
        build, validate, save and solve custom cubes. Puzzles offer curated scrambles with saved
        progress. Random Scramble generates a fresh scramble on demand and lets registered sessions
        save their favourites.
      </p>
    </div>
  );
}
