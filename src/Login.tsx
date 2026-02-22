import React, { useState } from 'react';
import { supabase } from './supabaseClient';
import './styles/Login.css';

interface LoginProps {
    onNavigateHome: () => void;
}

const Login: React.FC<LoginProps> = ({ onNavigateHome }) => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);

    const handleAuth = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        
        const { error } = await supabase.auth.signInWithPassword({ email, password });

        if (error) {
            alert(error.message);
        }
        setLoading(false);
    };

    return (
        <div className="login-container">
            <form className="login-form" onSubmit={handleAuth}>
                <h2>Área Restrita</h2>
                <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
                <input type="password" placeholder="Senha" value={password} onChange={e => setPassword(e.target.value)} />
                
                <button type="submit" disabled={loading}>{loading ? 'Entrando...' : 'Entrar'}</button>

                <button type="button" onClick={onNavigateHome} style={{ background: 'transparent', color: '#777', marginTop: '10px' }}>
                    Voltar
                </button>
            </form>
        </div>
    );
};

export default Login;