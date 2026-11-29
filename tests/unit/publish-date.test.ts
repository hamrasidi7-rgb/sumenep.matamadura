// Publication date chosen by the Admin (backdate / now / scheduled) and the
// WIB ⇄ UTC conversion of the editor field.
//
//   npm run test:unit

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { publishDateProblem } from "../../src/server/articles/publish-date";
import { isoToWibInput, wibInputToIso } from "../../src/lib/wib-datetime";

describe("WIB ⇄ UTC", () => {
  it("28 Nov 2026 09.00 WIB is 02.00 UTC, and back", () => {
    assert.equal(wibInputToIso("2026-11-28T09:00"), "2026-11-28T02:00:00.000Z");
    assert.equal(isoToWibInput("2026-11-28T02:00:00.000Z"), "2026-11-28T09:00");
  });
  it("crosses midnight and month/year ends without shifting", () => {
    assert.equal(wibInputToIso("2026-12-01T03:30"), "2026-11-30T20:30:00.000Z");
    assert.equal(isoToWibInput("2026-11-30T20:30:00.000Z"), "2026-12-01T03:30");
    assert.equal(wibInputToIso("2027-01-01T00:00"), "2026-12-31T17:00:00.000Z");
  });
  it("round-trips every hour of a day", () => {
    for (let h = 0; h < 24; h++) {
      const value = `2026-11-29T${String(h).padStart(2, "0")}:15`;
      assert.equal(isoToWibInput(wibInputToIso(value)), value);
    }
  });
  it("does not depend on the process time zone", () => {
    const previous = process.env.TZ;
    try {
      for (const tz of ["UTC", "America/New_York", "Asia/Tokyo"]) {
        process.env.TZ = tz;
        assert.equal(wibInputToIso("2026-11-28T09:00"), "2026-11-28T02:00:00.000Z");
        assert.equal(isoToWibInput("2026-11-28T02:00:00.000Z"), "2026-11-28T09:00");
      }
    } finally {
      process.env.TZ = previous;
    }
  });
  it("refuses malformed and impossible values", () => {
    for (const bad of ["", "2026-11-28", "2026-11-28 09:00", "28/11/2026 09:00", "2026-02-31T09:00", "2026-11-28T24:00", "2026-13-01T09:00"]) {
      assert.equal(wibInputToIso(bad), null, bad);
    }
    assert.equal(isoToWibInput(null), "");
    assert.equal(isoToWibInput("bukan tanggal"), "");
  });
});

describe("publishDateProblem", () => {
  const now = new Date("2026-11-30T03:00:00.000Z");
  it("accepts a past date (backdate), now and a future date (schedule)", () => {
    assert.equal(publishDateProblem(new Date("2026-11-28T02:00:00.000Z"), now), null);
    assert.equal(publishDateProblem(now, now), null);
    assert.equal(publishDateProblem(new Date("2026-12-02T03:00:00.000Z"), now), null);
    assert.equal(publishDateProblem(new Date("2015-06-01T00:00:00.000Z"), now), null);
  });
  it("refuses typos far outside the range", () => {
    assert.match(publishDateProblem(new Date("0226-11-28T02:00:00.000Z"), now) ?? "", /paling awal/);
    assert.match(publishDateProblem(new Date("2062-11-28T02:00:00.000Z"), now) ?? "", /5 tahun/);
    assert.match(publishDateProblem(new Date("invalid"), now) ?? "", /tidak valid/);
  });
});
