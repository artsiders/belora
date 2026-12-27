/**
 * Mise en page commune des e-mails Prestalinea : en-tête avec logo, carte de contenu, pied de page.
 * HTML compatible clients mail (tables, styles en ligne, logo PNG hébergé).
 * Règles AGENTS.md : pas d'émojis, pas de dégradés.
 */

export const EMAIL_COLORS = {
  plum: "#82385a",
  plumSoft: "#f6eef2",
  ink: "#141414",
  text: "#3f3f46",
  muted: "#71717a",
  subtle: "#a1a1aa",
  line: "#ece7e1",
  page: "#f4f1ee",
  surface: "#faf8f5",
  danger: "#b42318",
} as const;

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function appUrl(path = ""): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || process.env.AUTH_URL || "https://prestalinea.com").replace(/\/$/, "");
  return `${base}${path}`;
}

/** Échappe les données saisies par les utilisateurs avant insertion dans le HTML. */
export function esc(value: string | number | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function emailHeading(text: string): string {
  return `<h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.35;font-weight:700;color:${EMAIL_COLORS.ink};">${text}</h1>`;
}

export function emailParagraph(html: string, opts: { muted?: boolean; small?: boolean } = {}): string {
  const color = opts.muted ? EMAIL_COLORS.muted : EMAIL_COLORS.text;
  const size = opts.small ? 13 : 15;
  return `<p style="margin:0 0 16px 0;font-size:${size}px;line-height:1.6;color:${color};">${html}</p>`;
}

export function emailButton(label: string, href: string): string {
  return `
<table role="presentation" cellspacing="0" cellpadding="0" style="margin:8px 0 24px 0;">
  <tr>
    <td style="border-radius:8px;background-color:${EMAIL_COLORS.plum};">
      <a href="${esc(href)}" style="display:inline-block;padding:13px 24px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">${label}</a>
    </td>
  </tr>
</table>`;
}

/** Bloc encadré (récapitulatif, informations salon…). */
export function emailCard(innerHtml: string, opts: { accent?: boolean } = {}): string {
  const border = opts.accent ? `border-left:3px solid ${EMAIL_COLORS.plum};` : "";
  return `
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;background-color:${EMAIL_COLORS.surface};border:1px solid ${EMAIL_COLORS.line};border-radius:12px;${border}">
  <tr><td style="padding:18px 20px;">${innerHtml}</td></tr>
</table>`;
}

/** Tableau libellé / valeur (détail des prestations, totaux). */
export function emailRows(
  rows: { label: string; value: string; strong?: boolean; highlight?: boolean }[],
  opts: { separated?: boolean } = {}
): string {
  const body = rows
    .map((r) => {
      const border = opts.separated ? `border-bottom:1px solid ${EMAIL_COLORS.line};` : "";
      const weight = r.strong ? 700 : 400;
      const size = r.strong ? 15 : 14;
      const valueColor = r.highlight ? EMAIL_COLORS.plum : EMAIL_COLORS.ink;
      return `
  <tr>
    <td style="padding:9px 0;${border}font-size:${size}px;font-weight:${weight};color:${EMAIL_COLORS.text};">${r.label}</td>
    <td style="padding:9px 0;${border}font-size:${size}px;font-weight:${r.strong ? 700 : 600};color:${valueColor};text-align:right;white-space:nowrap;">${r.value}</td>
  </tr>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 20px 0;">${body}</table>`;
}

export function emailSectionTitle(text: string): string {
  return `<h2 style="margin:0 0 8px 0;font-size:15px;font-weight:700;color:${EMAIL_COLORS.ink};">${text}</h2>`;
}

interface LayoutOptions {
  title: string;
  /** Texte d'aperçu affiché dans la boîte de réception. */
  preheader: string;
  body: string;
  /** Liens et mention du pied de page : client (réservation), pro, ou compte (sécurité). */
  audience?: "client" | "pro" | "account";
}

export function renderEmailLayout({ title, preheader, body, audience = "client" }: LayoutOptions): string {
  const c = EMAIL_COLORS;
  const year = new Date().getFullYear();
  const links =
    audience === "pro"
      ? [
          { label: "Agenda", href: appUrl("/pro/agenda") },
          { label: "Réglages", href: appUrl("/pro/settings/establishment") },
          { label: "Aide", href: appUrl("/help") },
        ]
      : [
          { label: "Trouver un salon", href: appUrl("/search") },
          { label: "Mes rendez-vous", href: appUrl("/account") },
          { label: "Aide", href: appUrl("/help") },
        ];
  const linksHtml = links
    .map((l) => `<a href="${esc(l.href)}" style="color:${c.muted};text-decoration:underline;">${l.label}</a>`)
    .join(`<span style="color:${c.subtle};">&nbsp;&nbsp;&middot;&nbsp;&nbsp;</span>`);
  const reason = {
    pro: "Vous recevez cet e-mail car vous gérez un établissement sur Prestalinea.",
    client: "Vous recevez cet e-mail suite à une réservation effectuée sur Prestalinea.",
    account: "Vous recevez cet e-mail car une action a été effectuée sur votre compte Prestalinea.",
  }[audience];

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:${c.page};font-family:${FONT};-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${c.page};">${esc(preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:${c.page};">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;">

          <!-- En-tête -->
          <tr>
            <td style="padding:0 4px 20px 4px;">
              <a href="${esc(appUrl("/"))}" style="text-decoration:none;">
                <img src="${esc(appUrl("/images/logos/prestalinea-email.png"))}" width="183" height="28" alt="Prestalinea" style="display:block;border:0;height:28px;width:183px;" />
              </a>
            </td>
          </tr>

          <!-- Contenu -->
          <tr>
            <td style="background-color:#ffffff;border:1px solid ${c.line};border-top:4px solid ${c.plum};border-radius:14px;padding:36px 32px 28px 32px;">
              ${body}
            </td>
          </tr>

          <!-- Pied de page -->
          <tr>
            <td style="padding:28px 4px 0 4px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td width="40" valign="top" style="padding-right:12px;">
                    <img src="${esc(appUrl("/images/logos/prestalinea-icon-email.png"))}" width="32" height="32" alt="" style="display:block;border:0;border-radius:8px;" />
                  </td>
                  <td valign="top" style="font-size:13px;line-height:1.6;color:${c.muted};">
                    <strong style="color:${c.ink};">Prestalinea</strong><br />
                    La réservation de soins beauté et bien-être, en ligne et sans attente.
                  </td>
                </tr>
              </table>
              <p style="margin:18px 0 0 0;font-size:13px;line-height:1.6;">${linksHtml}</p>
              <p style="margin:14px 0 0 0;font-size:12px;line-height:1.6;color:${c.subtle};">
                Une question ? Écrivez-nous à <a href="mailto:contact@prestalinea.com" style="color:${c.muted};">contact@prestalinea.com</a>.<br />
                ${reason}<br />
                &copy; ${year} Prestalinea &middot; <a href="${esc(appUrl("/"))}" style="color:${c.subtle};">prestalinea.com</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
