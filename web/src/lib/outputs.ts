import { promises as fs } from "node:fs";
import path from "node:path";

import { OUTPUTS_DIR } from "./paths";

export type OutputMeta = {
  id: string;
  voiceId: string;
  voiceName: string;
  voiceEmoji: string;
  voiceColor: string;
  text: string;
  language: string;
  durationSeconds: number;
  generationSeconds: number;
  createdAt: string;
};

export class OutputNotFoundError extends Error {}
export class InvalidOutputIdError extends Error {}

const ID_RE = /^[0-9]{8}-[0-9]{6}-[0-9]{3}-[a-z0-9-]{1,40}$/;

export function assertValidOutputId(id: string): void {
  if (!ID_RE.test(id)) {
    throw new InvalidOutputIdError(`invalid output id: ${id}`);
  }
}

function pad(n: number, len: number): string {
  return n.toString().padStart(len, "0");
}

export function nextOutputId(voiceId: string): string {
  const d = new Date();
  const ts = `${d.getFullYear()}${pad(d.getMonth() + 1, 2)}${pad(d.getDate(), 2)}-${pad(d.getHours(), 2)}${pad(d.getMinutes(), 2)}${pad(d.getSeconds(), 2)}-${pad(d.getMilliseconds(), 3)}`;
  return `${ts}-${voiceId}`;
}

export function outputWavPath(id: string): string {
  return path.join(OUTPUTS_DIR, `${id}.wav`);
}

export function outputMetaPath(id: string): string {
  return path.join(OUTPUTS_DIR, `${id}.json`);
}

export async function ensureOutputsDir(): Promise<void> {
  await fs.mkdir(OUTPUTS_DIR, { recursive: true });
}

export async function saveOutput(meta: OutputMeta, wav: Buffer): Promise<void> {
  await ensureOutputsDir();
  await Promise.all([
    fs.writeFile(outputWavPath(meta.id), wav),
    fs.writeFile(outputMetaPath(meta.id), JSON.stringify(meta, null, 2) + "\n", "utf8"),
  ]);
}

export async function listOutputs(limit = 50): Promise<OutputMeta[]> {
  await ensureOutputsDir();
  const entries = await fs.readdir(OUTPUTS_DIR, { withFileTypes: true });
  const metas: OutputMeta[] = [];
  for (const e of entries) {
    if (!e.isFile() || !e.name.endsWith(".json")) continue;
    try {
      const raw = await fs.readFile(path.join(OUTPUTS_DIR, e.name), "utf8");
      metas.push(JSON.parse(raw) as OutputMeta);
    } catch {
      // ignore malformed sidecar
    }
  }
  metas.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return metas.slice(0, limit);
}

export async function getOutput(id: string): Promise<OutputMeta> {
  assertValidOutputId(id);
  try {
    const raw = await fs.readFile(outputMetaPath(id), "utf8");
    return JSON.parse(raw) as OutputMeta;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new OutputNotFoundError(id);
    }
    throw err;
  }
}

export async function deleteOutput(id: string): Promise<void> {
  assertValidOutputId(id);
  await Promise.all([
    fs.rm(outputWavPath(id), { force: true }),
    fs.rm(outputMetaPath(id), { force: true }),
  ]);
}

export async function readOutputWav(id: string): Promise<Buffer> {
  assertValidOutputId(id);
  try {
    return await fs.readFile(outputWavPath(id));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new OutputNotFoundError(id);
    }
    throw err;
  }
}

export function isOutputNotFound(err: unknown): err is OutputNotFoundError {
  return err instanceof OutputNotFoundError;
}

export function isInvalidOutputId(err: unknown): err is InvalidOutputIdError {
  return err instanceof InvalidOutputIdError;
}
