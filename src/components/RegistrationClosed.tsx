import { Link } from 'react-router-dom';
import { ArrowLeft, Sparkles } from 'lucide-react';

export default function RegistrationClosed({ loading = false }: { loading?: boolean }) {
  return (
    <section className="relative isolate flex min-h-[100svh] flex-col items-center justify-center overflow-hidden bg-[#f8f3e9] px-6 py-32 text-center text-[#252321]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden opacity-35 blur-xl">
        <div className="absolute inset-0 bg-[url('/assets/hero-section-assets/brush-strokes.webp')] bg-cover bg-center opacity-10" />
        <div className="absolute inset-x-0 top-1/3 mx-auto grid w-[130%] max-w-5xl -translate-x-[12%] grid-cols-3 gap-5 px-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-64 rounded-3xl border border-[#c4b39a] bg-[#e6dac8] sm:h-80" />
          ))}
        </div>
      </div>
      <Sparkles className="mb-6 text-[#c9362b]" />
      <p className="mb-4 text-xs uppercase tracking-[.2em]">Catalyst 7.0 · Delegate registration</p>
      <h1 className="max-w-3xl font-serif text-4xl sm:text-6xl">
        {loading ? 'Checking availability…' : 'Registrations are now closed.'}
      </h1>
      <p role="status" className="mt-5 max-w-md text-sm leading-7 text-[#736b63]">
        {loading
          ? 'Please wait a moment while we check the latest registration status.'
          : 'Thank you for your interest in Catalyst 7.0. Delegate registrations have closed, though you can still explore the event and official merchandise.'}
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
        <Link to="/" state={{ directToHero: true }} className="inline-flex min-h-11 items-center gap-2 text-sm hover:text-[#c9362b] transition-colors">
          <ArrowLeft size={15} />
          Back to Catalyst
        </Link>
        {!loading && (
          <Link
            to="/merch"
            className="inline-flex min-h-11 items-center rounded-full border border-[#252321]/30 px-6 text-xs font-bold uppercase tracking-[0.16em] hover:bg-[#252321] hover:text-[#f8f3e9] transition-colors"
          >
            Explore official merch
          </Link>
        )}
      </div>
    </section>
  );
}
