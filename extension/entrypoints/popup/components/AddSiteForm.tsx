
import { useState } from 'react';
import { PROTECTED_DOMAINS } from '@/lib/config';
import { formatTarget, normalizeSite, sameTarget, type BlockTarget } from '@/lib/domain';

// Props = the inputs this component receives from App.
type Props = {
    blocklist: BlockTarget[] | null;               // to show "Already blocked" in the preview
    pending: boolean;                              // to disable the button while a request runs
    onAdd: (input: string) => Promise<boolean>;    // the hook's addSite
};

export function AddSiteForm({ blocklist, pending, onAdd }: Props) {
    // What's in the box right now. A "controlled input": React state is the source of truth.
    const [input, setInput] = useState('');

    // The live preview. null while the box is empty, so we don't show "Please enter a website."
    // before the user has typed anything.
    const preview = input.trim() ? normalizeSite(input, PROTECTED_DOMAINS) : null;

    // The clean target, or null if there isn't a valid one.
    const target = preview?.ok ? preview.target : null;

    // Check here too so the user sees it before clicking. The background still checks again.
    const alreadyBlocked = target !== null && (blocklist ?? []).some((t) => sameTarget(t, target));

    async function submit() {
        if (!target || alreadyBlocked) return;  // Enter key on an invalid input: do nothing
        // Send the RAW input: the background normalizes it itself, because it's the single writer.
        const added = await onAdd(input);
        if (added) setInput('');  // clear only on success, so on an error the user can fix the text
    }


    return (
        // onSubmit fires on button click AND on Enter in the input.
        // preventDefault stops the browser's default form behavior: reloading the page (the popup).
        // `void` says "we start this Promise on purpose and don't wait for it here".
        <form
            onSubmit={(e) => {
                e.preventDefault();
                void submit();
            }}
            className="space-y-2"
        >
            {/* htmlFor links the label to the input (click the label = focus the input; screen readers) */}
            <label htmlFor="site-input" className="block text-xs font-medium text-slate-600">
                Block a website
            </label>

            <input
                id="site-input"
                type="text"
                value={input}                                  // React decides what's shown...
                onChange={(e) => setInput(e.target.value)}     // ...and every keystroke updates the state
                placeholder="youtube.com or youtube.com/shorts"
                autoFocus                                      // ready to type as soon as the popup opens
                autoComplete="off"                             // no browser suggestions dropdown
                spellCheck={false}                             // no red underline under domains
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
            />

            {/*he preview line: 3 possible states, or nothing when the box is empty. *!/*/}
            {preview && (
                <p className="text-xs">
                    {!preview.ok ? (
                        <span className="text-red-600">{preview.error}</span>
                    ) : alreadyBlocked ? (
                        <span className="text-amber-600">Already blocked: {formatTarget(preview.target)}</span>
                    ) : (
                        <span className="text-slate-500">
                              Will block: <span className="font-medium text-slate-900">{formatTarget(preview.target)}</span>
                          </span>
                    )}
                </p>
            )}

            <button
                type="submit"
                // Disabled while a request is running, or when there's nothing valid to block.
                disabled={pending || !target || alreadyBlocked}
                className="w-full rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
                {pending ? 'Blocking…' : 'Block'}
            </button>
        </form>
    );
}