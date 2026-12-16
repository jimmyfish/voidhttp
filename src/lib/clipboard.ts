import { useStore } from "../store";

/** Puts `text` on the clipboard and says `ok` in a toast; a refusal (no permission, no focus) says why instead. */
export async function copyText(text: string, ok: string): Promise<void> {
  const { notify } = useStore.getState();
  try {
    await navigator.clipboard.writeText(text);
    notify(ok);
  } catch (e) {
    notify(`Could not copy: ${e}`);
  }
}
