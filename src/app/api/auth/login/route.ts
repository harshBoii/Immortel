import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { setAuthCookie } from '@/lib/auth';
import bcrypt from 'bcryptjs';
import { CARD_PAGE_PATH, needsCard } from '@/lib/subscription/incomplete-signup';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password } = body;

    if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
      return NextResponse.json(
        { error: 'Email or username and password are required' },
        { status: 400 }
      );
    }

    // The login box takes an email or a username (set when Google is disconnected).
    const login = email.trim().toLowerCase();
    const company = await prisma.company.findFirst({
      where: { OR: [{ email: login }, { userName: login }] },
      include: {
        organization: {
          select: { _count: { select: { companies: true } } },
        },
      },
    });

    if (!company || !company.password) {
      return NextResponse.json(
        { error: 'Invalid email, username or password' },
        { status: 401 }
      );
    }

    const passwordMatch = await bcrypt.compare(password, company.password);
    if (!passwordMatch) {
      return NextResponse.json(
        { error: 'Invalid email, username or password' },
        { status: 401 }
      );
    }

    await setAuthCookie(company.id);

    // Signup not finished (card never saved): the card page is the only place they can go.
    if (await needsCard(company.id)) {
      return NextResponse.json({ success: true, redirect: CARD_PAGE_PATH });
    }

    const goHq =
      company.organizationId != null &&
      (company.organization?._count.companies ?? 0) >= 1;

    return NextResponse.json({
      success: true,
      redirect: goHq ? "/hq" : "/",
    });
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 }
    );
  }
}
