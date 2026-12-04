import { useState } from "react";
import { supabase } from '../lib/supabase';

export default function LoginPage() {

    const [email, setEmail] = useState("");

    const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

    async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>){
        event.preventDefault();
        setStatus('sending');
        const { error } = await supabase.auth.signInWithOtp({
            email,
            options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
        });
        if(error){
            console.error(error);
        }
        setStatus(error ? 'error' : 'sent');
    }

    function handleEmailChange(value: string){
        if(status === 'error') setStatus('idle');
        setEmail(value);
    }

    return (
        <div className="welcome-card">
            <div className="welcome-heading">
                <h2>Welcome!</h2>
                <p>Enter your email and we'll send you a link to sign in. No password needed.</p>
            </div>
            {(status !== 'sent') && <form onSubmit={handleSubmit} className="welcome-form">
                <div className="welcome-field">
                    <label htmlFor="email-field">Email</label>
                    <input id="email-field" type="email" value={email} onChange={(e) => handleEmailChange(e.target.value)} required/>
                </div>
                <button className="button" disabled={status === 'sending'} type="submit">{(status === 'sending') ? "Sending..." : "Email me a sign-in link!"}</button>
            </form>}

            {(status === 'sent') && <p>Check your inbox. We've sent a sign-in link to {email}!</p> }
            {(status === 'error') && <p>We couldn't send a link to that email. Has {email} been invited?</p>}
        </div>
    );
}
