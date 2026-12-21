export const prerender = false;

import type { APIRoute } from 'astro';
import { Resend } from 'resend';

const resend = new Resend(import.meta.env.RESEND_API_KEY);

export const POST: APIRoute = async ({ request }) => {
  const data = await request.formData();
  const jmeno = data.get('jmeno')?.toString().trim() ?? '';
  const email = data.get('email')?.toString().trim() ?? '';
  const zprava = data.get('zprava')?.toString().trim() ?? '';
  const telefon = data.get('telefon')?.toString().trim() ?? '';
  const mesto = data.get('mesto')?.toString().trim() ?? '';
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  if (!jmeno || !email || !zprava) {
    return new Response(JSON.stringify({ ok: false, error: 'Vyplňte všechna pole.' }), { status: 400 });
  }

  try {
    await resend.emails.send({
      from: 'sun bee web <noreply@sunbee.cz>',
      to: ['j.krikava@sunbee.cz'],
      replyTo: email,
      subject: `Zpráva z webu – ${jmeno}${mesto ? ` (${mesto})` : ''}`,
      html: `
        <p><strong>Jméno:</strong> ${esc(jmeno)}</p>
        <p><strong>E-mail:</strong> ${esc(email)}</p>
        <p><strong>Telefon:</strong> ${esc(telefon) || '–'}</p>
        <p><strong>Město / obec:</strong> ${esc(mesto) || '–'}</p>
        <p><strong>Zpráva:</strong><br>${esc(zprava).replace(/\n/g, '<br>')}</p>
      `,
    });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Odeslání se nezdařilo.' }), { status: 500 });
  }
};
