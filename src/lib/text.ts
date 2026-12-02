/** Small pieces of wording shared by the dialogs and the import and export reports. */

/** "1 request", "3 requests"; `many` for words that don't just take an "s" ("2 binary bodies"). */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
