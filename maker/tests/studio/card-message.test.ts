import { describe, expect, it } from "vitest";
import { checkMessage } from "@/lib/cards/message";
import type { Project } from "@/lib/types";

const project = { letters: [{ id: "a", ch: "a" }, { id: "b", ch: "b" }], off: ["b"] } as Project;
const check = (value: string) => checkMessage(value, "abé", project);
describe("card messages", () => {
  it("counts code points, keeps interior lines and preserves overflow for correction", () => {
    expect(check("a\r\n\r\ne\u0301")).toMatchObject({ count: 4, message: "a\n\né", error: "" });
    expect(check("a".repeat(280)).error).toBe("");
    const long = "a".repeat(280) + "🫖";
    expect(check(long)).toMatchObject({ count: 281, message: long, error: "Shorten by 1 character." });
  });
  it("distinguishes inferred letters from unavailable ones", () => {
    expect(check("abba")).toMatchObject({ inferred: "b", error: "" });
    expect(check("a😄").error).toContain("😄");
    expect(check("a\u200d").error).toContain("U+200D");
    expect(check("  \n\t").error).toContain("Write a message");
  });
});
