import { spawn } from "node:child_process";

export type WavConvertOptions = {
  sampleRate?: number;
  channels?: number;
};

/**
 * Convert an arbitrary audio buffer to 16-bit PCM WAV using the system
 * ffmpeg binary. Input and output stream through pipes so no temp files
 * hit disk.
 *
 * Throws if ffmpeg is not on PATH or exits non-zero. The thrown error
 * includes the ffmpeg stderr tail for diagnosis.
 */
export async function convertToWav(
  input: Buffer,
  opts: WavConvertOptions = {},
): Promise<Buffer> {
  const sampleRate = opts.sampleRate ?? 22050;
  const channels = opts.channels ?? 1;

  return new Promise<Buffer>((resolve, reject) => {
    const ffmpeg = spawn(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        "pipe:0",
        "-ar",
        String(sampleRate),
        "-ac",
        String(channels),
        "-acodec",
        "pcm_s16le",
        "-f",
        "wav",
        "pipe:1",
      ],
      { stdio: ["pipe", "pipe", "pipe"] },
    );

    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];

    ffmpeg.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
    ffmpeg.stderr.on("data", (chunk: Buffer) => stderr.push(chunk));

    ffmpeg.once("error", reject);
    ffmpeg.once("close", (code) => {
      if (code === 0) {
        resolve(Buffer.concat(stdout));
      } else {
        const tail = Buffer.concat(stderr).toString("utf8").slice(-500);
        reject(new Error(`ffmpeg exited ${code}: ${tail || "(no stderr)"}`));
      }
    });

    ffmpeg.stdin.on("error", reject);
    ffmpeg.stdin.write(input);
    ffmpeg.stdin.end();
  });
}
