import React from 'react';

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12 text-slate-800 space-y-6">
      <h1 className="text-2xl font-semibold">Termini di Servizio — SafeRoom</h1>
      <p className="text-sm text-slate-500">Ultimo aggiornamento: dicembre 2026</p>

      <section className="space-y-2">
        <h2 className="text-lg font-medium">1. Oggetto del servizio</h2>
        <p>
          SafeRoom fornisce stanze documentali digitali protette da PIN con scadenza automatica
          per la condivisione temporanea di file tra agenzie e clienti.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-medium">2. Responsabilità sui contenuti e GDPR</h2>
        <p>
          L&apos;agenzia o l&apos;utente che carica i documenti è responsabile della liceità dei
          contenuti, della custodia del PIN e del rispetto della normativa applicabile verso i
          propri interessati.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-medium">3. Conservazione e cancellazione</h2>
        <p>
          I file e le stanze scadute o oltre i termini previsti vengono rimossi automaticamente dal
          sistema. Si consiglia di mantenere sempre una copia di backup locale.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-medium">4. Limitazione di responsabilità e contatti</h2>
        <p>
          Il servizio è fornito &ldquo;così com&apos;è&rdquo; in fase iniziale. Per comunicazioni
          operative o legali scrivi a{' '}
          <a href="mailto:logiudicestefano@outlook.it" className="underline">
            logiudicestefano@outlook.it
          </a>
          .
        </p>
      </section>
    </main>
  );
}
