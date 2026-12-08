import { Link, useParams } from "react-router";
import type { Tables } from "../lib/database.types";
import { supabase } from "../lib/supabase";
import { useEffect, useState } from "react";
import { useAuth } from '../auth/authContext';
import { getPhotoUrl } from '../lib/photos';
import ReviewForm from "../components/ReviewForm";
import ReviewList from '../components/ReviewList';
import ReactionButtons from '../components/ReactionButtons';

function RecipeDetailPage() {
    const { id } = useParams();
    const [recipe, setRecipe] = useState<Tables<'recipes'> | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loadingDone, setLoadingDone] = useState(false);
    const [isReviewFormOpen, setIsReviewFormOpen] = useState(false);
    const { profile } = useAuth();
    const isEditor = profile?.role === 'editor';
    // Bumped after each review save; ReviewList re-fetches when it changes.
    const [reviewsVersion, setReviewsVersion] = useState(0);

    useEffect(() => {
        if(!id) return;
        let ignore = false;
        supabase.from('recipes')
        .select('*')
        .eq('id', id)
        .maybeSingle()
        .then(({data, error}) => {
            if (ignore) return;
            if (error) setError(error.message);
            else{
                setRecipe(data);
                setLoadingDone(true);
            }
        });

        return () => { ignore = true};
    }, [id]);

    // Once the recipe has loaded, ask Storage for a signed URL to its photo.
    // A separate effect, because it depends on photo_path, not on id.
    const photoPath = recipe?.photo_path ?? null;
    const [photoUrl, setPhotoUrl] = useState<string | null>(null);
    useEffect(() => {
        if (!photoPath) return;
        let ignore = false;
        getPhotoUrl(photoPath).then((url) => {
            if (!ignore) setPhotoUrl(url);
        });
        return () => { ignore = true; };
    }, [photoPath]);

    const backLink = (
        <Link to="/" className="back-link">
            <img src="/arrow-left.svg" alt=""/>
            <span>All recipes</span>
        </Link>
    );

    // Each early return keeps the back link, so a broken or missing recipe isn't a dead end.
    // <>...</> (a fragment) groups the two without adding an element to the page.
    if (error) return <>{backLink}<p>Error: {error}</p></>;
    if (!loadingDone) return <>{backLink}<p>Loading...</p></>;
    if (recipe === null) return <>{backLink}<p>No recipe found for: {id}</p></>;

    return (
        <div className="container recipe-page">
            {backLink}
            <section className="recipe-top">
                <div className="recipe-heading">
                    <h1 className="recipe-title">{recipe.title}</h1>
                    <div className="recipe-facts">
                        {recipe.category && <p>{recipe.category}</p>}
                        {recipe.servings !== null && <p>Serves {recipe.servings}</p>}
                        {recipe.prep_minutes !== null && <p>Prep {recipe.prep_minutes} mins</p>}
                        {recipe.cook_minutes !== null && <p>Cook {recipe.cook_minutes} mins</p>}
                    </div>
                </div>

                {recipe.description && <p className="recipe-description">{recipe.description}</p>}

                {isEditor && (
                    <div className="recipe-edit">
                        <Link to={`/recipes/${recipe.id}/edit`} className="button">
                            <img className="edit-pen-icon" src="/edit-pen.svg" alt=""/>
                            Edit Recipe
                        </Link>
                    </div>
                )}

                {photoUrl === null
                    ? <div className="recipe-photo-placeholder"></div>
                    : <img src={photoUrl} alt={recipe.title} className="recipe-photo"/>}

                <div className="recipe-reactions">
                    <ReactionButtons recipeId={recipe.id}/>
                </div>
            </section>

            <section className="recipe-method">
                <div className="recipe-ingredients">
                    <h2>Ingredients</h2>
                    <ul>
                        {recipe.ingredients.map((ingredient, idx) => (
                            <li key={idx}>{ingredient}</li>
                        ))}
                    </ul>
                </div>
                <div className="recipe-steps">
                    <h2>Steps</h2>
                    <ol>
                        {recipe.steps.map((step, idx) => (
                            <li key={idx}>{step}</li>
                        ))}
                    </ol>
                </div>
            </section>

            {recipe.story && (
                <section className="recipe-story">
                    <h2>The Story Behind The Recipe</h2>
                    <p className="recipe-story-text">{recipe.story}</p>
                </section>
            )}

            <section className="recipe-reviews">
                <h2>Reviews</h2>
                {isReviewFormOpen ? (
                    <ReviewForm
                        recipeId={recipe.id}
                        onSaved={() => {
                            setReviewsVersion((v) => v + 1);
                            setIsReviewFormOpen(false);
                        }}
                        onCancel={() => setIsReviewFormOpen(false)}
                    />
                ) : (
                    <button className="button review-add-button" type="button" onClick={() => (setIsReviewFormOpen(true))}>+ Add Review</button>
                )}

                <ReviewList recipeId={recipe.id} refreshKey={reviewsVersion}/>
            </section>

            <div className="recipe-return">
                <Link to="/">Return back to Recipe List</Link>
            </div>
        </div>
    );
}

export default RecipeDetailPage;