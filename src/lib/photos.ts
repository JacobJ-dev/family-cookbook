import { supabase } from './supabase';

// Everything about recipe photos in one place: shrinking them in the browser,
// uploading, deleting, and getting a URL to show them.

const BUCKET = 'recipe-photos';
const MAX_SIDE = 1600; // pixels on the long side, plenty for a recipe page
const THUMB_MAX_SIDE = 800; // list cards are ~380px wide; 800 stays sharp on phones' 2x screens
const JPEG_QUALITY = 0.85; // 0–1: smaller files vs. sharper pictures

// Shown when the browser can't read the file (e.g. HEIC in Chrome or Firefox).
const UNSUPPORTED =
    "This photo's format isn't supported by this browser. Try choosing it from your Photos app, or save it as a JPEG first.";

// Decode the photo, draw a smaller copy on a canvas, and save that as a JPEG.
// Redrawing also drops the file's EXIF data, which can hold GPS coordinates.
export async function resizeToJpeg(file: File, maxSide = MAX_SIDE): Promise<Blob> {
    let bitmap: ImageBitmap;
    try {
        bitmap = await createImageBitmap(file);
    } catch {
        throw new Error(UNSUPPORTED);
    }

    // Never enlarge a small photo: scale is at most 1.
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);

    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not prepare the photo.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    // toBlob takes a callback instead of returning a promise, so we wrap it in
    // one to be able to await it. The 'image/jpeg' argument sets the Blob's
    // type, which is what the bucket checks (see the 415 lesson in step 1).
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error('Could not prepare the photo.'))),
            'image/jpeg',
            JPEG_QUALITY,
        );
    });
}

// The small copy shown on list cards lives next to the full photo:
// "<recipeId>/<random>.jpg" → "<recipeId>/<random>.thumb.jpg". Deriving the
// name from the photo's path means no new database column is needed.
function thumbPathFor(path: string): string {
    return path.replace(/\.jpg$/, '.thumb.jpg');
}

// Shrink and upload a photo for a recipe, plus a small thumbnail copy for the
// list page. Returns the path to store in recipes.photo_path. A new random
// name every time means files never change in place, which is why the bucket
// needs no update policy.
export async function uploadRecipePhoto(recipeId: string, file: File): Promise<string> {
    const jpeg = await resizeToJpeg(file);
    const path = `${recipeId}/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, jpeg);
    if (error) throw new Error(error.message);

    // The thumbnail is a nice-to-have: if it fails, cards fall back to the
    // full photo (see getThumbnailUrl), so we only log it.
    const thumb = await resizeToJpeg(file, THUMB_MAX_SIDE);
    const { error: thumbError } = await supabase.storage.from(BUCKET).upload(thumbPathFor(path), thumb);
    if (thumbError) console.error('Could not upload thumbnail:', thumbError.message);

    return path;
}

// Remove an old photo (and its thumbnail) after it has been replaced. Removing
// a file that doesn't exist isn't an error, so older photos without a
// thumbnail are fine. A failure here only leaves an unused file behind, so we
// log it instead of bothering her with it.
export async function deleteRecipePhoto(path: string): Promise<void> {
    const { error } = await supabase.storage.from(BUCKET).remove([path, thumbPathFor(path)]);
    if (error) console.error('Could not delete old photo:', error.message);
}

// The bucket is private, so photos are shown through a signed URL that
// expires (here after an hour).
//
// Why the cache: every createSignedUrl call returns a *different* URL (a new
// token on the end), and the browser caches images by URL. Without the cache,
// a card that leaves the list during a search and comes back would get a new
// URL and download the whole photo again. Keeping one URL per path (and
// reusing it until shortly before it expires) lets the browser reuse the
// image it already has. We store the promise, not the URL, so ten cards
// asking at once share one request.
const URL_LIFETIME_SECONDS = 60 * 60;
const REUSE_FOR_MS = 50 * 60 * 1000; // stop reusing 10 minutes before expiry

const urlCache = new Map<string, { url: Promise<string | null>; until: number }>();

function signedUrl(path: string): Promise<string | null> {
    const cached = urlCache.get(path);
    if (cached && Date.now() < cached.until) return cached.url;

    const url = supabase.storage.from(BUCKET).createSignedUrl(path, URL_LIFETIME_SECONDS)
        .then(({ data, error }) => {
            if (error) {
                urlCache.delete(path); // don't remember failures; try again next time
                return null;
            }
            return data.signedUrl;
        });
    urlCache.set(path, { url, until: Date.now() + REUSE_FOR_MS });
    return url;
}

// The full-size photo, for the recipe page. Returns null if the URL couldn't
// be made.
export async function getPhotoUrl(path: string): Promise<string | null> {
    const url = await signedUrl(path);
    if (url === null) console.error('Could not load photo:', path);
    return url;
}

// The small copy, for list cards. Photos uploaded before thumbnails existed
// have none, so signing fails and we fall back to the full photo.
export async function getThumbnailUrl(path: string): Promise<string | null> {
    return (await signedUrl(thumbPathFor(path))) ?? getPhotoUrl(path);
}
