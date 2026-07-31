import { test } from 'node:test';
import assert from 'node:assert/strict';
import { query, closePool } from './helpers/db.mjs';

test('pgcrypto and btree_gist extensions are installed', async () => {
  const result = await query(
    `select extname from pg_extension where extname in ('pgcrypto', 'btree_gist') order by extname`
  );
  assert.deepEqual(result.rows.map((r) => r.extname), ['btree_gist', 'pgcrypto']);
});

test('gen_random_uuid() works', async () => {
  const result = await query('select gen_random_uuid() as id');
  assert.match(result.rows[0].id, /^[0-9a-f-]{36}$/);
});

test('user_role enum accepts valid values and rejects invalid ones', async () => {
  const ok = await query(`select 'super_admin'::user_role as role`);
  assert.equal(ok.rows[0].role, 'super_admin');

  await assert.rejects(
    () => query(`select 'bogus'::user_role`),
    /invalid input value for enum user_role/
  );
});

test.after(async () => {
  await closePool();
});
