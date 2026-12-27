import { familyName, postScriptName } from "./names";

/**
 * A profile that adds fonts to an iPhone or iPad: the only way in without an app from the store. The person opens it
 * and taps Install in Settings. A phone keeps just one waiting profile, so all styles of a family travel in one.
 * Rules: https://developer.apple.com/documentation/devicemanagement/font
 */
export function iphoneProfile(font: Uint8Array | Uint8Array[], wanted: string): Uint8Array<ArrayBuffer> {
  const name = familyName(wanted);
  // Both ids depend on names alone, so that an improved font takes the place of the one installed before.
  const id = `font.handwriting.${uuid(name)}`, ONLY_IPHONE_AND_IPAD = 1;
  const payloads = (Array.isArray(font) ? font : [font]).map((file) => {
    const postScript = postScriptName(file);
    return { Font: file, Name: postScript, PayloadDisplayName: postScript, PayloadIdentifier: `${id}.${postScript}`, PayloadType: "com.apple.font", PayloadUUID: uuid(postScript), PayloadVersion: 1 };
  });
  return new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
${plist({
    PayloadContent: payloads,
    PayloadDescription: "Adds this handwriting font to your apps. It changes nothing else, and you can remove it at any time.",
    PayloadDisplayName: name,
    PayloadIdentifier: id,
    PayloadType: "Configuration",
    PayloadUUID: uuid(id),
    PayloadVersion: 1,
    TargetDeviceType: ONLY_IPHONE_AND_IPAD,
  })}
</plist>
`);
}

type Value = string | number | Uint8Array | Value[] | { [key: string]: Value };
/** A value in Apple's own dialect of XML. */
function plist(value: Value): string {
  if (typeof value === "number") return `<integer>${value}</integer>`;
  if (typeof value === "string") return `<string>${escape(value)}</string>`;
  if (value instanceof Uint8Array) return `<data>${base64(value)}</data>`;
  if (Array.isArray(value)) return `<array>\n${value.map(plist).join("\n")}\n</array>`;
  return `<dict>\n${Object.entries(value).map(([key, v]) => `<key>${key}</key>\n${plist(v)}`).join("\n")}\n</dict>`;
}
const escape = (text: string) => text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
function base64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

/** An id in the usual form, always the same for the same text. */
function uuid(text: string): string {
  const hex = [1, 2, 3, 4].map((seed) => {
    let h = Math.imul(seed, 0x9e3779b1);
    for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) ^ (h >>> 15);
    return (h >>> 0).toString(16).padStart(8, "0");
  }).join("");
  const FREE_FORM = "8";
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${FREE_FORM}${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
}
