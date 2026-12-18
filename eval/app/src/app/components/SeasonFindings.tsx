// React
import { useEffect, useState } from "react";

// Router
import { Link } from "react-router";

// Hooks
import { useAppSelector } from "~/lib/store/hooks";

// Client
import { GetBand, GetNear } from "~/lib/client";

// Layers
import { RESULT_ORDER } from "~/lib/layers";

// Format
import { percent, share } from "~/lib/percent";

// Components
import { Status } from "./Status";
import { Section } from "./Section";

// Types
import type { BandFinding, NearFinding, Region } from "~/lib/types";

type ProgramSeason = {
  region: Region;
  near: NearFinding | null;
  band: BandFinding | null;
};

const LAYERS = ["target", "radar", "echoFreeze", "cloudBase", "liquid"];

const layerName = (key: string) =>
  RESULT_ORDER.find((layer) => layer.key === key)?.legend.name ?? key;

/** A layer's inside count over the releases it was measured on, or null. */
function inside(near: NearFinding | null, key: string) {
  const stats = near?.layers[key];
  return stats && stats.n > 0 ? stats : null;
}

function cell(near: NearFinding | null, key: string) {
  const stats = inside(near, key);
  return stats
    ? `${stats.inside}/${stats.n} (${share(stats.inside, stats.n)})`
    : "—";
}

/**
 * The season across every program — the tables `docs/EVALUATION.md` prints.
 *
 * **A program's page is one program's season; this page is all of them.** The
 * findings live under each program because a season is one operator's dataset,
 * but the evaluation is read across the five, and `/findings` is the address
 * that reading has. The counts are the ones each program's own page reads, so
 * the two cannot disagree, and the season row adds them up.
 *
 * The radiosonde overlap for the season is the mean of the program figures,
 * one vote each, as `EVALUATION.md` states it. Its ascent count reads each
 * site-morning once, so it is not the sum of the program rows.
 */
