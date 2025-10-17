"use client";
import { supabase } from '../../lib/supabaseClient';

export default function Login() {
  const handleLogin = async () => {
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google' });
    if (error) alert("Error: " + error.message);
  };

  return (
    <div style={{ textAlign: 'center', marginTop: '5rem' }}>
      <h1>Login to OctoAnalyst</h1>
      <button onClick={handleLogin} style={{ padding: '0.5rem 1rem', fontSize: '1rem' }}>
        Login with Google
      </button>
    </div>
  );
}

