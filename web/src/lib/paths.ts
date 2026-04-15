import path from "node:path";

/**
 * Absolute path to the qwen3-tts project root (the parent of web/).
 * All server-side filesystem access goes through these helpers so the Python
 * sidecar and Next.js agree on where voices and outputs live.
 */
export const PROJECT_ROOT = path.resolve(process.cwd(), "..");
export const VOICES_DIR = path.join(PROJECT_ROOT, "voices");
export const OUTPUTS_DIR = path.join(PROJECT_ROOT, "outputs");

export function voiceDir(id: string): string {
  return path.join(VOICES_DIR, id);
}

export function voiceRefPath(id: string): string {
  return path.join(voiceDir(id), "ref.wav");
}

export function voiceTranscriptPath(id: string): string {
  return path.join(voiceDir(id), "transcript.txt");
}

export function voiceMetaPath(id: string): string {
  return path.join(voiceDir(id), "meta.json");
}
