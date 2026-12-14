/** Longest title taken from a message before it is cut short with an ellipsis. */
export const CHAT_TITLE_MAX_LENGTH = 35;

/** Builds a chat title from a message: the text itself, or its first 35 characters plus "..." when longer. */
export function chatTitleFrom(text: string): string {
  return text.length > CHAT_TITLE_MAX_LENGTH ? `${text.slice(0, CHAT_TITLE_MAX_LENGTH)}...` : text;
}
