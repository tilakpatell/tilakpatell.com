import { expect, it } from 'vitest';
import { createConversation } from './conversation';

it('lets the challenged resident withhold dialogue while other residents still speak', () => {
  const respond = createConversation();
  expect(respond('farmer', 'challenge', 0)).toBeTruthy();
  expect(respond('farmer', 'talk', 1)).toBeTruthy();
  expect(respond('guard', 'talk', 1)).toBeNull();
  expect(respond('farmer', 'greet', 2)).toBe('I need a minute.');
  expect(respond('farmer', 'talk', 3)).toBeTruthy();
  respond('farmer', 'greet', 5);
  expect(respond('farmer', 'talk', 6)).toBeNull();
  respond('guard', 'challenge', 8);
  expect(respond('guard', 'talk', 29)).toBeNull();
});
