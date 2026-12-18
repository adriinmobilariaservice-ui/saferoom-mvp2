import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  ShieldCheck,
  Folder,
  Lock,
  Unlock,
  UploadCloud,
  FileText,
  Download,
  Clock,
  AlertTriangle,
  UserCheck,
  Phone,
  Mail,
  Copy,
  Check,
  Pencil,
  X,
  ImagePlus,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function PublicRoomPage() {
  const { token } = useParams();
  const [room, setRoom] = useState(null);
  const [folders, setFolders] = useState([]);
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [unlockedFolders, setUnlockedFolders] = useState({});
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expired, setExpired] = useState(false);

  const [role, setRole] = useState('Cliente');
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [pinModalFolder, setPinModalFolder] = useState(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [editingAgency, setEditingAgency] = useState(false);
  const [savingAgency, setSavingAgency] = useState(false);
  const [agencyForm, setAgencyForm] = useState({
    agency_name: '',
    phone: '',
    email: '',
    contact_person: '',
    logo_url: '',
  });

  useEffect(() => {
    loadRoom();
  }, [token]);

  const loadRoom = async () => {
    setLoading(true);
    const { data: roomData, error } = await supabase
      .from('rooms')
      .select('*')
      .eq('token', token)
      .single();

    if (error || !roomData) {
      setLoading(false);
      return;
    }

    if (new Date(roomData.expires_at) <= new Date()) {
      setRoom(roomData);
      setExpired(true);
      setLoading(false);
      return;
    }

    setRoom(roomData);
    setAgencyForm({
      agency_name: roomData.agency_name || '',
      phone: roomData.phone || '',
      email: roomData.email || '',
      contact_person: roomData.contact_person || '',
      logo_url: roomData.logo_url || '',
    });

    const { data: foldersData } = await supabase
      .from('folders')
      .select('id, room_id, name, pin_protected, sort_order')
      .eq('room_id', roomData.id)
      .order('sort_order', { ascending: true });

    if (foldersData) {
      setFolders(foldersData);
      const firstOpen = foldersData.find((f) => !f.pin_protected);
      if (firstOpen) {
        selectFolder(firstOpen, {});
      }
    }
    setLoading(false);
  };

  const selectFolder = async (folder, currentUnlocked = unlockedFolders) => {
    if (folder.pin_protected && !currentUnlocked[folder.id]) {
      setPinModalFolder(folder);
      setPinInput('');
      setPinError('');
      return;
    }

    setSelectedFolder(folder);
    const pin = currentUnlocked[folder.id] || null;
    await fetchFiles(folder.id, pin);
  };

  const handleVerifyPin = async (e) => {
    e.preventDefault();
    setPinError('');

    const { data: isValid, error } = await supabase.rpc('verify_folder_pin', {
      p_folder_id: pinModalFolder.id,
      p_pin: pinInput,
    });

    if (error || !isValid) {
      setPinError('PIN non corretto. Riprova.');
      return;
    }

    const updated = { ...unlockedFolders, [pinModalFolder.id]: pinInput };
    setUnlockedFolders(updated);
    const target = pinModalFolder;
    setPinModalFolder(null);
    selectFolder(target, updated);
  };

  const fetchFiles = async (folderId, pin) => {
    const { data, error } = await supabase.rpc('get_folder_files', {
      p_folder_id: folderId,
      p_pin: pin,
    });
    if (!error && data) {
      setFiles(data);
    } else {
      setFiles([]);
    }
  };

  const handleFileUpload = async (fileList) => {
    if (!selectedFolder || !fileList || fileList.length === 0) return;
    setUploading(true);

    try {
      for (const file of Array.from(fileList)) {
        const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storagePath = `${room.id}/${selectedFolder.id}/${Date.now()}_${cleanName}`;

        const { error: uploadError } = await supabase.storage
          .from('documenti')
          .upload(storagePath, file);

        if (uploadError) throw uploadError;

        const pin = unlockedFolders[selectedFolder.id] || null;
        const { error: dbError } = await supabase.rpc('register_uploaded_file', {
          p_folder_id: selectedFolder.id,
          p_file_name: file.name,
          p_storage_path: storagePath,
          p_file_size: file.size,
          p_uploader_role: role,
          p_pin: pin,
        });

        if (dbError) throw dbError;
      }

      const pin = unlockedFolders[selectedFolder.id] || null;
      await fetchFiles(selectedFolder.id, pin);
    } catch (err) {
      alert('Errore durante il caricamento: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (file) => {
    const { data, error } = await supabase.storage
      .from('documenti')
      .createSignedUrl(file.storage_path, 300);

    if (error || !data?.signedUrl) {
      alert('Impossibile generare il link di download.');
      return;
    }
    window.open(data.signedUrl, '_blank');
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      alert('Copia il link dalla barra indirizzi del browser.');
    }
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !room) return;
    setSavingAgency(true);

    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
      const path = `${room.id}/logo_${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('agency-logos')
        .upload(path, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage
        .from('agency-logos')
        .getPublicUrl(path);

      setAgencyForm((prev) => ({ ...prev, logo_url: publicUrlData.publicUrl }));
    } catch (err) {
      alert('Errore caricamento logo: ' + err.message);
    } finally {
      setSavingAgency(false);
    }
  };

  const handleSaveAgency = async (e) => {
    e.preventDefault();
    if (!room) return;
    setSavingAgency(true);

    try {
      const payload = {
        agency_name: agencyForm.agency_name.trim() || null,
        phone: agencyForm.phone.trim() || null,
        email: agencyForm.email.trim() || null,
        contact_person: agencyForm.contact_person.trim() || null,
        logo_url: agencyForm.logo_url.trim() || null,
      };

      const { error } = await supabase
        .from('rooms')
        .update(payload)
        .eq('id', room.id);

      if (error) throw error;

      setRoom((prev) => ({ ...prev, ...payload }));
      setEditingAgency(false);
    } catch (err) {
      alert('Errore salvataggio dati agenzia: ' + err.message);
    } finally {
      setSavingAgency(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        Apertura stanza documentale...
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
        <AlertTriangle className="w-12 h-12 text-amber-500 mb-3" />
        <h1 className="text-xl font-bold text-slate-900">Stanza non trovata</h1>
        <p className="text-sm text-slate-500 mt-1">
          Il link potrebbe essere errato oppure la pratica è stata rimossa.
        </p>
      </div>
    );
  }

  if (expired) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-slate-50">
        <div className="bg-white p-8 rounded-2xl border border-slate-200 max-w-md shadow-sm">
          <Clock className="w-12 h-12 text-red-500 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-slate-900">Incarico Scaduto</h1>
          <p className="text-sm text-slate-600 mt-2">
            Il periodo di validità per <strong>{room.title}</strong> è terminato. Per motivi di privacy i documenti non sono più accessibili.
          </p>
        </div>
      </div>
    );
  }

  const daysLeft = Math.ceil((new Date(room.expires_at) - new Date()) / (1000 * 60 * 60 * 24));
  const hasPinFolders = folders.some((f) => f.pin_protected);
  const displayAgencyName = room.agency_name || 'SafeRoom Pratica';

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {room.logo_url && (
              <img
                src={room.logo_url}
                alt={displayAgencyName}
                className="w-10 h-10 rounded-full object-contain border border-slate-200 bg-white p-0.5 shrink-0"
              />
            )}
            <div>
              <div className="flex items-center gap-2 text-emerald-600 text-xs font-bold uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4" />
                <span>{displayAgencyName}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">{room.title}</h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-700">
              <UserCheck className="w-4 h-4 text-emerald-600" />
              <span>Stai operando come:</span>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="bg-transparent font-bold text-slate-900 focus:outline-none"
              >
                <option value="Cliente">Cliente</option>
                <option value="Broker Mutui">Broker Mutui</option>
                <option value="Notaio">Notaio</option>
                <option value="Agente / Studio">Agente / Studio</option>
              </select>
            </div>

            <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-xl text-xs font-semibold">
              <Clock className="w-3.5 h-3.5" />
              <span>Auto-rimozione tra {daysLeft} gg</span>
            </span>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col lg:flex-row gap-6 items-start">
        <main className="flex-1 w-full min-w-0">
          <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">
            Seleziona una cartella per caricare o consultare i documenti
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            {folders.map((folder) => {
              const isUnlocked = !folder.pin_protected || Boolean(unlockedFolders[folder.id]);
              const isSelected = selectedFolder?.id === folder.id;

              return (
                <button
                  key={folder.id}
                  onClick={() => selectFolder(folder)}
                  className={`p-4 rounded-2xl border text-left transition flex flex-col justify-between ${
                    isSelected
                      ? 'bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/20'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <Folder
                      className={`w-7 h-7 ${
                        folder.pin_protected ? 'text-amber-500' : 'text-emerald-600'
                      }`}
                    />
                    {folder.pin_protected ? (
                      isUnlocked ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                          <Unlock className="w-3 h-3" /> Sbloccata
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                          <Lock className="w-3 h-3" /> PIN
                        </span>
                      )
                    ) : (
                      <span className="text-[11px] text-slate-400 font-medium">Aperta</span>
                    )}
                  </div>

                  <p className="mt-3 font-semibold text-sm text-slate-900 line-clamp-2">
                    {folder.name}
                  </p>
                </button>
              );
            })}
          </div>

          {selectedFolder ? (
            <div className="mt-8 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{selectedFolder.name}</h3>
                  <p className="text-xs text-slate-500">
                    Trascina i file qui sotto oppure clicca per selezionarli dal dispositivo
                  </p>
                </div>
              </div>

              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  handleFileUpload(e.dataTransfer.files);
                }}
                className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer block transition ${
                  dragOver
                    ? 'border-emerald-500 bg-emerald-50'
                    : 'border-slate-300 hover:border-emerald-400 bg-slate-50/50'
                }`}
              >
                <UploadCloud className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-800">
                  {uploading
                    ? 'Caricamento in corso...'
                    : 'Trascina qui PDF, foto o documenti oppure clicca per sfogliare'}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Verrà registrato come caricato da: <strong>{role}</strong>
                </p>
                <input
                  type="file"
                  multiple
                  disabled={uploading}
                  onChange={(e) => handleFileUpload(e.target.files)}
                  className="hidden"
                />
              </label>

              <div className="mt-6">
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
                  Documenti presenti ({files.length})
                </h4>

                {files.length === 0 ? (
                  <p className="text-sm text-slate-400 py-4 text-center">
                    Nessun documento ancora caricato in questa cartella.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {files.map((file) => (
                      <div
                        key={file.id}
                        className="p-3.5 flex items-center justify-between gap-3 bg-white hover:bg-slate-50"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <FileText className="w-5 h-5 text-emerald-600 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {file.file_name}
                            </p>
                            <p className="text-xs text-slate-400">
                              Caricato da <strong className="text-slate-600">{file.uploader_role}</strong> •{' '}
                              {new Date(file.created_at).toLocaleDateString('it-IT')}
                            </p>
                          </div>
                        </div>

                        <button
                          onClick={() => handleDownload(file)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1.5 shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Scarica</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-8 bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Clicca su una cartella protetta da PIN per sbloccarla e visualizzare i documenti.
            </div>
          )}
        </main>

        {/* Barra laterale destra */}
        <aside className="w-full lg:w-80 flex flex-col gap-4 shrink-0">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex items-center gap-3 min-w-0">
                {room.logo_url ? (
                  <img
                    src={room.logo_url}
                    alt={displayAgencyName}
                    className="w-12 h-12 rounded-full object-contain border border-slate-200 bg-white p-1 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 font-semibold text-sm shrink-0">
                    {displayAgencyName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <h3 className="font-semibold text-slate-900 text-sm leading-snug break-words">
                  {displayAgencyName}
                </h3>
              </div>

              {role === 'Agente / Studio' && (
                <button
                  type="button"
                  onClick={() => setEditingAgency(true)}
                  title="Modifica dati agenzia e logo"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="space-y-2.5 text-sm text-slate-600">
              {room.phone && (
                <a
                  href={`tel:${room.phone}`}
                  className="flex items-center gap-2.5 hover:text-slate-900 transition"
                >
                  <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="truncate">{room.phone}</span>
                </a>
              )}
              {room.email && (
                <a
                  href={`mailto:${room.email}`}
                  className="flex items-center gap-2.5 hover:text-slate-900 transition"
                >
                  <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="truncate">{room.email}</span>
                </a>
              )}
              {!room.phone && !room.email && (
                <p className="text-xs text-slate-400">
                  Nessun contatto inserito. Seleziona &ldquo;Agente / Studio&rdquo; in alto per compilare i dati.
                </p>
              )}
            </div>

            {room.contact_person && (
              <div className="mt-4 pt-4 border-t border-slate-100 flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-full bg-slate-200 flex items-center justify-center text-xs font-semibold text-slate-700 shrink-0">
                  {room.contact_person
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                <p className="text-xs text-slate-700">
                  <span className="text-slate-400">Consulente: </span>
                  <span className="font-semibold text-slate-900">{room.contact_person}</span>
                </p>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h4 className="font-semibold text-slate-900 text-sm mb-3">Condividi Stanza</h4>

            <button
              type="button"
              onClick={handleCopyLink}
              className="w-full flex items-center justify-center gap-2 border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold text-xs py-2.5 px-3 rounded-xl transition mb-4"
            >
              {copiedLink ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>Link Copiato</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copia Link Sicuro</span>
                </>
              )}
            </button>

            <div className="space-y-2.5 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  Protezione PIN cartelle:{' '}
                  <strong className="text-slate-800">{hasPinFolders ? 'Attiva' : 'Opzionale'}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-500">
                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Scadenza tra {daysLeft} giorni</span>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5 px-2 text-[11px] text-slate-500 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <p>
              Conformità GDPR • Scadenza automatica •{' '}
              <span className="font-medium text-slate-600">Powered by SafeRoom</span>
            </p>
          </div>
        </aside>
      </div>

      {/* Modal Modifica Dati Agenzia */}
      {editingAgency && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">Dati Agenzia e Logo</h3>
              <button
                type="button"
                onClick={() => setEditingAgency(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAgency} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nome Agenzia
                </label>
                <input
                  type="text"
                  value={agencyForm.agency_name}
                  onChange={(e) => setAgencyForm((p) => ({ ...p, agency_name: e.target.value }))}
                  placeholder="Es. Milano Casa - Sede Centrale"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Telefono
                  </label>
                  <input
                    type="text"
                    value={agencyForm.phone}
                    onChange={(e) => setAgencyForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="+39 02 1234567"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={agencyForm.email}
                    onChange={(e) => setAgencyForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="info@agenzia.it"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Consulente / Referente pratica
                </label>
                <input
                  type="text"
                  value={agencyForm.contact_person}
                  onChange={(e) => setAgencyForm((p) => ({ ...p, contact_person: e.target.value }))}
                  placeholder="Es. Marco Ferrari"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Logo / Foto riquadro
                </label>
                <div className="flex items-center gap-3">
                  {agencyForm.logo_url ? (
                    <img
                      src={agencyForm.logo_url}
                      alt="Anteprima logo"
                      className="w-12 h-12 rounded-full object-contain border border-slate-200 p-1"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                      <ImagePlus className="w-5 h-5" />
                    </div>
                  )}
                  <label className="flex-1 cursor-pointer border border-slate-300 hover:bg-slate-50 rounded-xl py-2 px-3 text-xs font-semibold text-slate-700 text-center">
                    Carica immagine
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingAgency(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={savingAgency}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {savingAgency ? 'Salvataggio...' : 'Salva'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal PIN Cartella */}
      {pinModalFolder && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-3">
              <Lock className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-center text-slate-900">Cartella Riservata</h3>
            <p className="text-xs text-center text-slate-500 mt-1">
              Inserisci il codice PIN per accedere a <strong>{pinModalFolder.name}</strong>
            </p>

            {pinError && (
              <p className="mt-3 text-xs text-center text-red-600 font-medium">{pinError}</p>
            )}

            <form onSubmit={handleVerifyPin} className="mt-4 space-y-4">
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                required
                placeholder="••••"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                className="w-full text-center text-2xl tracking-[0.5em] font-mono py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPinModalFolder(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold"
                >
                  Sblocca
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
