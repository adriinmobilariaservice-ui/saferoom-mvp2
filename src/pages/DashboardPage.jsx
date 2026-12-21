import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Plus,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  Lock,
  Clock,
  LogOut,
  FolderPlus,
  X,
  ImagePlus,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { ROOM_TEMPLATES, generateToken } from '../lib/templates';

export default function DashboardPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState(null);

  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [templateKey, setTemplateKey] = useState('immobiliare');
  const [days, setDays] = useState(180);
  const [folders, setFolders] = useState(ROOM_TEMPLATES.immobiliare.folders);
  const [newFolderName, setNewFolderName] = useState('');
  const [creating, setCreating] = useState(false);

  const [agencyName, setAgencyName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) {
        navigate('/');
      } else {
        setUser(user);
        setAgencyName(user.user_metadata?.agency_name || '');
        setEmail(user.email || '');
        fetchRooms(user.id);
      }
    });
  }, [navigate]);

  const fetchRooms = async (userId) => {
    setLoading(true);
    const { data, error } = await supabase
      .from('rooms')
      .select('*, folders(id, name, pin_protected, room_files(id))')
      .eq('owner_id', userId)
      .order('created_at', { ascending: false });

    if (!error && data) {
      setRooms(data);
    }
    setLoading(false);
  };

  const handleTemplateChange = (key) => {
    setTemplateKey(key);
    const tpl = ROOM_TEMPLATES[key];
    setDays(tpl.defaultDays);
    setFolders(tpl.folders.map((f) => ({ ...f })));
  };

  const addCustomFolder = () => {
    if (!newFolderName.trim()) return;
    setFolders([...folders, { name: newFolderName.trim(), pinProtected: false, defaultPin: '1234' }]);
    setNewFolderName('');
  };

  const toggleFolderPin = (idx) => {
    const updated = [...folders];
    updated[idx].pinProtected = !updated[idx].pinProtected;
    if (updated[idx].pinProtected && !updated[idx].defaultPin) {
      updated[idx].defaultPin = '1234';
    }
    setFolders(updated);
  };

  const updateFolderPin = (idx, val) => {
    const updated = [...folders];
    updated[idx].defaultPin = val.replace(/\D/g, '').slice(0, 6);
    setFolders(updated);
  };

  const removeFolder = (idx) => {
    setFolders(folders.filter((_, i) => i !== idx));
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploadingLogo(true);

    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
      const path = `${user.id}/logo_${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('agency-logos')
        .upload(path, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage
        .from('agency-logos')
        .getPublicUrl(path);

      setLogoUrl(publicUrlData.publicUrl);
    } catch (err) {
      alert('Errore caricamento logo: ' + err.message);
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!title.trim() || folders.length === 0) return;
    setCreating(true);

    try {
      const token = generateToken(24);
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + Number(days));

      const { data: roomData, error: roomError } = await supabase
        .from('rooms')
        .insert({
          owner_id: user.id,
          title: title.trim(),
          token,
          expires_at: expiresAt.toISOString(),
          agency_name: agencyName.trim() || user.user_metadata?.agency_name || 'Studio Professionale',
          phone: phone.trim() || null,
          email: email.trim() || null,
          contact_person: contactPerson.trim() || null,
          logo_url: logoUrl.trim() || null,
        })
        .select()
        .single();

      if (roomError) throw roomError;

      const folderRows = folders.map((f, index) => ({
        room_id: roomData.id,
        name: f.name,
        pin_protected: f.pinProtected,
        pin_code: f.pinProtected ? f.defaultPin || '1234' : null,
        sort_order: index,
      }));

      const { error: foldersError } = await supabase.from('folders').insert(folderRows);
      if (foldersError) throw foldersError;

      setShowModal(false);
      setTitle('');
      fetchRooms(user.id);
    } catch (err) {
      alert('Errore creazione stanza: ' + err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteRoom = async (roomId) => {
    if (!confirm('Eliminare definitivamente questa stanza e tutti i documenti contenuti?')) return;
    await supabase.from('rooms').delete().eq('id', roomId);
    fetchRooms(user.id);
  };

  const copyLink = (token, id) => {
    const url = `${window.location.origin}/stanza/${token}`;
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const shareWhatsApp = (room) => {
    const url = `${window.location.origin}/stanza/${room.token}`;
    const text = `Buongiorno, qui trova la sua cartella riservata SafeRoom per caricare i documenti di "${room.title}":\n${url}\n\nNon serve registrarsi. Se ci sono cartelle protette da PIN, glielo invio a parte.`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const getDaysRemaining = (expiresAt) => {
    const diff = new Date(expiresAt) - new Date();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-7 h-7 text-emerald-600" />
            <span className="font-bold text-xl text-slate-900">SafeRoom</span>
            <span className="hidden sm:inline-block text-xs bg-slate-100 text-slate-600 px-2.5 py-1 rounded-full font-medium">
              {user?.user_metadata?.agency_name || user?.email}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowModal(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2 rounded-xl flex items-center gap-2 transition shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Nuova Pratica</span>
            </button>
            <button
              onClick={handleLogout}
              title="Esci"
              className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900">Le tue Stanze Documentali</h1>
          <p className="text-sm text-slate-500 mt-1">
            Condividi il link con clienti, broker e notai. Le cartelle con lucchetto richiedono il PIN scelto da te.
          </p>
        </div>

        {loading ? (
          <div className="text-center py-16 text-slate-500">Caricamento pratiche...</div>
        ) : rooms.length === 0 ? (
          <div className="bg-white border-2 border-dashed border-slate-300 rounded-2xl p-12 text-center">
            <ShieldCheck className="w-12 h-12 text-slate-400 mx-auto mb-3" />
            <h3 className="text-lg font-semibold text-slate-900">Nessuna pratica attiva</h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
              Crea la tua prima stanza con cartelle preimpostate, impostazione PIN e cancellazione automatica a fine incarico.
            </p>
            <button
              onClick={() => setShowModal(true)}
              className="mt-5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-5 py-2.5 rounded-xl inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Crea la prima stanza</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {rooms.map((room) => {
              const daysLeft = getDaysRemaining(room.expires_at);
              const isExpired = daysLeft <= 0;

              const folderList = room.folders || [];
              const totalFolders = folderList.length;
              const completedFolders = folderList.filter((f) => {
                const count = Array.isArray(f.room_files)
                  ? f.room_files.length
                  : Array.isArray(f.documents)
                    ? f.documents.length
                    : Number(f.file_count || 0);
                return count > 0;
              }).length;
              const progressPct =
                totalFolders > 0 ? Math.round((completedFolders / totalFolders) * 100) : 0;

              return (
                <div
                  key={room.id}
                  className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        {room.logo_url && (
                          <img
                            src={room.logo_url}
                            alt={room.agency_name || 'Logo'}
                            className="w-10 h-10 rounded-full object-contain border border-slate-200 bg-white p-0.5 shrink-0"
                          />
                        )}
                        <div>
                          <h3 className="font-bold text-lg text-slate-900">{room.title}</h3>
                          <div className="flex items-center gap-2 mt-1 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-medium ${
                                isExpired
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              <Clock className="w-3.5 h-3.5" />
                              {isExpired ? 'Scaduta' : `Scade tra ${daysLeft} giorni`}
                            </span>
                            <span className="text-slate-400">
                              {totalFolders} cartelle
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => handleDeleteRoom(room.id)}
                        className="text-slate-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-red-50 transition"
                        title="Elimina stanza"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
                        <span>Checklist documenti</span>
                        <span>
                          {completedFolders} / {totalFolders} cartelle complete
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all duration-300"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {folderList.map((f) => {
                        const hasFiles =
                          (Array.isArray(f.room_files) && f.room_files.length > 0) ||
                          (Array.isArray(f.documents) && f.documents.length > 0) ||
                          Number(f.file_count || 0) > 0;

                        return (
                          <span
                            key={f.id}
                            className={`text-xs px-2.5 py-1 rounded-lg border flex items-center gap-1 ${
                              hasFiles
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : f.pin_protected
                                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                                  : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            {hasFiles ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              f.pin_protected && <Lock className="w-3 h-3" />
                            )}
                            {f.name}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => copyLink(room.token, room.id)}
                      className="flex-1 min-w-[160px] bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 transition"
                    >
                      {copiedId === room.id ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-400" />
                          <span>Link Copiato!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span>Copia Link Condivisibile</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => shareWhatsApp(room)}
                      className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition"
                    >
                      <span>WhatsApp</span>
                    </button>

                    <a
                      href={`/stanza/${room.token}`}
                      target="_blank"
                      rel="noreferrer"
                      className="py-2.5 px-3 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1"
                    >
                      <span>Apri</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {showModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h2 className="text-xl font-bold text-slate-900">Crea Nuova Stanza Pratica</h2>
              <button
                onClick={() => setShowModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRoom} className="mt-5 space-y-5">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Nome Pratica / Riferimento
                </label>
                <input
                  type="text"
                  required
                  placeholder="Es. Appartamento Via Roma 12 - Sig. Bianchi"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Modello Cartelle
                  </label>
                  <select
                    value={templateKey}
                    onChange={(e) => handleTemplateChange(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {Object.entries(ROOM_TEMPLATES).map(([k, val]) => (
                      <option key={k} value={k}>
                        {val.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Durata Incarico (Auto-cancellazione)
                  </label>
                  <select
                    value={days}
                    onChange={(e) => setDays(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value={15}>15 giorni (Rapido)</option>
                    <option value={30}>30 giorni (1 mese)</option>
                    <option value={90}>90 giorni (3 mesi)</option>
                    <option value={180}>180 giorni (6 mesi)</option>
                    <option value={365}>365 giorni (1 anno)</option>
                  </select>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Dati Agenzia (visibili nella barra laterale)
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Nome Agenzia
                    </label>
                    <input
                      type="text"
                      value={agencyName}
                      onChange={(e) => setAgencyName(e.target.value)}
                      placeholder="Es. Milano Casa"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Consulente / Referente
                    </label>
                    <input
                      type="text"
                      value={contactPerson}
                      onChange={(e) => setContactPerson(e.target.value)}
                      placeholder="Es. Marco Ferrari"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Telefono
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+39 02 1234567"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Email
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="info@agenzia.it"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-1">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt="Anteprima logo"
                      className="w-11 h-11 rounded-full object-contain border border-slate-200 bg-white p-1 shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                      <ImagePlus className="w-5 h-5" />
                    </div>
                  )}
                  <label className="flex-1 cursor-pointer border border-slate-300 hover:bg-white rounded-xl py-2 px-3 text-xs font-semibold text-slate-700 text-center bg-white/80">
                    {uploadingLogo ? 'Caricamento logo...' : 'Carica logo agenzia (opzionale)'}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingLogo}
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Cartelle della stanza e protezione PIN
                </label>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {folders.map((folder, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50"
                    >
                      <span className="text-sm font-medium text-slate-800 truncate flex-1">
                        {folder.name}
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleFolderPin(idx)}
                          className={`text-xs px-2.5 py-1 rounded-lg font-medium flex items-center gap-1 border transition ${
                            folder.pinProtected
                              ? 'bg-amber-100 border-amber-300 text-amber-800'
                              : 'bg-white border-slate-200 text-slate-500'
                          }`}
                        >
                          <Lock className="w-3 h-3" />
                          <span>{folder.pinProtected ? 'PIN Attivo' : 'Aperta'}</span>
                        </button>

                        {folder.pinProtected && (
                          <input
                            type="text"
                            value={folder.defaultPin}
                            onChange={(e) => updateFolderPin(idx, e.target.value)}
                            placeholder="PIN"
                            className="w-16 px-2 py-1 text-xs font-mono text-center rounded-lg border border-amber-300 bg-white"
                          />
                        )}

                        <button
                          type="button"
                          onClick={() => removeFolder(idx)}
                          className="text-slate-400 hover:text-red-600 p-1"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    placeholder="Aggiungi un'altra cartella..."
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm rounded-xl border border-slate-300"
                  />
                  <button
                    type="button"
                    onClick={addCustomFolder}
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium flex items-center gap-1"
                  >
                    <FolderPlus className="w-4 h-4" />
                    <span>Aggiungi</span>
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={creating || uploadingLogo}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {creating ? 'Creazione...' : 'Genera Stanza e Link'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
