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

/**
 * Sends a project assignment notification email to a member or leader.
 */
export async function sendProjectAssignmentEmail({
  toEmail,
  toName,
  projectTitle,
  projectDescription,
  projectDeadline,
  projectLeaderName,
  projectRole,
  projectId
}: {
  toEmail: string;
  toName: string;
  projectTitle: string;
  projectDescription?: string;
  projectDeadline?: string | null;
  projectLeaderName: string;
  projectRole: string;
  projectId: string;
}): Promise<void> {
  const baseUrl = process.env.CLIENT_URL || 'http://localhost:5173';
  let projectUrl = `${baseUrl}/team/projects/${projectId}`;
  if (projectRole === 'Project Lead') {
    projectUrl = `${baseUrl}/leader/projects/${projectId}`;
  }

  const fromAddress = process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev';
  const emailMatch = fromAddress.match(/<(.+)>/);
  const rawEmail = emailMatch ? emailMatch[1] : fromAddress;

  const deadlineStr = projectDeadline ? new Date(projectDeadline).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  }) : 'No deadline';

  const { error } = await resend.emails.send({
    from: `GFix Digital <${rawEmail}>`,
    to: toEmail,
    subject: `New Project Assigned: ${projectTitle}`,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; border: 1px solid #eee; border-radius: 12px; background: #fff;">
        <h2 style="margin-top: 0; color: #111; font-size: 20px;">New Project Assigned</h2>
        <p>Hi ${toName},</p>
        <p>You have been assigned to a new project: <strong>${projectTitle}</strong> as a <strong>${projectRole}</strong>.</p>
        
        <div style="background: #fcfcfc; border: 1px solid #f0f0f0; border-radius: 8px; padding: 16px; margin: 20px 0;">
          <h4 style="margin: 0 0 8px 0; color: #555; font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px;">Project Details</h4>
          <p style="margin: 0 0 8px 0; font-size: 14px; color: #333;"><strong>Description:</strong> ${projectDescription || 'No description provided'}</p>
          <p style="margin: 0 0 8px 0; font-size: 14px; color: #333;"><strong>Deadline:</strong> ${deadlineStr}</p>
          <p style="margin: 0; font-size: 14px; color: #333;"><strong>Project Lead:</strong> ${projectLeaderName}</p>
        </div>

        <a
          href="${projectUrl}"
          style="display:inline-block;background:#ff8a3d;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;margin-top:8px;text-align:center;"
        >
          View Project Details
        </a>
        
        <p style="margin-top: 32px; font-size: 12px; color: #888; border-top: 1px solid #eee; padding-top: 16px;">
          This is an automated notification from the GFix Digital operations portal.
        </p>
      </div>
    `,
  });

  if (error) {
    throw new Error(`Failed to send project assignment email: ${error.message}`);
  }
}
