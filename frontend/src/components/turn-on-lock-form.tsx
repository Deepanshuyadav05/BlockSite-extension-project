
import {useForm} from "react-hook-form";
import {zodResolver} from "@hookform/resolvers/zod";
import {useMutation, useQueryClient} from "@tanstack/react-query";
import {toast} from "sonner";
import {setLock} from "../api/lock-api.ts";
import {getApiError} from "../api/api-error.ts";
import {turnOnLockSchema} from "../schemas/lock-schema.ts";

// onDone: tells the page "it's on now", so the page can reset its `wantsOn` state.
function TurnOnLockForm({onDone}: {onDone: () => void}) {
    const queryClient = useQueryClient();

    // Same setup as your reset-password page.
    const {register, handleSubmit, formState: {errors}} = useForm({
        resolver: zodResolver(turnOnLockSchema),
        defaultValues: {password: "", confirmPassword: ""},
        mode: "onTouched",                   // validate a field once the user leaves it
    });

    const turnOnMutation = useMutation({
        mutationFn: setLock,                 // mutate(password) → setLock(password)
        onSuccess: () => {
            toast.success("Lock password protection is on");
            // Refetch ["lock"]: this page switches to "on", and so does the dashboard's banner.
            queryClient.invalidateQueries({queryKey: ["lock"]});
            onDone();
        },
        onError: (error) => {
            const {status, message} = getApiError(error);
            // 409 = it's already on (turned on in another tab). Refetch so this page shows the truth.
            if (status === 409) queryClient.invalidateQueries({queryKey: ["lock"]});
            toast.error(message);
        },
    });
    return (
        // handleSubmit runs zod first. Only valid data reaches our function.
        // We send ONLY the password: confirmPassword never leaves the browser.
        <form onSubmit={handleSubmit((data) => turnOnMutation.mutate(data.password))} noValidate>
            <div>
                <label htmlFor="lock-password">Lock password</label>{" "}
                {/* new-password: tells the browser this is a NEW password (it won't autofill
                      your account password here, and may offer to generate a strong one) */}
                <input
                    id="lock-password"
                    type="password"
                    autoComplete="new-password"
                    {...register("password")}
                />
                {errors.password && <p>{errors.password.message}</p>}
            </div>

            <div>
                <label htmlFor="lock-confirm">Confirm password</label>{" "}
                <input
                    id="lock-confirm"
                    type="password"
                    autoComplete="new-password"
                    {...register("confirmPassword")}
                />
                {/* The .refine() error lands here because of path: ["confirmPassword"] */}
                {errors.confirmPassword && <p>{errors.confirmPassword.message}</p>}
            </div>

            {/* There's no "forgot lock password" yet, so be honest about it. */}
            <p>Use a different password from your account password. If you forget it, you won't be able to unblock sites.</p>

            <button type="submit" disabled={turnOnMutation.isPending}>
                {turnOnMutation.isPending ? "Turning on…" : "Turn on"}
            </button>
        </form>
    );
}

export default TurnOnLockForm;