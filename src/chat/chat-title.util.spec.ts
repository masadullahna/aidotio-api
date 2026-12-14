import { CHAT_TITLE_MAX_LENGTH, chatTitleFrom } from './chat-title.util.js';

describe('chatTitleFrom', () => {
  it('keeps a short message as it is, without an ellipsis', () => {
    expect(chatTitleFrom('hi')).toBe('hi');
  });

  it('keeps a message of exactly the maximum length whole', () => {
    const text = 'a'.repeat(CHAT_TITLE_MAX_LENGTH);
    expect(chatTitleFrom(text)).toBe(text);
  });

  it('cuts a longer message to the maximum length and adds an ellipsis', () => {
    const title = chatTitleFrom('a'.repeat(CHAT_TITLE_MAX_LENGTH + 1));
    expect(title).toBe(`${'a'.repeat(CHAT_TITLE_MAX_LENGTH)}...`);
  });

  it('handles an empty message', () => {
    expect(chatTitleFrom('')).toBe('');
  });
});
