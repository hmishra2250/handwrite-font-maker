import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
// @ts-expect-error a plain script
import { licences, SHIPPED } from "../tools/licences.mjs";

it("the site carries the licence of every package it sends to the browser, in the version in use", () => {
  expect(readFileSync("public/third-party-licences.txt", "utf8")).toBe(licences());
  const { dependencies } = JSON.parse(readFileSync("package.json", "utf8"));
  for (const name of Object.keys(dependencies)) expect(SHIPPED).toContain(name);
});
