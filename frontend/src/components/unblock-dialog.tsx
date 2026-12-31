
import {useEffect, useRef, useState} from "react";
import {useMutation, useQueryClient} from "@tanstack/react-query";
import {toast} from "sonner";
import {deleteSites} from "../api/sites-api.ts";
import {getApiError} from "../api/api-error.ts";
import {formatTarget} from "../lib/domain.ts";
import type {BlockedSite} from "../types/site.ts";

type UnblockDialogProps = {
    sites: BlockedSite[];        // the ticked sites, to list and to delete
    lockOn: boolean;             // true → ask for the lock password
    onClose: () => void;         // the dialog was closed (Esc / Cancel) → parent unmounts it
    onUnblocked: () => void;     // the delete worked → parent clears the ticks and unmounts it
};

function UnblockDialog({sites, lockOn, onClose, onUnblocked}: UnblockDialogProps) {
    // A ref gives us the real <dialog> DOM element, so we can call showModal()/close() on it.
    const dialogRef = useRef<HTMLDialogElement>(null); // an empty box
    const [password, setPassword] = useState("");
    const queryClient = useQueryClient();

    // "Mounted = open": open as a modal as soon as this component appears.
    // The `!dialog.open` check matters in StrictMode, where effects run twice in dev:
    // calling showModal() on a dialog that's already open can throw an error.
    useEffect(() => {
        const dialog = dialogRef.current;
        if (dialog && !dialog.open) dialog.showModal();
    }, []);

    const deleteMutation = useMutation({
        mutationFn: deleteSites,
        onSuccess: ({deletedIds}) => {
            toast.success(`Unblocked ${deletedIds.length} site${deletedIds.length === 1 ? "" : "s"}`);
            queryClient.invalidateQueries({queryKey: ["sites"]});   // refetch the list
            onUnblocked();                                          // parent: clear ticks + close
        },
        onError: (error) => {
            // The page thought the lock was off, but it's on now. Refetch the lock status:
            // lockOn becomes true and the password field appears in this open dialog.
            if (getApiError(error).code === "LOCK_REQUIRED") {
                queryClient.invalidateQueries({queryKey: ["lock"]});
            }
            setPassword("");   // wrong password → empty the field for the next try
        },
    });

    const isPending = deleteMutation.isPending;
    // Lock on → a password must be typed. Lock off → nothing to type.
    const canSubmit = !isPending && (!lockOn || password !== "");

    const handleSubmit = () => {
        if (!canSubmit) return;                   // Enter bypasses the disabled button, so check here too
        deleteMutation.mutate({
            ids: sites.map((site) => site.id),    // the API wants an array of ids
            // Send the password ONLY when the lock is on. undefined → the key is left out of the JSON.
            lockPassword: lockOn ? password : undefined,
        });
    };

    // Turn the error into {message, code, status} once, for the JSX below.
    const error = deleteMutation.isError ? getApiError(deleteMutation.error) : null;

    return (
        // onClose: fired by the browser whenever the dialog closes (Esc, or dialog.close() from Cancel).
        //          ONE path for every kind of closing → tell the parent.
        // onCancel: fired when Esc is pressed. While deleting, block it, so the user doesn't
        //           close the dialog halfway through a request.
        //<dialog> is a normal HTML element, not a React feature
        <dialog
            ref={dialogRef}  // React puts the real <dialog> element in the box
            onClose={onClose}
            onCancel={(e) => { if (isPending) e.preventDefault(); }}
        >
            <form onSubmit={(e) => { e.preventDefault(); handleSubmit(); }}>
                <h2>Unblock {sites.length} site{sites.length === 1 ? "" : "s"}?</h2>

                {/* Show exactly what will be unblocked, so nothing is removed by surprise */}
                <ul>
                    {sites.map((site) => <li key={site.id}>{formatTarget(site)}</li>)}
                </ul>

                {lockOn ? (
                    <label>
                        Lock password{" "}
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            // Focus goes straight here when the field appears.
                            autoFocus
                            // Ask the browser NOT to autofill. It might otherwise fill in your
                            // saved ACCOUNT password, and the lock is meant to be different.
                            autoComplete="off"
                        />
                    </label>
                ) : (
                    <p>Lock password protection is off, so no password is needed.</p>
                )}
                {/* LOCK_REQUIRED gets its own wording: the user did nothing wrong.
                      Everything else (wrong password, 429 "too many attempts", network) uses
                      the server's message. */}
                {error && (
                    <p>
                        {error.code === "LOCK_REQUIRED"
                            ? "Lock password protection was just turned on. Enter your lock password."
                            : error.message}
                    </p>
                )}

                {/* type="button": otherwise a button inside a <form> counts as submit.
                      close() fires the dialog's onClose → the parent unmounts it. */}
                <button type="button" onClick={() => dialogRef.current?.close()} disabled={isPending}>
                    Cancel
                </button>{" "}
                <button type="submit" disabled={!canSubmit}>
                    {isPending ? "Unblocking…" : "Unblock"}
                </button>
            </form>
        </dialog>
    );
}

export default UnblockDialog;