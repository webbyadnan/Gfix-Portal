const logoUrl = 'https://ik.imagekit.io/vveiuli91/Pictures/Logo%202%20White.png?updatedAt=1778654333560';

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]!));

export function buildExpoEmailHtml({ name, title, message, actionUrl, detailLabel, detailValue }: {
  name: string;
  title: string;
  message: string;
  actionUrl: string;
  detailLabel?: string;
  detailValue?: string;
}): string {
  const safeName = escapeHtml(name);
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  const safeUrl = escapeHtml(actionUrl);
  const detail = detailLabel && detailValue ? `
    <tr><td style="padding:0 32px 25px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#f2f5f0;border-left:3px solid #3d755b;">
        <tr><td style="padding:15px 19px;font-family:Arial,Helvetica,sans-serif;">
          <span style="display:block;margin-bottom:5px;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#64786b;">${escapeHtml(detailLabel)}</span>
          <span style="display:block;font-size:16px;font-weight:700;line-height:23px;color:#18352a;">${escapeHtml(detailValue)}</span>
        </td></tr>
      </table>
    </td></tr>` : '';

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title></head>
<body style="margin:0;padding:0;background:#eef1ed;color:#17251f;font-family:Arial,Helvetica,sans-serif;">
  <div style="display:none;font-size:1px;line-height:1px;color:#eef1ed;max-height:0;max-width:0;opacity:0;overflow:hidden;">${safeMessage}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#eef1ed;"><tr><td align="center" style="padding:28px 12px;">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;border-collapse:collapse;background:#ffffff;border:1px solid #d7dfd7;">
      <tr><td style="padding:25px 32px;background:#102f26;">
        <img src="${logoUrl}" alt="GFix Digital" width="130" style="display:block;width:130px;max-width:100%;height:auto;border:0;">
      </td></tr>
      <tr><td style="padding:31px 32px 0;font-size:11px;font-weight:700;line-height:16px;letter-spacing:2px;text-transform:uppercase;color:#44765b;">Special projects&nbsp;&nbsp;/&nbsp;&nbsp;Malakand Expo</td></tr>
      <tr><td style="padding:16px 32px 0;font-size:30px;font-weight:700;line-height:37px;letter-spacing:-1px;color:#14271e;">${safeTitle}</td></tr>
      <tr><td style="padding:22px 32px 7px;font-size:16px;line-height:26px;color:#34473b;">Hello ${safeName},</td></tr>
      <tr><td style="padding:0 32px 27px;font-size:16px;line-height:26px;color:#34473b;">${safeMessage}</td></tr>
      ${detail}
      <tr><td style="padding:0 32px 32px;">
        <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr><td bgcolor="#174f39" style="background:#174f39;">
          <a href="${safeUrl}" style="display:inline-block;padding:15px 22px;font-size:14px;font-weight:700;line-height:18px;text-decoration:none;color:#ffffff;">Open Malakand Expo &nbsp;→</a>
        </td></tr></table>
      </td></tr>
      <tr><td style="padding:20px 32px;border-top:1px solid #d7dfd7;background:#f7f9f5;font-size:12px;line-height:19px;color:#68796d;">GFix Digital Portal · Mingora, Swat, Pakistan<br>This is an automated project notification.</td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}
