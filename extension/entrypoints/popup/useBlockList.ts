import { useEffect, useState } from 'react';
import { formatTarget, type BlockTarget } from '@/lib/domain';
import { sendMessage } from '@/lib/messages';

// A short message shown after an action. `kind` picks the colour.
export type Notice = { kind: 'success' | 'error'; text: string };

export function useBlocklist() {
    // null = "not loaded yet", which is different from [] = "loaded, and empty".
    // That difference lets the list show "Loading…" vs "No sites blocked yet."
    const [blocklist, setBlocklist] = useState<BlockTarget[] | null>(null);

    // true while an ADD_SITE is waiting for the background. Buttons use it to disable themselves,
    // which fixes the double-click race from 1.4A.
    const [pending, setPending] = useState(false);

    // The last success/error message, or null for none.
    const [notice, setNotice] = useState<Notice | null>(null);

// Runs once when the popup opens (empty [] = no dependencies = only on mount).
// The popup starts from zero every time, so it always asks the background for the list.
    useEffect(() => {
        let ignore = false;

        sendMessage({type: 'GET_BLOCKLIST'})
            .then((result) => {
                if (ignore) return;  // a newer run of this effect is in charge
                if (result.ok) setBlocklist(result.data);
                else setNotice({kind: 'error', text: result.error});
            })
            // sendMessage itself rejects if the background can't be reached at all.
            .catch(() => {
                if (!ignore) setNotice({kind: 'error', text: "Couldn't load your blocklist."});
            });

        // Cleanup: React calls this before re-running the effect or removing the component.
        return () => {
            ignore = true;
        };
    }, []);

// Used by BOTH the form and the "Block this site" button.
// Returns true if the site was added, so the form knows to clear its input.
    async function addSite(input: string): Promise<boolean> {
        setPending(true);
        setNotice(null);  // clear the old message so the user doesn't see a stale one
        try {
            const result = await sendMessage({type: 'ADD_SITE', input});
            if (!result.ok) {
                // Expected failures: duplicate, invalid input. Show the background's message.
                setNotice({kind: 'error', text: result.error});
                return false;
            }
            // Use the list the background sent back. No need to ask again.
            setBlocklist(result.data.blocklist);
            setNotice({kind: 'success', text: `Blocked ${formatTarget(result.data.added)}`});
            return true;
        } catch {
            // The message couldn't be delivered at all (e.g. the background crashed).
            setNotice({kind: 'error', text: 'Something went wrong. Please try again.'});
            return false;
        } finally {
            // finally runs after try OR catch, and even after a `return`,
            // so the buttons are always re-enabled.
            setPending(false);
        }
    }

    // What App gets back.
    return {blocklist, pending, notice, addSite};
}