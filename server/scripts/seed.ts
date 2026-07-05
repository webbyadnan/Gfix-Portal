import { prisma } from '../src/lib/prisma';
import bcrypt from 'bcryptjs';

async function main() {
  console.log('Seeding database...');
  const passwordHash = await bcrypt.hash('password123', 10);

  // 1. Clean existing tables (optional, but good for fresh environment)
  await prisma.pointsLog.deleteMany({});
  await prisma.attendance.deleteMany({});
  await prisma.taskComment.deleteMany({});
  await prisma.task.deleteMany({});
  await prisma.announcement.deleteMany({});
  await prisma.inviteToken.deleteMany({});
  await prisma.chatMember.deleteMany({});
  await prisma.chatMessage.deleteMany({});
  await prisma.chatChannel.deleteMany({});
  await prisma.review.deleteMany({});
  await prisma.user.deleteMany({});
  await prisma.department.deleteMany({});

  // 2. Create Departments
  const deptEng = await prisma.department.create({
    data: {
      name: 'Engineering',
      description: 'Gfix Engineering Department',
      color: '#3B82F6',
    }
  });

  const deptDesign = await prisma.department.create({
    data: {
      name: 'Design',
      description: 'Gfix Design & UI/UX Department',
      color: '#EC4899',
    }
  });

  console.log('Created departments.');


  const ceo = await prisma.user.create({
    data: {
      email: 'ceo@gfixdigital.com',
      name: 'CEO Alice',
      passwordHash,
      role: 'CEO',
      isActive: true,
    }
  });

  const md = await prisma.user.create({
    data: {
      email: 'md@gfixdigital.com',
      name: 'MD Bob',
      passwordHash,
      role: 'MD',
      isActive: true,
    }
  });

  const leader = await prisma.user.create({
    data: {
      email: 'leader@gfixdigital.com',
      name: 'Leader Charlie',
      passwordHash,
      role: 'LEADER',
      departmentId: deptEng.id,
      isActive: true,
    }
  });

  const team = await prisma.user.create({
    data: {
      email: 'team@gfixdigital.com',
      name: 'Team member David',
      passwordHash,
      role: 'TEAM',
      departmentId: deptEng.id,
      isActive: true,
    }
  });

  const activeReviewee = await prisma.user.create({
    data: {
      email: 'reviewee@gfixdigital.com',
      name: 'Reviewee member Eric',
      passwordHash,
      role: 'TEAM',
      departmentId: deptEng.id,
      isActive: true,
    }
  });

  const team2 = await prisma.user.create({
    data: {
      email: 'designer@gfixdigital.com',
      name: 'Designer Frank',
      passwordHash,
      role: 'TEAM',
      departmentId: deptDesign.id,
      isActive: true,
    }
  });

  const suspended = await prisma.user.create({
    data: {
      email: 'suspended@gfixdigital.com',
      name: 'Suspended Sam',
      passwordHash,
      role: 'TEAM',
      departmentId: deptEng.id,
      isActive: false, // Suspended
    }
  });

  console.log('Created users:', {
    ceo: ceo.email,
    md: md.email,
    leader: leader.email,
    team: team.email,
    activeReviewee: activeReviewee.email,
    team2: team2.email,
    suspended: suspended.email,
  });

  // 4. Create initial chat channels for departments (automagic in app, but nice to seed)
  await prisma.chatChannel.create({
    data: {
      name: 'Engineering Team',
      type: 'DEPARTMENT',
      departmentId: deptEng.id,
      members: {
        create: [
          { userId: leader.id },
          { userId: team.id },
          { userId: activeReviewee.id },
        ]
      }
    }
  });

  await prisma.chatChannel.create({
    data: {
      name: 'Design Team',
      type: 'DEPARTMENT',
      departmentId: deptDesign.id,
      members: {
        create: [
          { userId: team2.id },
        ]
      }
    }
  });

  console.log('Database seeded successfully!');
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
