/**
 * Built-in recording scripts. The user reads one aloud, we save the audio
 * plus the exact transcript — no manual typing or Whisper needed.
 *
 * Each script is ~12–18 seconds when read at a natural pace and covers a
 * range of phonemes and prosody.
 */
export type RecordingScript = {
  id: string;
  title: string;
  description: string;
  estimatedSeconds: number;
  text: string;
};

export const RECORDING_SCRIPTS: RecordingScript[] = [
  {
    id: "pangrams",
    title: "Broad coverage",
    description: "Pangrams and clear consonants — strongest phoneme variety.",
    estimatedSeconds: 14,
    text: "The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs. How vexingly quick daft zebras jump! We promptly judged antique ivory buckles for the next prize.",
  },
  {
    id: "conversational",
    title: "Conversational",
    description: "Natural prosody — best if you want a casual, expressive voice.",
    estimatedSeconds: 16,
    text: "Honestly, I wasn't sure what to expect when I first tried it, but after a couple of minutes I was hooked. You know that feeling when something just works? Yeah, that's exactly what happened here — smooth, simple, and a little bit magical.",
  },
  {
    id: "narrative",
    title: "Narrative",
    description: "Varied pacing and longer words — good for audiobook-style voices.",
    estimatedSeconds: 17,
    text: "Across the quiet harbor, lanterns flickered against the evening tide, and a salt-laced breeze carried the distant call of gulls. She paused at the railing, notebook in hand, and began to sketch the outline of a ship she had never seen before.",
  },
];

export function findScript(id: string): RecordingScript | undefined {
  return RECORDING_SCRIPTS.find((s) => s.id === id);
}
