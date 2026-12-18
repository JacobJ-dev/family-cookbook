import { useEffect, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router';
import type { Tables } from '../lib/database.types';
import { supabase } from '../lib/supabase';
import StatCard from '../components/StatCard';

type StatsRow = Tables<'recipe_stats'>;

export default function StatsPage() {
    // null = not loaded yet, [] = loaded and there are no recipes.
    const [rows, setRows] = useState<StatsRow[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    const [sortColumn, setSortColumn] = useState<keyof StatsRow>('title');
    const [isAscending, setIsAscending] = useState(true);

    useEffect(() => {
        let ignore = false;

        supabase.from('recipe_stats')
            .select('*')
            .order('title')
            .then(({ data, error }) => {
                if (ignore) return;
                if (error) {
                    setError(error.message);
                    return;
                }
                setRows(data);
            });

        return () => { ignore = true; };
    }, []);

    function setColumn(e: ChangeEvent<HTMLSelectElement>) {
        setSortColumn(e.target.value as keyof StatsRow);
        if(e.target.value === 'title'){
            setIsAscending(true);
        } else {
            setIsAscending(false);
        }
    }

    if (error) return <p>Error loading stats: {error}</p>;
    if (rows === null) return <p>Loading...</p>;

    const sortedRows = rows.toSorted((a, b) => {
        const aValue = a[sortColumn];
        const bValue = b[sortColumn];

        // Unrated rows return early, so the direction flip never moves them to the top.
        if (aValue === null && bValue !== null) return 1;
        if (aValue !== null && bValue === null) return -1;
        if (aValue === null && bValue === null) return 0;

        let compareValue = 0;

        if (typeof aValue === 'string' && typeof bValue === 'string'){
            compareValue = aValue.localeCompare(bValue);
        }

        if (typeof aValue === 'number' && typeof bValue === 'number'){
            compareValue = aValue - bValue;
        }

        compareValue = isAscending ? compareValue : -compareValue;

        return compareValue;
    });

    const backLink = (
        <Link to="/" className="back-link">
            <img src="/arrow-left.svg" alt=""/>
            <span>Back to Recipes</span>
        </Link>
    );

    // The icon depends only on the direction; the words also depend on the column.
    const directionIcon = isAscending ? '/arrow-down-narrow-wide.svg' : '/arrow-down-wide-narrow.svg';
    let directionLabel = isAscending ? 'Lowest' : 'Highest';
    if (sortColumn === 'title') {
        directionLabel = isAscending ? 'A-Z' : 'Z-A';
    }

    // One header label. The sorted column's label turns olive and shows the direction icon.
    function columnHeader(column: keyof StatsRow, label: string, className: string) {
        const isActive = column === sortColumn;
        return (
            <span className={isActive ? `${className} stats-header-active` : className}>
                {label}
                {isActive && <img src={directionIcon} alt=''/>}
            </span>
        );
    }

    return (
        <div className="container">
            <h2 className='stat-header'>Statistics</h2>
            {backLink}
            {rows.length === 0 && <p>No recipes yet.</p>}

            <div className='sort-controls'>
                <label htmlFor="sort-select">Sort by</label>
                <select className='sort-select' name='sort' id="sort-select" value={sortColumn} onChange={setColumn}>
                    <option value={'title'}>Title</option>
                    <option value={'avg_rating'}>Average Rating</option>
                    <option value={'review_count'}>Review Count</option>
                    <option value={'favorite_count'}>Favourites</option>
                    <option value={'want_to_try_count'}>Want To Try</option>
                </select>
                {/* A button may only hold inline content, so <span>s, not <div>/<p>. */}
                <button type="button" className='button button-secondary sort-direction' onClick={() => setIsAscending(prev => !prev)}>
                    <img src={directionIcon} alt=''/>
                    <span>{directionLabel}</span>
                </button>
            </div>

            <div className='stats-cards-holder'>
                <div className='stats-columns'>
                    <span className='stats-rank-header'></span>
                    {columnHeader('avg_rating', 'Rating', 'stats-rating-header')}
                    {columnHeader('title', 'Recipe', 'stats-recipe-header')}
                    <div className="stats-holder-header">
                        {columnHeader('review_count', 'Reviews', 'stats-reviews-header')}
                        {columnHeader('favorite_count', 'Favourites', 'stats-favorites-header')}
                        {columnHeader('want_to_try_count', 'Want to Try', 'stats-want-to-try-header')}
                    </div>
                </div>
                <ul className='stats-grid'>
                    {sortedRows.map((row, index) => (
                        <li key={row.recipe_id}>
                            <StatCard stats={row} rank={index + 1}/>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}
