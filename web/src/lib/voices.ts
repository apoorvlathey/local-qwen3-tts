import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";

import {
  VOICES_DIR,
  voiceDir,
  voiceMetaPath,
  voiceRefPath,
  voiceTranscriptPath,
} from "./paths";

export type VoiceMeta = {
  id: string;
  name: string;
  emoji: string;
  color: string;
  language: string;
  createdAt: string;
  updatedAt?: string;
  refSeconds: number;
  scriptId?: string;
};

export type Voice = VoiceMeta & {
  transcript: string;
};

export class VoiceNotFoundError extends Error {}
export class InvalidVoiceIdError extends Error {}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;

export function assertValidId(id: string): void {
  if (!SLUG_RE.test(id)) {
    throw new InvalidVoiceIdError(`invalid voice id: ${id}`);
  }
}

function slugify(raw: string): string {
  const base = raw
    .toLowerCase()
    .replace(/['"]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return base || "voice";
}

async function uniqueId(base: string): Promise<string> {
  // Try the bare slug first, then append a short random suffix on collision.
  const tries = [base, ...Array.from({ length: 4 }, () => `${base}-${randomBytes(2).toString("hex")}`)];
  for (const candidate of tries) {
    try {
      await fs.access(voiceDir(candidate));
    } catch {
      return candidate;
    }
  }
  throw new Error("could not allocate unique voice id");
}

export async function ensureVoicesDir(): Promise<void> {
  await fs.mkdir(VOICES_DIR, { recursive: true });
}

export async function listVoices(): Promise<VoiceMeta[]> {
  await ensureVoicesDir();
  const entries = await fs.readdir(VOICES_DIR, { withFileTypes: true });
  const metas: VoiceMeta[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (!SLUG_RE.test(entry.name)) continue;
    try {
      const raw = await fs.readFile(voiceMetaPath(entry.name), "utf8");
      metas.push(JSON.parse(raw) as VoiceMeta);
    } catch {
      // Skip malformed voice dirs silently.
    }
  }
  metas.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return metas;
}

export async function getVoice(id: string): Promise<Voice> {
  assertValidId(id);
  try {
    const [metaRaw, transcript] = await Promise.all([
      fs.readFile(voiceMetaPath(id), "utf8"),
      fs.readFile(voiceTranscriptPath(id), "utf8"),
    ]);
    const meta = JSON.parse(metaRaw) as VoiceMeta;
    return { ...meta, transcript };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new VoiceNotFoundError(id);
    }
    throw err;
  }
}

export async function deleteVoice(id: string): Promise<void> {
  assertValidId(id);
  try {
    await fs.rm(voiceDir(id), { recursive: true, force: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
}

export type CreateVoiceInput = {
  name: string;
  emoji: string;
  color: string;
  language: string;
  transcript: string;
  refWavBytes: Buffer;
  refSeconds: number;
  scriptId?: string;
};

export async function createVoice(input: CreateVoiceInput): Promise<Voice> {
  await ensureVoicesDir();

  const slug = slugify(input.name);
  const id = await uniqueId(slug);
  const dir = voiceDir(id);

  await fs.mkdir(dir, { recursive: true });

  const meta: VoiceMeta = {
    id,
    name: input.name.trim().slice(0, 80) || "Untitled voice",
    emoji: input.emoji || "🎙️",
    color: input.color || "#f59e0b",
    language: input.language || "English",
    createdAt: new Date().toISOString(),
    refSeconds: Math.round(input.refSeconds * 10) / 10,
    scriptId: input.scriptId,
  };

  await fs.writeFile(voiceRefPath(id), input.refWavBytes);
  await fs.writeFile(voiceTranscriptPath(id), input.transcript.trim() + "\n", "utf8");
  await fs.writeFile(voiceMetaPath(id), JSON.stringify(meta, null, 2) + "\n", "utf8");

  return { ...meta, transcript: input.transcript.trim() };
}

export type UpdateVoiceRecordingInput = {
  id: string;
  name?: string;
  transcript: string;
  refWavBytes: Buffer;
  refSeconds: number;
  language?: string;
  scriptId?: string;
};

async function readExistingMeta(id: string): Promise<VoiceMeta> {
  try {
    const raw = await fs.readFile(voiceMetaPath(id), "utf8");
    return JSON.parse(raw) as VoiceMeta;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new VoiceNotFoundError(id);
    }
    throw err;
  }
}

function cleanName(raw: string | undefined, fallback: string): string {
  const trimmed = raw?.trim().slice(0, 80);
  return trimmed || fallback;
}

export async function updateVoiceRecording(input: UpdateVoiceRecordingInput): Promise<Voice> {
  assertValidId(input.id);
  const existing = await readExistingMeta(input.id);

  const next: VoiceMeta = {
    ...existing,
    name: cleanName(input.name, existing.name),
    language: input.language?.trim() || existing.language,
    updatedAt: new Date().toISOString(),
    refSeconds: Math.round(input.refSeconds * 10) / 10,
    scriptId: input.scriptId ?? existing.scriptId,
  };

  await fs.writeFile(voiceRefPath(input.id), input.refWavBytes);
  await fs.writeFile(voiceTranscriptPath(input.id), input.transcript.trim() + "\n", "utf8");
  await fs.writeFile(voiceMetaPath(input.id), JSON.stringify(next, null, 2) + "\n", "utf8");

  return { ...next, transcript: input.transcript.trim() };
}

export type UpdateVoiceMetaInput = {
  id: string;
  name?: string;
  language?: string;
};

export async function updateVoiceMeta(input: UpdateVoiceMetaInput): Promise<VoiceMeta> {
  assertValidId(input.id);
  const existing = await readExistingMeta(input.id);

  const next: VoiceMeta = {
    ...existing,
    name: cleanName(input.name, existing.name),
    language: input.language?.trim() || existing.language,
    updatedAt: new Date().toISOString(),
  };

  await fs.writeFile(voiceMetaPath(input.id), JSON.stringify(next, null, 2) + "\n", "utf8");
  return next;
}

export function isVoiceNotFound(err: unknown): err is VoiceNotFoundError {
  return err instanceof VoiceNotFoundError;
}

export function isInvalidId(err: unknown): err is InvalidVoiceIdError {
  return err instanceof InvalidVoiceIdError;
}
