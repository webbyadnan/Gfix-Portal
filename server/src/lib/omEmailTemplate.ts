export interface OmEmailTemplateOptions {
  omName: string;
  subject: string;
  body: string;
}

export function buildOmEmailHtml({ omName, body }: OmEmailTemplateOptions): string {
  // Convert newlines in the body to <br> to preserve line breaks
  const bodyHtml = body.replace(/\n/g, '<br>');

  return `
    <!DOCTYPE html>
    <html lang="en">
      <body style="margin:0;padding:0;background-color:#0b0f19;font-family:'Inter', Arial, sans-serif;color:#f3f4f6;">
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#0b0f19;padding:40px 16px;">
          <tr>
            <td align="center">
              <table width="600" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;background-color:#111827;border-radius:16px;overflow:hidden;border:1px solid #1f2937;">
                <!-- Header: Dark Bar with GFix Digital logo text -->
                <tr>
                  <td style="background-color:#030712;padding:28px 24px;border-bottom:1px solid #1f2937;">
                    <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
                      <tr>
                        <td align="left">
                          <span style="font-size:20px;font-weight:800;letter-spacing:0.05em;color:#ff8a3d;text-transform:uppercase;font-family:'Inter', Arial, sans-serif;">
                            GFix Digital
                          </span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <!-- Body Area -->
                <tr>
                  <td style="padding:36px 32px;color:#e5e7eb;font-size:15px;line-height:1.6;">
                    <div style="margin-bottom:28px;">
                      ${bodyHtml}
                    </div>
                    
                    <hr style="border:0;border-top:1px solid #1f2937;margin:28px 0;" />
                    
                    <!-- Signature Block -->
                    <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
                      <tr>
                        <td style="color:#9ca3af;font-size:14px;line-height:1.5;">
                          <strong style="color:#ffffff;font-size:15px;display:block;margin-bottom:2px;">${omName}</strong>
                          <span style="display:block;color:#ff8a3d;font-weight:500;font-size:13px;margin-bottom:6px;">Operations Manager</span>
                          <span style="display:block;color:#9ca3af;font-size:12px;">GFix Digital | The Digital Hub</span>
                          <span style="display:block;color:#4b5563;font-size:12px;"><a href="https://portal.gfixdigital.com" style="color:#ff8a3d;text-decoration:none;">portal.gfixdigital.com</a></span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <!-- Footer -->
                <tr>
                  <td style="background-color:#030712;padding:16px 32px;border-top:1px solid #1f2937;text-align:center;">
                    <span style="font-size:11px;color:#4b5563;letter-spacing:0.02em;">
                      Sent via GFix Digital Operations Portal
                    </span>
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
