/**
 * Magic-byte detection for uploaded cover images.
 * Complements client MIME checks — a client-supplied `file.type` is
 * attacker-controlled, but the leading bytes of the file are not.
 */

export type DetectedImageType = "image/jpeg" | "image/png" | "image/webp" | "image/gif";

export function detectImageType(buffer: Buffer): DetectedImageType | null {
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 && buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a) {
    return "image/png";
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  if (buffer.length >= 6) {
    const head = buffer.toString("ascii", 0, 6);
    if (head === "GIF87a" || head === "GIF89a") return "image/gif";
  }
  return null;
}

export function verifyImageSignature(
  buffer: Buffer,
  claimedType: string,
): { ok: true } | { ok: false; message: string } {
  const detected = detectImageType(buffer);
  if (!detected) {
    return { ok: false, message: "This file does not look like a supported image." };
  }
  if (detected !== claimedType) {
    return {
      ok: false,
      message: `The file contents (${detected.replace("image/", "")}) do not match the selected type. Use the original image file.`,
    };
  }
  return { ok: true };
}
