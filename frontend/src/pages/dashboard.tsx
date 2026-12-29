import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {getSites} from "../api/sites-api.ts";


function Dashboard() {
    // CLIENT state: lives only in this page.
    const [input, setInput] = useState("");                               // the text box (controlled input)
    const [selected, setSelected] = useState<Set<string>>(new Set());    // ids of the ticked sites

    // SERVER state: TanStack fetches, caches, retries and refetches it.
    const sitesQuery = useQuery({queryKey: ["sites"], queryFn: getSites});

    // data is undefined until the first response arrives. `?? []` gives the rest of the
    // code an array to work with, so toggleAll / allSelected don't need any changes.
    const sites = sitesQuery.data ?? [];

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

    // TEMPORARY: only logs for now. Becomes POST /api/sites later.
    const handleAdd = () => {
        console.log("add:", input);
        setInput("");
    };

    // TEMPORARY: only logs. Becomes "open the unblock modal" later.
    const handleUnblock = () => {
        // [...selected] turns the Set into an array, which is what the API will want.
        console.log("unblock:", [...selected]);
    };

    return (
    <div>
        <h1>Block Site List</h1>

        {/* ADD FORM. onSubmit (not onClick on the button) so pressing Enter works too.
                  preventDefault stops the browser's default "reload the page" on submit. */}
        <form onSubmit={(e) => { e.preventDefault(); handleAdd(); }}>
            <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="youtube.com or youtube.com/shorts"
            />
            {/* Disabled when the box is empty or only spaces */}
            <button type="submit" disabled={input.trim() === ""}>Block site</button>
        </form>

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
                {selected.size > 0 && (
                    <button onClick={handleUnblock}>
                        Unblock {selected.size} selected site{selected.size === 1 ? "" : "s"}
                    </button>
                )}
            </div>
        )}
    </div>
);
}

export default Dashboard;