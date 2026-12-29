"use client";
import { uploadImage } from "@/actions/account";

/** Shrinks a photo on the device first, so uploads work on a slow connection. */
export async function uploadPhoto(file: File, kind: "proof" | "selfie" | "logo" | "avatar") {
  const max = kind === "proof" ? 1600 : 640;
  let blob: Blob = file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const png = kind === "logo";
    blob = (await new Promise<Blob | null>((r) => c.toBlob(r, png ? "image/png" : "image/jpeg", 0.82))) ?? file;
  } catch {
    // Not decodable here: send the original and let the server decide.
  }
  const form = new FormData();
  form.set("file", new File([blob], "image", { type: blob.type }));
  form.set("kind", kind);
  return uploadImage(form);
}
