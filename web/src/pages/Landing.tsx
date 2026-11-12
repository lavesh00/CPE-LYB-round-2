import { ArrowRight, Camera, FileClock, Gift, Leaf, QrCode, ScanSearch, ShieldCheck, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Brand } from '../components/Layout';
import { ResinMark } from '../components/domain';
import { PageProgress, Reveal, ScrollRecycle } from '../components/ScrollRecycle';
import { PLASTIC_TYPES } from '../lib/types';

const TEAM = ['Lavesh Anil Patil', 'Manish Mahendra Patil'];

const EXPECTATIONS = [
  { n: '1', title: 'Separate logins', body: 'Generators, collectors and recyclers each get their own workspace, enforced on the server. A fourth role lets Plant X run the programme.', icon: <ShieldCheck className="h-5 w-5" /> },
  { n: '2', title: 'Photo to plastic type', body: 'Take or upload a photo. Gemini Vision suggests PET, HDPE, PP and more with a confidence score; low confidence sends it to a person.', icon: <ScanSearch className="h-5 w-5" /> },
  { n: '3', title: 'Explainable matching', body: 'Collectors and recyclers are ranked by plastic type, quantity and distance, and every exclusion comes with a reason.', icon: <Truck className="h-5 w-5" /> },
  { n: '4', title: 'Pickup to recycled', body: 'Request, schedule, weigh, batch, dispatch, verify, recycle. Each step is validated and written to an audit trail.', icon: <FileClock className="h-5 w-5" /> },
  { n: '5', title: 'Impact dashboard', body: 'Kilograms by plastic type and area, trends, and CO₂e avoided, calculated only from recycler-verified weight.', icon: <Leaf className="h-5 w-5" /> },
];

const FLOW = ['Photo', 'AI type + review', 'Match', 'Pickup + weigh', 'QR batch', 'Recycler verifies', 'Impact + points'];

