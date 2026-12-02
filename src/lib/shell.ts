/** A POSIX shell word in single quotes: each `'` closes the quote, adds an escaped one, and reopens it. */
export const shellQuote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
