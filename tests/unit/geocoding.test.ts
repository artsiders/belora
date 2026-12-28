import { describe, expect, it } from "vitest";
import { mapStatus, readGeocodingResponse } from "@/modules/venues/geocoding.service";
import { shareMetadata } from "@/lib/share-metadata";

const answer = (properties: object) => ({ features: [{ geometry: { coordinates: [2.29, 49.89] }, properties: { score: 0.9, type: "housenumber", postcode: "80000", ...properties } }] });

describe("Localisation d'une adresse", () => {
  it("lit la longitude puis la latitude", () => {
    expect(readGeocodingResponse(answer({}), "80000")).toEqual({ status: "found", latitude: 49.89, longitude: 2.29 });
  });
  it("refuse une réponse vide, douteuse, trop vague ou dans une autre ville", () => {
    for (const body of [{}, { features: [] }, answer({ score: 0.3 }), answer({ type: "municipality" }), answer({ postcode: "75001" })]) {
      expect(readGeocodingResponse(body, "80000")).toEqual({ status: "not_found" });
    }
  });
  it("distingue un salon à localiser d'une adresse introuvable", () => {
    expect(mapStatus({ latitude: 0, longitude: 0, geocodedAt: null })).toBe("PENDING");
    expect(mapStatus({ latitude: 0, longitude: 0, geocodedAt: new Date() })).toBe("NOT_FOUND");
    expect(mapStatus({ latitude: 48.8, longitude: 2.3, geocodedAt: null })).toBe("LOCATED");
  });
});

describe("Aperçu des liens", () => {
  it("allège la photo d'un salon et garde l'image par défaut sinon", () => {
    expect(JSON.stringify(shareMetadata("/api/media/abc"))).toContain("/_next/image?url=%2Fapi%2Fmedia%2Fabc&w=1200&q=75");
    expect(JSON.stringify(shareMetadata(null))).toContain("/images/share.jpg");
  });
});
