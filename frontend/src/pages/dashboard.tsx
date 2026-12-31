import {useState} from "react";
import {useMutation, useQuery, useQueryClient} from "@tanstack/react-query";
import {addSite, getSites} from "../api/sites-api.ts";
import {toast} from "sonner";
import {formatTarget, normalizeSite, sameTarget} from "../lib/domain.ts";
import {getApiError} from "../api/api-error.ts";
import {Link} from "react-router";
import {getLockStatus} from "../api/lock-api.ts";
import UnblockDialog from "../components/unblock-dialog.tsx";


function Dashboard() {
    // CLIENT state: lives only in this page.
    const [input, setInput] = useState("");                               // the text box (controlled input)
    const [selected, setSelected] = useState<Set<string>>(new Set());    // ids of the ticked sites

    // SERVER state: TanStack fetches, caches, retries and refetches it.
    const sitesQuery = useQuery({queryKey: ["sites"], queryFn: getSites});

    // data is undefined until the first response arrives. `?? []` gives the rest of the
    // code an array to work with, so toggleAll / allSelected don't need any changes.
    const sites = sitesQuery.data ?? [];

    const [isUnblockOpen, setIsUnblockOpen] = useState(false);     // is the modal showing

    // The cache, so we can tell it "the sites list is out of date".
    const queryClient = useQueryClient();

    const addSiteMutation = useMutation({
        mutationFn: addSite,             // mutate(input) → addSite(input)
        // `site` = what addSite returned: the new row, already normalized by the server.
        onSuccess: (site) => {
            toast.success(`Blocked ${formatTarget(site)}`);
            setInput("");                // clear the box only when it worked
            // Mark ["sites"] stale → TanStack refetches it now → the new site appears.
            queryClient.invalidateQueries({queryKey: ["sites"]});
        },
        // No onError: we show addSiteMutation.error under the input instead (see the JSX).
    });

    // LIVE PREVIEW, derived from the input on every render (never stored).
    // null when the box is empty, so we show nothing rather than "Please enter a website."
    // [] = no protected domains here; the server has the real list.
    const preview = input.trim() === "" ? null : normalizeSite(input, []);

    // Is the previewed site already in the list? sameTarget compares domain + path.
    // BlockedSite has domain and path, so it fits sameTarget's BlockTarget type.
    const alreadyBlocked = preview?.ok === true && sites.some((site) => sameTarget(site, preview.target));

    // The button is usable only for a valid, new site, and not while a request is running
    // (isPending also stops double-clicks from sending it twice).
    const canAdd = preview?.ok === true && !alreadyBlocked && !addSiteMutation.isPending;

    // Same pattern as sites. The Lock page will use the SAME key, so changes there show up here.
    const lockQuery = useQuery({queryKey: ["lock"], queryFn: getLockStatus});

    // DERIVED: only ticked sites that still exist in the current list (see concept 4).
    const selectedSites = sites.filter((site) => selected.has(site.id));

    // DERIVED: calculated on every render, never stored, so it can't disagree with `selected`.
    // sites.length > 0: with an empty list, 0 === 0 would wrongly count as "all selected".
    const allSelected = sites.length > 0 && selected.size === sites.length;

    // Tick/untick one site. Copy the Set first: changing the old one in place
    // wouldn't give React a new object, so it wouldn't re-render.
    const toggleOne = (id: string) => {
        setSelected((prev) => {
            const next = new Set(prev); //makes a copy
            // if it's in, take it out, otherwise add it.
            if (next.has(id)) next.delete(id);
            else next.add(id);
            //the copy becomes the new selected, and React re-renders.
            return next;
            //Why the copy? Why not just prev.add(id)?
            //   React decides whether to re-render by checking "is this the same object as before?", not by looking inside it:
            // // ❌ wrong
            //   setSelected((prev) => {
            //       prev.add(id);     // changes the SAME Set object
            //       return prev;      // React: "same object as before → nothing changed" → no re-render
            //   });
            //   // The checkbox doesn't tick, even though the Set now contains the id.
            //
            //   ✅ right
            //   const next = new Set(prev);   // a NEW object with the same contents
            //   next.add(id);
            //   return next;                  // React: "new object → something changed" → re-render
        });
    };


    const toggleAll = () => {
        //If everything is already ticked (allSelected is true) → new Set(), an empty Set, so untick all
        setSelected(allSelected ? new Set() : new Set(sites.map((site) => site.id)));
    };

    const handleAdd = () => {
        if (!canAdd) return;             // Enter key bypasses the disabled button, so check here too
        addSiteMutation.mutate(input);   // send the raw text; the server normalizes it again
    };

    // "open the unblock modal"
    const handleUnblock = () => setIsUnblockOpen(true);

    return (
    <div>
        <h1>Block Site List</h1>
        {/*a banner when protection is off:*/}
        {/* Only once we KNOW it's off (data loaded, isSet false). Not while loading. */}
        {lockQuery.data && !lockQuery.data.isSet && (
            <p>
                Lock password protection is off: anyone using this browser can unblock your sites.{" "}
                <Link to="/dashboard/lock">Turn it on</Link>
            </p>
        )}

        {/* ADD FORM. onSubmit (not onClick on the button) so pressing Enter works too.
                  preventDefault stops the browser's default "reload the page" on submit. */}
        <form onSubmit={(e) => { e.preventDefault(); handleAdd(); }}>
            <input
                value={input}
                onChange={(e) => {
                    setInput(e.target.value)
                    // Typing again clears the old server error ("already blocked" etc.).
                    // reset() puts the mutation back to its initial state.
                    if (addSiteMutation.isError) addSiteMutation.reset();
                }}
                placeholder="youtube.com or youtube.com/shorts"
            />
            {/* Disabled when the box is empty or only spaces */}
            <button type="submit" disabled={!canAdd}>
                {addSiteMutation.isPending ? "Blocking…" : "Block site"}
            </button>
        </form>

        {/* What the user will get, before sending. Only one of these lines shows at a time. */}
        {preview && !preview.ok && <p>{preview.error}</p>}
        {preview?.ok && alreadyBlocked && <p>{formatTarget(preview.target)} is already blocked.</p>}
        {preview?.ok && !alreadyBlocked && <p>Will block: {formatTarget(preview.target)}</p>}

        {/* The SERVER's answer, if it refused (e.g. another tab added it first: 409). */}
        {addSiteMutation.isError && <p>{getApiError(addSiteMutation.error).message}</p>}

        {/* THE LIST */}
        {/* THE LIST: 4 states, checked in this order */}
        {sitesQuery.isPending ? (
            // 1. First load, no data yet
            <p>Loading your sites…</p>
        ) : sitesQuery.isError ? (
            // 2. Failed, even after the retries. refetch() tries again.
            <div>
                <p>Couldn't load your sites.</p>
                <button onClick={() => sitesQuery.refetch()}>Try again</button>
            </div>
        ) : sites.length === 0 ? (
            // 3. Loaded, but empty
            // Empty state instead of a blank area
            <p>No sites blocked yet. Add one above.</p>
        ) : (
            // 4. Loaded, with sites: EXACTLY the same <div> as before (count, Select all, <ul>, Unblock button)
            <div>
                <p>
                    {/*// this line builds the text "3 sites blocked"*/}
                    {sites.length} site{sites.length === 1 ? "" : "s"} blocked{" "}
                    <label>
                        <input type="checkbox" checked={allSelected} onChange={toggleAll}/> Select all
                    </label>
                </p>

                <ul>
                    {/* key={site.id}: React uses it to know which row is which when the list changes */}
                    {sites.map((site) => (
                        <li key={site.id}>
                            {/* The label wraps the checkbox, so clicking the text ticks it too */}
                            <label>
                                {/* checked comes FROM state, onChange changes the state:
                                          a controlled checkbox, like the controlled input above */}
                                <input
                                    type="checkbox"
                                    checked={selected.has(site.id)}
                                    onChange={() => toggleOne(site.id)}
                                />{" "}
                                {site.domain}{site.path}
                            </label>{" "}
                            {/* toLocaleDateString: shows the date in the user's own format */}
                            <small>added {new Date(site.createdAt).toLocaleDateString()}</small>
                        </li>
                    ))}
                </ul>

                {/* Only shown when something is ticked */}
                {selectedSites.length > 0 && (
                    // Disabled until we know whether the lock is on: the dialog needs that answer.
                    <button onClick={handleUnblock} disabled={!lockQuery.data}>
                        Unblock {selectedSites.length} selected site{selectedSites.length === 1 ? "" : "s"}
                    </button>
                )}
            </div>
        )}
        {/* Mounted only while open. lockQuery.data is checked so TS knows it exists. */}
        {isUnblockOpen && lockQuery.data && (
            <UnblockDialog
                sites={selectedSites}
                lockOn={lockQuery.data.isSet}
                onClose={() => setIsUnblockOpen(false)}
                onUnblocked={() => {
                    setSelected(new Set());     // clear the ticks
                    setIsUnblockOpen(false);    // unmount the dialog
                }}
            />
        )}
    </div>
);
}

export default Dashboard;