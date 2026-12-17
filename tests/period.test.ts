import { afterEach, describe, expect, it } from "vitest";
import {
  addMonths,
  currentPeriod,
  isFuturePeriod,
  lastCompletedPeriod,
  monthDistance,
} from "@/lib/period";

const originalTimeZone = process.env.APP_TIME_ZONE;

afterEach(() => {
  if (originalTimeZone === undefined) {
    delete process.env.APP_TIME_ZONE;
  } else {
    process.env.APP_TIME_ZONE = originalTimeZone;
  }
});

// 2026-02-28T19:00:00Z is 2026-03-01 00:30 in Asia/Kolkata (UTC+5:30).
const INSTANT = new Date("2026-02-28T19:00:00Z");

describe("currentPeriod", () => {
  it("uses UTC when APP_TIME_ZONE is unset", () => {
    delete process.env.APP_TIME_ZONE;
    expect(currentPeriod(INSTANT)).toBe("2026-02");
  });

  it("uses the configured time zone when set", () => {
    process.env.APP_TIME_ZONE = "Asia/Kolkata";
    expect(currentPeriod(INSTANT)).toBe("2026-03");
  });

  it("stays on the same month mid-month in any zone", () => {
    process.env.APP_TIME_ZONE = "Asia/Kolkata";
    expect(currentPeriod(new Date("2026-03-15T12:00:00Z"))).toBe("2026-03");
  });

  it("handles a negative UTC offset", () => {
    process.env.APP_TIME_ZONE = "America/Los_Angeles";
    // 2026-01-01T02:00:00Z is 2025-12-31 18:00 PST.
    expect(currentPeriod(new Date("2026-01-01T02:00:00Z"))).toBe("2025-12");
  });
});

describe("lastCompletedPeriod", () => {
  it("is the month before the current one in UTC", () => {
    delete process.env.APP_TIME_ZONE;
    expect(lastCompletedPeriod(INSTANT)).toBe("2026-01");
  });

  it("follows the configured time zone", () => {
    process.env.APP_TIME_ZONE = "Asia/Kolkata";
    expect(lastCompletedPeriod(INSTANT)).toBe("2026-02");
  });

  it("rolls over the year", () => {
    delete process.env.APP_TIME_ZONE;
    expect(lastCompletedPeriod(new Date("2026-01-10T00:00:00Z"))).toBe(
      "2025-12",
    );
  });
});

describe("isFuturePeriod", () => {
  it("compares against the current period in the configured zone", () => {
    delete process.env.APP_TIME_ZONE;
    expect(isFuturePeriod("2026-03", INSTANT)).toBe(true);
    process.env.APP_TIME_ZONE = "Asia/Kolkata";
    expect(isFuturePeriod("2026-03", INSTANT)).toBe(false);
  });
});

describe("addMonths", () => {
  it("moves across year boundaries in both directions", () => {
    expect(addMonths("2025-12", 1)).toBe("2026-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-05", 0)).toBe("2026-05");
    expect(addMonths("2026-01", 12)).toBe("2027-01");
  });

  it("round-trips with monthDistance", () => {
    expect(monthDistance("2025-11", addMonths("2025-11", 4))).toBe(4);
  });
});
