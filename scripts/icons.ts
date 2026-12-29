import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

/** Draws every app icon from one mark. Run again after changing the mark: npx tsx scripts/icons.ts */
const art = (scale: number) => `<g transform="translate(20 20) scale(${scale}) translate(-20 -20)"><path d="M8.5 27a11.5 11.5 0 0 1 23 0" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/><circle cx="13.4" cy="17.4" r="4.6" fill="#eef25c" stroke="#0e0e10" stroke-width="2.2"/></g>`;
const svg = (bg: string, scale = 1) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">${bg}${art(scale)}</svg>`;
const round = svg(`<rect width="40" height="40" rx="12" fill="#0e0e10"/>`);
const full = svg(`<rect width="40" height="40" fill="#0e0e10"/>`, 0.82);
const bare = svg("", 0.62);
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path d="M6 29a14 14 0 0 1 28 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="20" cy="29" r="4" fill="#fff"/></svg>`;

async function main() {
  const png = (s: string, size: number, to: string) => sharp(Buffer.from(s), { density: 1200 }).resize(size, size).png().toFile(to);
  await mkdir("public/icons", { recursive: true });
  await writeFile("public/icons/icon.svg", round);
  await Promise.all([png(round, 192, "public/icons/icon-192.png"), png(round, 512, "public/icons/icon-512.png"), png(full, 512, "public/icons/maskable-512.png"), png(full, 180, "public/icons/apple-180.png"), png(badge, 96, "public/icons/badge-96.png")]);
  const android = process.argv.includes("--android") ? "android/app/src/main/res" : null;
  if (android) {
    for (const [d, legacy, layer] of [["mdpi", 48, 108], ["hdpi", 72, 162], ["xhdpi", 96, 216], ["xxhdpi", 144, 324], ["xxxhdpi", 192, 432]] as const) {
      const dir = `${android}/mipmap-${d}`;
      await Promise.all([png(round, legacy, `${dir}/ic_launcher.png`), png(round, legacy, `${dir}/ic_launcher_round.png`), png(bare, layer, `${dir}/ic_launcher_foreground.png`)]);
    }
  }
  console.log("Icons written.");
}
main();
