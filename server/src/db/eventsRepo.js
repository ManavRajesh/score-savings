/**
 * Inserts a batch of non-PII telemetry events for a profile in a single query.
 */
export async function insertEvents(db, { profileId, events }) {
  const names = events.map((e) => e.name);
  const props = events.map((e) => JSON.stringify(e.properties ?? {}));

  const { rowCount } = await db.query(
    `INSERT INTO events (profile_id, name, properties)
     SELECT $1, name, properties
     FROM UNNEST($2::text[], $3::jsonb[]) AS t(name, properties)`,
    [profileId, names, props]
  );

  return rowCount;
}

/**
 * Aggregates event counts and unique device profiles for each funnel step.
 */
export async function getFunnelCounts(db, stepNames) {
  const { rows } = await db.query(
    `SELECT
       name,
       COUNT(*)::int AS count,
       COUNT(DISTINCT profile_id)::int AS unique_profiles
     FROM events
     WHERE name = ANY($1::text[])
     GROUP BY name`,
    [stepNames]
  );

  const byName = new Map(rows.map((r) => [r.name, r]));
  const counts = {};
  const steps = stepNames.map((name) => {
    const row = byName.get(name);
    const count = row ? row.count : 0;
    const uniqueProfiles = row ? row.unique_profiles : 0;
    counts[name] = count;
    return { name, count, uniqueProfiles };
  });

  return { steps, counts };
}
