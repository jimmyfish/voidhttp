// Fails when package.json, src-tauri/Cargo.toml and src-tauri/tauri.conf.json disagree on
// the app version. With a tag argument (v0.1.12 or 0.1.12) it also checks the tag matches,
// so a release can't be built from a commit whose version wasn't bumped.
//
//   bun scripts/check-version.mjs
//   bun scripts/check-version.mjs v0.1.12

import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

const versions = {
  "package.json": JSON.parse(read("package.json")).version,
  "src-tauri/tauri.conf.json": JSON.parse(read("src-tauri/tauri.conf.json")).version,
  "src-tauri/Cargo.toml": read("src-tauri/Cargo.toml").match(/^\[package\][\s\S]*?^version\s*=\s*"([^"]+)"/m)?.[1],
};

const tag = process.argv[2]?.replace(/^refs\/tags\//, "").replace(/^v/, "");
if (tag) versions["git tag"] = tag;

const distinct = new Set(Object.values(versions));
if (distinct.size !== 1 || distinct.has(undefined)) {
  console.error("Version mismatch:");
  for (const [file, v] of Object.entries(versions)) console.error(`  ${file.padEnd(28)} ${v ?? "(not found)"}`);
  process.exit(1);
}
console.log(`Version ${[...distinct][0]} everywhere.`);
