import { ServiceUnavailableException } from '@nestjs/common';

export async function sendVerification(address: string, code: string, subject: string) {
  const from = process.env.ERA_SIGNUP_FROM;
  if (!from || !process.env.ERA_RESEND_KEY) throw new ServiceUnavailableException('Email verification needs configuration');
  const origin = process.env.NODE_ENV === 'test' && process.env.ERA_SIGNUP_TEST_ORIGIN || 'https://api.resend.com';
  const response = await fetch(new URL('/emails',origin),{ method:'POST', redirect:'error', signal:AbortSignal.timeout(6000),
    headers:{authorization:`Bearer ${process.env.ERA_RESEND_KEY}`,'content-type':'application/json'},
    body:JSON.stringify({from,to:[address],subject,text:`Your ERA POS verification code is ${code}. It expires in 15 minutes.`}) });
  if (!response.ok) throw new ServiceUnavailableException('Verification email could not be sent');
}
