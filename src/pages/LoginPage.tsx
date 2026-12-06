import { useState } from "react";
import { supabase } from '../lib/supabase';

export default function LoginPage() {

    const [email, setEmail] = useState("");

    // The 6-digit code she types on the code screen.
    const [code, setCode] = useState('');

    // Email screen: idle, sending, email-error.
    // Code screen: sent, code-checking, code-error, resending, resend-error.
    const [status, setStatus] = useState<'idle' | 'sending' | 'email-error' | 'sent' | 'code-checking' | 'code-error' | 'resending' | 'resend-error'>('idle');

    // Which screen to show, decided from status (derived, not state).
    const showEmailForm = status === 'idle' || status === 'sending' || status === 'email-error';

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
        setStatus(error ? 'email-error' : 'sent');
    }

    function handleEmailChange(value: string){
        if(status === 'email-error') setStatus('idle');
        setEmail(value);
    }

    async function handleCodeSubmit(event: React.SubmitEvent<HTMLFormElement>){
        event.preventDefault();
        setStatus('code-checking');
        const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });

        // No success branch: verifyOtp sets the session, and RedirectIfSignedIn
        // sees it and sends her to /.
        if (error) {
            console.error(error);
            setStatus("code-error");
        }
    }

    async function handleResend(){
        setStatus('resending');
        const { error } = await supabase.auth.signInWithOtp({
            email,
            options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
        });
        if (error) {
            console.error(error);
        }
        setStatus(error ? 'resend-error' : 'sent');
    }

    function handleCodeChange(value: string){
        if(status === 'code-error') setStatus('sent');
        setCode(value);
    }

    return (
        <div className="welcome-card">
            <div className="welcome-heading">
                <h2>Welcome!</h2>
                <p>Enter your email and we'll send you a link to sign in. No password needed.</p>
            </div>
            {showEmailForm && <form onSubmit={handleSubmit} className="welcome-form">
                <div className="welcome-field">
                    <label htmlFor="email-field">Email</label>
                    <input id="email-field" type="email" value={email} onChange={(e) => handleEmailChange(e.target.value)} required/>
                </div>
                <button className="button" disabled={status === 'sending'} type="submit">{(status === 'sending') ? "Sending..." : "Email me a sign-in link!"}</button>
            </form>}

            {(status === 'email-error') && <p>We couldn't send a link to that email. Has {email} been invited?</p>}

            {!showEmailForm && <div className="welcome-form">
                <p>Check your inbox. We've sent a sign-in link and a code to {email}!</p>

                <form onSubmit={handleCodeSubmit} className="welcome-form">
                    <div className="welcome-field">
                        <label htmlFor="code-field">Code</label>
                        {/* inputMode="numeric": phones show the number pad.
                            autoComplete="one-time-code": phones can offer the code from the email. */}
                        <input id="code-field" type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => handleCodeChange(e.target.value)} required/>
                    </div>
                    <button className="button" type="submit" disabled={status === 'code-checking'}>{(status === 'code-checking') ? "Checking..." : "Sign in"}</button>
                </form>

                {(status === 'code-error') && <p>That code didn't work.</p>}

                {/* type="button" so it doesn't submit the code form. */}
                <button className="button button-secondary" type="button" onClick={handleResend} disabled={status === 'resending'}>{(status === 'resending') ? "Sending..." : "Send a new code"}</button>

                {(status === 'resend-error') && <p>Please wait a minute...</p>}
            </div>}
        </div>
    );
}
