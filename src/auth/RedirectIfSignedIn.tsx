import { Navigate, Outlet } from 'react-router';
import { useAuth } from './authContext';

// The mirror image of RequireAuth: wraps pages that only make sense when
// signed OUT (the login page). Anyone with a session is sent to the recipe list.
//
// This is also what finishes a code sign-in: verifyOtp sets the session,
// AuthProvider re-renders, and this guard sees the session and redirects.
export function RedirectIfSignedIn() {
    const { session, loading } = useAuth();

    // Don't decide yet: while the saved session is still being restored,
    // session is null for "don't know yet", not "signed out". Deciding now
    // would flash the login form at someone who is already signed in.
    if (loading) return <p>Loading…</p>;

    // replace: so the Back button doesn't return to the login page.
    if (session) return <Navigate to="/" replace />;

    return <Outlet />;
}
