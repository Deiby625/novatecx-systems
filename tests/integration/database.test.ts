import { expect, it } from 'vitest';
import { createTestPool } from '../helpers/database';
it('connects to real isolated PostgreSQL and verifies rollback', async () => {
  const pool = createTestPool(process.env);
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('CREATE TEMP TABLE rollback_probe (id integer)');
      await client.query('INSERT INTO rollback_probe VALUES (1)');
      expect((await client.query('SELECT count(*)::int AS count FROM rollback_probe')).rows[0].count).toBe(1);
      await client.query('ROLLBACK');
      expect((await client.query("SELECT to_regclass('pg_temp.rollback_probe') AS name")).rows[0].name).toBeNull();
    } finally { client.release(); }
  } finally { await pool.end(); }
});

