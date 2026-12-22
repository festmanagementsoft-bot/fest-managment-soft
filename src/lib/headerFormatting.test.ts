import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  cleanMetadataField,
  formatHeroDateLine,
  formatHeroDateParts,
  formatOrganizationLocationLine,
  getOptionalFestivalAbout,
  getOptionalOrganizationAbout,
} from "./headerFormatting.ts";

describe("headerFormatting", () => {
  it("formats first-card top kicker with only date/time/year and never instituteName", () => {
    const parts = formatHeroDateParts({
      instituteName: "Hidayathussibiyan Madrasa",
      eventDate: "18 – 20 October 2026",
      eventTime: "09:00 AM",
      academicYear: "1448 AH / 2026",
    });
    assert.deepEqual(parts, [
      "18 – 20 October 2026",
      "09:00 AM",
      "1448 AH / 2026",
    ]);
    const line = formatHeroDateLine({
      instituteName: "Hidayathussibiyan Madrasa",
      academicYear: "1448 AH / 2026",
    });
    assert.equal(line, "1448 AH / 2026");
    assert.equal(line.includes("Hidayathussibiyan"), false);
  });

  it("falls back cleanly to Annual Edition when all date fields are blank", () => {
    assert.equal(formatHeroDateLine({ instituteName: "Custom Madrasa" }), "Annual Edition");
  });

  it("strips placeholder tokens like No, N/A, and hyphens from metadata fields", () => {
    assert.equal(cleanMetadataField("No"), "");
    assert.equal(cleanMetadataField(" n/a "), "");
    assert.equal(cleanMetadataField("-"), "");
    assert.equal(
      formatHeroDateLine({
        eventDate: "No",
        eventTime: "N/A",
        academicYear: "no",
      }),
      "Annual Edition",
    );
    assert.equal(
      formatOrganizationLocationLine({
        instituteName: "Hidayathussibiyan Madrasa",
        location: "No",
      }),
      "Hidayathussibiyan Madrasa",
    );
  });

  it("formats bottom organization and location line cleanly", () => {
    assert.equal(
      formatOrganizationLocationLine({
        instituteName: "Hidayathussibiyan Madrasa",
        location: "Yenmo",
      }),
      "Hidayathussibiyan Madrasa · Yenmo",
    );
    assert.equal(
      formatOrganizationLocationLine({ instituteName: "Darul Huda", location: "" }),
      "Darul Huda",
    );
  });

  it("returns empty string when organizationAbout or festivalAbout is blank and preserves multi-line admin text", () => {
    assert.equal(getOptionalOrganizationAbout({ organizationAbout: "   \n  " }), "");
    assert.equal(
      getOptionalOrganizationAbout({
        organizationAbout: "  Established 1984.\nServing Yenmo community.  ",
      }),
      "Established 1984.\nServing Yenmo community.",
    );
    assert.equal(getOptionalFestivalAbout({ festivalAbout: "  " }), "");
    assert.equal(
      getOptionalFestivalAbout({
        festivalAbout: "  32nd Annual Literary & Cultural Fest.  ",
      }),
      "32nd Annual Literary & Cultural Fest.",
    );
  });
});
