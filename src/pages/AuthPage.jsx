import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, Clock, FolderKanban, ArrowRight } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function AuthPage() {
  const navigate = useNavigate();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agencyName, setAgencyName] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) navigate('/dashboard');
    });
  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');

    try {
      if (isLogin) {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) throw signInError;
        navigate('/dashboard');
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { agency_name: agencyName || 'Studio / Professionista' },
          },
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          navigate('/dashboard');
        } else {
          setMessage('Registrazione completata! Controlla la tua email per confermare l’account oppure accedi subito.');
          setIsLogin(true);
        }
      }
    } catch (err) {
      setError(err.message || 'Errore durante l’autenticazione.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50">
      <div className="lg:w-1/2 bg-slate-900 text-white p-8 lg:p-16 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2.5 text-emerald-400 font-bold text-xl">
            <ShieldCheck className="w-7 h-7" />
            <span>SafeRoom</span>
          </div>
          <h1 className="mt-10 text-3xl lg:text-4xl font-bold leading-tight">
            Basta documenti sparsi su WhatsApp ed email.
          </h1>
          <p className="mt-4 text-slate-300 text-lg">
            Crea una Data Room per ogni pratica in 30 secondi: invia un solo link a clienti, broker e notaio, proteggi le cartelle sensibili con PIN e lascia che tutto si cancelli a fine incarico.
          </p>

          <div className="mt-10 space-y-5">
            <div className="flex items-start gap-3.5">
              <FolderKanban className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold">Cartelle già pronte su misura</h3>
                <p className="text-sm text-slate-400">Rogito, ID, APE, Planimetria, Mutuo: ogni file finisce subito al posto giusto senza registrazione per chi carica.</p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <Lock className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold">PIN selettivo per cartella</h3>
                <p className="text-sm text-slate-400">Condividi lo stesso link con tutti, ma blocca i documenti riservati (es. buste paga e mutuo) con codice a 4 cifre.</p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <Clock className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold">Scadenza automatica dell’incarico</h3>
                <p className="text-sm text-slate-400">Imposta 15, 90 o 180 giorni: allo scadere del mandato i file vengono rimossi automaticamente.</p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500 mt-12">
          Infrastruttura cloud europea • Condivisione cifrata HTTPS • Zero account per gli ospiti
        </p>
      </div>

      <div className="lg:w-1/2 flex items-center justify-center p-8">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
          <div className="flex gap-2 p-1 bg-slate-100 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => setIsLogin(true)}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
                isLogin ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Accedi
            </button>
            <button
              type="button"
              onClick={() => setIsLogin(false)}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
                !isLogin ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Crea Account
            </button>
          </div>

          <h2 className="text-2xl font-bold text-slate-900">
            {isLogin ? 'Bentornato nel tuo studio' : 'Attiva la tua area riservata'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {isLogin
              ? 'Gestisci le tue pratiche attive e i link condivisi.'
              : 'Inizia subito a creare stanze documentali a scadenza.'}
          </p>

          {error && (
            <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}
          {message && (
            <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
              {message}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {!isLogin && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nome Agenzia / Studio / Attività
                </label>
                <input
                  type="text"
                  required
                  placeholder="Es. Immobiliare Rossi"
                  value={agencyName}
                  onChange={(e) => setAgencyName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                placeholder="nome@agenzia.it"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                placeholder="Minimo 6 caratteri"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              <span>{loading ? 'Attendere...' : isLogin ? 'Entra nella Dashboard' : 'Crea il mio Account'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <footer className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>© {new Date().getFullYear()} SafeRoom</span>
            <nav className="flex items-center gap-3">
              <a
                href="https://www.iubenda.com/privacy-policy/10319772"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-slate-800 hover:underline"
              >
                Privacy e Cookie Policy
              </a>
              <Link to="/termini" className="hover:text-slate-800 hover:underline">
                Termini di Servizio
              </Link>
            </nav>
          </footer>
        </div>
      </div>
    </div>
  );
}
