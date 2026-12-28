import {createBrowserRouter, createRoutesFromElements, Navigate, Route} from "react-router";
import Login from "../pages/login.tsx";
import Signup from "../pages/signup.tsx";
import Dashboard from "../pages/dashboard.tsx";
import VerifyEmail from "../pages/verify-email.tsx";
import ResetPassword from "../pages/reset-password.tsx";
import ForgotPassword from "../pages/forgot-password.tsx";
import RootLayout from "../components/root-layout.tsx";
import ProtectedRoute from "./protected-routes.tsx";
import GuestRoute from "./guest-routes.tsx";
import AppLayout from "../components/app-layout.tsx";
import LockPage from "../pages/lock.tsx";

const router = createBrowserRouter(
    createRoutesFromElements(
        <Route element={<RootLayout/>}>

            {/*Protected routes*/}
            <Route element={<ProtectedRoute />}>
                {/* Layout route: no path, just the shared frame. Its children render in its <Outlet/>.
                      Order: ProtectedRoute checks login first, THEN the layout is drawn. */}
                <Route element={<AppLayout/>}>
                    <Route path="/dashboard" element={<Dashboard/>}  />
                    <Route path="/dashboard/lock" element={<LockPage/>}  />
                </Route>
            </Route>

            {/*Guest routes*/}
            <Route element={<GuestRoute />}>
                <Route path="/login" element={<Login/>}  />
                <Route path="/signup" element={<Signup/>}  />
                <Route path="/forgot-password" element={<ForgotPassword/>}  />
            </Route>

            {/*Open routes*/}
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/verify-email" element={<VerifyEmail/>}  />
            <Route path="/reset-password" element={<ResetPassword/>}  />
            <Route path="*" element={<div>404 – Page not found</div>} />

        </Route>
    )
)

export default router