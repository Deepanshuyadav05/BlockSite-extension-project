
import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {getLockStatus} from "../api/lock-api.ts";
import TurnOnLockForm from "../components/turn-on-lock-form.tsx";
import ChangeLockForm from "../components/change-lock-form.tsx";
import TurnOffLockDialog from "../components/turn-off-lock-dialog.tsx";

function LockPage() {
    // The SAME key as the dashboard: one cache entry, both pages stay in sync.
    const lockQuery = useQuery({queryKey: ["lock"], queryFn: getLockStatus});

    // CLIENT state:
    const [wantsOn, setWantsOn] = useState(false);              // lock is off, box ticked → show the turn-on form
    const [isTurnOffOpen, setIsTurnOffOpen] = useState(false);  // turn-off modal showing?

    // Hooks are all above, so these early returns are safe.
    if (lockQuery.isPending) return <p>Loading…</p>;
    if (lockQuery.isError) {
        return (
            <div>
                <p>Couldn't load your lock settings.</p>
                <button onClick={() => lockQuery.refetch()}>Try again</button>
            </div>
        );
    }

    // After the two returns above, TS knows lockQuery.data exists.
    const isOn = lockQuery.data.isSet;

    const handleCheckbox = (checked: boolean) => {
        if (isOn) {
            // On + unticked → ask for the password. The box STAYS ticked until the server confirms.
            if (!checked) setIsTurnOffOpen(true);
        } else {
            // Off → ticking just shows the form; unticking hides it. Nothing is sent.
            setWantsOn(checked);
        }
    };

    return (
        <div>
            <h1>Lock password</h1>
            <p>
                When this is on, unblocking a site needs your lock password. It's separate from
                your account password, so pick one you won't type on impulse.
            </p>

            <label>
                {/* Ticked if the server says it's on, OR the user is filling in the turn-on form */}
                <input
                    type="checkbox"
                    checked={isOn || wantsOn}
                    onChange={(e) => handleCheckbox(e.target.checked)}
                />{" "}
                Turn on lock password protection
            </label>

            {/* Off + ticked → the turn-on form. onDone resets wantsOn, so if the lock is
                  turned off later, the form doesn't reappear on its own. */}
            {!isOn && wantsOn && <TurnOnLockForm onDone={() => setWantsOn(false)}/>}

            {isOn && (
                <div>
                    <p>Protection is on.</p>
                    <ChangeLockForm/>
                </div>
            )}

            {/* Mounted = open, same pattern as the unblock dialog */}
            {isTurnOffOpen && <TurnOffLockDialog onClose={() => setIsTurnOffOpen(false)}/>}
        </div>
    );
}

export default LockPage;