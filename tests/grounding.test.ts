import { describe, expect, it } from "vitest";
import {
  assertGroundedNumbers,
  extractNumbers,
  findUngroundedNumbers,
} from "@/lib/ai/grounding";

describe("extractNumbers", () => {
  it("parses decimals, thousands separators and decimal commas", () => {
    expect(extractNumbers("from 4.00 to 3.5, 1,200 reviews, 4,5")).toEqual([
      4, 3.5, 1200, 4.5,
    ]);
  });

  it("ignores text without digits", () => {
    expect(extractNumbers("two points down")).toEqual([]);
  });
});

describe("findUngroundedNumbers", () => {
  it("returns nothing when every number appears in a source", () => {
    expect(
      findUngroundedNumbers("overall 4.0, down 2", ["overall 4.00 (-2)"]),
    ).toEqual([]);
  });

  it("returns the numbers no source contains", () => {
    expect(
      findUngroundedNumbers("average 3.85 across 9 reviews", [
        "154 reviews, overall 3.85",
      ]),
    ).toEqual([9]);
  });

  it("de-duplicates repeated misses", () => {
    expect(findUngroundedNumbers("7 and 7", [])).toEqual([7]);
  });
});

describe("assertGroundedNumbers", () => {
  it("throws with the context and the missing numbers", () => {
    expect(() =>
      assertGroundedNumbers("dropped 9", ["dropped 2"], "attention reason"),
    ).toThrow(/attention reason.*9/);
  });

  it("passes when every number is grounded", () => {
    expect(() =>
      assertGroundedNumbers("dropped 2", ["dropped 2"], "attention reason"),
    ).not.toThrow();
  });
});
