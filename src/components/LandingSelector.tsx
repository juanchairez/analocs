import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  CelestialBodyId,
  PLANETARY_OVERVIEWS,
  PlanetarySite,
} from '../data/analocsDatabase';
import { PlanetaryViewport } from '../three/PlanetaryViewport';

interface LandingSelectorProps {
  planetarySites: PlanetarySite[];
  onSelectBody: (body: CelestialBodyId) => void;
}

export const LandingSelector: React.FC<LandingSelectorProps> = ({
  planetarySites,
  onSelectBody,
}) => {
  const [hoveredBody, setHoveredBody] = useState<CelestialBodyId | null>(null);

  const bodies: CelestialBodyId[] = ['moon', 'mars'];

  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-6 py-8 md:py-10">
      {/* Minimal Presentation Heading */}
      <div className="flex items-baseline justify-between border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
          Planetary Target
        </h1>
      </div>

      {/* Two Interactive 3D Model Selector Cards: Moon & Mars */}
      <section
        aria-label="Planetary destination 3D selectors"
        className="grid grid-cols-1 gap-6 lg:grid-cols-2"
      >
        {bodies.map((bodyId) => {
          const info = PLANETARY_OVERVIEWS[bodyId];
          const bodySites = planetarySites.filter((s) => s.body === bodyId);
          const isHovered = hoveredBody === bodyId;

          return (
            <button
              key={bodyId}
              type="button"
              onClick={() => onSelectBody(bodyId)}
              onMouseEnter={() => setHoveredBody(bodyId)}
              onMouseLeave={() => setHoveredBody(null)}
              className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 ${
                isHovered
                  ? 'border-violet-600 bg-white shadow-sm'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              {/* Live Interactive 3D Globe Stage */}
              <div className="relative h-[380px] w-full bg-[#04070f] sm:h-[430px]">
                <PlanetaryViewport body={bodyId} mode="button" />

                <div className="pointer-events-none absolute bottom-4 right-4 inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#070B14]/85 px-3 py-1.5 text-xs font-semibold text-white transition-colors group-hover:border-violet-400/70 group-hover:text-violet-200">
                  <span>Explore</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                </div>
              </div>

              {/* Minimal Card Footer */}
              <div className="flex items-baseline justify-between gap-4 px-5 py-4">
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  {info.name}
                </h2>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {info.cycleDays}d Cycle · {bodySites.length} Sites
                </span>
              </div>
            </button>
          );
        })}
      </section>
    </main>
  );
};
