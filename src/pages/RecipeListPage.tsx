import { Link } from "react-router";
import type { Tables } from "../lib/database.types";
import { supabase } from "../lib/supabase";
import { useState, useEffect } from "react";
import { useAuth } from '../auth/authContext';
import RecipeCard from "../components/RecipeCard";

export type RecipeSummary = Pick<Tables<'recipes'>, 'id' | 'title' | 'description' | 'category' | 'photo_path'>;

function RecipeListPage() {
    const [recipes, setRecipes] = useState<RecipeSummary[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [searchText, setSearchText] = useState('');
    const { profile } = useAuth();
    const isEditor = profile?.role === 'editor';

    useEffect(() => {
        let ignore = false;
        supabase.from('recipes')
        .select('id, title, description, category, photo_path')
        .order('title')
        .then(({ data, error}) => {
            if (ignore) return;
            if (error) setError(error.message);
            else setRecipes(data);
        });
        return () => { ignore = true };
    }, []);

    if (error) return <p>Error: {error}</p>;
    if (recipes === null) return <p>Loading...</p>;

    const filteredRecipes = recipes.filter((recipe => recipe.title.toLocaleLowerCase().includes(searchText.toLocaleLowerCase())));

    // Written once, shown in one of two places: beside the editor's buttons,
    // or beside the heading for family members (who have no buttons).
    const searchBox = (
        <div className="search-action">
            <img
                src="/search.svg"
                alt=""
            />
            <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Type to search"
            />
        </div>
    );

    return (
        <div className="container">
            <div className="list-heading">
                <h1>Recipes</h1>
                {!isEditor && searchBox}
            </div>
            {isEditor && (
                <div className="recipe-actions">
                    <div className="editor-actions">
                        <Link to="/recipes/new" className="button">+ Add Recipe</Link>
                        <Link to="/stats" className="button button-secondary">Statistics</Link>
                    </div>
                    {searchBox}
                </div>
            )}
            {recipes.length === 0 && filteredRecipes.length === 0 && <p>No recipes yet. Coming Soon!</p>}
            {recipes.length > 0 && filteredRecipes.length === 0 && <p>No recipes matching: {searchText}</p>}

            <ul className="recipe-grid">
                {filteredRecipes.map((recipe) => (
                    <li key={recipe.id}>
                        <RecipeCard recipe={recipe}/>
                    </li>
                ))}
            </ul>
        </div>
    );
}

export default RecipeListPage;