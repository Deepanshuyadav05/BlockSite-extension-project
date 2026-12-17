
import { useEffect, useState } from 'react';
import { sameTarget, type BlockTarget, type NormalizedResult } from '@/lib/domain';
import { getCurrentTabSite } from '@/lib/tabs';

type Props = {
    blocklist: BlockTarget[] | null;
    pending: boolean;
    onAdd: (input: string) => Promise<boolean>;
};

export function CurrentSiteButton({ blocklist, pending, onAdd }: Props) {
    // null = still reading the tab. Otherwise the result from getCurrentTabSite.
    const [site, setSite] = useState<NormalizedResult | null>(null);

    // Read the tab once on open. Same `ignore` pattern as in the hook.
    useEffect(() => {
        let ignore = false;
        getCurrentTabSite()
            .then((result) => {
                if (!ignore) setSite(result);
            })
            .catch(() => {
                if (!ignore) setSite({ ok: false, error: "This page can't be blocked." });
            });
        return () => {
            ignore = true;
        };
    }, []);

    const target = site?.ok ? site.target : null;
    // Only an exact whole-domain entry counts. If the list has youtube.com/shorts and you're on
    // youtube.com, the whole site is NOT blocked yet, so the button stays active.
    const alreadyBlocked = target !== null && (blocklist ?? []).some((t) => sameTarget(t, target));

    // Work out the label, checking the situations in order.
    let label: string;
    if (site === null) label = 'Checking this page…';
    else if (!site.ok) label = site.error;
    else if (alreadyBlocked) label = `${site.target.domain} is already blocked`;
    else label = `Block this site: ${site.target.domain}`;

    return (
        <button
            type="button"  // not a submit button: it's outside the form, and says so explicitly
            onClick={() => {
                // Send just the domain. The background normalizes it again (no change, but it's the rule).
                if (target) void onAdd(target.domain);
            }}
            disabled={pending || !target || alreadyBlocked}
            title={label}  // the full text on hover, in case it's cut off
            className="w-full truncate rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
            {label}
        </button>
    );
}