import { mkdir, rm, copyFile } from "node:fs/promises";

// Publish site files only; repository files and credentials must never be assets.
await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
for (const folder of ["qa", "admin"]) {
  await mkdir(`dist/${folder}`, { recursive: true });
}
for (const file of [
  "index.html", "carousel.js", "favicon.svg", "theme.css", "theme.js",
  "qa/index.html", "qa/qa.css", "qa/qa-client.js",
  "admin/index.html", "admin/admin.css", "admin/admin.js",
]) {
  await copyFile(file, `dist/${file}`);
}
