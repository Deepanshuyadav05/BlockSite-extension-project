//TurnOffLockDialog is the pop-up for turning protection off. It appears in exactly one situation: you're on the Lock password page, protection is on, and you untick the checkbox.
import {useEffect, useRef, useState} from "react";
import {useMutation, useQueryClient} from "@tanstack/react-query";
import {toast} from "sonner";
import {removeLock} from "../api/lock-api.ts";
import {getApiError} from "../api/api-error.ts";

function TurnOffLockDialog({onClose}: {onClose: () => void}) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [password, setPassword] = useState("");
    const queryClient = useQueryClient();

    // Open as a modal when mounted (the !open check is for StrictMode's double run).
    useEffect(() => {
        const dialog = dialogRef.current;
        if (dialog && !dialog.open) dialog.showModal();
    }, []);

    const turnOffMutation = useMutation({
        mutationFn: removeLock,
        onSuccess: () => {
            toast.success("Lock password protection is off");
            queryClient.invalidateQueries({queryKey: ["lock"]});   // page + dashboard banner update
            onClose();                                              // parent unmounts the dialog
        },
        onError: (error) => {
            // LOCK_NOT_SET = it's already off (another tab). Refetch so the page shows that.
            if (getApiError(error).code === "LOCK_NOT_SET") {
                queryClient.invalidateQueries({queryKey: ["lock"]});
            }
            setPassword("");
        },
    });

    const isPending = turnOffMutation.isPending;
    const canSubmit = !isPending && password !== "";
    const error = turnOffMutation.isError ? getApiError(turnOffMutation.error) : null;

    return (
        <dialog
            ref={dialogRef}
            onClose={onClose}
            onCancel={(e) => { if (isPending) e.preventDefault(); }}   // no Esc mid-request
        >
            <form onSubmit={(e) => { e.preventDefault(); if (canSubmit) turnOffMutation.mutate(password); }}>
                <h2>Turn off lock password protection?</h2>
                <p>Without it, anyone using this browser can unblock your sites.</p>

                <label>
                    Lock password{" "}
                    <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoFocus
                        autoComplete="off"
                    />
                </label>

                {/* Wrong password, 429, network: the server's message is fine for all of them */}
                {error && <p>{error.message}</p>}

                <button type="button" onClick={() => dialogRef.current?.close()} disabled={isPending}>
                    Cancel
                </button>{" "}
                <button type="submit" disabled={!canSubmit}>
                    {isPending ? "Turning off…" : "Turn off"}
                </button>
            </form>
        </dialog>
    );
}

export default TurnOffLockDialog;