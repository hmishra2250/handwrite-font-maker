import sharp from "sharp";
import type { AnyMap } from "@/lib/photo/raster";

/** Saves a map as a grey picture, dark for high values. */
export const saveMap = (file: string, m: AnyMap, full = 1) =>
  sharp(Buffer.from(Uint8Array.from(m.d as ArrayLike<number> as number[], (v) => Math.max(0, Math.min(255, 255 - (v / full) * 255)))), { raw: { width: m.w, height: m.h, channels: 1 } }).png().toFile(file);
