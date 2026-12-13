// A resident decides whether to share their authored dialogue. The clock is
// world time, so a pause cannot spend an argument's cooling-off period.
export function createConversation() {
  const residents = new Map();
  return function respond(id, action, now) {
    const until = residents.get(id);
    if (action === 'challenge') {
      residents.set(id, now + 20);
      return 'Give me some space.';
    }
    if (until !== undefined && now < until) {
      if (action !== 'greet' || now < until - 16) return 'I need a minute.';
      residents.delete(id);
      return 'All right. What did you want to ask?';
    }
    residents.delete(id);
    if (action === 'greet') return 'Good to see you.';
    return null; // ready to share the next authored line or offer
  };
}
