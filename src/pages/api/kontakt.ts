export const prerender = false;

import type { APIRoute } from 'astro';
import { Resend } from 'resend';

const resend = new Resend(import.meta.env.RESEND_API_KEY);

export const POST: APIRoute = async ({ request }) => {
  const data = await request.formData();
  const jmeno = data.get('jmeno')?.toString().trim() ?? '';
  const email = data.get('email')?.toString().trim() ?? '';
  const zprava = data.get('zprava')?.toString().trim() ?? '';

  if (!jmeno || !email || !zprava) {
    return new Response(JSON.stringify({ ok: false, error: 'Vyplňte všechna pole.' }), { status: 400 });
  }

  try {
    await resend.emails.send({
      from: 'sun bee web <noreply@sunbee.cz>',
      to: ['j.krikava@sunbee.cz'],
      replyTo: email,
      subject: `Zpráva z webu – ${jmeno}`,
      html: `
        <p><strong>Jméno:</strong> ${jmeno}</p>
        <p><strong>E-mail:</strong> ${email}</p>
        <p><strong>Zpráva:</strong><br>${zprava.replace(/\n/g, '<br>')}</p>
      `,
    });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Odeslání se nezdařilo.' }), { status: 500 });
  }
};
