export interface MeetingEmailTemplateOptions {
  omName: string;
  title: string;
  description: string;
  dateString: string;
  /** Absent for in-person meetings, or when the link is shared later. */
  meetUrl?: string | null;
  memberName: string;
}

/**
 * Change the return statement here to easily swap between variations!
 * Options: buildMeetingEmailHtmlV1, buildMeetingEmailHtmlV2, buildMeetingEmailHtmlV3
 */
export function buildMeetingEmailHtml(opts: MeetingEmailTemplateOptions): string {
  // Currently set to Variation 2 (Modern Minimalist)
  return buildMeetingEmailHtmlV2(opts); 
}


// ============================================================================
// VARIATION 1: Corporate & Professional (The classic structured look)
// ============================================================================
export function buildMeetingEmailHtmlV1(opts: MeetingEmailTemplateOptions): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 0; color: #1e293b; }
          .container { max-width: 600px; margin: 40px auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
          .header { background-color: #2563eb; padding: 24px; text-align: center; color: #ffffff; }
          .header h1 { margin: 0; font-size: 20px; font-weight: 700; letter-spacing: 0.05em; }
          .content { padding: 32px; }
          .greeting { font-size: 16px; font-weight: 600; margin-bottom: 16px; }
          .details-card { background-color: #f1f5f9; border-radius: 6px; padding: 20px; margin: 24px 0; border-left: 4px solid #2563eb; }
          .detail-row { margin-bottom: 12px; }
          .detail-row:last-child { margin-bottom: 0; }
          .label { font-weight: 700; color: #475569; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em; }
          .val { font-size: 15px; color: #1e293b; margin-top: 4px; }
          .btn-container { text-align: center; margin: 32px 0 16px; }
          .btn { background-color: #0066ff; color: #ffffff !important; padding: 12px 28px; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 15px; display: inline-block; box-shadow: 0 2px 4px rgba(0, 102, 255, 0.2); }
          .footer { background-color: #f8fafc; padding: 20px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>GFIX DIGITAL</h1>
          </div>
          <div class="content">
            <div class="greeting">Hello ${opts.memberName},</div>
            <p style="font-size: 15px; line-height: 1.6; color: #334155;">
              You have been invited to a scheduled Google Meet call by Operations Manager <strong>${opts.omName}</strong>. Please find the meeting agenda and access details below.
            </p>
            <div class="details-card">
              <div class="detail-row">
                <div class="label">Meeting Topic</div>
                <div class="val" style="font-weight: 600;">${opts.title}</div>
              </div>
              <div class="detail-row">
                <div class="label">Date & Time</div>
                <div class="val">${opts.dateString}</div>
              </div>
              <div class="detail-row">
                <div class="label">Agenda / Notes</div>
                <div class="val" style="white-space: pre-wrap;">${opts.description || 'No specific agenda provided.'}</div>
              </div>
            </div>
            <div class="btn-container">
              ${opts.meetUrl
                ? `<a href="${opts.meetUrl}" class="btn" target="_blank">Join Google Meet</a>`
                : `<div style="font-size:14px;color:#64748b;">No meeting link — details will follow.</div>`}
            </div>
          </div>
          <div class="footer">
            <p style="margin: 0 0 6px;">This invitation was generated automatically by the GFix Operations Portal.</p>
            <p style="margin: 0;">GFix Digital Portal &copy; ${new Date().getFullYear()}</p>
          </div>
        </div>
      </body>
    </html>
  `;
}


// ============================================================================
// VARIATION 2: Modern Minimalist (Clean, spacious, high-end Apple-like feel)
// ============================================================================
export function buildMeetingEmailHtmlV2(opts: MeetingEmailTemplateOptions): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #ffffff; margin: 0; padding: 0; color: #0f172a; }
          .container { max-width: 600px; margin: 40px auto; padding: 40px; }
          .logo { font-size: 24px; font-weight: 800; color: #0f172a; margin-bottom: 40px; letter-spacing: -0.5px; }
          .logo span { color: #3b82f6; }
          .title { font-size: 28px; font-weight: 700; margin: 0 0 10px; line-height: 1.2; letter-spacing: -0.5px; }
          .subtitle { font-size: 16px; color: #64748b; margin: 0 0 40px; line-height: 1.5; }
          .card { background: #f8fafc; border-radius: 12px; padding: 24px; margin-bottom: 30px; }
          .row { margin-bottom: 20px; }
          .row:last-child { margin-bottom: 0; }
          .label { font-size: 13px; color: #64748b; font-weight: 500; margin-bottom: 6px; }
          .val { font-size: 16px; font-weight: 600; color: #0f172a; }
          .desc { font-size: 15px; color: #475569; line-height: 1.6; font-weight: 400; white-space: pre-wrap; }
          .btn { background: #0066ff; color: #ffffff !important; padding: 14px 32px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 15px; display: inline-block; text-align: center; width: calc(100% - 64px); }
          .footer { margin-top: 50px; font-size: 12px; color: #94a3b8; text-align: center; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="logo">GFIX<span>.</span></div>
          <h1 class="title">Meeting Invitation</h1>
          <p class="subtitle">Hi ${opts.memberName}, you've been invited to a meeting by <strong>${opts.omName}</strong>.</p>
          
          <div class="card">
            <div class="row">
              <div class="label">Topic</div>
              <div class="val">${opts.title}</div>
            </div>
            <div class="row">
              <div class="label">When</div>
              <div class="val">${opts.dateString}</div>
            </div>
            ${opts.description ? `
            <div class="row">
              <div class="label">Agenda</div>
              <div class="desc">${opts.description}</div>
            </div>` : ''}
          </div>

          ${opts.meetUrl
            ? `<a href="${opts.meetUrl}" class="btn" target="_blank">Join Meeting</a>`
            : `<div style="font-size:14px;color:#64748b;padding:8px 0;">No meeting link — details will follow.</div>`}

          <div class="footer">
            <p>Sent securely from the GFix Portal</p>
          </div>
        </div>
      </body>
    </html>
  `;
}


// ============================================================================
// VARIATION 3: Premium Dark (Striking, modern tech-focused dark mode design)
// ============================================================================
export function buildMeetingEmailHtmlV3(opts: MeetingEmailTemplateOptions): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: 'Inter', -apple-system, sans-serif; background-color: #0f172a; margin: 0; padding: 0; color: #f8fafc; }
          .container { max-width: 600px; margin: 0 auto; background-color: #1e293b; overflow: hidden; }
          .header { padding: 40px; text-align: center; background: linear-gradient(180deg, #1e293b 0%, #0f172a 100%); }
          .icon { width: 48px; height: 48px; background: rgba(56, 189, 248, 0.1); border-radius: 50%; display: inline-block; margin-bottom: 16px; border: 1px solid rgba(56, 189, 248, 0.2); }
          .title { font-size: 24px; font-weight: 700; margin: 0 0 8px; color: #f8fafc; letter-spacing: -0.5px; }
          .subtitle { font-size: 15px; color: #94a3b8; margin: 0; }
          .content { padding: 0 40px 40px; }
          .card { background-color: #0f172a; border: 1px solid #334155; border-radius: 8px; padding: 24px; margin-bottom: 32px; }
          .row { display: table; width: 100%; margin-bottom: 16px; }
          .row:last-child { margin-bottom: 0; }
          .col-label { display: table-cell; width: 100px; font-size: 13px; color: #64748b; font-weight: 500; vertical-align: top; }
          .col-val { display: table-cell; font-size: 15px; color: #e2e8f0; font-weight: 500; white-space: pre-wrap; }
          .btn { background-color: #0066ff; color: #ffffff !important; padding: 14px 32px; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 15px; display: block; text-align: center; transition: all 0.2s; box-shadow: 0 4px 12px rgba(0, 102, 255, 0.3); }
          .footer { padding: 24px 40px; background-color: #0f172a; border-top: 1px solid #1e293b; text-align: center; font-size: 12px; color: #475569; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 class="title">Virtual Meeting Invite</h1>
            <p class="subtitle">Scheduled by <strong>${opts.omName}</strong></p>
          </div>
          <div class="content">
            <div class="card">
              <div class="row">
                <div class="col-label">Date</div>
                <div class="col-val">${opts.dateString}</div>
              </div>
              <div class="row">
                <div class="col-label">Topic</div>
                <div class="col-val">${opts.title}</div>
              </div>
              <div class="row">
                <div class="col-label">Agenda</div>
                <div class="col-val" style="font-weight: 400; color: #cbd5e1;">${opts.description || 'No agenda provided.'}</div>
              </div>
            </div>
            ${opts.meetUrl
              ? `<a href="${opts.meetUrl}" class="btn" target="_blank">Launch Google Meet</a>`
              : `<div style="font-size:14px;color:#94a3b8;padding:8px 0;">No meeting link — details will follow.</div>`}
          </div>
          <div class="footer">
            GFix Digital Internal Network &copy; ${new Date().getFullYear()}
          </div>
        </div>
      </body>
    </html>
  `;
}
