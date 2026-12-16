export const ROOM_TEMPLATES = {
  immobiliare: {
    label: 'Compravendita Immobiliare',
    description: 'Set completo per agenzie immobiliari, clienti, broker mutui e notaio',
    defaultDays: 180,
    folders: [
      { name: 'Rogito / Provenienza', pinProtected: false, defaultPin: '' },
      { name: 'Documenti Identità', pinProtected: true, defaultPin: '1234' },
      { name: 'APE (Certificazione Energetica)', pinProtected: false, defaultPin: '' },
      { name: 'Planimetria e Visura', pinProtected: false, defaultPin: '' },
      { name: 'Spese Condominiali', pinProtected: false, defaultPin: '' },
      { name: 'Mutuo e Redditi (Riservato)', pinProtected: true, defaultPin: '1234' },
    ],
  },
  auto: {
    label: 'Vendita Auto Tra Privati',
    description: 'Raccolta rapida per libretto, revisione, passaggio e documenti acquirente',
    defaultDays: 15,
    folders: [
      { name: 'Libretto di Circolazione', pinProtected: false, defaultPin: '' },
      { name: 'Certificato di Proprietà', pinProtected: false, defaultPin: '' },
      { name: 'Storico Tagliandi e Revisione', pinProtected: false, defaultPin: '' },
      { name: 'Documenti Identità e Contratto', pinProtected: true, defaultPin: '1234' },
    ],
  },
  mutuo: {
    label: 'Pratica Mutuo / Finanziamento',
    description: 'Cartelle protette per mediatore creditizio e cliente',
    defaultDays: 90,
    folders: [
      { name: 'Documenti Anagrafici', pinProtected: true, defaultPin: '1234' },
      { name: 'Buste Paga / CUD / Dichiarazioni', pinProtected: true, defaultPin: '1234' },
      { name: 'Estratti Conto Bancari', pinProtected: true, defaultPin: '1234' },
      { name: 'Documentazione Immobile', pinProtected: false, defaultPin: '' },
    ],
  },
  vuoto: {
    label: 'Stanza Personalizzata',
    description: 'Crea da zero le tue cartelle e scegli quali proteggere con PIN',
    defaultDays: 30,
    folders: [
      { name: 'Documenti Generali', pinProtected: false, defaultPin: '' },
      { name: 'Area Riservata', pinProtected: true, defaultPin: '1234' },
    ],
  },
};

export function generateToken(length = 24) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => chars[byte % chars.length]).join('');
}
