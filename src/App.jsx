import { useState, useEffect, useRef } from 'react';
import { Mail, Lock, User, FileText, Plus, LogOut, ArrowRight, ArrowLeft, Send, Loader2, Shield, Upload, X } from 'lucide-react';

// ============ Sample IRS Notices ============
const sampleNotices = [
  {
    id: 'cp2000',
    code: 'CP2000',
    title: 'Proposed Changes to Your Tax Return',
    severity: 'medium',
    taxYear: 2023,
    amount: 4237.00,
    deadline: '30 days',
    daysLeft: 18,
    issued: 'March 15, 2026',
    scaryLanguage: '"We are proposing changes to your 2023 tax return. Our records show information we received from other sources doesn\'t match what you reported on your return."',
    whatItActuallyMeans: "The IRS matched a 1099 form from DoorDash ($18,500 in gig income) against your filed return and didn't see it reported. They're proposing to add it, which creates tax owed + interest.",
    whyItHappened: "You likely forgot to include the 1099-NEC from DoorDash for 2023. This is the #1 most common IRS notice in America — about 4 million go out per year, almost always for 1099 income.",
    options: [
      { title: "Agree and pay", detail: "Sign Form 14817, pay the $4,237. Fastest way to close this.", effort: "low" },
      { title: "Agree and request installment", detail: "Accept the amount but pay monthly ($150-300/mo).", effort: "low" },
      { title: "Disagree (partial or full)", detail: "If you have legitimate expenses to offset (car mileage, phone, etc.), you can file a response with documentation. Often cuts the bill in half.", effort: "medium" },
    ],
    bestMove: "Disagree — file a Schedule C with mileage and expenses. DoorDash drivers typically have $8-12k in deductible expenses per $18k earned. This notice is almost certainly wrong as-stated.",
  },
  {
    id: 'cp14',
    code: 'CP14',
    title: 'Balance Due — First Notice',
    severity: 'low',
    taxYear: 2024,
    amount: 2847.32,
    deadline: '21 days',
    daysLeft: 7,
    issued: 'April 1, 2026',
    scaryLanguage: '"You owe $2,847.32. Pay the full amount by April 22, 2026, to avoid additional penalties and interest."',
    whatItActuallyMeans: "This is just a bill. You filed your 2024 return, it showed tax owed, and you didn't pay it (or didn't pay the full amount). The IRS is sending the first reminder.",
    whyItHappened: "You filed a tax return that showed a balance due, and it wasn't paid by April 15. Happens to 10M+ Americans every year.",
    options: [
      { title: "Pay in full online", detail: "Go to IRS.gov/payments. Fastest, stops interest accrual immediately.", effort: "low" },
      { title: "Set up an installment agreement", detail: "If balance is under $50k, you can set this up online in 5 minutes. Usually $50-200/mo.", effort: "low" },
      { title: "Request an Offer in Compromise", detail: "If you genuinely can't afford it, you may qualify to settle for less. Slower, ~6-9 months.", effort: "high" },
    ],
    bestMove: "Pay in full if you can — interest is currently 8% annual. If not, set up an installment agreement today. It's 5 minutes online and stops most aggressive collection.",
  },
  {
    id: 'lt11',
    code: 'LT11',
    title: 'Final Notice of Intent to Levy',
    severity: 'high',
    taxYear: 2022,
    amount: 8942.00,
    deadline: '30 days',
    daysLeft: 12,
    issued: 'March 19, 2026',
    scaryLanguage: '"We intend to seize (levy) your state tax refund and other property or rights to property. You also have a right to a hearing."',
    whatItActuallyMeans: "You have unpaid tax from 2022 ($8,942). The IRS has sent several earlier notices that went unanswered. They're now 30 days away from being able to legally take money from your bank account, garnish wages, or seize assets.",
    whyItHappened: "Usually this means earlier CP14 and CP504 notices were ignored. By the time you get an LT11, you're on the serious collections track.",
    options: [
      { title: "Request a Collection Due Process (CDP) hearing", detail: "File Form 12153 within 30 days. This PAUSES all levy action. Single most important thing you can do.", effort: "medium" },
      { title: "Set up installment agreement immediately", detail: "Stops most levy action if balance under $50k. Still need to move fast.", effort: "low" },
      { title: "Currently Not Collectible status", detail: "If you have genuine financial hardship, IRS can pause collections entirely. Requires Form 433-F with documentation.", effort: "high" },
    ],
    bestMove: "File Form 12153 (CDP hearing request) TODAY. This is the only thing that definitively stops the levy clock. You have 12 days. After that, the IRS can garnish your wages without further notice.",
  },
];

// ============ Storage (uses localStorage so it works on Vercel) ============
const userKey = (email) => `hank-user:${email.toLowerCase().trim()}`;

