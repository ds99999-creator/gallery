import { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import Home from './Home';
import Gallery from './Gallery';
import Admin from './Admin';
import Login from './Login';

function App() {
  const [page, setPage] = useState<'home' | 'gallery' | 'admin'>('home');
  const [session, setSession] = useState<any>(null);

  useEffect(() => {
    // Verificar sessão atual
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    // Ouvir mudanças (login/logout)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const pageParam = params.get('page');
      if (pageParam === 'gallery' || pageParam === 'admin') {
        setPage(pageParam);
      } else {
        setPage('home');
      }
    };

    window.addEventListener('popstate', handlePopState);
    handlePopState(); // Verifica a URL ao carregar a página

    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (newPage: 'home' | 'gallery' | 'admin') => {
    const url = newPage === 'home' ? window.location.pathname : `?page=${newPage}`;
    window.history.pushState({}, '', url);
    setPage(newPage);
  };

  return (
    <>
      {page === 'home' ? (
        <Home onNavigate={() => navigate('gallery')} />
      ) : page === 'gallery' ? (
        <Gallery onNavigateHome={() => navigate('home')} />
      ) : (
        // Se tiver sessão, mostra Admin, senão mostra Login
        session ? <Admin onNavigateHome={() => navigate('home')} /> : <Login onNavigateHome={() => navigate('home')} />
      )}
      
      {/* Botão temporário de Admin no canto inferior esquerdo para facilitar o acesso */}
      {page === 'home' && (
        <button 
            onClick={() => navigate('admin')} 
            style={{ position: 'fixed', bottom: 10, left: 10, opacity: 0.3, background: 'none', border: 'none', color: 'white', cursor: 'pointer' }}
        >
            Admin
        </button>
      )}
    </>
  );
}

export default App;