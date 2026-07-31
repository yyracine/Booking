import { test } from 'node:test';
import assert from 'node:assert/strict';
import { query, closePool } from './helpers/db.mjs';
import { anonClient, serviceClient } from './helpers/supabaseClients.mjs';
import { createTestUser, deleteTestUser } from './helpers/fixtures.mjs';

test('default_deposit_percentage rejects values above 100', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  try {
    await assert.rejects(
      () =>
        query(
          `insert into businesses (owner_id, slug, name, category, default_deposit_percentage)
           values ($1, 'salon-test', 'Salon Test', 'beauty', 150)`,
          [owner.userId]
        ),
      /violates check constraint/
    );
  } finally {
    await deleteTestUser(owner.userId);
  }
});

test('pending businesses are hidden from the public but visible to their owner', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  try {
    const admin = serviceClient();
    const slug = `salon-${Date.now()}`;
    const { data: business, error: insertError } = await admin
      .from('businesses')
      .insert({ owner_id: owner.userId, slug, name: 'Salon Pending', category: 'beauty' })
      .select()
      .single();
    assert.equal(insertError, null);

    const anon = anonClient();
    const publicView = await anon.from('businesses').select('id').eq('id', business.id).maybeSingle();
    assert.equal(publicView.error, null);
    assert.equal(publicView.data, null);

    const ownerView = await owner.client.from('businesses').select('id').eq('id', business.id).maybeSingle();
    assert.equal(ownerView.error, null);
    assert.equal(ownerView.data.id, business.id);
  } finally {
    await deleteTestUser(owner.userId);
  }
});

test.after(async () => {
  await closePool();
});