async function hashPassword(password) {
  const buf = new TextEncoder().encode(password + 'hank-salt-2026');
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function loadUser(email) {
  try {
    const v = localStorage.getItem(userKey(email));
    return v ? JSON.parse(v) : null;
  } catch { return null; }
}

async function saveUser(user) {
  try {
    localStorage.setItem(userKey(user.email), JSON.stringify(user));
    return true;
  } catch { return false; }
}

// ============ IMPORTANT: Backend AI call ============
// Replace this URL with your own backend endpoint that securely calls the Claude API.
// For local testing, you can use a service like Anthropic's API directly,
// but DO NOT ship API keys to the browser in production.
async function askHank(systemPrompt, messages, apiKey) {
  // If no API key is set, return a stub response so the demo still works
  if (!apiKey) {
    return "Demo mode: To get real AI responses, add your Anthropic API key in App.jsx (search for ANTHROPIC_API_KEY). For now, here's what I'd typically say: I'd review your specific situation, walk you through the options above, and help you pick the right path. The most important thing is to act before your deadline.";
  }

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-5",
        max_tokens: 1000,
        system: systemPrompt,
        messages: messages.map(m => ({ role: m.role, content: m.content }))
      })
    });
    const data = await res.json();
    return data.content?.map(c => c.text || '').join('') || 'Connection hiccup — try again?';
  } catch {
    return 'Connection hiccup — try again?';
  }
}

// PASTE YOUR API KEY HERE FOR LOCAL TESTING ONLY (remove before deploying publicly!)
const ANTHROPIC_API_KEY = ""; // e.g. "sk-ant-api03-..."

