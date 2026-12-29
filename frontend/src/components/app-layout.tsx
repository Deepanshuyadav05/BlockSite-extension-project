import {NavLink, Outlet, useNavigate} from "react-router";
import {isAxiosError} from "axios";
import {toast} from "sonner";
import {useAuthStore} from "../store/auth-store.ts";
import {logoutUser} from "../api/auth-api.ts";
import {useQueryClient} from "@tanstack/react-query";

// Shared frame for every logged-in page: header on top, sidebar on the left,
// and the current page in <Outlet/>. Switching pages only swaps the Outlet part.
function AppLayout() {
    const navigate = useNavigate();
    const user = useAuthStore((s) => s.user);
    const clearAuth = useAuthStore((s) => s.clearAuth);

    // The hook way to reach the cache from inside a component (the same object as in main.tsx).
    const queryClient = useQueryClient();

    // Moved here from dashboard.tsx. Same logic: clear the session in `finally`,
    // so the user is logged out on this screen even if the request fails.
    const handleLogout = async () => {
        try {
            await logoutUser();
            toast.success("User logged out successfully");
        } catch (error) {
            const message = isAxiosError(error)
                ? error.response?.data?.message ?? "Something went wrong"
                : "Something went wrong";
            toast.error(message);
        } finally {
            clearAuth();
            // Drop ALL cached data (sites, later lock status and billing).
            // Otherwise, if someone else logs in on this browser, they'd see YOUR list
            // for a moment, until their own fetch replaces it.
            queryClient.clear()
            navigate("/login");
        }
    };

    return (
        <div>
            {/* HEADER: logo + name left, user + logout right */}
            <header>
                <div>[logo] VirginSites</div>
                <div>
                    {/* ?. because TypeScript doesn't know ProtectedRoute already checked the user */}
                    <span>{user?.name}</span>{" "}
                    <button onClick={handleLogout}>Logout</button>
                </div>
            </header>

            <hr/>

            <div>
                {/* SIDEBAR */}
                <nav>
                    {/* `end`: active ONLY at exactly /dashboard, not at /dashboard/lock.
                          style gets {isActive} from NavLink. Bold is a temporary marker until styling. */}
                    {/*NavLink also does one extra thing automatically: when its to matches the current URL, it adds class="active" to the <a> tag*/}
                    {/*style and className on a NavLink can take a function instead of a fixed value. React Router calls it and passes {isActive}:*/}
                    {/*By default, NavLink counts as active when the current URL starts with its 'to' Mean, when we are on the dashboard, the dashboard/lock will also be active without the 'end' Attribute   */}
                    <NavLink to="/dashboard" end style={({isActive}) => ({fontWeight: isActive ? "bold" : "normal"})}>
                        Dashboard
                    </NavLink>
                    <br/>
                    <NavLink to="/dashboard/lock" style={({isActive}) => ({fontWeight: isActive ? "bold" : "normal"})}>
                        Lock password
                    </NavLink>
                </nav>

                <hr/>

                {/* PAGE AREA: Dashboard or LockPage goes here, depending on the URL */}
                <main>
                    <Outlet/>
                </main>
            </div>
        </div>
    );
}

export default AppLayout;