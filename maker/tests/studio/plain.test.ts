import { expect, it } from "vitest";
import { plain } from "@/lib/studio/plain";

it("pasted text loses what nobody wrote: joined letters, hidden signs and odd line breaks", () => {
  expect(plain("of\ufb01ce\r\nsu\u00adgar\u2028a\u200bb\ufeff\vc")).toBe("office\nsugar\nab\nc");
  expect(plain("Zoë’s café – ₹5")).toBe("Zoë’s café – ₹5");
});
