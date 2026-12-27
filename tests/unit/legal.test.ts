import { describe, expect, it } from "vitest";
import { LEGAL_DOCUMENT_IDS, legalBlocks, missingLegalFields, readLegalSettings } from "../../src/modules/legal/legal";

describe("Pages légales", () => {
  it("n'affiche ni champ vide, ni accolade, ni titre sans contenu", () => {
    const empty = readLegalSettings(null);
    for (const id of LEGAL_DOCUMENT_IDS) {
      const text = JSON.stringify(legalBlocks(id, empty));
      expect(text).not.toMatch(/\{[a-z_]+\}/);
      expect(text).not.toMatch(/ : ["”]/);
    }
    expect(JSON.stringify(legalBlocks("notice", empty))).not.toContain("Hébergement");
    expect(missingLegalFields(empty)).toContain("Siège social");
  });

  it("reprend les champs renseignés et le texte personnalisé", () => {
    const settings = readLegalSettings({ hebergeur: "Hébergeur Test", terms: "## Titre\n- un {societe}\n- deux\nFin", societe: "Maison Test" });
    expect(JSON.stringify(legalBlocks("notice", settings))).toContain("Hébergeur : Hébergeur Test");
    expect(legalBlocks("terms", settings)).toEqual([
      { type: "heading", text: "Titre" },
      { type: "list", items: ["un Maison Test", "deux"] },
      { type: "text", text: "Fin" },
    ]);
  });
});
