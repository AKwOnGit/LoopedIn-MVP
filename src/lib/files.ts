import path from "node:path";

/** Uploaded homework photos live here (git-ignored), served by /api/files/:name. */
export const UPLOAD_DIR = path.join(process.cwd(), "uploads");

/** Only plain generated names are served, so paths like "../.env" can never resolve. */
export const isSafeFileName = (name: string) => /^[A-Za-z0-9_-]+\.(png|jpg)$/.test(name);
