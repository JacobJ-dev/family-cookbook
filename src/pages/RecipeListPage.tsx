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

    const groups: { category: string; recipes: RecipeSummary[] }[] = [];

    // Assigning recipes to the category groups
    for (let i = 0; i < filteredRecipes.length; i++) {
        const recipe = filteredRecipes[i];
        const categoryName = recipe.category ?? 'Other';

        const existingGroup = groups.find((group) => group.category === categoryName);

        if (existingGroup) {
            existingGroup.recipes.push(recipe);
        } else {
            groups.push({
                category: categoryName,
                recipes: [recipe],
            });
        }
    }

    const sortedGroups = groups.toSorted((a, b) => {
        const aCategory = a.category;
        const bCategory = b.category;

        if (aCategory === 'Other' && bCategory !== 'Other') return 1;
        if (aCategory !== 'Other' && bCategory === 'Other') return -1;

        return aCategory.localeCompare(bCategory);
    });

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

            {sortedGroups.map((recipeGroup) => (
                <section key={recipeGroup.category} className="recipe-group">
                    <h2 className="recipe-group-heading">{recipeGroup.category}</h2>
                    <ul className="recipe-grid">
                        {recipeGroup.recipes.map((recipe) => (
                            <li key={recipe.id}>
                                <RecipeCard recipe={recipe}/>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
        </div>
    );
}

export default RecipeListPage;