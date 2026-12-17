import { browser } from 'wxt/browser';
import { DASHBOARD_URL } from '@/lib/config';
import { AddSiteForm } from './components/AddSiteForm';
import { CurrentSiteButton } from './components/CurrentSiteButton';
import { useBlocklist } from './useBlockList';

// Open the dashboard in a new tab, then close the popup (it doesn't close by itself).
async function openDashboard() {
    await browser.tabs.create({ url: DASHBOARD_URL });
    window.close();
}

export default function App() {
    // One hook call: the whole popup shares the same list, pending and notice.
    const { blocklist, pending, notice, addSite } = useBlocklist();

    return (
        // w-[340px]: a fixed width (square brackets = a custom value), so the popup
        // doesn't change size as the content changes.
        <main className="w-[340px] space-y-4 bg-white p-4 text-slate-900">
            <h1 className="text-base font-semibold">Virgin site</h1>

            <AddSiteForm blocklist={blocklist} pending={pending} onAdd={addSite} />

            <CurrentSiteButton blocklist={blocklist} pending={pending} onAdd={addSite} />

            {/* role="status" makes screen readers announce the message when it appears */}
            {notice && (
                <p
                    role="status"
                    className={`rounded-lg px-3 py-2 text-xs ${
                        notice.kind === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                    }`}
                >
                    {notice.text}
                </p>
            )}

            {/* The only way to unblock: the website, where the lock password is checked. */}
            <button
                type="button"
                onClick={() => void openDashboard()}
                className="w-full rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
                Manage on website →
            </button>
        </main>
    );
}