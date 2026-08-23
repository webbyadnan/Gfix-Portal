// Supabase Admin — raw REST calls instead of the SDK.
// The @supabase/supabase-js type tree is massive and overflows tsc's type
// checker (stack overflow). Since we only need `auth.admin.inviteUserByEmail`,
// a direct fetch to the Supabase REST API is simpler and type-safe.

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error(
    'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY required for the portal invite endpoint.'
  );
}

interface InviteUserByEmailOptions {
  redirectTo?: string;
  data?: Record<string, unknown>;
}

interface SupabaseInviteResponse {
  id: string;
  email: string;
  invite_token?: string;
  error?: { message: string; status: number };
}

/**
 * Calls Supabase Auth Admin API: POST /auth/v1/invite
 * Creates the user in Supabase Auth and sends them an invite email.
 * Returns the Supabase user id and the full invite link.
 */
export async function inviteUserByEmail(
  email: string,
  options?: InviteUserByEmailOptions
): Promise<{ userId: string; inviteLink: string }> {
  const url = `${supabaseUrl}/auth/v1/invite`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: supabaseServiceKey!,
      Authorization: `Bearer ${supabaseServiceKey!}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      data: options?.data ?? {},
      redirectTo: options?.redirectTo,
    }),
  });

  const body = (await res.json()) as SupabaseInviteResponse;

  if (body.error || !body.id) {
    throw new Error(
      `Supabase invite failed: ${body.error?.message ?? JSON.stringify(body)}`
    );
  }

  // Build the invite link. Supabase returns `invite_token`; the full link
  // follows the pattern: {SUPABASE_URL}/auth/v1/verify?token={TOKEN}&type=invite
  const inviteLink = body.invite_token
    ? `${supabaseUrl}/auth/v1/verify?token=${body.invite_token}&type=invite&redirect_to=${encodeURIComponent(options?.redirectTo ?? `${process.env.CLIENT_URL ?? 'http://localhost:5173'}/accept-invite`)}`
    : '';

  return { userId: body.id, inviteLink };
}
