// Changes shown at once and saved behind the screen, one after another for each thing. Two quick changes
// never undo each other: what is on screen is always the last thing the server said, with every change that is
// still on its way put on top. A change that fails is taken off again, and only that one.
export type Failed = { why: unknown };

export function makeQueue<T extends { id: string }, C>(apply: (thing: T, change: C) => T, save: (id: string, change: C) => Promise<T>) {
  const open = new Map<string, { base: T; waiting: C[]; last: Promise<unknown> }>();
  /** Answers null once this change is saved, or what stopped it. `show` gets the thing as it should look, now and after each answer. */
  return async (thing: T, change: C, show: (thing: T) => void): Promise<Failed | null> => {
    const now = open.get(thing.id) ?? { base: thing, waiting: [], last: Promise.resolve() };
    open.set(thing.id, now);
    now.waiting.push(change);
    const draw = () => show(now.waiting.reduce(apply, now.base));
    draw();
    const mine = now.last.then(async () => {
      try { now.base = await save(thing.id, change); return null; } catch (why) { return { why }; }
      finally { now.waiting.splice(now.waiting.indexOf(change), 1); draw(); if (!now.waiting.length) open.delete(thing.id); }
    });
    now.last = mine;
    return mine;
  };
}
