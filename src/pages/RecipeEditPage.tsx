import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Tables, TablesInsert } from '../lib/database.types';
import { supabase } from '../lib/supabase';
import { deleteRecipePhoto, uploadRecipePhoto } from '../lib/photos';

// What the form holds while she types. Inputs always give us strings, even
// for numbers, and an empty box is '' (never null), so every text and number
// field is a string here. The ingredient and step lists are one string each,
// one item per line. toForm/toRow convert to and from the database row.
type RecipeForm = {
    title: string;
    description: string;
    story: string;
    category: string;
    servings: string;
    prep_minutes: string;
    cook_minutes: string;
    ingredients: string;
    steps: string;
};

const emptyForm: RecipeForm = {
    title: '',
    description: '',
    story: '',
    category: '',
    servings: '',
    prep_minutes: '',
    cook_minutes: '',
    ingredients: '',
    steps: '',
};

// Database row → form: null becomes '' and numbers become text.
function toForm(recipe: Tables<'recipes'>): RecipeForm {
    return {
        title: recipe.title,
        description: recipe.description ?? '',
        story: recipe.story ?? '',
        category: recipe.category ?? '',
        servings: recipe.servings?.toString() ?? '',
        prep_minutes: recipe.prep_minutes?.toString() ?? '',
        cook_minutes: recipe.cook_minutes?.toString() ?? '',
        ingredients: recipe.ingredients.join('\n'),
        steps: recipe.steps.join('\n'),
    };
}

// Form → what we send to the database. Blank boxes save as null, not '' or 0,
// so "not filled in" stays different from "0 minutes".
function toRow(form: RecipeForm, categories: string[]): TablesInsert<'recipes'> {
    return {
        title: form.title.trim(),
        description: textOrNull(form.description),
        story: textOrNull(form.story),
        category: saveCategory(form.category, categories),
        servings: numberOrNull(form.servings),
        prep_minutes: numberOrNull(form.prep_minutes),
        cook_minutes: numberOrNull(form.cook_minutes),
        ingredients: saveStringList(form.ingredients),
        steps: saveStringList(form.steps),
    };
}

// Reuse an existing category's spelling when it matches ignoring case, so
// "desserts " saves as "Desserts" instead of starting a second heading.
// Anything new is saved as typed (trimmed).
function saveCategory(value: string, categories: string[]): string | null {
    const typed = textOrNull(value);
    if (typed === null) return null;

    const existing = categories.find((category) => category.toLowerCase() === typed.toLowerCase());
    return existing ?? typed;
}

// One-item-per-line text → array: tidy each line, then drop the blank ones.
// (Trim first, so a line of only spaces counts as blank.)
function saveStringList(listString: string): string[] {
    return listString
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
}

function textOrNull(text: string): string | null {
    const trimmed = text.trim();
    return trimmed === '' ? null : trimmed;
}

function numberOrNull(text: string): number | null {
    return text.trim() === '' ? null : Number(text);
}

