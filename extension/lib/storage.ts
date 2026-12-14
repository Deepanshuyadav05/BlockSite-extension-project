//at to know: chrome.storage.local is a key-value store that only your extension can read. It survives restarts and is shared by the background, popup and blocked page. WXT's storage.defineItem wraps it with a type and a
//   default value, so you get BlockTarget[] back, never undefined. Underneath it's the same chrome.storage.local. The local: prefix chooses which storage area to use.

// WXT's typed wrapper around chrome.storage.
import { storage } from 'wxt/utils/storage';
import type { BlockTarget } from './domain';

// The saved blocklist.
//   'local:blocklist' → stored in chrome.storage.local under the key "blocklist"
//   <BlockTarget[]>   → the type of the value, so getValue() returns BlockTarget[]
//   fallback: []      → returned when nothing is saved yet (first install), instead of null
// Every file that reads or writes the list imports this one item, so the key is never mistyped.
export const blocklistItem = storage.defineItem<BlockTarget[]>('local:blocklist', {
    fallback: [],
});