// ============ Main App ============
export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [view, setView] = useState('landing');
  const [selectedNotice, setSelectedNotice] = useState(null);

  useEffect(() => {
    if (currentUser && view !== 'notice' && view !== 'dashboard') setView('dashboard');
    if (!currentUser && !['landing', 'signup', 'login'].includes(view)) setView('landing');
  }, [currentUser, view]);

  const handleLogin = (user) => {
    setCurrentUser(user);
    setView('dashboard');
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setSelectedNotice(null);
    setView('landing');
  };

  const openNotice = (notice) => {
    setSelectedNotice(notice);
    setView('notice');
  };

  const addSampleNoticeToUser = async (sampleId) => {
    const sample = sampleNotices.find(n => n.id === sampleId);
    if (!sample || !currentUser) return;
    const noticeInstance = {
      ...sample,
      instanceId: `${sample.id}-${Date.now()}`,
      addedAt: new Date().toISOString(),
      messages: [
        {
          role: 'assistant',
          content: `Hey ${currentUser.name.split(' ')[0]}, I'm Hank. I've just read your ${sample.code}. Take a breath — I've seen thousands of these.\n\nHere's the short version: ${sample.whatItActuallyMeans}\n\nYou have ${sample.daysLeft} days. What do you want to tackle first — understanding why this happened, or figuring out what to do?`
        }
      ]
    };
    const updated = { ...currentUser, notices: [noticeInstance, ...(currentUser.notices || [])] };
    await saveUser(updated);
    setCurrentUser(updated);
    openNotice(noticeInstance);
  };

  const updateNoticeMessages = async (instanceId, messages) => {
    if (!currentUser) return;
    const updated = {
      ...currentUser,
      notices: currentUser.notices.map(n => n.instanceId === instanceId ? { ...n, messages } : n)
    };
    await saveUser(updated);
    setCurrentUser(updated);
    setSelectedNotice(updated.notices.find(n => n.instanceId === instanceId));
  };

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#FDF8F0', color: '#1a2340', fontFamily: "'DM Sans', system-ui, sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,300..800;1,6..72,300..800&family=DM+Sans:opsz,wght@9..40,300..700&display=swap');
        .font-display { font-family: 'Newsreader', Georgia, serif; font-optical-sizing: auto; }
        .hairline-b { border-bottom: 1px solid rgba(26, 35, 64, 0.12); }
        .hairline-t { border-top: 1px solid rgba(26, 35, 64, 0.12); }
        .chat-scroll::-webkit-scrollbar { width: 4px; }
        .chat-scroll::-webkit-scrollbar-thumb { background: rgba(26, 35, 64, 0.2); border-radius: 2px; }
        @keyframes fadeUp { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
        .fade-up { animation: fadeUp 0.5s ease-out backwards; }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        .fade-in { animation: fadeIn 0.4s ease-out backwards; }
        .paper-card { background: #FFFCF5; box-shadow: 0 1px 0 rgba(0,0,0,0.02), 0 2px 8px rgba(26,35,64,0.04); }
        input:focus { outline: none; }
        .form-input {
          background: transparent; border: none;
          border-bottom: 1px solid rgba(26, 35, 64, 0.2);
          padding: 12px 0 12px 28px; font-size: 16px; width: 100%;
          color: #1a2340; font-family: inherit;
        }
        .form-input:focus { border-bottom-color: #E85D3C; }
        .btn-primary {
          background: #1a2340; color: #FDF8F0;
          padding: 14px 24px; font-size: 15px; font-weight: 500;
          border-radius: 2px; border: none; cursor: pointer;
          display: inline-flex; align-items: center; gap: 8px;
          transition: opacity 0.2s;
        }
        .btn-primary:hover { opacity: 0.9; }
        .btn-primary:disabled { opacity: 0.4; cursor: not-allowed; }
        .btn-ghost {
          background: transparent; color: #1a2340;
          padding: 10px 20px; font-size: 14px;
          border: 1px solid rgba(26, 35, 64, 0.2);
          border-radius: 2px; cursor: pointer;
          transition: background 0.2s;
        }
        .btn-ghost:hover { background: rgba(26, 35, 64, 0.04); }
      `}</style>

      {view === 'landing' && <Landing setView={setView} />}
      {view === 'signup' && <SignUp setView={setView} onLogin={handleLogin} />}
      {view === 'login' && <Login setView={setView} onLogin={handleLogin} />}
      {view === 'dashboard' && currentUser && (
        <Dashboard
          user={currentUser}
          onLogout={handleLogout}
          onAddSample={addSampleNoticeToUser}
          onOpenNotice={openNotice}
        />
      )}
      {view === 'notice' && currentUser && selectedNotice && (
        <NoticeView
          user={currentUser}
          notice={selectedNotice}
          onBack={() => { setSelectedNotice(null); setView('dashboard'); }}
          onUpdateMessages={(msgs) => updateNoticeMessages(selectedNotice.instanceId, msgs)}
        />
      )}
    </div>
  );
}

// ============ Landing ============
function Landing({ setView }) {
  return (
    <div>
      <nav className="px-10 py-5 flex items-center justify-between hairline-b">
        <Logo />
        <div className="flex items-center gap-3">
          <button onClick={() => setView('login')} className="text-sm hover:opacity-70 px-4 py-2" style={{ color: '#1a2340' }}>
            Sign in
          </button>
          <button onClick={() => setView('signup')} className="btn-primary">
            Create account
          </button>
        </div>
      </nav>

      <section className="px-10 pt-24 pb-20 max-w-6xl mx-auto">
        <div className="fade-up">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] mb-6" style={{ color: '#E85D3C' }}>
            <Shield size={14} />
            <span>The friendly CPA who reads your IRS mail</span>
          </div>
          <h1 className="font-display text-[88px] leading-[0.95] mb-8 max-w-5xl" style={{ fontWeight: 400, letterSpacing: '-0.035em' }}>
            You got a <span style={{ fontStyle: 'italic', color: '#E85D3C' }}>scary letter</span>
            <br />from the IRS. I'll handle it.
          </h1>
          <p className="text-xl max-w-2xl leading-relaxed mb-10" style={{ color: 'rgba(26, 35, 64, 0.75)' }}>
            Upload any notice from the IRS. In thirty seconds, I'll tell you what it means, what they want, how worried you should be, and what to do next. No jargon. No $400 accountant bill.
          </p>
          <div className="flex items-center gap-4">
            <button onClick={() => setView('signup')} className="btn-primary" style={{ padding: '16px 28px', fontSize: '15px' }}>
              Get started free <ArrowRight size={16} />
            </button>
            <span className="text-sm" style={{ color: 'rgba(26, 35, 64, 0.55)' }}>
              First notice free · 30 seconds to set up
            </span>
          </div>
        </div>
      </section>

      <section className="px-10 py-20 max-w-6xl mx-auto">
        <div className="fade-up" style={{ animationDelay: '200ms' }}>
          <p className="text-[10px] uppercase tracking-[0.25em] mb-3" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>How it works</p>
          <h2 className="font-display text-4xl mb-16 max-w-3xl" style={{ fontWeight: 400, letterSpacing: '-0.02em' }}>
            Three steps. No accountant required.
          </h2>
          <div className="grid grid-cols-3 gap-12">
            {[
              { n: '01', t: 'Snap a photo', d: 'Upload the letter or just take a picture with your phone. I read every known IRS notice.' },
              { n: '02', t: 'Get the real story', d: "I'll tell you in plain English what they're asking, why, and what your options actually are." },
              { n: '03', t: 'I draft the reply', d: "When you're ready, I write the response and walk you through filing it." },
            ].map((s) => (
              <div key={s.n}>
                <div className="font-display text-5xl mb-5" style={{ fontWeight: 300, color: '#E85D3C' }}>{s.n}</div>
                <h3 className="font-display text-2xl mb-3" style={{ fontWeight: 500 }}>{s.t}</h3>
                <p className="text-base leading-relaxed" style={{ color: 'rgba(26, 35, 64, 0.7)' }}>{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-10 py-16 hairline-t hairline-b max-w-6xl mx-auto">
        <div className="grid grid-cols-4 gap-8">
          <Stat big="150M" label="IRS notices sent per year" />
          <Stat big="$437" label="Avg CPA charges to reply" />
          <Stat big="$49" label="What I charge" />
          <Stat big="~30sec" label="From photo to answer" />
        </div>
      </section>

      <footer className="px-10 py-10 max-w-6xl mx-auto">
        <div className="text-xs" style={{ color: 'rgba(26, 35, 64, 0.45)' }}>
          Hank is a demo product. Not a licensed CPA or attorney. For notices involving amounts over $25,000, active audits, or criminal matters, consult a licensed tax professional.
        </div>
      </footer>
    </div>
  );
}

// ============ Sign Up ============
function SignUp({ setView, onLogin }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError('');
    if (!name.trim() || !email.trim() || !password) {
      setError('Fill in every field.'); return;
    }
    if (password.length < 6) {
      setError('Password needs at least 6 characters.'); return;
    }
    if (!email.includes('@')) {
      setError("That email doesn't look right."); return;
    }
    setLoading(true);
    try {
      const existing = await loadUser(email);
      if (existing) {
        setError('An account with that email already exists. Try signing in.');
        setLoading(false); return;
      }
      const passwordHash = await hashPassword(password);
      const user = {
        email: email.toLowerCase().trim(),
        name: name.trim(),
        passwordHash,
        createdAt: new Date().toISOString(),
        notices: []
      };
      const ok = await saveUser(user);
      if (!ok) {
        setError('Something went wrong. Try again?');
        setLoading(false); return;
      }
      onLogin(user);
    } catch {
      setError('Something went wrong. Try again?');
      setLoading(false);
    }
  };

  return (
    <AuthShell setView={setView}>
      <p className="text-[10px] uppercase tracking-[0.25em] mb-3" style={{ color: '#E85D3C' }}>Create account</p>
      <h1 className="font-display text-5xl mb-3" style={{ fontWeight: 400, letterSpacing: '-0.025em' }}>Let me help.</h1>
      <p className="text-base mb-10" style={{ color: 'rgba(26, 35, 64, 0.65)' }}>
        Sixty seconds to set up. First notice is free.
      </p>

      <div className="mb-6">
        <div className="relative">
          <User size={16} className="absolute left-0 top-1/2 -translate-y-1/2" style={{ color: 'rgba(26, 35, 64, 0.5)' }} />
          <input value={name} onChange={(e) => setName(e.target.value)} className="form-input" placeholder="Your name"
            onKeyDown={(e) => e.key === 'Enter' && submit()} />
        </div>
      </div>
      <div className="mb-6">
        <div className="relative">
          <Mail size={16} className="absolute left-0 top-1/2 -translate-y-1/2" style={{ color: 'rgba(26, 35, 64, 0.5)' }} />
          <input value={email} onChange={(e) => setEmail(e.target.value)} className="form-input" type="email" placeholder="Email address"
            onKeyDown={(e) => e.key === 'Enter' && submit()} />
        </div>
      </div>
      <div className="mb-8">
        <div className="relative">
          <Lock size={16} className="absolute left-0 top-1/2 -translate-y-1/2" style={{ color: 'rgba(26, 35, 64, 0.5)' }} />
          <input value={password} onChange={(e) => setPassword(e.target.value)} className="form-input" type="password" placeholder="Password (at least 6 characters)"
            onKeyDown={(e) => e.key === 'Enter' && submit()} />
        </div>
      </div>

      {error && (
        <div className="mb-6 text-sm p-3 fade-in" style={{ backgroundColor: 'rgba(156, 43, 30, 0.08)', color: '#9C2B1E', borderRadius: '2px' }}>
          {error}
        </div>
      )}

      <button onClick={submit} disabled={loading} className="btn-primary w-full justify-center" style={{ padding: '16px' }}>
        {loading ? <Loader2 size={16} className="animate-spin" /> : <>Create account <ArrowRight size={16} /></>}
      </button>

      <p className="text-sm mt-8 text-center" style={{ color: 'rgba(26, 35, 64, 0.65)' }}>
        Already have an account?{' '}
        <button onClick={() => setView('login')} className="underline hover:opacity-70" style={{ color: '#E85D3C' }}>
          Sign in
        </button>
      </p>
    </AuthShell>
  );
}

// ============ Login ============
function Login({ setView, onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError('');
    if (!email.trim() || !password) { setError('Fill in both fields.'); return; }
    setLoading(true);
    try {
      const user = await loadUser(email);
      if (!user) { setError("I don't have an account with that email."); setLoading(false); return; }
      const hash = await hashPassword(password);
      if (hash !== user.passwordHash) { setError("That password doesn't match."); setLoading(false); return; }
      onLogin(user);
    } catch {
      setError('Something went wrong. Try again?');
      setLoading(false);
    }
  };

  return (
    <AuthShell setView={setView}>
      <p className="text-[10px] uppercase tracking-[0.25em] mb-3" style={{ color: '#E85D3C' }}>Sign in</p>
      <h1 className="font-display text-5xl mb-3" style={{ fontWeight: 400, letterSpacing: '-0.025em' }}>Welcome back.</h1>
      <p className="text-base mb-10" style={{ color: 'rgba(26, 35, 64, 0.65)' }}>Let's get back to it.</p>

      <div className="mb-6">
        <div className="relative">
          <Mail size={16} className="absolute left-0 top-1/2 -translate-y-1/2" style={{ color: 'rgba(26, 35, 64, 0.5)' }} />
          <input value={email} onChange={(e) => setEmail(e.target.value)} className="form-input" type="email" placeholder="Email address"
            onKeyDown={(e) => e.key === 'Enter' && submit()} />
        </div>
      </div>
      <div className="mb-8">
        <div className="relative">
          <Lock size={16} className="absolute left-0 top-1/2 -translate-y-1/2" style={{ color: 'rgba(26, 35, 64, 0.5)' }} />
          <input value={password} onChange={(e) => setPassword(e.target.value)} className="form-input" type="password" placeholder="Password"
            onKeyDown={(e) => e.key === 'Enter' && submit()} />
        </div>
      </div>

      {error && (
        <div className="mb-6 text-sm p-3 fade-in" style={{ backgroundColor: 'rgba(156, 43, 30, 0.08)', color: '#9C2B1E', borderRadius: '2px' }}>
          {error}
        </div>
      )}

      <button onClick={submit} disabled={loading} className="btn-primary w-full justify-center" style={{ padding: '16px' }}>
        {loading ? <Loader2 size={16} className="animate-spin" /> : <>Sign in <ArrowRight size={16} /></>}
      </button>

      <p className="text-sm mt-8 text-center" style={{ color: 'rgba(26, 35, 64, 0.65)' }}>
        New here?{' '}
        <button onClick={() => setView('signup')} className="underline hover:opacity-70" style={{ color: '#E85D3C' }}>
          Create an account
        </button>
      </p>
    </AuthShell>
  );
}

function AuthShell({ setView, children }) {
  return (
    <div className="min-h-screen flex">
      <div className="hidden md:flex md:w-1/2 p-16 flex-col justify-between" style={{ backgroundColor: '#F5EAD3' }}>
        <button onClick={() => setView('landing')} className="flex items-center"><Logo /></button>
        <div className="fade-up">
          <p className="text-[10px] uppercase tracking-[0.25em] mb-4" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>What people say</p>
          <blockquote className="font-display text-3xl leading-tight mb-6 italic" style={{ fontWeight: 400, letterSpacing: '-0.01em' }}>
            "I was ready to cry when I saw the letter. Hank explained it in two minutes and saved me $3,200."
          </blockquote>
          <p className="text-sm" style={{ color: 'rgba(26, 35, 64, 0.65)' }}>
            — Sarah K., DoorDash driver (CP2000)
          </p>
        </div>
        <div className="text-xs" style={{ color: 'rgba(26, 35, 64, 0.45)' }}>© 2026 Hank Tax Inc.</div>
      </div>
      <div className="w-full md:w-1/2 flex items-center justify-center p-10">
        <div className="w-full max-w-md fade-up">
          <div className="md:hidden mb-10"><Logo /></div>
          {children}
        </div>
      </div>
    </div>
  );
}

// ============ Dashboard ============
function Dashboard({ user, onLogout, onAddSample, onOpenNotice }) {
  const [showAddModal, setShowAddModal] = useState(false);
  const firstName = user.name.split(' ')[0];
  const notices = user.notices || [];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div>
      <nav className="px-10 py-5 flex items-center justify-between hairline-b">
        <Logo />
        <div className="flex items-center gap-6">
          <div className="text-sm" style={{ color: 'rgba(26, 35, 64, 0.75)' }}>{user.email}</div>
          <button onClick={onLogout} className="text-sm hover:opacity-70 flex items-center gap-1.5" style={{ color: 'rgba(26, 35, 64, 0.6)' }}>
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </nav>

      <main className="px-10 py-16 max-w-6xl mx-auto">
        <div className="fade-up">
          <p className="text-[10px] uppercase tracking-[0.25em] mb-3" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>{greeting}, {firstName}</p>
          <h1 className="font-display text-5xl leading-[1.05] mb-4 max-w-3xl" style={{ fontWeight: 400, letterSpacing: '-0.025em' }}>
            {notices.length === 0 ? "Let's get started. Add your first notice." : notices.length === 1 ? "You have one notice open." : `You have ${notices.length} notices.`}
          </h1>
          {notices.length > 0 && (
            <p className="text-base mb-8 max-w-2xl" style={{ color: 'rgba(26, 35, 64, 0.65)' }}>
              Pick any one below to continue. I've saved everything we've talked about.
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 mb-10 fade-up" style={{ animationDelay: '80ms' }}>
          <button onClick={() => setShowAddModal(true)} className="btn-primary">
            <Plus size={16} /> Add a notice
          </button>
          {notices.length > 0 && (
            <span className="text-sm" style={{ color: 'rgba(26, 35, 64, 0.55)' }}>
              First notice free · Additional notices $49
            </span>
          )}
        </div>

        {notices.length === 0 ? (
          <div className="paper-card p-12 text-center fade-up" style={{ animationDelay: '160ms', borderRadius: '2px' }}>
            <FileText size={32} className="mx-auto mb-4" style={{ color: 'rgba(26, 35, 64, 0.3)' }} />
            <p className="font-display text-xl mb-2" style={{ fontWeight: 450 }}>No notices yet</p>
            <p className="text-sm mb-6" style={{ color: 'rgba(26, 35, 64, 0.6)' }}>
              Add a real one, or try a sample to see how I work.
            </p>
            <button onClick={() => setShowAddModal(true)} className="btn-primary">
              <Plus size={16} /> Add a notice
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {notices.map((n, i) => (
              <button key={n.instanceId} onClick={() => onOpenNotice(n)}
                className="paper-card p-7 text-left hover:translate-y-[-2px] transition-transform fade-up"
                style={{ animationDelay: `${160 + i * 80}ms`, borderRadius: '2px' }}>
                <div className="flex items-center justify-between mb-5">
                  <span className="text-[10px] uppercase tracking-[0.2em]" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>
                    Notice {n.code} · Tax year {n.taxYear}
                  </span>
                  <SeverityDot severity={n.severity} />
                </div>
                <h3 className="font-display text-2xl leading-tight mb-5" style={{ fontWeight: 450, letterSpacing: '-0.01em' }}>
                  {n.title}
                </h3>
                <div className="flex items-baseline gap-6 mb-5">
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.2em] mb-1" style={{ color: 'rgba(26, 35, 64, 0.45)' }}>Amount</div>
                    <div className="font-display text-xl" style={{ fontWeight: 500 }}>${n.amount.toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.2em] mb-1" style={{ color: 'rgba(26, 35, 64, 0.45)' }}>Deadline</div>
                    <div className="font-display text-xl" style={{ fontWeight: 500, color: n.daysLeft < 14 ? '#9C2B1E' : '#1a2340' }}>
                      {n.daysLeft} days
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.2em] mb-1" style={{ color: 'rgba(26, 35, 64, 0.45)' }}>Messages</div>
                    <div className="font-display text-xl" style={{ fontWeight: 500 }}>{n.messages?.length || 0}</div>
                  </div>
                </div>
                <div className="text-xs inline-flex items-center gap-1" style={{ color: '#E85D3C' }}>
                  Open notice <ArrowRight size={12} />
                </div>
              </button>
            ))}
          </div>
        )}
      </main>

      {showAddModal && (
        <AddNoticeModal onClose={() => setShowAddModal(false)}
          onAddSample={async (id) => { setShowAddModal(false); await onAddSample(id); }} />
      )}
    </div>
  );
}

function AddNoticeModal({ onClose, onAddSample }) {
  return (
    <div className="fixed inset-0 flex items-center justify-center p-6 fade-in"
      style={{ backgroundColor: 'rgba(26, 35, 64, 0.4)', zIndex: 50 }} onClick={onClose}>
      <div className="max-w-3xl w-full p-10 fade-up"
        style={{ backgroundColor: '#FDF8F0', borderRadius: '2px', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between mb-8">
          <div>
            <p className="text-[10px] uppercase tracking-[0.25em] mb-3" style={{ color: '#E85D3C' }}>Add a notice</p>
            <h2 className="font-display text-3xl" style={{ fontWeight: 400, letterSpacing: '-0.02em' }}>
              Upload yours, or try a sample
            </h2>
          </div>
          <button onClick={onClose} className="hover:opacity-70" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>
            <X size={20} />
          </button>
        </div>

        <div className="p-8 hairline-b mb-8" style={{ border: '1px dashed rgba(26, 35, 64, 0.25)', borderRadius: '2px' }}>
          <div className="text-center py-4">
            <Upload size={28} className="mx-auto mb-3" style={{ color: 'rgba(26, 35, 64, 0.4)' }} />
            <p className="font-display text-xl mb-1" style={{ fontWeight: 450 }}>Upload a photo or PDF</p>
            <p className="text-sm mb-4" style={{ color: 'rgba(26, 35, 64, 0.6)' }}>
              Real upload coming in full launch. Try a sample for now →
            </p>
            <button disabled className="btn-ghost" style={{ opacity: 0.4, cursor: 'not-allowed' }}>
              Upload file (coming soon)
            </button>
          </div>
        </div>

        <p className="text-[10px] uppercase tracking-[0.25em] mb-5" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>
          Try a sample notice
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {sampleNotices.map((n) => (
            <button key={n.id} onClick={() => onAddSample(n.id)}
              className="paper-card p-5 text-left hover:translate-y-[-2px] transition-transform" style={{ borderRadius: '2px' }}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] uppercase tracking-[0.2em]" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>{n.code}</span>
                <SeverityDot severity={n.severity} small />
              </div>
              <h4 className="font-display text-base mb-3 leading-tight" style={{ fontWeight: 500 }}>{n.title}</h4>
              <div className="flex items-baseline gap-4 text-xs" style={{ color: 'rgba(26, 35, 64, 0.6)' }}>
                <span>${n.amount.toLocaleString()}</span><span>·</span><span>{n.daysLeft} days</span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============ Notice View ============
function NoticeView({ user, notice, onBack, onUpdateMessages }) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const chatEndRef = useRef(null);
  const messages = notice.messages || [];

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;
    const userMsg = { role: 'user', content: input };
    const newMessages = [...messages, userMsg];
    await onUpdateMessages(newMessages);
    setInput('');
    setLoading(true);

    const systemPrompt = `You are Hank, a warm, experienced CPA with 25 years of experience handling IRS notices for everyday Americans.

VOICE: Calm, reassuring, never panicky. Plain English, no jargon unless you define it. Like a trusted neighbor, not a bureaucrat. Confident but humble. Always end with a clear next step.

The user's name is ${user.name.split(' ')[0]}. They're looking at an IRS notice ${notice.code}: ${notice.title}.
Tax year: ${notice.taxYear}
Amount: $${notice.amount.toLocaleString()}
Deadline: ${notice.daysLeft} days remaining
What it means: ${notice.whatItActuallyMeans}
Why it likely happened: ${notice.whyItHappened}
Options: ${notice.options.map(o => o.title + ': ' + o.detail).join(' / ')}
Best move (your POV): ${notice.bestMove}

RULES:
- Keep responses under 150 words unless asked for depth
- Don't re-introduce yourself
- If asked something you can't know, ask one targeted question
- Remind them of the deadline when relevant
- Don't give legal advice, but give practical "here's what I'd do" guidance
- Write like a thoughtful human, not a chatbot`;

    const reply = await askHank(systemPrompt, newMessages, ANTHROPIC_API_KEY);
    await onUpdateMessages([...newMessages, { role: 'assistant', content: reply }]);
    setLoading(false);
  };

  return (
    <div>
      <nav className="px-10 py-5 flex items-center justify-between hairline-b">
        <div className="flex items-center gap-6">
          <button onClick={onBack} className="text-sm hover:opacity-70 flex items-center gap-1.5" style={{ color: 'rgba(26, 35, 64, 0.6)' }}>
            <ArrowLeft size={14} /> Back to notices
          </button>
          <Logo small />
        </div>
        <div className="text-xs font-mono" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>{user.email}</div>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-5" style={{ minHeight: 'calc(100vh - 65px)' }}>
        <main className="lg:col-span-3 px-10 py-10 overflow-y-auto">
          <div className="max-w-2xl fade-up">
            <div className="flex items-center gap-3 mb-4">
              <SeverityDot severity={notice.severity} />
              <span className="text-[10px] uppercase tracking-[0.25em]" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>
                {notice.severity === 'high' ? 'Urgent — act now' : notice.severity === 'medium' ? 'Needs attention' : 'Routine — handle soon'}
              </span>
            </div>
            <p className="text-[10px] uppercase tracking-[0.25em] mb-3" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>
              Notice {notice.code} · Tax year {notice.taxYear}
            </p>
            <h1 className="font-display text-5xl leading-[1.05] mb-6" style={{ fontWeight: 400, letterSpacing: '-0.025em' }}>
              {notice.title}
            </h1>

            <div className="grid grid-cols-3 gap-0 hairline-t hairline-b mb-10">
              <InfoCell label="Amount" value={`$${notice.amount.toLocaleString()}`} />
              <InfoCell label="Deadline" value={`${notice.daysLeft} days`} urgent={notice.daysLeft < 14} />
              <InfoCell label="Issued" value={notice.issued} last />
            </div>

            <div className="mb-10 fade-up" style={{ animationDelay: '80ms' }}>
              <p className="text-[10px] uppercase tracking-[0.25em] mb-3" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>
                What the letter actually says
              </p>
              <blockquote className="font-display text-lg leading-relaxed italic pl-6 border-l-2"
                style={{ borderColor: '#E85D3C', color: 'rgba(26, 35, 64, 0.8)' }}>
                {notice.scaryLanguage}
              </blockquote>
            </div>

            <div className="mb-10 fade-up" style={{ animationDelay: '160ms' }}>
              <p className="text-[10px] uppercase tracking-[0.25em] mb-3" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>
                What it means in plain English
              </p>
              <p className="text-lg leading-relaxed mb-5" style={{ fontWeight: 450 }}>{notice.whatItActuallyMeans}</p>
              <p className="text-base leading-relaxed" style={{ color: 'rgba(26, 35, 64, 0.7)' }}>{notice.whyItHappened}</p>
            </div>

            <div className="mb-10 fade-up" style={{ animationDelay: '240ms' }}>
              <p className="text-[10px] uppercase tracking-[0.25em] mb-5" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>Your options</p>
              <div>
                {notice.options.map((o, i) => (
                  <div key={i} className="py-5 hairline-b">
                    <div className="flex items-baseline justify-between mb-1">
                      <h3 className="font-display text-xl" style={{ fontWeight: 500 }}>{o.title}</h3>
                      <span className="text-[10px] uppercase tracking-wider" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>{o.effort} effort</span>
                    </div>
                    <p className="text-sm leading-relaxed" style={{ color: 'rgba(26, 35, 64, 0.7)' }}>{o.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-6 fade-up"
              style={{ animationDelay: '320ms', backgroundColor: '#FFFCF5', borderLeft: '3px solid #E85D3C', borderRadius: '2px' }}>
              <p className="text-[10px] uppercase tracking-[0.25em] mb-3" style={{ color: '#E85D3C', fontWeight: 500 }}>Hank's take</p>
              <p className="text-base leading-relaxed mb-5" style={{ fontWeight: 450 }}>{notice.bestMove}</p>
              <div className="flex items-center gap-3">
                <button className="btn-primary">Draft my response <ArrowRight size={14} /></button>
                <button className="btn-ghost">Schedule a call</button>
              </div>
            </div>
          </div>
        </main>

        <aside className="lg:col-span-2 flex flex-col"
          style={{ backgroundColor: '#F8F0E0', borderLeft: '1px solid rgba(26, 35, 64, 0.12)', maxHeight: 'calc(100vh - 65px)' }}>
          <div className="px-6 py-5 hairline-b flex items-center gap-2">
            <div className="w-7 h-7 rounded-full flex items-center justify-center font-display"
              style={{ backgroundColor: '#1a2340', color: '#FDF8F0', fontWeight: 500 }}>H</div>
            <div className="font-display text-lg" style={{ fontWeight: 500 }}>Talk to Hank</div>
            <span className="text-[10px] uppercase tracking-widest ml-auto" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>online</span>
          </div>

          <div className="flex-1 overflow-y-auto chat-scroll px-6 py-5">
            {messages.map((m, i) => (
              <div key={i} className="mb-6 fade-in">
                <div className="text-[10px] uppercase tracking-widest mb-2" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>
                  {m.role === 'user' ? user.name.split(' ')[0] : 'Hank'}
                </div>
                <div className="text-[15px] leading-relaxed whitespace-pre-wrap">{m.content}</div>
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-sm" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>
                <Loader2 size={14} className="animate-spin" /> Hank is typing…
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {messages.length === 1 && (
            <div className="px-6 pb-3">
              <div className="text-[10px] uppercase tracking-widest mb-3" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>Quick asks</div>
              <div className="flex flex-col gap-2">
                {["Why did this happen to me?", "What if I can't pay right now?", "Will this affect my credit?", "Can I fight this?"].map(s => (
                  <button key={s} onClick={() => setInput(s)}
                    className="text-left text-sm py-2 px-3"
                    style={{ border: '1px solid rgba(26, 35, 64, 0.15)', borderRadius: '2px', backgroundColor: 'rgba(255,255,255,0.5)' }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.9)'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.5)'}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="px-6 py-4 hairline-t">
            <div className="flex items-center gap-2">
              <input value={input} onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), sendMessage())}
                placeholder="Ask Hank anything…" className="flex-1 bg-transparent text-[15px] py-2"
                style={{ borderBottom: '1px solid rgba(26, 35, 64, 0.2)', outline: 'none' }} />
              <button onClick={sendMessage} disabled={!input.trim() || loading}
                className="p-2 disabled:opacity-30 hover:opacity-70 transition-opacity" style={{ color: '#E85D3C' }}>
                <Send size={16} />
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

// ============ Small Components ============
function Logo({ small }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className={`font-display ${small ? 'text-xl' : 'text-2xl'}`}
        style={{ fontWeight: 500, color: '#1a2340', letterSpacing: '-0.02em' }}>Hank</span>
      {!small && <span className="text-[10px] uppercase tracking-[0.25em]" style={{ color: '#E85D3C' }}>Beta</span>}
    </div>
  );
}

function Stat({ big, label }) {
  return (
    <div>
      <div className="font-display text-5xl mb-2" style={{ fontWeight: 400, letterSpacing: '-0.02em' }}>{big}</div>
      <div className="text-xs uppercase tracking-wider" style={{ color: 'rgba(26, 35, 64, 0.55)' }}>{label}</div>
    </div>
  );
}

function SeverityDot({ severity, small }) {
  const color = severity === 'high' ? '#9C2B1E' : severity === 'medium' ? '#E85D3C' : '#4A7856';
  const label = severity === 'high' ? 'Urgent' : severity === 'medium' ? 'Attention' : 'Routine';
  return (
    <div className="flex items-center gap-2">
      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
      {!small && <span className="text-[10px] uppercase tracking-wider" style={{ color }}>{label}</span>}
    </div>
  );
}

function InfoCell({ label, value, urgent, last }) {
  return (
    <div className={`py-5 px-4 ${!last ? 'border-r' : ''}`} style={{ borderColor: 'rgba(26, 35, 64, 0.12)' }}>
      <div className="text-[10px] uppercase tracking-[0.2em] mb-2" style={{ color: 'rgba(26, 35, 64, 0.5)' }}>{label}</div>
      <div className="font-display text-2xl"
        style={{ fontWeight: 500, letterSpacing: '-0.01em', color: urgent ? '#9C2B1E' : '#1a2340' }}>
        {value}
      </div>
    </div>
  );
}
