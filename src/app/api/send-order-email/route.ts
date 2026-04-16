import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as null | {
    to?: string;
    subject?: string;
    html?: string;
  };

  const to = (body?.to ?? '').trim();
  const subject = (body?.subject ?? '').trim();
  const html = (body?.html ?? '').trim();

  if (!to || !subject || !html) {
    return NextResponse.json({ error: 'Parametri mancanti' }, { status: 400 });
  }

  const resendKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  if (!resendKey || !from) {
    return NextResponse.json({ error: 'Email provider non configurato' }, { status: 501 });
  }

  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html,
    }),
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    return NextResponse.json({ error: 'Invio fallito', details: text }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}

