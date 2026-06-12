'use client';

import { useState, useEffect } from 'react';
import { generaUsernameAnonimo } from '../utils/usernameGenerator';
import { supabase } from '../lib/supabase';
import Chat from '../components/Chat';
import Link from 'next/link';

export default function Home() {
  const [utenteLoggato, setUtenteLoggato] = useState<any>(null);
  const [profiloDb, setProfiloDb] = useState<any>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [ruolo, setRuolo] = useState<"sfogo" | "ascolto" | null>(null);
  const [usaNomeVero, setUsaNomeVero] = useState<boolean>(false);
  const [cercaVolontario, setCercaVolontario] = useState<boolean>(false);
  const [caricamento, setCaricamento] = useState<boolean>(false);
  const [stanzaId, setStanzaId] = useState<string | null>(null);
  const [nicknameMomentaneo, setNicknameMomentaneo] = useState<string>('');
  
  const [mostraApprovazioni, setMostraApprovazioni] = useState(false);
  const [utentiDaApprovare, setUtentiDaApprovare] = useState<any[]>([]);

  useEffect(() => {
    const controllaSessione = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        setUtenteLoggato(session.user);
        const { data: profilo } = await supabase.from('profili').select('id, nome_reale, ruolo, approvato, nickname').eq('id', session.user.id).single();
        if (profilo) {
          setProfiloDb(profilo);
          if (profilo.ruolo === 'admin') caricaUtentiDaApprovare();
        }
      }
    };
    resettaStato();
    controllaSessione();
  }, []);

  // CORREZIONE LOGOUT: Semplice e forza il refresh per pulire la cache
  const eseguiLogout = async () => {
    await supabase.auth.signOut();
    window.location.reload(); 
  };

  const caricaUtentiDaApprovare = async () => {
    const { data } = await supabase.from('profili').select('*').eq('approvato', false);
    if (data) setUtentiDaApprovare(data);
  };

  const approvaUtente = async (id: string) => {
    const { error } = await supabase.from('profili').update({ approvato: true }).eq('id', id);
    if (!error) {
      setUtentiDaApprovare(prev => prev.filter(u => u.id !== id));
    }
  };

  const resettaStato = () => {
    setUsername(null); setRuolo(null); setStanzaId(null);
    setCaricamento(false); setCercaVolontario(false); setNicknameMomentaneo('');
  };

  const annullaRicerca = async () => {
    if (!username) return;
    setCaricamento(true);
    await supabase.from('presenze').delete().eq('username', username);
    supabase.removeAllChannels();
    resettaStato();
  };

  const avviaMatching = async (mioNome: string, mioRuolo: "sfogo" | "ascolto", richiedeVolontario: boolean) => {
    const ruoloOpposto = mioRuolo === 'sfogo' ? 'ascolto' : 'sfogo';
    const canale = supabase.channel('cambiamenti_stanze').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'stanze' }, (p: any) => {
      if (p.new.utente_sfogo === mioNome || p.new.utente_ascolto === mioNome) setStanzaId(p.new.id);
    }).subscribe();

    if (richiedeVolontario) {
      const { data: v } = await supabase.from('profili').select('nickname').ilike('ruolo', 'volontario').limit(1);
      if (v && v.length > 0) {
        const { data: s } = await supabase.from('stanze').insert([{ utente_sfogo: mioNome, utente_ascolto: v[0].nickname, attiva: true }]).select().single();
        if (s) { setStanzaId(s.id); return; }
      }
    } 
    
    const { data: c } = await supabase.from('presenze').select('*').eq('ruolo', ruoloOpposto).eq('stato', 'in_attesa').order('created_at', { ascending: true }).limit(1);
    if (c && c.length > 0) {
      const partner = c[0];
      const { data: s } = await supabase.from('stanze').insert([{ utente_sfogo: mioRuolo === 'sfogo' ? mioNome : partner.username, utente_ascolto: mioRuolo === 'ascolto' ? mioNome : partner.username, attiva: true }]).select().single();
      if (s) {
        await supabase.from('presenze').update({ stato: 'in_chat' }).eq('username', partner.username);
        await supabase.from('presenze').update({ stato: 'in_chat' }).eq('username', mioNome);
        setStanzaId(s.id);
      }
    }
  };

  const gestisciScelta = async (ruoloScelto: "sfogo" | "ascolto", opzioneVolontario: boolean = false) => {
    setCaricamento(true); setCercaVolontario(opzioneVolontario);
    let nomeFinale = ruoloScelto === 'ascolto' ? (profiloDb?.nickname || "Ascoltatore") : (usaNomeVero && profiloDb?.nickname ? profiloDb.nickname : generaUsernameAnonimo('sfogo'));
    if (!isLoggato && ruoloScelto === 'sfogo') nomeFinale = nicknameMomentaneo.trim() || generaUsernameAnonimo('sfogo');

    await supabase.from('presenze').insert([{ username: nomeFinale, ruolo: ruoloScelto, stato: 'in_attesa' }]);
    setUsername(nomeFinale); setRuolo(ruoloScelto); setCaricamento(false);
    avviaMatching(nomeFinale, ruoloScelto, opzioneVolontario);
  };

  const isLoggato = !!utenteLoggato;
  const ruoloRealeDb = profiloDb?.ruolo?.toLowerCase().trim() || 'utente';
  const isAdmin = ruoloRealeDb === 'admin';
  const isAscoltatore = ruoloRealeDb === 'ascoltatore' || ruoloRealeDb === 'ascolto' || isAdmin;

  return (
    <main className="flex h-dvh w-screen flex-col text-[#3a3026] font-sans relative overflow-hidden" style={{ backgroundColor: '#f7f4ed' }}>
      <header className="w-full flex justify-between p-6 z-50 shrink-0">
        {isAdmin && (
          <div className="flex gap-2">
            <div className="bg-red-100 border border-red-200 text-red-800 px-4 py-2 rounded-full text-xs font-bold">🛡️ ADMIN</div>
            <button onClick={() => { setMostraApprovazioni(!mostraApprovazioni); caricaUtentiDaApprovare(); }} className="bg-white/60 hover:bg-white text-xs font-bold px-4 py-2 rounded-full shadow-sm transition-all">
              {mostraApprovazioni ? "Chiudi" : `Approva Utenti (${utentiDaApprovare.length})`}
            </button>
          </div>
        )}
        <div className="flex items-center gap-4 ml-auto">
          {isLoggato ? (
            <div className="flex items-center gap-4 bg-white/40 backdrop-blur-xl border border-black/5 p-2 pl-4 rounded-[2rem]">
              <span className="text-sm font-semibold">{profiloDb?.nickname || 'Anima'}</span>
              <button onClick={eseguiLogout} className="bg-[#dfd5c6] text-xs font-bold px-4 py-2 rounded-[1.5rem]">Esci</button>
            </div>
          ) : (
            <Link href="/login" className="bg-[#ebd9c1] text-sm font-bold px-6 py-3 rounded-[2rem]">Accedi ✨</Link>
          )}
        </div>
      </header>

      <div className="flex-1 w-full max-w-xl mx-auto px-4 pb-6 z-10 flex flex-col items-center justify-center overflow-y-auto">
        
        {isAdmin && mostraApprovazioni && (
          <div className="w-full bg-white/80 backdrop-blur-lg rounded-[2rem] p-6 shadow-xl border border-red-100 mb-6 max-h-[60vh] overflow-y-auto animate-in fade-in zoom-in">
            <h2 className="text-lg font-black mb-4 flex items-center gap-2">Anime in attesa di conferma 🌸</h2>
            {utentiDaApprovare.length === 0 ? <p className="text-sm opacity-60">Nessuna richiesta pendente.</p> : (
              <div className="space-y-3">
                {utentiDaApprovare.map(u => (
                  <div key={u.id} className="flex items-center justify-between bg-white p-3 rounded-2xl shadow-sm border border-black/5">
                    <div className="flex flex-col">
                      <span className="font-bold text-sm">{u.nickname || u.nome_reale}</span>
                      <span className="text-[10px] uppercase opacity-50 font-bold">{u.ruolo}</span>
                    </div>
                    <button onClick={() => approvaUtente(u.id)} className="bg-green-100 hover:bg-green-200 text-green-700 text-[10px] font-black px-4 py-2 rounded-full transition-all">APPROVA</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {!username && !stanzaId && !mostraApprovazioni && (
          <div className="w-full space-y-6 text-center">
            <div className="relative w-20 h-20 bg-gradient-to-br from-[#ebd8c0] to-[#dfc09b] rounded-[2rem] flex items-center justify-center mx-auto shadow-md mb-4">🧸</div>
            {/* CORREZIONE SALUTO: Prende il nickname dal DB o cade su 'Anima' */}
            <h1 className="text-3xl font-black text-[#2d251e]">
  Ciao, {profiloDb?.nickname || profiloDb?.nome_reale || 'Anima'}.
</h1>
            <p className="text-sm font-semibold opacity-70">Cosa vuoi fare oggi?</p>
            
            <div className="grid gap-3 max-w-xs mx-auto">
              <button onClick={() => gestisciScelta('sfogo')} className="bg-white/50 hover:bg-white p-5 rounded-[2rem] border border-black/5 shadow-sm transition-all">
                <div className="text-2xl mb-1">💭</div>
                <div className="text-sm font-black">Ho bisogno di sfogarmi</div>
              </button>

              {isAscoltatore && (
                <button onClick={() => gestisciScelta('ascolto')} className="bg-[#dfd5c6]/50 hover:bg-[#dfd5c6] p-5 rounded-[2rem] border border-black/5 shadow-sm transition-all">
                  <div className="text-2xl mb-1">🎧</div>
                  <div className="text-sm font-black">Voglio ascoltare qualcuno</div>
                </button>
              )}
            </div>
          </div>
        )}

        {username && !stanzaId && (
          <div className="text-center space-y-4">
            <div className="text-4xl animate-bounce">✨</div>
            <h2 className="text-2xl font-black">{username}, attendi...</h2>
            <p className="text-xs opacity-60">Stiamo cercando un'anima affine con cui farti parlare.</p>
            <button onClick={annullaRicerca} className="text-[10px] font-black uppercase tracking-widest opacity-40 hover:opacity-100">Annulla</button>
          </div>
        )}

        {stanzaId && (
          <div className="w-full h-full flex flex-col">
            <Chat stanzaId={stanzaId} mioNome={username!} onAbbandona={resettaStato} />
          </div>
        )}
      </div>
    </main>
  );
}