import { describe, expect, it } from "vitest";
import {
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/session-token";

const SECRET = "test-secret";
const NOW_SECONDS = 1_800_000_000;
const PAYLOAD: SessionPayload = {
  uid: "user-1",
  role: "manager",
  exp: NOW_SECONDS + 3600,
};

describe("session tokens", () => {
  it("roundtrips a signed token", () => {
    const token = signSessionToken(PAYLOAD, SECRET);
    expect(verifySessionToken(token, SECRET, NOW_SECONDS)).toEqual(PAYLOAD);
  });

  it("rejects a tampered payload", () => {
    const token = signSessionToken(PAYLOAD, SECRET);
    const [body, signature] = token.split(".");
    const decoded = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as SessionPayload;
    const forgedBody = Buffer.from(
      JSON.stringify({ ...decoded, uid: "attacker" }),
      "utf8",
    ).toString("base64url");

    expect(
      verifySessionToken(`${forgedBody}.${signature}`, SECRET, NOW_SECONDS),
    ).toBeNull();
  });

  it("rejects a tampered signature", () => {
    const token = signSessionToken(PAYLOAD, SECRET);
    const [body, signature] = token.split(".");
    const last = signature.at(-1) ?? "A";
    const replacement = last === "A" ? "B" : "A";
    const forgedSignature = `${signature.slice(0, -1)}${replacement}`;

    expect(
      verifySessionToken(`${body}.${forgedSignature}`, SECRET, NOW_SECONDS),
    ).toBeNull();
  });

  it("rejects an expired token", () => {
    const expired = signSessionToken(
      { ...PAYLOAD, exp: NOW_SECONDS - 1 },
      SECRET,
    );
    expect(verifySessionToken(expired, SECRET, NOW_SECONDS)).toBeNull();
    // One second earlier it was still valid.
    expect(verifySessionToken(expired, SECRET, NOW_SECONDS - 2)).toEqual({
      ...PAYLOAD,
      exp: NOW_SECONDS - 1,
    });
  });

  it("rejects an invalid role", () => {
    const forged = {
      ...PAYLOAD,
      role: "admin",
    } as unknown as SessionPayload;
    const token = signSessionToken(forged, SECRET);
    expect(verifySessionToken(token, SECRET, NOW_SECONDS)).toBeNull();
  });

  it("rejects malformed tokens", () => {
    for (const token of ["", "a", "a.b.c"]) {
      expect(verifySessionToken(token, SECRET, NOW_SECONDS)).toBeNull();
    }
    expect(verifySessionToken(undefined, SECRET, NOW_SECONDS)).toBeNull();
  });

  it("refuses to sign with an empty secret", () => {
    expect(() => signSessionToken(PAYLOAD, "")).toThrow();
  });
});
