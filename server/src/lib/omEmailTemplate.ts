export interface OmEmailTemplateOptions {
  omName: string;
  subject: string;
  body: string;
}

export function buildOmEmailHtml({ omName, subject, body }: OmEmailTemplateOptions): string {
  // Convert newlines in the body to <br> to preserve line breaks
  const bodyHtml = body.replace(/\n/g, '<br>');

  return `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${subject}</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
          body {
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            -webkit-font-smoothing: antialiased;
            font-size: 16px;
            line-height: 1.625;
            color: #334155;
            margin: 0;
            padding: 0;
          }
        </style>
      </head>
      <body style="margin:0;padding:0;background-color:#f8fafc;font-family:'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;color:#334155;">
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#f8fafc;padding:48px 16px;">
          <tr>
            <td align="center">
              <table width="600" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03);border:1px solid #e2e8f0;border-collapse:collapse;">
                
                <!-- Accent Line: GFix Orange Gradient -->
                <tr>
                  <td height="4" style="background: linear-gradient(90deg, #ff8a3d 0%, #ff5e3a 100%); line-height: 4px; font-size: 4px; padding:0;">&nbsp;</td>
                </tr>

                <!-- Header -->
                <tr>
                  <td style="background-color:#0f172a;padding:32px 32px 28px;text-align:center;">
                    <img src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202%20White.png?updatedAt=1778654333560" width="130" alt="GFix Digital" style="display:inline-block;border:0;outline:none;text-decoration:none;height:auto;max-width:130px;" />
                  </td>
                </tr>

                <!-- Content Area -->
                <tr>
                  <td style="padding:40px 32px 32px;color:#334155;">
                    <div style="font-size:16px;line-height:1.75;color:#334155;margin-bottom:36px;">
                      ${bodyHtml}
                    </div>
                    
                    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="border-top:1px solid #f1f5f9;margin-top:36px;padding-top:28px;">
                      <tr>
                        <td style="vertical-align: middle;">
                          <table cellpadding="0" cellspacing="0" role="presentation">
                            <tr>
                              <!-- Accent block next to signature -->
                              <td width="4" style="background-color: #ff8a3d; border-radius: 2px;">&nbsp;</td>
                              <td width="12"></td>
                              <td>
                                <span style="font-size:16px;font-weight:700;color:#0f172a;display:block;margin-bottom:2px;">${omName}</span>
                                <span style="font-size:13px;font-weight:600;color:#ff8a3d;text-transform:uppercase;letter-spacing:0.05em;display:block;margin-bottom:4px;">Operations Manager</span>
                                <span style="font-size:12px;color:#64748b;display:block;">GFix Digital | Operations & Management</span>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- Footer -->
                <tr>
                  <td style="background-color:#f8fafc;padding:24px 32px;border-top:1px solid #e2e8f0;text-align:center;">
                    <p style="margin:0 0 8px;font-size:12px;font-weight:600;color:#475569;letter-spacing:0.02em;">GFix Digital Operations Portal</p>
                    <p style="margin:0;font-size:11px;color:#94a3b8;line-height:1.5;">This email was sent to you by the Operations Manager via the GFix Digital internal portal.<br>Mingora, Swat, Pakistan • <a href="https://portal.gfixdigital.com" style="color:#ff8a3d;text-decoration:none;font-weight:500;">portal.gfixdigital.com</a></p>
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
