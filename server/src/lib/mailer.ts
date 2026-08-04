import { Resend } from 'resend';
import { prisma } from './prisma';

const resendApiKey = process.env.RESEND_API_KEY || '';
if (!resendApiKey) {
  console.error('[mailer] RESEND_API_KEY is not set. Email sending will fail.');
}
export const resend = new Resend(resendApiKey);
const logoUrl = 'https://ik.imagekit.io/vveiuli91/Pictures/Logo%202%20White.png?updatedAt=1778654333560';

interface EmailTemplateOptions {
  title: string;
  greeting: string;
  bodyHtml: string;
  ctaText: string;
  ctaUrl: string;
  footerNote: string;
}

function buildEmailHtml({ title, greeting, bodyHtml, ctaText, ctaUrl, footerNote }: EmailTemplateOptions) {
  return `
    <html lang="en">
      <body style="margin:0;padding:0;background-color:#f3f4f6;font-family:Arial, sans-serif;color:#111827;">
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#f3f4f6;padding:24px 16px;">
          <tr>
            <td align="center">
              <table width="600" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;background-color:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e5e7eb;">
                <tr>
                  <td style="background-color:#0f172a;padding:24px 24px 20px;">
                    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" align="center">
                      <tr>
                        <td align="center" style="vertical-align:middle;">
                          <img src="${logoUrl}" width="120" alt="GFix Digital Portal" style="display:block;border:0;outline:none;text-decoration:none;width:auto;max-width:120px;height:auto;" />
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding:32px 24px 16px;color:#111827;">
                    <h1 style="margin:0 0 18px;font-size:28px;line-height:36px;font-weight:700;color:#111827;">${title}</h1>
                    <p style="margin:0 0 24px;font-size:16px;line-height:26px;color:#475569;">${greeting}</p>
                    ${bodyHtml}
                    <table cellpadding="0" cellspacing="0" border="0" align="center" role="presentation" style="margin-top:24px;">
                      <tr>
                        <td align="center" style="border-radius:10px;background-color:#0066ff;padding:14px 24px;">
                          <a href="${ctaUrl}" style="color:#ffffff;text-decoration:none;font-size:16px;font-weight:700;display:inline-block;">${ctaText}</a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding:0 24px 32px;color:#475569;">
                    <p style="margin:0;font-size:14px;line-height:24px;color:#475569;">${footerNote}</p>
                  </td>
                </tr>
                <tr>
                  <td style="background-color:#f8fafc;padding:20px 24px;">
                    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="border-collapse:collapse;">
                      <tr>
                        <td style="font-size:12px;line-height:18px;color:#475569;">
                          <p style="margin:0 0 6px;">GFix Digital Portal • Swat Mingora, Pakistan</p>
                          <p style="margin:0;font-size:11px;color:#64748b;">This is an automated notification from the GFix Digital Portal. If you do not recognize this email, please contact support.</p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;
}

function getEmailDomain(email: string | undefined) {
  const match = email?.trim().toLowerCase().match(/@([^>\s]+)$/);
  return match ? match[1] : null;
}

async function getFromAddress() {
  const fromAddress = process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev';
  const emailMatch = fromAddress.match(/<(.+)>/);
  const rawFromEmail = emailMatch ? emailMatch[1] : fromAddress;
  const verifiedDomain = getEmailDomain(rawFromEmail);

  // Prefer the CEO's email only when it shares the verified sender domain
  try {
    const ceo = await prisma.user.findFirst({ where: { role: 'CEO' }, select: { email: true } });
    const ceoDomain = getEmailDomain(ceo?.email);
    if (ceo?.email && ceoDomain && verifiedDomain && ceoDomain === verifiedDomain) {
      return `GFix Digital <${ceo.email}>`;
    }
    if (ceo?.email && ceoDomain && verifiedDomain && ceoDomain !== verifiedDomain) {
      console.warn('[mailer] CEO email domain does not match verified from domain; using configured RESEND_FROM_EMAIL instead.', {
        ceoEmail: ceo.email,
        verifiedDomain,
      });
    }
  } catch (err) {
    console.error('[mailer] failed to read CEO email from prisma:', err);
  }

  return `GFix Digital <${rawFromEmail}>`;
}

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

  const html = buildEmailHtml({
    title: "You're invited!",
    greeting: `Hi ${toName},`,
    bodyHtml: `
      <p style="margin:0 0 24px;font-size:16px;line-height:26px;color:#475569;">You have been invited to join <strong>GFix Portal</strong>. Click the button below to set up your account and start collaborating with your team.</p>
      <p style="margin:0;font-size:14px;line-height:22px;color:#475569;">This invitation will expire in 7 days. If you were not expecting this email, you can safely ignore it.</p>
    `,
    ctaText: 'Accept Invite',
    ctaUrl: inviteUrl,
    footerNote: 'If you have any questions, contact our support team at gfixdigital@gmail.com.',
  });

  const from = await getFromAddress();
  console.log('[mailer/sendInviteEmail] from=', from, 'to=', toEmail);
  try {
    const { error } = await resend.emails.send({
      from,
      to: toEmail,
      subject: 'You have been invited to GFix Portal',
      html,
    });

    if (error) {
      throw new Error(`Failed to send invite email: ${error.message}`);
    }
  } catch (err: any) {
    console.error('[mailer/sendInviteEmail]', err);
    throw new Error(`Failed to send invite email: ${err.message || err}`);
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

  const deadlineStr = projectDeadline ? new Date(projectDeadline).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  }) : 'No deadline';

  const html = buildEmailHtml({
    title: 'New Project Assigned',
    greeting: `Hi ${toName},`,
    bodyHtml: `
      <p style="margin:0 0 18px;font-size:16px;line-height:26px;color:#475569;">You have been assigned to a new project: <strong>${projectTitle}</strong> as a <strong>${projectRole}</strong>.</p>
      <div style="background:#fcfcfc;border:1px solid #f0f0f0;border-radius:12px;padding:16px;margin-bottom:20px;">
        <h4 style="margin:0 0 10px;color:#0f172a;font-size:14px;text-transform:uppercase;letter-spacing:0.5px;">Project details</h4>
        <p style="margin:0 0 8px;font-size:14px;color:#334155;"><strong>Description:</strong> ${projectDescription || 'No description provided'}</p>
        <p style="margin:0 0 8px;font-size:14px;color:#334155;"><strong>Deadline:</strong> ${deadlineStr}</p>
        <p style="margin:0;font-size:14px;color:#334155;"><strong>Project lead:</strong> ${projectLeaderName}</p>
      </div>
      <p style="margin:0;font-size:14px;line-height:22px;color:#475569;">Open the project details page to review tasks, timelines, and team responsibilities.</p>
    `,
    ctaText: 'View Project Details',
    ctaUrl: projectUrl,
    footerNote: 'This is an automated notification from the GFix Digital Portal.',
  });

  const from = await getFromAddress();
  console.log('[mailer/sendProjectAssignmentEmail] from=', from, 'to=', toEmail);
  try {
    const { error } = await resend.emails.send({
      from,
      to: toEmail,
      subject: `New Project Assigned: ${projectTitle}`,
      html,
    });

    if (error) {
      throw new Error(`Failed to send project assignment email: ${error.message}`);
    }
  } catch (err: any) {
    console.error('[mailer/sendProjectAssignmentEmail]', err);
    throw new Error(`Failed to send project assignment email: ${err.message || err}`);
  }
}

/**
 * Sends an inactivity warning email to a user who has not signed in for 6 days.
 */
export async function sendInactivityWarningEmail({
  toEmail,
  toName,
}: {
  toEmail: string;
  toName: string;
}): Promise<void> {
  const baseUrl = process.env.CLIENT_URL || 'http://localhost:5173';

  const html = buildEmailHtml({
    title: 'Your account is at risk of suspension',
    greeting: `Hi ${toName},`,
    bodyHtml: `
      <p style="margin:0 0 18px;font-size:16px;line-height:26px;color:#475569;">We noticed you haven't signed in to the <strong>GFix Portal</strong> for the last 6 days.</p>
      <p style="margin:0 0 18px;font-size:16px;line-height:26px;color:#475569;">If you don't sign in within the next 24 hours, your account will be automatically suspended for inactivity.</p>
      <p style="margin:0;font-size:16px;line-height:26px;color:#475569;">Sign in now to keep your account active.</p>
    `,
    ctaText: 'Sign In',
    ctaUrl: `${baseUrl}/login`,
    footerNote: 'If you have any questions, contact our support team at gfixdigital@gmail.com.',
  });

  const from = await getFromAddress();
  console.log('[mailer/sendInactivityWarningEmail] from=', from, 'to=', toEmail);
  try {
    const { error } = await resend.emails.send({
      from,
      to: toEmail,
      subject: 'Action Required: Your account will be suspended for inactivity',
      html,
    });

    if (error) {
      throw new Error(`Failed to send inactivity warning email: ${error.message}`);
    }
  } catch (err: any) {
    console.error('[mailer/sendInactivityWarningEmail]', err);
    throw new Error(`Failed to send inactivity warning email: ${err.message || err}`);
  }
}

/**
 * Sends a suspension notice to a user whose account was auto-suspended for
 * more than 7 days of inactivity.
 */
/**
 * Sent when an administrator restores a suspended account.
 */
export async function sendAccountReactivatedEmail({
  toEmail,
  toName,
}: {
  toEmail: string;
  toName: string;
}): Promise<void> {
  const baseUrl = process.env.CLIENT_URL || 'http://localhost:5173';

  const html = buildEmailHtml({
    title: 'Your account has been reactivated',
    greeting: `Hi ${toName},`,
    bodyHtml: `
      <p style="margin:0 0 18px;font-size:16px;line-height:26px;color:#475569;">Your <strong>GFix Portal</strong> account has been reactivated. You can sign in again straight away.</p>
      <p style="margin:0;font-size:16px;line-height:26px;color:#475569;">Everything is exactly where you left it.</p>
    `,
    ctaText: 'Sign In',
    ctaUrl: `${baseUrl}/login`,
    footerNote: 'If you have any questions, contact our support team at gfixdigital@gmail.com.',
  });

  const from = await getFromAddress();
  try {
    const { error } = await resend.emails.send({
      from,
      to: toEmail,
      subject: 'Your GFix Portal account has been reactivated',
      html,
    });
    if (error) throw new Error(error.message);
  } catch (err: any) {
    console.error('[mailer/sendAccountReactivatedEmail]', err);
    throw new Error(`Failed to send account reactivation email: ${err.message || err}`);
  }
}

export async function sendAccountSuspendedEmail({
  toEmail,
  toName,
}: {
  toEmail: string;
  toName: string;
}): Promise<void> {
  const html = buildEmailHtml({
    title: 'Your account has been suspended',
    greeting: `Hi ${toName},`,
    bodyHtml: `
      <p style="margin:0 0 18px;font-size:16px;line-height:26px;color:#475569;">Your <strong>GFix Portal</strong> account has been automatically suspended because you were inactive for more than 7 days.</p>
      <p style="margin:0 0 18px;font-size:16px;line-height:26px;color:#475569;">While suspended, you will not be able to sign in to the portal.</p>
      <p style="margin:0;font-size:16px;line-height:26px;color:#475569;">To regain access, contact your administrator or the Operations Manager to reactivate your account.</p>
    `,
    ctaText: 'Contact Support',
    ctaUrl: 'mailto:gfixdigital@gmail.com',
    footerNote: 'If you have any questions, contact our support team at gfixdigital@gmail.com.',
  });

  const from = await getFromAddress();
  console.log('[mailer/sendAccountSuspendedEmail] from=', from, 'to=', toEmail);
  try {
    const { error } = await resend.emails.send({
      from,
      to: toEmail,
      subject: 'Your account has been suspended due to inactivity',
      html,
    });

    if (error) {
      throw new Error(`Failed to send account suspension email: ${error.message}`);
    }
  } catch (err: any) {
    console.error('[mailer/sendAccountSuspendedEmail]', err);
    throw new Error(`Failed to send account suspension email: ${err.message || err}`);
  }
}

/**
 * Sends an alert to the CEO and Operations Manager when a user's account is
 * auto-suspended for inactivity, so they can review and reactivate if needed.
 */
export async function sendAccountSuspendedAlertEmail({
  toEmail,
  toName,
  suspendedUserName,
}: {
  toEmail: string;
  toName: string;
  suspendedUserName: string;
}): Promise<void> {
  const baseUrl = process.env.CLIENT_URL || 'http://localhost:5173';

  const html = buildEmailHtml({
    title: 'Account auto suspended due to inactivity',
    greeting: `Hi ${toName},`,
    bodyHtml: `
      <p style="margin:0 0 18px;font-size:16px;line-height:26px;color:#475569;"><strong>${suspendedUserName}</strong> has been automatically suspended because they were inactive for more than 7 days.</p>
      <p style="margin:0;font-size:16px;line-height:26px;color:#475569;">You can review and reactivate their account from the People page.</p>
    `,
    ctaText: 'View People',
    ctaUrl: `${baseUrl}/ceo/people`,
    footerNote: 'This is an automated notification from the GFix Digital Portal.',
  });

  const from = await getFromAddress();
  console.log('[mailer/sendAccountSuspendedAlertEmail] from=', from, 'to=', toEmail);
  try {
    const { error } = await resend.emails.send({
      from,
      to: toEmail,
      subject: `Account auto suspended: ${suspendedUserName}`,
      html,
    });

    if (error) {
      throw new Error(`Failed to send account suspension alert email: ${error.message}`);
    }
  } catch (err: any) {
    console.error('[mailer/sendAccountSuspendedAlertEmail]', err);
    throw new Error(`Failed to send account suspension alert email: ${err.message || err}`);
  }
}
/**
 * Sends a task assignment notification email to a team member.
 */
export async function sendTaskAssignmentEmail({
  toEmail,
  toName,
  taskTitle,
  taskDescription,
  taskDeadline,
  taskPriority,
  taskId,
  taskRole,
  projectId,
}: {
  toEmail: string;
  toName: string;
  taskTitle: string;
  taskDescription?: string | null;
  taskDeadline?: Date | null;
  taskPriority: string;
  taskId: string;
  taskRole: string;
  projectId?: string;
}): Promise<void> {
  const baseUrl = process.env.CLIENT_URL || 'http://localhost:5173';
  let taskUrl = '';
  
  if (projectId) {
    if (taskRole === 'LEADER') {
      taskUrl = `${baseUrl}/leader/projects/${projectId}`;
    } else if (taskRole === 'CEO') {
      taskUrl = `${baseUrl}/ceo/projects/${projectId}`;
    } else {
      taskUrl = `${baseUrl}/team/projects/${projectId}`;
    }
  } else {
    if (taskRole === 'LEADER') {
      taskUrl = `${baseUrl}/leader/tasks/${taskId}`;
    } else if (taskRole === 'CEO') {
      taskUrl = `${baseUrl}/ceo/tasks/${taskId}`;
    } else {
      taskUrl = `${baseUrl}/team/tasks/${taskId}`;
    }
  }

  const deadlineStr = taskDeadline ? new Date(taskDeadline).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  }) : 'No deadline';

  const html = buildEmailHtml({
    title: projectId ? 'New Project Task Assigned' : 'New Task Assigned',
    greeting: `Hi ${toName},`,
    bodyHtml: `
      <p style="margin:0 0 18px;font-size:16px;line-height:26px;color:#475569;">You have been assigned a new task: <strong>${taskTitle}</strong>${projectId ? ' in a project' : ''}.</p>
      <div style="background:#fcfcfc;border:1px solid #f0f0f0;border-radius:12px;padding:16px;margin-bottom:20px;">
        <h4 style="margin:0 0 10px;color:#0f172a;font-size:14px;text-transform:uppercase;letter-spacing:0.5px;">Task details</h4>
        <p style="margin:0 0 8px;font-size:14px;color:#334155;"><strong>Priority:</strong> ${taskPriority}</p>
        <p style="margin:0 0 8px;font-size:14px;color:#334155;"><strong>Deadline:</strong> ${deadlineStr}</p>
        <p style="margin:0;font-size:14px;color:#334155;"><strong>Description:</strong> ${taskDescription ? taskDescription.replace(/<[^>]*>/g, '') : 'No description provided'}</p>
      </div>
      <p style="margin:0;font-size:14px;line-height:22px;color:#475569;">Please click the button below to view the details and start working on it.</p>
    `,
    ctaText: projectId ? 'View Project Details' : 'View Task Details',
    ctaUrl: taskUrl,
    footerNote: 'This is an automated notification from the GFix Digital Portal.',
  });

  const from = await getFromAddress();
  console.log('[mailer/sendTaskAssignmentEmail] from=', from, 'to=', toEmail);
  try {
    const { error } = await resend.emails.send({
      from,
      to: toEmail,
      subject: projectId ? `New Project Task Assigned: ${taskTitle}` : `New Task Assigned: ${taskTitle}`,
      html,
    });

    if (error) {
      throw new Error(`Failed to send task assignment email: ${error.message}`);
    }
  } catch (err: any) {
    console.error('[mailer/sendTaskAssignmentEmail]', err);
    throw new Error(`Failed to send task assignment email: ${err.message || err}`);
  }
}

