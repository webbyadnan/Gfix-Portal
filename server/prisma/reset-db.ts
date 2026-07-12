import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Resetting DB...');
  
  // Clear all tables
  await prisma.projectTaskComment.deleteMany({});
  await prisma.projectTaskAttachment.deleteMany({});
  await prisma.pointsLog.deleteMany({});
  await prisma.review.deleteMany({});
  await prisma.taskComment.deleteMany({});
  await prisma.taskAttachment.deleteMany({});
  await prisma.task.deleteMany({});
  await prisma.attendance.deleteMany({});
  await prisma.chatReaction.deleteMany({});
  await prisma.chatMessage.deleteMany({});
  await prisma.chatMember.deleteMany({});
  await prisma.projectTask.deleteMany({});
  await prisma.projectMember.deleteMany({});
  await prisma.project.deleteMany({});
  await prisma.chatChannel.deleteMany({});
  await prisma.announcement.deleteMany({});
  await prisma.inviteToken.deleteMany({});
  await prisma.notification.deleteMany({});
  await prisma.leaveRequest.deleteMany({});
  await prisma.omNotification.deleteMany({});
  await prisma.omEmail.deleteMany({});
  await prisma.meetingInvitee.deleteMany({});
  await prisma.meeting.deleteMany({});
  await prisma.user.deleteMany({});
  await prisma.department.deleteMany({});

  console.log('DB wiped.');

  // Create new CEO
  const hashedPassword = await bcrypt.hash('Abbas@portal', 10);
  const ceo = await prisma.user.create({
    data: {
      email: 'gfixdigital@gmail.com',
      name: 'M Abbas',
      passwordHash: hashedPassword,
      role: 'CEO',
      isActive: true,
      agreedToTerms: true,
    },
  });

  console.log('Created CEO:', ceo.email);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
