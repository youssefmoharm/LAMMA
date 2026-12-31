import "server-only";
import { getLocale, getTranslations } from "next-intl/server";
import { after } from "next/server";
import { createTransport } from "nodemailer";
import { env } from "./env";
import { recordFailure } from "./failures/record";

const transport = createTransport(env.smtpUrl);

/** The sender. A name alone goes with the address that signs in to the mail server, as Gmail requires. */
const from = env.mailFrom.includes("@")
  ? env.mailFrom
  : { name: env.mailFrom, address: decodeURIComponent(new URL(env.smtpUrl).username) };

const minute = 60_000;
let checked = { works: false, until: 0 };

/**
 * Whether the mail server lets LAMMA in. Asked before promising anybody an
 * email, and never about the address, so the answer gives nobody away.
 */
export async function canSendEmail(): Promise<boolean> {
  if (checked.until > Date.now()) return checked.works;
  try {
    await transport.verify();
    checked = { works: true, until: Date.now() + 5 * minute };
  } catch (error) {
    const { code, responseCode } = error as { code?: string; responseCode?: number };
    console.error("Email sender not working", { code, responseCode });
    // Never the error itself, which can quote the address.
    recordFailure({ place: "email", route: null, error: `Email sender not working (${code ?? "no code"})` });
    checked = { works: false, until: Date.now() + minute / 4 };
  }
  return checked.works;
}

type Letter = { lang: string; brand: string; title: string; text: string; action: string; link: string; note: string };

// Mail apps ignore stylesheets, so the brand colors are written out here.
const html = ({ lang, brand, title, text, action, link, note }: Letter) => `<!doctype html>
<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
  <body style="margin:0;background:#F7F5EF;color:#242824;font-family:'IBM Plex Sans Arabic',Manrope,Arial,sans-serif;font-size:16px;line-height:1.6">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 20px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px"><tr><td align="${lang === "ar" ? "right" : "left"}">
        <p style="margin:0 0 32px;color:#183C35;font-size:22px;font-weight:700">${brand}</p>
        <h1 style="margin:0 0 12px;font-size:26px;line-height:1.3">${title}</h1>
        <p style="margin:0 0 28px">${text}</p>
        <a href="${link}" style="display:inline-block;background:#183C35;color:#F7F5EF;padding:14px 24px;border-radius:8px;font-weight:700;text-decoration:none">${action}</a>
        <p style="margin:32px 0 0;color:#596159;font-size:14px">${note}</p>
      </td></tr></table>
    </td></tr></table>
  </body>
</html>
`;

const plain = ({ title, text, action, link, note }: Letter) => `${title}\n\n${text}\n\n${action}: ${link}\n\n${note}\n`;

/**
 * Writes in the language of the page that asked. The email leaves after the
 * reply does, so the time a reply takes never tells whether an address has an
 * account. `path` must hold nothing a visitor typed.
 */
export async function sendEmail(kind: "confirm" | "reset" | "taken", to: string, path: string): Promise<void> {
  const locale = await getLocale();
  const [t, tMeta] = await Promise.all([
    getTranslations({ locale, namespace: `emails.${kind}` }),
    getTranslations({ locale, namespace: "emails" }),
  ]);
  const letter: Letter = {
    lang: locale,
    brand: tMeta("brand"),
    title: t("title"),
    text: t("text"),
    action: t("action"),
    note: t("note"),
    link: `${env.siteUrl}/${locale}${path}`,
  };
  after(async () => {
    try {
      await transport.sendMail({
        from,
        to,
        subject: t("subject"),
        html: html(letter),
        text: plain(letter),
        headers: { "Auto-Submitted": "auto-generated" },
      });
    } catch (error) {
      const { code, responseCode } = error as { code?: string; responseCode?: number };
      console.error("Email not sent", { kind, code, responseCode });
      recordFailure({ place: "email", route: null, error: `Email not sent (${code ?? "no code"})` });
    }
  });
}
