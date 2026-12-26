/**
 * Later features. They are complete in demo mode, but the backend may not
 * support them yet. Set one to false and every trace of it leaves the app.
 */
export const features = {
  /** Speech input and spoken replies (en-IN, hi-IN). */
  voice: true,
  /** Hindi and Hinglish example prompts. */
  hinglish: true,
  /** Order status pushed into the chat and the tiffin. */
  liveTracking: false,
  /** "Your usual" cards and one-tap reorder. */
  usual: false,
  /** Shareable link where friends add their own items. */
  groupOrders: false,
  /** Ideas based on time of day or weather. */
  suggestions: false,
  /** Page of guardrail test results from the server. */
  attackReport: false,
} as const satisfies Record<string, boolean>;

export type FeatureName = keyof typeof features;

/** Widened to boolean so switching a flag never causes type errors. */
export function isOn(name: FeatureName): boolean {
  return features[name];
}
