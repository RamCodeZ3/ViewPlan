/**
 * Messages the server already classified as off-topic. Repeating one is answered locally with
 * the cached explanation, without another request.
 */
const offTopic = new Set<string>();

export function normalizeMessage(message: string): string {
  return message
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export const isKnownOffTopic = (message: string) => offTopic.has(normalizeMessage(message));

export const rememberOffTopic = (message: string) => {
  offTopic.add(normalizeMessage(message));
};

export const forgetOffTopic = () => offTopic.clear();
