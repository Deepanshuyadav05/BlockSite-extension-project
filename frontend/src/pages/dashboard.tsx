import {useState} from "react";
import type {BlockedSite} from "../types/site.ts";

// TEMPORARY fake data, so we can build the list before the backend is connected.
// Replaced by the real GET /api/sites in the next step.
const FAKE_SITES: BlockedSite[] = [
    {id: "1", domain: "youtube.com", path: "/shorts", createdAt: "2026-12-24T10:00:00Z"},
    {id: "2", domain: "instagram.com", path: "", createdAt: "2026-12-20T10:00:00Z"},
    {id: "3", domain: "reddit.com", path: "", createdAt: "2026-12-18T10:00:00Z"},
];

function Dashboard() {
    // CLIENT state: lives only in this page.
    const [input, setInput] = useState("");                               // the text box (controlled input)
    const [selected, setSelected] = useState<Set<string>>(new Set());    // ids of the ticked sites

    const sites = FAKE_SITES;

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
            //   ✅ right                                                                                                                                                                                                                                      // ✅ right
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
        {sites.length === 0 ? (
            // Empty state instead of a blank area
            <p>No sites blocked yet. Add one above.</p>
        ) : (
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