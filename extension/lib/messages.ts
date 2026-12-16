import { browser } from 'wxt/browser';
import type { BlockTarget } from './domain';

// Every message the popup (and later the dashboard) can send to the background.
// `type` tells them apart, the same idea as `ok` in NormalizeResult.
export type Message =
    | { type: 'GET_BLOCKLIST' }                       // "give me the current list"
    | { type: 'ADD_SITE'; input: string }             // raw text the user typed; the background cleans it
    | { type: 'DELETE_SITE'; target: BlockTarget };   // an already-clean target from the list

// What every reply looks like. Errors are returned as data, never thrown,
// because an Error object loses its message when it's sent between parts of the extension.
export type Result<T> =
    | { ok: true; data: T }
    | { ok: false; error: string };

// Which data each message type returns on success. The keys must match Message's `type` values.
export type ResponseData = {
    GET_BLOCKLIST: BlockTarget[];                                // the list
    ADD_SITE: { added: BlockTarget; blocklist: BlockTarget[] };  // what was saved + the new list
    DELETE_SITE: BlockTarget[];                                  // the new list
};

// The popup calls this instead of browser.runtime.sendMessage directly.
// It's a typed wrapper: you can only send a valid Message, and the reply has the right type.
//   sendMessage({ type: 'ADD_SITE', input: 'reddit.com' })
//   → Promise<Result<{ added: BlockTarget; blocklist: BlockTarget[] }>>
export function sendMessage<M extends Message>(
    message: M,
): Promise<Result<ResponseData[M['type']]>> {
// browser.runtime.sendMessage itself is typed as returning `any` (Chrome can't know what
    return browser.runtime.sendMessage(message);
}