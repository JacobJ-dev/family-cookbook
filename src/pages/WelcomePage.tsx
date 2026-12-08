import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/authContext';

export default function WelcomePage() {
    const { profile, refreshProfile } = useAuth();

    const [name, setName] = useState('');
    const [status, setStatus] = useState<'idle' | 'updating' | 'updated' | 'error'>('idle');
    const [errorMessage, setErrorMessage] = useState('');

    async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!profile) return;
        setStatus('updating');

        const displayName = name.trim();
        if (displayName === '') {
            setErrorMessage('Please enter a display name');
            setStatus('error');
            return;
        }
        setErrorMessage('');

        const { error } = await supabase.from('profiles')
            .update({ display_name: displayName, has_chosen_name: true })
            .eq('id', profile.id)
            .select('id').single();

        if (error) {
            setErrorMessage(`Could not save display name: ${error.message}`);
            setStatus('error');
            return;
        }

        await refreshProfile();
    }

    return (
        <div className="welcome-card">
            <div className="welcome-heading">
                <h1>Welcome!</h1>
                <p>What should we call you?</p>
            </div>
            <form className="welcome-form" onSubmit={handleSubmit}>
                <div className="welcome-field">
                    <label htmlFor="name-input">Display name</label>
                    <input
                        id="name-input"
                        type="text"
                        placeholder="John Appleseed"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        maxLength={80}
                    />
                </div>

                <button className="button" type="submit" disabled={status === 'updating'}>
                    {status === 'updating' ? 'Saving...' : 'Save my name'}
                </button>
            </form>

            {status === 'error' && <p>{errorMessage}</p>}
        </div>
    );
}
