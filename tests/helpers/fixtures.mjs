import { createClient } from '@supabase/supabase-js';
import { serviceClient } from './supabaseClients.mjs';

const TEST_PASSWORD = 'TestPass123!';

export async function createTestUser({ role = 'client', fullName = 'Test User' } = {}) {
  const admin = serviceClient();
  const phone = `+225${Math.floor(1000000000 + Math.random() * 8999999999)}`;

  const { data, error } = await admin.auth.admin.createUser({
    phone,
    phone_confirm: true,
    password: TEST_PASSWORD,
    user_metadata: { full_name: fullName },
  });
  if (error) throw error;

  const userId = data.user.id;

  if (role !== 'client') {
    const { error: updateError } = await admin.from('profiles').update({ role }).eq('id', userId);
    if (updateError) throw updateError;
  }

  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);
  const { error: signInError } = await client.auth.signInWithPassword({ phone, password: TEST_PASSWORD });
  if (signInError) throw signInError;

  return { userId, phone, client };
}

export async function deleteTestUser(userId) {
  const admin = serviceClient();
  await admin.auth.admin.deleteUser(userId);
}
