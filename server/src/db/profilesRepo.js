/**
 * Resolves a secret browser device_id to an internal profile UUID, creating one if new.
 */
export async function upsertProfileByDeviceId(db, deviceId) {
  const { rows } = await db.query(
    `INSERT INTO profiles (device_id)
     VALUES ($1)
     ON CONFLICT (device_id) DO UPDATE SET device_id = EXCLUDED.device_id
     RETURNING id`,
    [deviceId]
  );
  return rows[0].id;
}
