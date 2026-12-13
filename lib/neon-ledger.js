import { neon } from '@neondatabase/serverless'
import { gzipSync, gunzipSync } from 'node:zlib'

class RevisionConflict extends Error {}

// Each project has its own database role. A pre-provisioned, revision-zero
// row means "new"; a missing row or a failed read must never look like zeroes.
export function createLedger({ site, empty, query }) {
  function db() {
    if (!query) {
      const url = process.env.ANALYTICS_DATABASE_URL
      if (!url) throw new Error('Missing analytics configuration')
      query = neon(url)
    }
    return query
  }
  function check(data) {
    const shape = empty()
    if (data?.version !== shape.version || Object.keys(shape).some(key =>
      !Object.hasOwn(data, key) || (shape[key] !== null && typeof shape[key] === 'object' &&
        (!data[key] || typeof data[key] !== 'object' || Array.isArray(data[key]))))) {
      throw new Error('Unsupported analytics snapshot')
    }
    return data
  }
  return {
    isConflict: error => error instanceof RevisionConflict,
    async load() {
      const sql = db()
      const [row] = await sql`
        SELECT revision::text AS revision, encode(payload, 'base64') AS body
        FROM analytics.ledgers WHERE site = ${site}`
      if (!row || !/^\d+$/.test(row.revision)) throw new Error('Missing analytics row')
      const data = row.revision === '0' && row.body === null ? empty() :
        check(JSON.parse(gunzipSync(Buffer.from(row.body, 'base64')).toString('utf8')))
      return { data, etag: row.revision }
    },
    async save(data, etag) {
      if (typeof etag !== 'string' || !/^\d+$/.test(etag)) throw new Error('Missing revision')
      const sql = db()
      const body = gzipSync(JSON.stringify(check(data))).toString('base64')
      // A stale writer reloads and replays its batch instead of overwriting
      // a newer snapshot written by another function instance.
      const rows = await sql`
        UPDATE analytics.ledgers
        SET payload = decode(${body}, 'base64'), revision = revision + 1, updated_at = now()
        WHERE site = ${site} AND revision = ${etag}::bigint
        RETURNING revision::text`
      if (rows.length !== 1) throw new RevisionConflict('Newer analytics snapshot')
    }
  }
}
