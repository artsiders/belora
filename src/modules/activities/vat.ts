/** Taux de TVA français, en points de base. 0 : exonération ou franchise en base. */
export const VAT_RATES = [2000, 1000, 550, 210, 0] as const;
export type VatRate = (typeof VAT_RATES)[number];

export const DEFAULT_SERVICE_VAT_BPS = 2000;

export const vatLabel = (bps: number) => (bps === 0 ? "Sans TVA" : `${(bps / 100).toLocaleString("fr-FR")} %`);

export const VAT_OPTIONS = VAT_RATES.map((bps) => ({ value: String(bps), label: vatLabel(bps) }));
