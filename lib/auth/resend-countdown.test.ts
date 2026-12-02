import { describe, expect, it } from "vitest";
import { RESEND_COOLDOWN_SECONDS, remainingSeconds } from "./resend-countdown";

describe("remainingSeconds", () => {
  it("hned po odeslání zbývá celých 60 s", () => {
    const sentAt = 1_000_000;
    expect(remainingSeconds(sentAt + RESEND_COOLDOWN_SECONDS * 1000, sentAt)).toBe(60);
  });

  it("zaokrouhluje nahoru", () => {
    expect(remainingSeconds(10_000, 9_001)).toBe(1);
    expect(remainingSeconds(10_000, 8_999)).toBe(2);
  });

  it("po uplynutí je 0, nikdy záporné", () => {
    expect(remainingSeconds(10_000, 10_000)).toBe(0);
    expect(remainingSeconds(10_000, 99_000)).toBe(0);
  });
});
