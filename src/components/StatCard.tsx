import { Link } from "react-router";
import StarRating from "./StarRating";
import type { Tables } from '../lib/database.types';
type StatsRow = Tables<'recipe_stats'>;

interface StatCardProps {
    stats: StatsRow;
}

export default function StatCard({ stats }: StatCardProps){
    return (
        <Link className="stat-link" to={`/recipes/${stats.recipe_id}`}>
            <div className="stat-card">
                <div className="rating-info">
                    <p className="rating-display">{stats.avg_rating?.toFixed(1) ?? '-'}</p>
                    {stats.avg_rating !== null ? <StarRating value={Math.round(stats.avg_rating)}/> : <p className="no-rating-display">no ratings</p>}
                </div>
                <div className="recipe-info">
                    <h3>{stats.title}</h3>
                    <div className="stats-holder">
                        <p>{stats.review_count ?? 0} Review{stats.review_count !== 1 && 's'}</p>
                        <p>{stats.favorite_count ?? 0} Favourite{stats.favorite_count !== 1 && 's'}</p>
                        <p>{stats.want_to_try_count ?? 0} Want to Try</p>
                    </div>
                </div>
            </div>
        </Link>
    )
}
