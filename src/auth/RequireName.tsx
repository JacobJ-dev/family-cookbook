import { Outlet } from 'react-router';
import { useAuth } from './authContext';
import WelcomePage from '../pages/WelcomePage';

// This guard ensures every user accessing the site has set their display name.
// The user will be displayed the welcome page if the user profile has_chosen_name is false
export function RequireName() {
    const { profile } = useAuth();

    // Profile has no chosen name? (or the profile failed to load): Send to Welcome Page.
    if (profile?.has_chosen_name !== true) return <WelcomePage />;

    return <Outlet />;
}
