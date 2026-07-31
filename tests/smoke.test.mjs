import { test } from 'node:test';
import assert from 'node:assert/strict';
import { query, closePool } from './helpers/db.mjs';
import { anonClient } from './helpers/supabaseClients.mjs';

test('direct Postgres connection works', async () => {
  const result = await query('select 1 as value');
  assert.equal(result.rows[0].value, 1);
  await closePool();
});

test('Supabase anon client can reach the project', async () => {
  const client = anonClient();
  const { error } = await client.auth.getSession();
  assert.equal(error, null);
});
