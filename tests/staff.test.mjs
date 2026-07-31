import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closePool } from './helpers/db.mjs';
import { anonClient, serviceClient } from './helpers/supabaseClients.mjs';
import { createTestUser, deleteTestUser } from './helpers/fixtures.mjs';

async function createBusiness(admin, ownerId) {
  const { data, error } = await admin
    .from('businesses')
    .insert({ owner_id: ownerId, slug: `biz-${Date.now()}`, name: 'Biz', category: 'beauty' })
    .select()
    .single();
  assert.equal(error, null);
  return data;
}

test('only the business owner can add staff', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  const stranger = await createTestUser({ role: 'business_owner' });
  try {
    const admin = serviceClient();
    const business = await createBusiness(admin, owner.userId);

    const forbidden = await stranger.client
      .from('staff')
      .insert({ business_id: business.id, display_name: 'Intru' });
    assert.notEqual(forbidden.error, null);

    const allowed = await owner.client
      .from('staff')
      .insert({ business_id: business.id, display_name: 'Employée' })
      .select()
      .single();
    assert.equal(allowed.error, null);
    assert.equal(allowed.data.display_name, 'Employée');
  } finally {
    await deleteTestUser(owner.userId);
    await deleteTestUser(stranger.userId);
  }
});

test('active staff is publicly readable', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  try {
    const admin = serviceClient();
    const business = await createBusiness(admin, owner.userId);
    const { data: staffRow, error } = await admin
      .from('staff')
      .insert({ business_id: business.id, display_name: 'Visible' })
      .select()
      .single();
    assert.equal(error, null);

    const anon = anonClient();
    const publicView = await anon.from('staff').select('id').eq('id', staffRow.id).maybeSingle();
    assert.equal(publicView.error, null);
    assert.equal(publicView.data.id, staffRow.id);
  } finally {
    await deleteTestUser(owner.userId);
  }
});

test.after(async () => {
  await closePool();
});
