const DEVANAGARI = /\p{Script=Devanagari}/u;

/** "hi" for text with Hindi letters, so it gets the right font and voice.
 *  Undefined keeps the page language. Hinglish uses Latin letters and stays as is. */
export const langOf = (text: string): "hi" | undefined => (DEVANAGARI.test(text) ? "hi" : undefined);
