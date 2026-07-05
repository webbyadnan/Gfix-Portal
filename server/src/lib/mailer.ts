import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

/**
 * Sends an invite email to the given address containing a one-click accept link.
 * Throws if the email fails to send so callers can handle the error.
 */
export async function sendInviteEmail({
  toEmail,
  toName,
  token,
}: {
  toEmail: string;
  toName: string;
  token: string;
}): Promise<void> {
  const baseUrl = process.env.CLIENT_URL || 'http://localhost:5173';
  const inviteUrl = `${baseUrl}/accept-invite/${token}`;

  const fromAddress = process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev';
  
  // Extract just the email part if fromAddress already contains a formatted string
  // Otherwise, use it as the email part. We ensure the display name is 'GFix Digital'
  const emailMatch = fromAddress.match(/<(.+)>/);
  const rawEmail = emailMatch ? emailMatch[1] : fromAddress;

  const { error } = await resend.emails.send({
    from: `GFix Digital <${rawEmail}>`,
    to: toEmail,
    subject: 'You have been invited to GFix Portal',
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 32px;">
        <h2 style="margin-top: 0; color: #111;">You're invited!</h2>
        <p>Hi ${toName},</p>
        <p>You have been invited to join <strong>GFix Portal</strong>. Click the button below to set up your account.</p>
        <a
          href="${inviteUrl}"
          style="display:inline-block;background:#ff8a3d;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;margin-top:16px;"
        >
          Accept Invite
        </a>
        <p style="margin-top: 32px; font-size: 13px; color: #888;">
          This link will expire in 7 days. If you were not expecting this invitation, you can ignore this email.
        </p>
      </div>
    `,
  });

  if (error) {
    throw new Error(`Failed to send invite email: ${error.message}`);
  }
}
