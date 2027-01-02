import { isBasic } from "@/lib/studio/chars";
import { plain } from "@/lib/studio/plain";
import type { Project } from "@/lib/types";

export const LIMIT = 280;

export function checkMessage(raw: string, made: string, project: Project) {
  const normalized = plain(raw).normalize("NFC");
  const count = [...normalized].length;
  const message = normalized.trim().replace(/\t/g, "    ");
  if (!message || count > LIMIT) return { count, message, inferred: "", error: count > LIMIT
    ? `Shorten by ${count - LIMIT} character${count - LIMIT === 1 ? "" : "s"}.`
    : "Write a message first." };
  const absent = [...new Set(message)].filter(c => c !== " " && c !== "\n" && !made.includes(c));
  const own = new Set(project.letters.filter(l => l.source !== "suggested" && !project.off?.includes(l.id)).map(l => l.ch));
  const inferred = [...new Set(message.normalize("NFD"))].filter(c => isBasic(c) && !own.has(c)).join(" ");
  const missing = absent.map(c => /[\p{M}\p{C}\p{Z}]/u.test(c) ? "U+" + c.codePointAt(0)!.toString(16).toUpperCase().padStart(4,"0") : c);
  return { count, message, inferred, error: missing.length ? `Replace these characters or go back to your font. ${missing.join(" ")}` : "" };
}
