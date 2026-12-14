/**
 * OAuth 2.0 tokens, by the id of the request, folder or collection that sets the auth (src/lib/auth.ts),
 * and `authorize`: OAuth 2.0 and JWT turned into what they send.
 */
import type { OAuth2Token } from "../types";
import type { State } from "../store";
import { uid } from "../lib/model";
import { levelsFor } from "../lib/inherit";
import { cancelGrant, failureText, GrantCancelled, materialize, reopenGrant, runGrant, tokenKeyFor, tokenState } from "../lib/auth";
import type { GetState, SetState } from "./common";

export type OAuthSlice = Pick<
  State,
  "oauthTokens" | "oauthRuns" | "oauthFailed" | "tokenKeyOf" | "fetchOAuthToken" | "cancelOAuth" | "reopenOAuth" | "clearOAuthToken" | "authorize"
>;

/** OAuth 2.0 grants in flight, by token key: a second Send while one signs in waits for the same token. */
const grants = new Map<string, Promise<OAuth2Token | undefined>>();

function without<T>(rec: Record<string, T>, key: string): Record<string, T> {
  if (!(key in rec)) return rec;
  const { [key]: _gone, ...rest } = rec;
  return rest;
}

export function createOAuth(set: SetState, get: GetState): OAuthSlice {
  return {
    oauthTokens: {},
    oauthRuns: {},
    oauthFailed: {},

    tokenKeyOf(tabId) {
      const tab = get().tabs.find((t) => t.id === tabId);
      if (!tab) return tabId;
      // a settings tab edits the collection's or folder's own auth; a runner tab runs under it
      if (tab.kind === "settings") return tab.settings.folderId ?? tab.settings.collectionId;
      if (tab.kind === "runner") return tab.runner.folderId ?? tab.runner.collectionId;
      if (tab.kind === "mock") return tab.collectionId;
      return tokenKeyFor(levelsFor(get().collections, tab.savedRef), tab.request.auth, tab.savedRef, tabId);
    },

    fetchOAuthToken(key, auth, scope, refresh) {
      const running = grants.get(key);
      if (running) return running;
      const id = uid();
      const run = (async () => {
        set((s) => ({ oauthRuns: { ...s.oauthRuns, [key]: id }, oauthFailed: without(s.oauthFailed, key) }));
        try {
          const kept = get().oauthTokens[key];
          const res = await runGrant(id, auth, scope, { insecure: get().settings.insecure, refreshToken: refresh ? kept?.refreshToken : undefined });
          if (res.token) {
            // a refresh answer may leave the refresh token out: the old one still stands
            const token = refresh && !res.token.refreshToken && kept?.refreshToken ? { ...res.token, refreshToken: kept.refreshToken } : res.token;
            set((s) => ({ oauthTokens: { ...s.oauthTokens, [key]: token } }));
            return token;
          }
          set((s) => ({ oauthFailed: { ...s.oauthFailed, [key]: res.failed! } }));
          return undefined;
        } catch (e) {
          // a cancelled grant is no failure: nothing to show
          if (!(e instanceof GrantCancelled)) set((s) => ({ oauthFailed: { ...s.oauthFailed, [key]: { error: String(e), elapsedMs: 0 } } }));
          return undefined;
        } finally {
          grants.delete(key);
          set((s) => ({ oauthRuns: without(s.oauthRuns, key) }));
        }
      })();
      grants.set(key, run);
      return run;
    },

    cancelOAuth(key) {
      const id = get().oauthRuns[key];
      if (id) cancelGrant(id);
    },

    reopenOAuth(key) {
      const id = get().oauthRuns[key];
      if (id) reopenGrant(id).catch((e) => get().notify(String(e)));
    },

    clearOAuthToken(key) {
      set((s) => ({ oauthTokens: without(s.oauthTokens, key), oauthFailed: without(s.oauthFailed, key) }));
    },

    async authorize(tabId, req, opts) {
      const scope = opts?.scope ?? get().scopeFor(tabId);
      // a runner's send has no tab of its own: it names the key its request's auth keeps the token under
      const key = opts?.tokenKey ?? get().tokenKeyOf(tabId);
      try {
        return await materialize(req, scope, async (auth) => {
          const kept = get().oauthTokens[key];
          const state = tokenState(kept);
          if (state === "valid" || opts?.fetch === false || !auth.auto) {
            if (kept || opts?.fetch === false) return kept;
            throw new Error("No OAuth 2.0 token yet. Get one in the Auth tab, or turn on getting it on Send.");
          }
          if (state === "expired" && kept?.refreshToken) {
            const fresh = await get().fetchOAuthToken(key, auth, scope, true);
            if (fresh) return fresh;
          }
          const got = await get().fetchOAuthToken(key, auth, scope);
          if (got) return got;
          const failed = get().oauthFailed[key];
          throw new Error(failed ? `Getting the OAuth 2.0 token failed: ${failureText(failed)}` : "Sign-in was cancelled, so the request was not sent.");
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        // a JWT that could not be signed comes back from Rust as a plain string
        throw new Error(req.auth.type === "jwt" && !(e instanceof Error) ? `JWT Bearer: ${msg}` : msg);
      }
    },
  };
}
