import { Link, Route, Routes } from 'react-router';
import { RequireAuth } from './auth/RequireAuth';
import { RedirectIfSignedIn } from './auth/RedirectIfSignedIn';
import { RequireEditor } from './auth/RequireEditor';
import LoginPage from './pages/LoginPage';
import RecipeListPage from './pages/RecipeListPage';
import RecipeDetailPage from './pages/RecipeDetailPage';
import RecipeEditPage from './pages/RecipeEditPage';
import StatsPage from './pages/StatsPage';
import { useAuth } from './auth/authContext';
import { RequireName } from './auth/RequireName';

function App() {
    const { profile, signOut } = useAuth();

    return (
        <>
            <header className="app-header">
                <Link to="/"><img src='/app-icon.png' alt='' className='app-icon'/> Dean-licious Recipes</Link>
            </header>

            <main>
                {/* Each <Route> maps a URL to a page. */}
                <Routes>
                    {/* Signed-in users are sent from here to /. */}
                    <Route element={<RedirectIfSignedIn />}>
                        <Route path="/login" element={<LoginPage />} />
                    </Route>
                    {/* Everything nested here requires being signed in. */}
                    <Route element={<RequireAuth />}>
                        <Route element={<RequireName />}>
                            <Route path="/" element={<RecipeListPage />} />
                            <Route path="/recipes/:id" element={<RecipeDetailPage />} />

                            {/* Editor-only. React Router ranks routes by how specific
                                they are, so /recipes/new wins over /recipes/:id. */}
                            <Route element={<RequireEditor />}>
                                <Route path="/recipes/new" element={<RecipeEditPage />} />
                                <Route path="/recipes/:id/edit" element={<RecipeEditPage />} />
                                <Route path="/stats" element={<StatsPage />} />
                            </Route>
                        </Route>
                    </Route>

                    <Route path="*" element={<p>Page not found.</p>} />
                </Routes>
            </main>
            {/* Hidden until a name is chosen: the welcome page asks for one, so
                "Signed in as <old name>" under it would be confusing. */}
            {profile?.has_chosen_name && (
                <footer className='app-footer'>
                    <p className='signed-user'>Signed in as {profile.display_name}</p>
                    <button onClick={signOut} className='signout-button'>Sign Out</button>
                </footer>
            )}
        </>
    );
}

export default App;
