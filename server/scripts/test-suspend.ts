import { prisma } from '../src/lib/prisma';
import bcrypt from 'bcryptjs';
import { login } from '../src/controllers/auth.controller';
import { Request, Response } from 'express';

async function testSuspend() {
  const email = 'test-suspend@gfixdigital.com';
  const password = 'password123';
  const passwordHash = await bcrypt.hash(password, 10);

  // 1. Create a suspended user
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        name: 'Suspend Test',
        passwordHash,
        role: 'TEAM',
        isActive: false, // suspended
      }
    });
    console.log('Created suspended user:', user.email);
  } else {
    user = await prisma.user.update({
      where: { email },
      data: { isActive: false }
    });
    console.log('Updated user to suspended:', user.email);
  }

  // 2. Try to login directly calling the controller
  let statusResult: number | undefined;
  let jsonResult: any;

  const mockReq = {
    body: { email, password }
  } as Request;

  const mockRes = {
    status: (code: number) => {
      statusResult = code;
      return mockRes;
    },
    json: (data: any) => {
      jsonResult = data;
      return mockRes;
    }
  } as unknown as Response;

  try {
    await login(mockReq, mockRes);
    
    console.log('Login status code:', statusResult);
    console.log('Login response:', jsonResult);

    if (statusResult === 403 && jsonResult.message.includes('suspended')) {
      console.log('✅ TEST PASSED: Suspended user was rejected correctly.');
    } else {
      console.log('❌ TEST FAILED: Unexpected response.');
    }
  } catch (err) {
    console.error('Test error:', err);
  }

  // Cleanup
  await prisma.user.delete({ where: { email } });
  console.log('Cleaned up test user.');
}

testSuspend().catch(console.error).finally(() => process.exit(0));
