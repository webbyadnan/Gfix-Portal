import fs from 'fs';
import path from 'path';
import { buildMeetingEmailHtmlV1, buildMeetingEmailHtmlV2, buildMeetingEmailHtmlV3 } from './src/lib/meetingEmailTemplate';

const opts = {
  omName: 'Sarah Connor',
  title: 'Weekly Sync & Project Updates',
  description: '1. Review Q3 goals\n2. Discuss new feature rollout\n3. Q&A',
  dateString: 'Monday, August 15, 2026 at 10:00 AM',
  meetUrl: 'https://meet.google.com/abc-defg-hij',
  memberName: 'John Doe'
};

const publicDir = path.join(__dirname, '..', 'client', 'public');

fs.writeFileSync(path.join(publicDir, 'preview-v1.html'), buildMeetingEmailHtmlV1(opts));
fs.writeFileSync(path.join(publicDir, 'preview-v2.html'), buildMeetingEmailHtmlV2(opts));
fs.writeFileSync(path.join(publicDir, 'preview-v3.html'), buildMeetingEmailHtmlV3(opts));

console.log('Previews successfully generated in client/public!');