export const SeasonFindings = () => {
  const all = useAppSelector((state) => state.regions.all);
  const regionsError = useAppSelector((state) => state.regions.error);
  const [programs, setPrograms] = useState<ProgramSeason[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!all) return;
    const ready = all.filter((region) => region.evaluable);
    let cancelled = false;

    Promise.all(
      ready.map(async (region) => {
        // A program that briefs on a model column rather than a balloon has
        // no balloon comparison to ask for, and asking anyway is a 404.
        const briefsOnBalloon = region.sounding.some((site) =>
          site.startsWith("K")
        );
        const [near, band] = await Promise.allSettled([
          GetNear(region.id),
          briefsOnBalloon ? GetBand(region.id) : Promise.resolve(null),
        ]);
        return {
          region,
          near: near.status === "fulfilled" ? near.value : null,
          band: band.status === "fulfilled" ? band.value : null,
        };
      })
    )
      .then((loaded) => {
        if (!cancelled) setPrograms(loaded);
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : String(reason));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [all]);

  if (regionsError || error || !programs) {
    return (
      <div className="p-8">
        <Status
          loading={!regionsError && !error}
          missing={null}
          error={regionsError ?? error}
          what="Reading the season findings"
        />
      </div>
    );
  }

  const season = LAYERS.map((key) => {
    let n = 0;
    let hit = 0;
    for (const { near } of programs) {
      const stats = inside(near, key);
      if (!stats) continue;
      n += stats.n;
      hit += stats.inside;
    }
    return { key, n, hit };
  });
  const seasonTarget = season.find((row) => row.key === "target");
  const located = programs.reduce(
    (sum, { near, region }) => sum + (near?.located ?? region.flares),
    0
  );

  const balloons = programs.filter((program) => program.band?.overlap);
  const seasonOverlap = balloons.length
    ? balloons.reduce((sum, { band }) => sum + (band?.overlap?.mean ?? 0), 0) /
      balloons.length
    : null;

  const seasonOf = programs.find(({ region }) => region.season)?.region.season;

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-6xl mx-auto p-8 flex flex-col gap-8">
        <div className="prose max-w-none">
          <h1 className="mb-1">
            Does the map agree with what Texas flies
            {seasonOf ? ` — the ${seasonOf} season` : ""}?
          </h1>
          <p className="text-base-content/90">
            Every program's season, summed over every flying day of it. These
            are the counts `docs/EVALUATION.md` prints. Each program's own
            findings, soundings and releases are one click away on its row.
          </p>
        </div>

        <div className="stats stats-vertical sm:stats-horizontal bg-base-200">
          <div className="stat">
            <div className="stat-title">Located releases</div>
            <div className="stat-value">{located}</div>
            <div className="stat-desc">across {programs.length} programs</div>
          </div>
          <div className="stat">
            <div className="stat-title">In the seeding opportunity</div>
            <div className="stat-value text-success">
              {seasonTarget && seasonTarget.n > 0
                ? share(seasonTarget.hit, seasonTarget.n)
                : "—"}
            </div>
            <div className="stat-desc">
              {seasonTarget && seasonTarget.n > 0
                ? `${seasonTarget.hit} of ${seasonTarget.n} releases`
                : "no fly fill painted yet"}
            </div>
          </div>
          {seasonOverlap !== null && (
            <div className="stat">
              <div className="stat-title">Overlap with the balloons</div>
              <div className="stat-value">{percent(seasonOverlap)}</div>
              <div className="stat-desc">
                mean of {balloons.length} programs
              </div>
            </div>
          )}
        </div>

        <Section
          heading="Flare overlap with each layer"
          subtitle="The share of located releases that landed inside each layer at the minute of release. Seeding opportunity is the FLY cell a click answers; the other layers are their drawn outlines."
        >
          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>Program</th>
                  <th className="text-right">Releases</th>
                  {LAYERS.map((key) => (
                    <th key={key} className="text-right">
                      {layerName(key)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {programs.map(({ region, near }) => (
                  <tr key={region.id}>
                    <td>
                      <Link to={`/${region.id}`} className="link">
                        {region.short}
                      </Link>
                    </td>
                    <td className="text-right font-mono">
                      {near?.located ?? region.flares}
                    </td>
                    {LAYERS.map((key) => (
                      <td
                        key={key}
                        className="text-right font-mono whitespace-nowrap"
                      >
                        {cell(near, key)}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td>Season</td>
                  <td className="text-right font-mono">{located}</td>
                  {season.map((row) => (
                    <td
                      key={row.key}
                      className="text-right font-mono whitespace-nowrap"
                    >
                      {row.n > 0
                        ? `${row.hit}/${row.n} (${share(row.hit, row.n)})`
                        : "—"}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </Section>

        <Section
          heading="Radiosondes against the modeled column"
          subtitle="Each 12Z ascent a report prints, against the HRRR column at that hour and site. Layer overlap is the share of the combined layer both sides agree on. The Panhandle briefs on a NAM forecast rather than a balloon, and has no row."
        >
          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>Program</th>
                  <th className="text-right">Ascents</th>
                  <th className="text-right">Layer overlap</th>
                  <th className="text-right">Overlap above 90%</th>
                </tr>
              </thead>
              <tbody>
                {balloons.map(({ region, band }) => (
                  <tr key={region.id}>
                    <td>
                      <Link to={`/${region.id}/radiosonde`} className="link">
                        {region.short}
                      </Link>
                    </td>
                    <td className="text-right font-mono">{band?.overlap?.n}</td>
                    <td className="text-right font-mono font-semibold">
                      {band?.overlap ? percent(band.overlap.mean) : "—"}
                    </td>
                    <td className="text-right font-mono">
                      {band?.overlap
                        ? `${band.overlap.over90} of ${band.overlap.n}`
                        : "—"}
                    </td>
                  </tr>
                ))}
                {seasonOverlap !== null && (
                  <tr className="font-semibold">
                    <td>Season</td>
                    <td className="text-right font-mono">—</td>
                    <td className="text-right font-mono">
                      {percent(seasonOverlap)}
                    </td>
                    <td className="text-right font-mono">—</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Section>
      </div>
    </div>
  );
};
