import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closePool } from './helpers/db.mjs';
import { anonClient, serviceClient } from './helpers/supabaseClients.mjs';
import { createTestUser, deleteTestUser } from './helpers/fixtures.mjs';

test('auth signup auto-creates a matching profiles row via trigger', async () => {
  const { userId } = await createTestUser({ fullName: 'Aïcha Koné' });
  try {
    const admin = serviceClient();
    const { data, error } = await admin.from('profiles').select('id, role, full_name').eq('id', userId).single();
    assert.equal(error, null);
    assert.equal(data.role, 'client');
    assert.equal(data.full_name, 'Aïcha Koné');
  } finally {
    await deleteTestUser(userId);
  }
});

test('anonymous users cannot read any profiles', async () => {
  const { userId } = await createTestUser();
  try {
    const anon = anonClient();
    const { data, error } = await anon.from('profiles').select('id');
    assert.equal(error, null);
    assert.deepEqual(data, []);
  } finally {
    await deleteTestUser(userId);
  }
});

test('a user reads their own profile but not someone else\'s', async () => {
  const userA = await createTestUser({ fullName: 'User A' });
  const userB = await createTestUser({ fullName: 'User B' });
  try {
    const own = await userA.client.from('profiles').select('id').eq('id', userA.userId).single();
    assert.equal(own.error, null);
    assert.equal(own.data.id, userA.userId);

    const other = await userA.client.from('profiles').select('id').eq('id', userB.userId).maybeSingle();
    assert.equal(other.error, null);
    assert.equal(other.data, null);
  } finally {
    await deleteTestUser(userA.userId);
    await deleteTestUser(userB.userId);
  }
});

test.after(async () => {
  await closePool();
});
