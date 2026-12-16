// An "M" shaded into an answer sheet. 1 is a filled bubble, 0 an empty one.
const M = ["10001", "11011", "10101", "10001", "10001"];

/** Pointing at it shades the M in again, one bubble at a time. */
export function MarkrLogo() {
  const bubbles = M.flatMap((row, y) => [...row].map((bubble, x) => ({ x, y, filled: bubble === "1" })));
  return (
    <svg className="markr-logo" viewBox="0 0 50 50" aria-hidden="true" focusable="false">
      {bubbles.map(({ x, y }) => (
        <circle key={`${x}-${y}`} cx={x * 10 + 5} cy={y * 10 + 5} r={3.5} fill="none" stroke="var(--ring)" strokeWidth={1.2} />
      ))}
      {bubbles.filter(({ filled }) => filled).map(({ x, y }) => (
        <circle
          key={`${x}-${y}`}
          className="shaded"
          cx={x * 10 + 5}
          cy={y * 10 + 5}
          r={4.3}
          fill="var(--fill)"
          style={{ animationDelay: `${x * 70 + y * 25}ms` }}
        />
      ))}
    </svg>
  );
}

/** Vicumbria's arms: a star over an open book and a river. */
export function VicumbrianCrest() {
  return (
    <svg viewBox="0 0 44 50" aria-hidden="true" focusable="false">
      <path d="M2 2h40v24c0 11-8 18-20 22C10 44 2 37 2 26Z" fill="var(--raised)" stroke="var(--ink)" strokeWidth="2" />
      <path d="m22 5.5 1.9 4.2 4.6.5-3.4 3.1.9 4.5-4-2.3-4 2.3.9-4.5-3.4-3.1 4.6-.5Z" fill="var(--fill)" />
      <path d="M22 22c-3-2-7-2.6-12-2v10c5-.6 9 0 12 2 3-2 7-2.6 12-2V20c-5-.6-9 0-12 2Zm0 0v10" fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" />
      <path d="M8.5 36.5c3-2 5.5-2 8.5 0s6.5 2 9.5 0 6-2 8.5 0M14 41.5c2.7-1.6 5-1.6 8 0s5.5 1.6 8 0" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
