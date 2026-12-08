/**
 * Check-in photos go to a private Vercel Blob store that we control, not just
 * Telegram file ids (which can expire). The DB keeps the blob pathname; the
 * web UI streams it back to signed-in users with `get(path, { access: "private" })`.
 */
export async function storeCheckInPhoto(input: {
  bytes: Uint8Array;
  personId: number;
  goalId: number;
  at: Date;
  extension: string;
  contentType: string;
}): Promise<string> {
  const { put } = await import("@vercel/blob");
  const day = input.at.toISOString().slice(0, 10);
  const pathname = `check-ins/${day.slice(0, 7)}/${day}-g${input.goalId}-p${input.personId}.${input.extension}`;
  const blob = await put(pathname, Buffer.from(input.bytes), {
    access: "private",
    contentType: input.contentType,
    addRandomSuffix: true,
  });
  return blob.pathname;
}
