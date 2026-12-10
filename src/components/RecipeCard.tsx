import { useState, useEffect } from 'react';
import type { RecipeSummary } from '../pages/RecipeListPage';
import { Link } from 'react-router';
import { getThumbnailUrl } from '../lib/photos';

// PROPS: RecipeSummary recipe - this is the id, title, category, desc and photo path bundled into one prop
// STATE: photoUrl: string | null, when there is a string it will display a picture otherwise display the placeholder
// LOAD: The photo url will be loaded with an useEffect when theres no photo path it can exit before trying to call anything.
// RENDER: Renders a card with either a placeholder or the recipe image, the title, category and description.
// PREDICTION: All images will begin with placeholders, once the two recipes with images load, the placeholders will then change to the correct images, whilst the last card remains with a placeholder
export default function RecipeCard({ recipe }: { recipe: RecipeSummary}){
    const [photoUrl, setPhotoUrl] = useState<string | null>(null);

    const photoPath = recipe.photo_path;
    useEffect(() => {
        if (!photoPath) return;
        let ignore = false;
        getThumbnailUrl(photoPath).then((url) => {
            if (!ignore) setPhotoUrl(url);
        });
        return () => { ignore = true; };
    }, [photoPath]);

    return (
        <Link className="recipe-card" to={`/recipes/${recipe.id}`}>
            {photoUrl === null ? <div className="recipe-card-placeholder"></div> : <img src={photoUrl} alt={recipe.title} className="recipe-card-photo" loading="lazy" decoding="async"/>}
            <div className="recipe-card-heading">
                <h2 className="recipe-card-title">{recipe.title}</h2>
                {recipe.category && <p className="recipe-card-category">{recipe.category}</p>}
            </div>
            {recipe.description && <p className="recipe-card-description">{recipe.description}</p>}
        </Link>
    );
}