const DEMO_USERS = [
  { as: 'generator', role: 'Generator', who: 'Green Meadows CHS' },
  { as: 'collector', role: 'Collector', who: 'EcoLoop Collections' },
  { as: 'recycler', role: 'Recycler', who: 'Plant X Circular Polymers' },
  { as: 'admin', role: 'Plant X admin', who: 'Circularity Office' },
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-bg text-ink">
      <PageProgress />
      <header className="bg-rail">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
          <Brand light />
          <nav className="flex items-center gap-2" aria-label="Account">
            <Link to="/login" className="h-9 px-4 grid place-items-center rounded text-sm text-rail-ink hover:text-white">
              Sign in
            </Link>
            <Link to="/register" className="h-9 px-4 grid place-items-center rounded bg-white/10 hover:bg-white/15 text-sm text-white font-medium">
              Register
            </Link>
          </nav>
        </div>
      </header>

      <section className="bg-rail text-rail-ink relative overflow-hidden">
        <div className="max-w-6xl mx-auto px-5 pt-12 pb-16 md:pt-20 md:pb-24 grid md:grid-cols-[1.25fr_1fr] gap-10 items-center">
          <div className="relative z-10">
            <p className="inline-flex items-center gap-2 h-7 px-3 rounded-full border border-white/20 text-[11px] font-semibold tracking-wider uppercase text-[#9fd8b8]">
              LYB Mumbai Hackathon 2026 · Round 2 submission
            </p>
            <h1 className="mt-6 text-[40px] sm:text-[54px] leading-[1.05] font-semibold tracking-tight text-white">
              Every kilogram,
              <br />
              <span className="text-[#7fd1a3]">verified from bin to bale.</span>
            </h1>
            <p className="mt-5 text-[17px] leading-relaxed text-rail-ink/85 max-w-xl">
              <strong className="text-white">CPE, the Circular Plastics Exchange</strong> connects people who generate plastic waste with collectors and
              recyclers, and counts only what a recycler has verified. Built for Problem Statement 1, <em>Ending Plastic Waste</em>.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/login" className="h-12 px-6 inline-flex items-center gap-2 rounded bg-[#7fd1a3] text-[#06140d] font-semibold hover:bg-[#95dbb3]">
                Open the live demo <ArrowRight className="h-4 w-4" />
              </Link>
              <a href="#how" className="h-12 px-6 inline-flex items-center rounded border border-white/25 text-white hover:bg-white/5">
                How it works
              </a>
            </div>
            <p className="mt-4 text-[12px] text-rail-ink/60">Plant X is a fictional company. All data in this demo is fictional sample data.</p>
          </div>
          <div className="relative min-h-[240px] hidden md:block" aria-hidden>
            {PLASTIC_TYPES.map((t, i) => (
              <div
                key={t}
                className="absolute rounded-lg bg-white/[0.06] border border-white/10 backdrop-blur-[1px] p-3 float-slow"
                style={{ animationDelay: `${-i * 0.9}s`, animationDuration: `${6 + (i % 3)}s`, left: `${[8, 52, 28, 70, 4, 48, 72][i]}%`, top: `${[2, 6, 36, 44, 66, 74, 84][i]}%`, transform: `rotate(${[-6, 5, -3, 7, 4, -5, 2][i]}deg)` }}
              >
                <ResinMark type={t} size={[64, 48, 72, 52, 56, 60, 44][i]} />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-5 -mt-8 relative z-10">
        <div className="bg-surface border border-line rounded-lg shadow-lift p-6 md:p-8 grid md:grid-cols-[1.1fr_1fr_1fr] gap-6">
          <div>
            <p className="label-caps">Submission</p>
            <p className="mt-2 font-semibold text-[17px]">LYB Mumbai Hackathon 2026, Round 2</p>
            <p className="text-sm text-muted mt-1">Problem Statement 1 · Ending Plastic Waste · Circular Plastics Exchange</p>
          </div>
          <div>
            <p className="label-caps">Submitted by</p>
            <ul className="mt-2 space-y-1">
              {TEAM.map((n) => (
                <li key={n} className="font-semibold text-[17px]">
                  {n}
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted mt-1">Team DataDevs</p>
          </div>
          <div>
            <p className="label-caps">College</p>
            <p className="mt-2 font-semibold text-[17px]">MPSTME</p>
            <p className="text-sm text-muted mt-1">Mukesh Patel School of Technology Management and Engineering</p>
          </div>
        </div>
      </section>

      <div className="mt-16">
        <ScrollRecycle />
      </div>

      <section className="max-w-6xl mx-auto px-5 py-16" id="how">
        <Reveal>
          <p className="label-caps">What the brief asked for</p>
          <h2 className="text-[30px] font-semibold tracking-tight mt-2">All five expectations, plus both bonus items</h2>
        </Reveal>
        <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {EXPECTATIONS.map((e, i) => (
            <Reveal key={e.n} delay={(i % 3) * 90}>
            <article className="bg-surface border border-line rounded-lg p-5 shadow-card h-full">
              <div className="flex items-center gap-3">
                <span className="h-9 w-9 rounded bg-accent-soft text-accent-strong grid place-items-center">{e.icon}</span>
                <span className="num text-[12px] text-muted">Expectation {e.n}</span>
              </div>
              <h3 className="mt-3 font-semibold text-[16px]">{e.title}</h3>
              <p className="mt-1.5 text-[14px] text-ink2 leading-relaxed">{e.body}</p>
            </article>
            </Reveal>
          ))}
          <Reveal delay={180}>
          <article className="bg-rail text-rail-ink border border-rail rounded-lg p-5 h-full">
            <div className="flex items-center gap-3">
              <span className="h-9 w-9 rounded bg-white/10 text-[#7fd1a3] grid place-items-center">
                <Gift className="h-5 w-5" />
              </span>
              <span className="num text-[12px] text-rail-ink/70">Bonus</span>
            </div>
            <h3 className="mt-3 font-semibold text-[16px] text-white">Rewards and QR custody</h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-rail-ink/85">
              Points are paid only on verified kilograms. Every batch carries a QR label that opens its full chain of custody.
            </p>
            <p className="mt-3 inline-flex items-center gap-1.5 text-[12px] text-[#9fd8b8]">
              <QrCode className="h-3.5 w-3.5" /> Scan to trace
            </p>
          </article>
          </Reveal>
        </div>
      </section>

      <section className="bg-surface border-y border-line">
        <div className="max-w-6xl mx-auto px-5 py-14">
          <p className="label-caps">The idea</p>
          <h2 className="text-[30px] font-semibold tracking-tight mt-2">Claim, verify, credit</h2>
          <p className="mt-3 text-ink2 max-w-2xl">
            The AI type and the generator's estimate are only claims. The collector's scale and the recycler's intake check
            them, and impact only counts what was verified.
          </p>
          <ol className="mt-8 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {FLOW.map((f, i) => (
              <li key={f} className="relative rounded-lg border border-line bg-bg px-3 py-4 hover:-translate-y-1 hover:border-accent transition-transform duration-200">
                <span className="num text-[11px] text-accent-strong">0{i + 1}</span>
                <p className="mt-1 text-[14px] font-medium leading-snug">{f}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-5 py-16">
        <p className="label-caps">Try it</p>
        <h2 className="text-[30px] font-semibold tracking-tight mt-2">Sign in as any role, in one click</h2>
        <p className="mt-2 text-ink2">Demo accounts only, with fictional organisations. Shared demo password: <span className="num">Demo@1234</span></p>
        <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {DEMO_USERS.map((d) => (
            <Link
              key={d.as}
              to={`/login?as=${d.as}`}
              className="group bg-surface border border-line rounded-lg p-4 hover:border-accent hover:shadow-card transition"
            >
              <p className="label-caps">{d.role}</p>
              <p className="mt-1.5 font-semibold">{d.who}</p>
              <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-accent group-hover:gap-2.5 transition-all">
                Sign in <ArrowRight className="h-4 w-4" />
              </p>
            </Link>
          ))}
        </div>
        <p className="mt-5 inline-flex items-center gap-2 text-[13px] text-muted">
          <Camera className="h-4 w-4" /> Generators can upload a photo or take one with their camera.
        </p>
      </section>

      <footer className="bg-rail text-rail-ink/70">
        <div className="max-w-6xl mx-auto px-5 py-8 text-[12px] leading-relaxed grid md:grid-cols-2 gap-4">
          <p>
            CPE · Circular Plastics Exchange. A LYB Mumbai Hackathon 2026 Round 2 prototype by {TEAM.join(' and ')}, MPSTME. Plant X is a fictional
            company; all organisations, people and data shown are fictional.
          </p>
          <p>
            Use of generative AI: Claude was used to pressure-test our reasoning and help in building the prototype. Our team made every technical assumption and owns the decision. All plant figures are fictional, as set in the challenge brief. In the product, Google Gemini Vision suggests the plastic type from a photo; people and fixed rules make every decision.
          </p>
        </div>
      </footer>
    </div>
  );
}
