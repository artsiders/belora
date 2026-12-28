import { db } from "@/lib/db";
import { createAccountLink, createConnectedAccount } from "@/lib/stripe";
import { getPlatformSettings } from "@/modules/billing/platform-settings.service";
import { resolvePaymentMode } from "@/modules/booking/online-payment";

interface PayoutVenue {
  id: string;
  name: string;
  stripeAccountId: string | null;
  owner: { email: string };
}

/** Page à ouvrir pour terminer le dossier ; null en mode simulé, où le compte est relié tout de suite. */
export async function startPayoutSetup(venue: PayoutVenue): Promise<{ url: string | null }> {
  const mode = resolvePaymentMode(await getPlatformSettings());
  if (mode === "OFF") throw new Error("Le paiement en ligne n'est pas encore ouvert.");
  if (mode === "TEST") {
    await db.venue.update({ where: { id: venue.id }, data: { stripeAccountId: `acct_mock_${venue.id}`, stripeChargesEnabled: true } });
    return { url: null };
  }
  let accountId = venue.stripeAccountId;
  if (!accountId || accountId.startsWith("acct_mock_")) {
    accountId = (await createConnectedAccount(venue.id, venue.owner.email, venue.name)).id;
    await db.venue.update({ where: { id: venue.id }, data: { stripeAccountId: accountId, stripeChargesEnabled: false } });
  }
  const page = `${(process.env.NEXT_PUBLIC_APP_URL || process.env.AUTH_URL || "http://localhost:3000").replace(/\/$/, "")}/pro/settings/establishment#payment`;
  return { url: (await createAccountLink(accountId, page, page)).url };
}