// One page for both routes: /recipes/new has no :id, /recipes/:id/edit does.
function RecipeEditPage() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [form, setForm] = useState<RecipeForm>(emptyForm);
    // Only an existing recipe has to load first; a new one starts empty.
    const [loading, setLoading] = useState(id !== undefined);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    // The photo already saved for this recipe (null if none), and a newly
    // chosen file. The file isn't part of `form`: it's uploaded after saving.
    const [photoPath, setPhotoPath] = useState<string | null>(null);
    const [photoFile, setPhotoFile] = useState<File | null>(null);

    // The delete confirm box: closed (just the Delete button), confirming
    // (the question + two buttons), deleting (buttons disabled), error.
    const [deleteStatus, setDeleteStatus] = useState<'closed' | 'confirming' | 'deleting' | 'error'>('closed');

    const [categories, setCategories] = useState<string[]>([]);

    // Edit mode: load the recipe and fill the form with it.
    useEffect(() => {
        if (!id) return;
        let ignore = false;
        supabase.from('recipes')
            .select('*')
            .eq('id', id)
            .maybeSingle()
            .then(({ data, error }) => {
                if (ignore) return;
                if (error) setLoadError(error.message);
                else if (data === null) setLoadError('This recipe could not be found.');
                else {
                    setForm(toForm(data));
                    setPhotoPath(data.photo_path);
                }
                setLoading(false);
            });
        return () => { ignore = true; };
    }, [id]);

    useEffect(() => {
        let ignore = false;
        supabase.from('recipes')
            .select('category')
            .then(({ data, error }) => {
                if (ignore) return;
                if (error) console.error(error.message);
                else {
                    const names = data
                        .map((row) => row.category)
                        .filter((category) => category !== null);

                    // Remove duplicates
                    const unique = [...new Set(names)];
                    const sorted = unique.toSorted((a, b) => a.localeCompare(b));
                    setCategories(sorted);
                }
            });
        return () => { ignore = true; };
    }, []);

    // Copy the form and change one field. The (prev) => ... form always starts
    // from the latest state, even if React hasn't re-rendered yet.
    function setField(field: keyof RecipeForm, value: string) {
        setForm((prev) => ({ ...prev, [field]: value }));
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        // Without this the browser does its own old-style submit: a full page
        // reload that throws away our React state.
        event.preventDefault();

        const title = form.title.trim();
        if(title === ''){
            setSaveError('Please give the recipe a title.');
            return;
        }
        setSaving(true);
        setSaveError(null);

        const row = toRow(form, categories);
        // .select('id').single() asks for the saved row back. For an insert
        // that's how we learn the new id. For an update it also catches the
        // silent RLS case: zero rows updated makes .single() return an error.
        const { data, error } = id
            ? await supabase.from('recipes').update(row).eq('id', id).select('id').single()
            : await supabase.from('recipes').insert(row).select('id').single();

        if (error) {
            setSaveError(`Could not save the recipe: ${error.message}`);
            setSaving(false);
            return;
        }
        // The recipe is saved. Now the photo, if she chose one. It has to come
        // second: a new recipe has no id (and so no photo folder) until now.
        if (photoFile) {
            try {
                const newPath = await uploadRecipePhoto(data.id, photoFile);
                const { error: photoError } = await supabase.from('recipes')
                    .update({ photo_path: newPath })
                    .eq('id', data.id)
                    .select('id')
                    .single();
                if (photoError) throw new Error(photoError.message);
                // Only delete the old photo once the new one is in place.
                if (photoPath) await deleteRecipePhoto(photoPath);
            } catch (err) {
                // Her recipe is safe; only the photo failed. Stay on the form
                // to show why. A new recipe moves to its edit page, so that
                // saving again updates it instead of creating a second copy.
                const reason = err instanceof Error ? err.message : '';
                setSaveError(`Your recipe was saved, but the photo couldn't be added. ${reason}`);
                setSaving(false);
                if (!id) navigate(`/recipes/${data.id}/edit`, { replace: true });
                return;
            }
        }

        // Back to the recipe, so she sees her change right away.
        navigate(`/recipes/${data.id}`);
    }

    // Called by "Delete recipe" in the confirm box. Order: recipe row → photo
    // file → navigate. The row goes first so a failure leaves nothing changed
    // (reviews and reactions go with it via `on delete cascade`); a leftover
    // photo file is only clutter. Navigating last means errors can be shown.
    async function handleDelete() {
        setDeleteStatus('deleting');
        if(id){
            // .select('id').single(): a delete that RLS silently blocks
            // (no error, zero rows) comes back as an error instead.
            const { error } = await supabase
                .from('recipes')
                .delete()
                .eq('id', id)
                .select('id').single();

            if(error) {
                setDeleteStatus('error');
                return;
            }

            // deleteRecipePhoto only logs a failure: the recipe is already gone.
            if(photoPath){
                await deleteRecipePhoto(photoPath);
            }

            // replace: Back skips this deleted recipe's edit page.
            navigate('/', { replace: true });
        }
    }

    if (loading) return <p>Loading…</p>;
    if (loadError) return <p>Error: {loadError}</p>;

    return (
        <div className="container">
            {/* Heading on the left, Delete on the right (see .recipe-form-top). */}
            <div className="recipe-form-top">
                <h1 className='recipe-form-heading'>{id ? 'Edit recipe' : 'New recipe'}</h1>

                {/* Only when editing (a new recipe has no id, so nothing to
                    delete), and only while the confirm box is closed. */}
                {id && deleteStatus === 'closed' && (
                    <button
                        type="button"
                        className="button button-danger"
                        onClick={() => setDeleteStatus('confirming')}
                    >
                        Delete
                    </button>
                )}
            </div>

            {/* The confirm box replaces the Delete button: one more step, so a
                stray tap can't delete anything. It names the recipe and what
                goes with it. Its buttons sit outside the <form>, so they can
                never submit it. */}
            {id && deleteStatus !== 'closed' && (
                <div className="delete-confirm">
                    <p>
                        Delete <strong>{form.title}</strong>? Its photo, reviews and
                        favourites will be deleted too. This can't be undone.
                    </p>
                    {deleteStatus === 'error' && (
                        <p role="alert">The recipe couldn't be deleted. Please try again.</p>
                    )}
                    <div className="form-actions">
                        <button
                            type="button"
                            className="button button-danger"
                            onClick={handleDelete}
                            disabled={deleteStatus === 'deleting'}
                        >
                            {deleteStatus === 'deleting' ? 'Deleting…' : 'Delete recipe'}
                        </button>
                        <button
                            type="button"
                            className="button button-secondary"
                            onClick={() => setDeleteStatus('closed')}
                            disabled={deleteStatus === 'deleting'}
                        >
                            Keep recipe
                        </button>
                    </div>
                </div>
            )}

            {/* Wrapping each input in its <label> links the two: clicking the
                text focuses the box, and screen readers announce the label. */}
            <form className="recipe-form" onSubmit={handleSubmit}>
                <label>
                    Title
                    <input
                        value={form.title}
                        onChange={(e) => setField('title', e.target.value)}
                        required
                        maxLength={200}
                    />
                </label>

                <label>
                    Short description
                    <input
                        value={form.description}
                        onChange={(e) => setField('description', e.target.value)}
                    />
                </label>

                <label>
                    Category
                    <input list="category-options" value={form.category} onChange={(e) => setField('category', e.target.value)} placeholder="e.g. Mains, Desserts"/>
                    <datalist id="category-options">
                        {categories.map((category) => (
                            <option value={category} key={category}/>
                        ))}
                    </datalist>
                </label>

                {/* type="number" + min/step: the browser blocks negatives and
                    decimals before we submit. The database checks it again. */}
                <div className="form-row">
                    <label>
                        Servings
                        <input
                            type="number"
                            min={1}
                            step={1}
                            value={form.servings}
                            onChange={(e) => setField('servings', e.target.value)}
                        />
                    </label>
                    <label>
                        Prep minutes
                        <input
                            type="number"
                            min={0}
                            step={1}
                            value={form.prep_minutes}
                            onChange={(e) => setField('prep_minutes', e.target.value)}
                        />
                    </label>
                    <label>
                        Cook minutes
                        <input
                            type="number"
                            min={0}
                            step={1}
                            value={form.cook_minutes}
                            onChange={(e) => setField('cook_minutes', e.target.value)}
                        />
                    </label>
                </div>

                {/* accept="image/*" opens the photo library on a phone. The
                    file is resized and uploaded only when she clicks Save.
                    The tip sits above the picker, so she reads it before choosing:
                    list cards crop the top and bottom, the recipe page the sides. */}
                <label>
                    Photo
                    <span className="form-hint">
                        Tip: keep the food in the middle of the photo. The edges may be cut off on some screens.
                    </span>
                    <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                    />
                </label>
                {photoPath && !photoFile && (
                    <p>This recipe already has a photo. Choosing a new one replaces it.</p>
                )}

                {/* One box per list, one item per line, so she can paste a
                    whole list at once and reorder by cutting and pasting lines.
                    The placeholders show the format with real line breaks. */}
                <label>
                    Ingredients (one per line)
                    <textarea
                        value={form.ingredients}
                        onChange={(e) => setField('ingredients', e.target.value)}
                        placeholder={'2 cups flour\n1 tsp salt\n100 g butter'}
                        rows={8}
                    />
                </label>

                <label>
                    Steps (one per line)
                    <textarea
                        value={form.steps}
                        onChange={(e) => setField('steps', e.target.value)}
                        placeholder={'Heat the oven to 180 °C.\nMix the flour and salt in a bowl.'}
                        rows={8}
                    />
                </label>

                <label>
                    The story behind it
                    <textarea
                        value={form.story}
                        onChange={(e) => setField('story', e.target.value)}
                        rows={4}
                    />
                </label>

                {saveError && <p role="alert">{saveError}</p>}

                <div className="form-actions">
                    <button type="submit" className="button" disabled={saving}>
                        {saving ? 'Saving…' : 'Save recipe'}
                    </button>
                    <Link to={id ? `/recipes/${id}` : '/'}>Cancel</Link>
                </div>
            </form>
        </div>
    );
}

export default RecipeEditPage;
