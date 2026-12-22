import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';

const STORAGE_BUCKET = 'documenti';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const CODE_COLUMNS = [
  'token',
  'share_code',
  'code',
  'short_id',
  'public_id',
  'room_code',
  'slug',
];

function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('it-IT');
  } catch {
    return '';
  }
}

export default function PublicRoomPage() {
  const params = useParams();
  const slugOrId =
    params.slugOrId ||
    params.slug ||
    params.id ||
    params.token ||
    params.roomId ||
    Object.values(params)[0];

  const fileInputRef = useRef(null);

  const [room, setRoom] = useState(null);
  const [folders, setFolders] = useState([]);
  const [selectedFolderId, setSelectedFolderId] = useState(null);
  const [unlockedFolders, setUnlockedFolders] = useState({});
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [verifyingPin, setVerifyingPin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => setToastMsg(''), 3200);
  }, []);

  const fetchRoomData = useCallback(async () => {
    if (!slugOrId) {
      setErrorMsg('Link non valido: parametro stanza mancante.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      const value = String(slugOrId).trim();
      let foundRoom = null;
      let lastError = null;

      if (UUID_REGEX.test(value)) {
        const { data, error } = await supabase
          .from('rooms')
          .select('*, folders(*, room_files(*))')
          .eq('id', value)
          .maybeSingle();

        if (error) {
          lastError = error;
        } else if (data) {
          foundRoom = data;
        }
      }

      if (!foundRoom) {
        for (const col of CODE_COLUMNS) {
          const { data, error } = await supabase
            .from('rooms')
            .select('*, folders(*, room_files(*))')
            .eq(col, value)
            .maybeSingle();

          if (error) {
            const msg = String(error.message || '').toLowerCase();
            if (error.code === '42703' || msg.includes('does not exist')) {
              continue;
            }
            lastError = error;
            break;
          }

          if (data) {
            foundRoom = data;
            break;
          }
        }
      }

      if (!foundRoom && lastError) {
        throw lastError;
      }

      if (!foundRoom) {
        setErrorMsg(
          `Stanza non trovata per il codice "${value}". Verifica la colonna del codice in Supabase (rooms).`
        );
        setRoom(null);
        setFolders([]);
        return;
      }

      const sortedFolders = [...(foundRoom.folders || [])].sort((a, b) => {
        if (a.position != null && b.position != null) {
          return a.position - b.position;
        }
        return String(a.name || '').localeCompare(String(b.name || ''), 'it');
      });

      setRoom(foundRoom);
      setFolders(sortedFolders);
      setSelectedFolderId((prev) =>
        prev && sortedFolders.some((f) => f.id === prev)
          ? prev
          : sortedFolders[0]?.id ?? null
      );
    } catch (err) {
      setErrorMsg(err?.message || 'Errore durante il caricamento della stanza.');
    } finally {
      setLoading(false);
    }
  }, [slugOrId]);

  useEffect(() => {
    fetchRoomData();
  }, [fetchRoomData]);

  const selectedFolder = useMemo(
    () => folders.find((f) => f.id === selectedFolderId) || null,
    [folders, selectedFolderId]
  );

  const isFolderUnlocked = useCallback(
    (folder) => {
      if (!folder) return false;
      if (!folder.pin_protected) return true;
      return Boolean(unlockedFolders[folder.id]);
    },
    [unlockedFolders]
  );

  const totalFolders = folders.length;
  const completedFolders = useMemo(
    () =>
      folders.filter(
        (f) => Array.isArray(f.room_files) && f.room_files.length > 0
      ).length,
    [folders]
  );
  const progressPct =
    totalFolders > 0 ? Math.round((completedFolders / totalFolders) * 100) : 0;

  const remainingDays = useMemo(() => {
    if (!room?.expires_at) return null;
    const diff = new Date(room.expires_at).getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }, [room?.expires_at]);

  const handleUnlockFolder = async (e) => {
    e.preventDefault();
    if (!selectedFolder || verifyingPin) return;

    setVerifyingPin(true);
    setPinError('');

    try {
      const { data, error } = await supabase.rpc('verify_folder_pin', {
        p_folder_id: selectedFolder.id,
        p_pin: pinInput.trim(),
      });

      if (error) throw error;

      if (data === true) {
        setUnlockedFolders((prev) => ({ ...prev, [selectedFolder.id]: true }));
        setPinInput('');
        setPinError('');
        showToast(`Cartella "${selectedFolder.name}" sbloccata.`);
      } else {
        setPinError('PIN non valido.');
      }
    } catch (err) {
      setPinError(err?.message || 'Errore durante la verifica del PIN.');
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleFilesUpload = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length || !room || !selectedFolder) return;

    if (!isFolderUnlocked(selectedFolder)) {
      setPinError('Inserisci il PIN prima di caricare documenti.');
      return;
    }

    setUploading(true);
    setErrorMsg('');

    try {
      const wasEmpty = (selectedFolder.room_files || []).length === 0;

      for (const file of files) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storagePath = `${room.id}/${selectedFolder.id}/${Date.now()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(storagePath, file, { upsert: false });

        if (uploadError) throw uploadError;

        const { error: dbError } = await supabase.from('room_files').insert({
          folder_id: selectedFolder.id,
          file_name: file.name,
          storage_path: storagePath,
          file_size: file.size,
        });

        if (dbError) throw dbError;
      }

      await fetchRoomData();

      if (wasEmpty && completedFolders + 1 === totalFolders && totalFolders > 0) {
        showToast('Tutte le cartelle della pratica risultano ora complete.');
      } else {
        showToast(
          files.length === 1
            ? 'Documento caricato con successo.'
            : `${files.length} documenti caricati con successo.`
        );
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Errore durante il caricamento del file.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownloadFile = async (fileRecord) => {
    try {
      const { data, error } = await supabase.storage
        .from(STORAGE_BUCKET)
        .createSignedUrl(fileRecord.storage_path, 120);

      if (error) throw error;
      if (data?.signedUrl) {
        window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Impossibile generare il link di download.');
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      showToast('Link sicuro copiato negli appunti.');
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      showToast('Copia manuale non riuscita.');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-slate-600">
        Caricamento stanza documentale...
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-slate-900 mb-2">
            Stanza non disponibile
          </h1>
          <p className="text-sm text-slate-600">
            {errorMsg || 'Controlla il link ricevuto.'}
          </p>
        </div>
      </div>
    );
  }

  const agencyLabel =
    room.agency_name ||
    room.company_name ||
    room.owner_name ||
    'SafeRoom';
  const consultantLabel = room.consultant_name || room.agent_name || '';
  const phoneLabel = room.owner_phone || room.agency_phone || room.phone || '';
  const emailLabel = room.owner_email || room.agency_email || room.email || '';

  const currentFiles = selectedFolder?.room_files || [];
  const currentUnlocked = isFolderUnlocked(selectedFolder);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {room.logo_url ? (
              <img
                src={room.logo_url}
                alt={agencyLabel}
                className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 font-bold shrink-0">
                {(room.title || 'SR').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                {agencyLabel}
              </div>
              <h1 className="text-xl font-bold text-slate-900 truncate">
                {room.title}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {remainingDays !== null && (
              <span className="text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full px-3 py-2">
                Auto-rimozione tra {remainingDays} gg
              </span>
            )}
          </div>
        </div>
      </header>

      {toastMsg && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="bg-emerald-600 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-sm">
            {toastMsg}
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm px-4 py-2.5 rounded-xl">
            {errorMsg}
          </div>
        </div>
      )}

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start flex-1">
        <div className="lg:col-span-2 space-y-5">
          <section className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between gap-3 text-sm font-semibold text-slate-800 mb-2">
              <span>Avanzamento pratica</span>
              <span className="text-emerald-700">
                {completedFolders} / {totalFolders} cartelle caricate ({progressPct}%)
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </section>

          <section>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
              Seleziona una cartella per caricare o consultare i documenti
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {folders.map((folder) => {
                const fileCount = Array.isArray(folder.room_files)
                  ? folder.room_files.length
                  : 0;
                const isComplete = fileCount > 0;
                const isSelected = folder.id === selectedFolderId;

                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => {
                      setSelectedFolderId(folder.id);
                      setPinInput('');
                      setPinError('');
                    }}
                    className={`text-left p-4 rounded-2xl border transition-all ${
                      isSelected
                        ? 'bg-emerald-50/50 border-emerald-500 ring-2 ring-emerald-500/20'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span
                        className={`text-lg leading-none ${
                          isComplete ? 'text-emerald-600' : 'text-amber-500'
                        }`}
                      >
                        {isComplete ? '✓' : '📁'}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {isComplete && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            {fileCount} {fileCount === 1 ? 'file' : 'file'}
                          </span>
                        )}
                        {folder.pin_protected ? (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            PIN
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-400">
                            Aperta
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-sm font-semibold text-slate-900 leading-snug">
                      {folder.name}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {selectedFolder && (
            <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {selectedFolder.name}
                </h2>
                <p className="text-sm text-slate-500">
                  Trascina i file qui sotto oppure clicca per selezionarli dal dispositivo
                </p>
              </div>

              {!currentUnlocked ? (
                <form
                  onSubmit={handleUnlockFolder}
                  className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-3"
                >
                  <div className="text-sm font-semibold text-amber-900">
                    Cartella protetta da PIN
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="password"
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      placeholder="Inserisci il PIN della cartella"
                      className="flex-1 bg-white border border-amber-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                    <button
                      type="submit"
                      disabled={verifyingPin}
                      className="px-4 py-2 rounded-xl bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 disabled:opacity-60"
                    >
                      {verifyingPin ? 'Verifica...' : 'Sblocca'}
                    </button>
                  </div>
                  {pinError && (
                    <p className="text-xs text-rose-600 font-medium">{pinError}</p>
                  )}
                </form>
              ) : (
                <>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      handleFilesUpload(e.dataTransfer.files);
                    }}
                    onClick={() => !uploading && fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-colors ${
                      isDragging
                        ? 'border-emerald-500 bg-emerald-50'
                        : 'border-slate-300 bg-slate-50/60 hover:border-emerald-400'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      className="hidden"
                      onChange={(e) => handleFilesUpload(e.target.files)}
                    />
                    <div className="text-2xl mb-2">☁️</div>
                    <div className="text-sm font-semibold text-slate-800">
                      {uploading
                        ? 'Caricamento in corso...'
                        : 'Trascina qui PDF, foto o documenti oppure clicca per sfogliare'}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                      Documenti presenti ({currentFiles.length})
                    </div>

                    {currentFiles.length === 0 ? (
                      <div className="text-sm text-slate-400 py-4 text-center border border-slate-100 rounded-xl">
                        Nessun documento caricato in questa cartella.
                      </div>
                    ) : (
                      <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                        {currentFiles.map((file) => (
                          <li
                            key={file.id}
                            className="p-3.5 bg-white flex items-center justify-between gap-4"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 truncate">
                                {file.file_name}
                              </div>
                              <div className="text-xs text-slate-500">
                                {file.created_at
                                  ? formatDate(file.created_at)
                                  : ''}
                                {file.created_at && file.file_size ? ' • ' : ''}
                                {file.file_size
                                  ? formatBytes(file.file_size)
                                  : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDownloadFile(file)}
                              className="shrink-0 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Scarica
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </section>
          )}
        </div>

        <aside className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-3">
              {room.logo_url ? (
                <img
                  src={room.logo_url}
                  alt={agencyLabel}
                  className="w-12 h-12 rounded-full object-cover border border-slate-200"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-700">
                  {agencyLabel.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <div className="font-bold text-slate-900">{agencyLabel}</div>
                {consultantLabel && (
                  <div className="text-xs text-slate-500">
                    Consulente: <strong>{consultantLabel}</strong>
                  </div>
                )}
              </div>
            </div>

            {phoneLabel && (
              <div className="text-sm text-slate-600">📞 {phoneLabel}</div>
            )}
            {emailLabel && (
              <div className="text-sm text-slate-600 break-all">
                ✉️ {emailLabel}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="text-sm font-bold text-slate-900">Condividi Stanza</div>
            <button
              type="button"
              onClick={handleCopyLink}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
            >
              {copiedLink ? '✓ Link Copiato' : 'Copia Link Sicuro'}
            </button>
            <div className="text-xs text-slate-500 space-y-1.5 pt-1 border-t border-slate-100">
              <div>• Protezione PIN cartelle: Attiva</div>
              {remainingDays !== null && (
                <div>• Scadenza tra {remainingDays} giorni</div>
              )}
            </div>
          </div>

          <div className="text-xs text-slate-400 px-1">
            Conformità GDPR • Scadenza automatica • Powered by SafeRoom
          </div>
        </aside>
      </main>

      <footer className="bg-white border-t border-slate-200 mt-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-3">
          <span>© {new Date().getFullYear()} SafeRoom</span>
          <nav className="flex items-center gap-4">
            <a
              href="https://www.iubenda.com/privacy-policy/10319772"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-800 hover:underline"
            >
              Privacy e Cookie Policy
            </a>
            <a
              href="/termini"
              className="hover:text-slate-800 hover:underline"
            >
              Termini di Servizio
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
