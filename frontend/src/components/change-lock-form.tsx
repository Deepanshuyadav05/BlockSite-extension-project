import {useForm} from "react-hook-form";
import {zodResolver} from "@hookform/resolvers/zod";
import {useMutation, useQueryClient} from "@tanstack/react-query";
import {toast} from "sonner";
import {changeLock} from "../api/lock-api.ts";
import {getApiError} from "../api/api-error.ts";
import {changeLockSchema} from "../schemas/lock-schema.ts";

function ChangeLockForm() {
    const queryClient = useQueryClient();

    // Two extra tools from useForm this time:
    //   reset    → empty all fields (after a successful change)
    //   setError → attach a SERVER error to a field, like a zod error
    const {register, handleSubmit, reset, setError, formState: {errors}} = useForm({
        resolver: zodResolver(changeLockSchema),
        defaultValues: {currentPassword: "", newPassword: "", confirmPassword: ""},
        mode: "onTouched",
    });

    const changeMutation = useMutation({
        mutationFn: changeLock,
        onSuccess: () => {
            toast.success("Lock password changed");
            reset();                         // clear the three fields
        },
        onError: (error) => {
            const {code, message} = getApiError(error);
            if (code === "WRONG_LOCK_PASSWORD") {
                // Show it under "Current password", the field that's wrong.
                setError("currentPassword", {message});
                return;
            }
            // LOCK_NOT_SET = it was turned off in another tab. Refetch so the page updates.
            if (code === "LOCK_NOT_SET") queryClient.invalidateQueries({queryKey: ["lock"]});
            toast.error(message);            // also covers 429 "Too many wrong lock passwords…"
        },
    });
    return (
        // Pick the two fields the API wants. Sending `data` as a whole would include
        // confirmPassword, and your backend's strictObject would reject it with a 400.
        <form
            onSubmit={handleSubmit((data) =>
                changeMutation.mutate({currentPassword: data.currentPassword, newPassword: data.newPassword})
            )}
            noValidate
        >
            <h2>Change lock password</h2>

            <div>
                <label htmlFor="current-lock">Current password</label>{" "}
                {/* off: don't let the browser fill in the ACCOUNT password here */}
                <input id="current-lock" type="password" autoComplete="off" {...register("currentPassword")}/>
                {errors.currentPassword && <p>{errors.currentPassword.message}</p>}
            </div>

            <div>
                <label htmlFor="new-lock">New password</label>{" "}
                <input id="new-lock" type="password" autoComplete="new-password" {...register("newPassword")}/>
                {errors.newPassword && <p>{errors.newPassword.message}</p>}
            </div>

            <div>
                <label htmlFor="confirm-lock">Confirm new password</label>{" "}
                <input id="confirm-lock" type="password" autoComplete="new-password" {...register("confirmPassword")}/>
                {errors.confirmPassword && <p>{errors.confirmPassword.message}</p>}
            </div>

            <button type="submit" disabled={changeMutation.isPending}>
                {changeMutation.isPending ? "Changing…" : "Change password"}
            </button>
        </form>
    );
}

export default ChangeLockForm;