import React, { useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import supabase from '../../utils/supabase';
import MultiSelectExams from './MultiSelectExams';
import { useToast } from '../common/AlertProvider';

const CreateUser = ({ user, profile, initialRole }) => {
  const toast = useToast();
  const [candidateEmail, setCandidateEmail] = useState('');
  const [candidatePassword, setCandidatePassword] = useState('');
  const [candidateName, setCandidateName] = useState('');
  const [role, setRole] = useState(initialRole || 'candidate');
  const [isCreating, setIsCreating] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [exams, setExams] = useState([]);
  const [allottedExamIds, setAllottedExamIds] = useState([]);
  const [createdCredentials, setCreatedCredentials] = useState(null);
  const [copiedField, setCopiedField] = useState(null);

  React.useEffect(() => {
    fetchExams();
  }, []);

  const fetchExams = async () => {
    const { data } = await supabase.from('exams').select('id, title').order('title');
    if (data) setExams(data);
  };

  const isSuperAdmin = user?.email === 'info@harvardlearning.com' || user?.email === 'kabirhaldar4444@gmail.com';

  const generatePassword = () => {
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
    let pass = "";
    for (let i = 0; i < 12; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setCandidatePassword(pass);
  };

  const handleCopyCredentials = (field = 'all') => {
    if (!createdCredentials) return;

    if (field === 'email') {
      navigator.clipboard?.writeText(createdCredentials.email);
      setCopiedField('email');
      toast('Login email copied!', 'success');
      setTimeout(() => setCopiedField(null), 2000);
      return;
    }

    if (field === 'password') {
      navigator.clipboard?.writeText(createdCredentials.password);
      setCopiedField('password');
      toast('Password copied!', 'success');
      setTimeout(() => setCopiedField(null), 2000);
      return;
    }

    const examList = (createdCredentials.allottedExams && createdCredentials.allottedExams.length > 0)
      ? createdCredentials.allottedExams.join(', ')
      : 'General Exams (No specific exam restricted)';

    const fullDetails = `🎓 HARVARD LEARNING — ${createdCredentials.role === 'admin' ? 'STAFF' : 'CANDIDATE'} LOGIN CREDENTIALS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• Name           : ${createdCredentials.name}
• Login Email    : ${createdCredentials.email}
• Password       : ${createdCredentials.password}
• Portal Link    : https://www.harvardlearning.in/login
• Role           : ${createdCredentials.role === 'admin' ? 'Administrator' : 'Student/Candidate'}
• Allotted Exams : ${examList}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Instructions: Please log in using the credentials above.`;

    navigator.clipboard?.writeText(fullDetails);
    setCopiedField('all');
    toast('All account details copied to clipboard!', 'success');
    setTimeout(() => setCopiedField(null), 2500);
  };

  const handleCreateCandidate = async (e) => {
    e.preventDefault();
    setIsCreating(true);

    // Trim values for consistency
    const emailToCreate = candidateEmail.trim().toLowerCase();
    const nameToCreate = candidateName.trim();
    const passwordToCreate = candidatePassword.trim();
    const cleanAllottedExams = role === 'candidate' ? (Array.isArray(allottedExamIds) ? allottedExamIds.filter(Boolean) : []) : [];

    if (!emailToCreate || !nameToCreate || !passwordToCreate) {
      toast('Please fill all required fields.', 'warning');
      setIsCreating(false);
      return;
    }

    try {
      // Create user using PostgreSQL RPC function to bypass email sending & rate limits
      const { data: newUserId, error: createError } = await supabase.rpc('admin_create_user', {
        user_email: emailToCreate,
        user_password: passwordToCreate,
        user_name: nameToCreate,
        user_role: role,
        allotted_exams: cleanAllottedExams
      });

      if (createError) {
        console.error('Failed to register user:', createError);
        throw new Error(createError.message || "Failed to create user account.");
      }

      const selectedExamObjects = exams.filter(e => cleanAllottedExams.includes(e.id));
      const examTitles = selectedExamObjects.map(e => e.title);

      toast(`${role === 'admin' ? 'Administrative' : 'Candidate'} account created successfully!`, 'success');
      setCreatedCredentials({
        name: nameToCreate,
        email: emailToCreate,
        password: passwordToCreate,
        role: role,
        allottedExams: examTitles
      });

      setCandidateEmail('');
      setCandidatePassword('');
      setCandidateName('');
      setAllottedExamIds([]);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="create-user-page w-full flex flex-col items-center">
      <div className="glass-card-saas w-full max-w-4xl p-5 sm:p-8 lg:p-12 relative overflow-hidden group">
        <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity duration-500 pointer-events-none">
          <svg width="120" height="120" fill="currentColor" viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="8.5" cy="7" r="4" /><path d="M20 8v6M23 11h-6" /></svg>
        </div>

        <div className="mb-10 text-center relative z-10">
          <h2 className="text-3xl font-black tracking-tight mb-2 text-[color:var(--text-dark)]">
            {role === 'admin' ? 'Create Staff Access' : 'Create User Account'}
          </h2>
          <p className="text-[color:var(--text-light)] text-sm font-medium">
            {role === 'admin' ? 'Register a new administrative staff member.' : 'Create a new candidate login account.'}
          </p>
        </div>

        <form autoComplete="off" onSubmit={handleCreateCandidate} className="flex flex-col gap-6 relative z-10">
          {/* Role Selection (Only for Super Admin) */}
          {isSuperAdmin && !initialRole && (
            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase tracking-widest ml-2 text-[color:var(--text-light)]">Account Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="input-premium w-full py-4 appearance-none cursor-pointer"
              >
                <option value="candidate">Student/Candidate</option>
                <option value="admin">Staff Administrator</option>
              </select>
            </div>
          )}

          <div className="space-y-2">
            <label className="text-[10px] font-bold uppercase tracking-widest ml-2 text-[color:var(--text-light)]">Email Address</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[color:var(--text-light)]">
                <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
              </div>
              <input
                type="email"
                placeholder="user@harvardlearning.com"
                value={candidateEmail}
                autoComplete="off"
                data-lpignore="true"
                onChange={(e) => setCandidateEmail(e.target.value)}
                required
                className="input-premium w-full py-4 text-[color:var(--text-dark)]"
                style={{ paddingLeft: '3rem' }}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-bold uppercase tracking-widest ml-2 text-[color:var(--text-light)]">Full Name</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[color:var(--text-light)]">
                <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
              </div>
              <input
                type="text"
                placeholder="e.g. John Doe"
                value={candidateName}
                autoComplete="off"
                data-lpignore="true"
                onChange={(e) => setCandidateName(e.target.value)}
                required
                className="input-premium w-full py-4 text-[color:var(--text-dark)]"
                style={{ paddingLeft: '3rem' }}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-bold uppercase tracking-widest ml-2 text-[color:var(--text-light)]">Account Password</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[color:var(--text-light)]">
                <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
              </div>
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Generate a secure password..."
                value={candidatePassword}
                autoComplete="new-password"
                data-lpignore="true"
                onChange={(e) => setCandidatePassword(e.target.value)}
                required
                className="input-premium w-full py-4 text-[color:var(--text-dark)]"
                style={{ paddingLeft: '3rem', paddingRight: '6rem' }}
              />
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center gap-1">
                <button
                  type="button"
                  onClick={generatePassword}
                  className="p-2 rounded-xl hover:bg-white/5 text-[color:var(--text-light)] hover:text-primary-500 transition-colors"
                  title="Generate Password"
                >
                  <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="p-2 rounded-xl hover:bg-white/5 text-[color:var(--text-light)] hover:text-primary-500 transition-colors"
                  title={showPassword ? "Mask Password" : "Reveal Password"}
                >
                  {showPassword ? (
                    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" /></svg>
                  ) : (
                    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                  )}
                </button>
              </div>
            </div>
          </div>

          {role === 'candidate' && (
            <div className="pt-2 relative z-[60]">
              <MultiSelectExams 
                exams={exams}
                selectedIds={allottedExamIds}
                onChange={setAllottedExamIds}
              />
            </div>
          )}

          <div className="pt-6 mt-4 border-t" style={{ borderColor: 'var(--glass-border)' }}>
            <button
              type="submit"
              className="w-full btn-premium !py-4"
              disabled={isCreating}
            >
              {isCreating && <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>}
              {isCreating ? 'Creating...' : `Create ${role === 'admin' ? 'Staff' : 'Student'} Account`}
            </button>
          </div>
        </form>
      </div>

      {/* ── SUCCESS CREATED CREDENTIALS MODAL ── */}
      {createdCredentials && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in" onClick={(e) => { if (e.target === e.currentTarget) setCreatedCredentials(null); }}>
          <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl p-8 border border-slate-200 text-center space-y-6 my-auto animate-scale-up" onClick={(e) => e.stopPropagation()}>
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto text-2xl font-bold shadow-md">
              ✓
            </div>

            <div>
              <h3 className="text-2xl font-bold text-slate-900 font-serif">Account Created!</h3>
              <p className="text-xs text-slate-500 mt-1">The {createdCredentials.role === 'admin' ? 'staff administrator' : 'candidate'} profile is active and ready for login.</p>
            </div>

            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 text-left space-y-3 text-xs">
              <div>
                <span className="text-slate-400 font-bold block text-[10px] uppercase tracking-wider">Full Name</span>
                <span className="font-bold text-slate-800 text-sm">{createdCredentials.name}</span>
              </div>

              <div>
                <span className="text-slate-400 font-bold block text-[10px] uppercase tracking-wider">Login Email</span>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <span className="font-mono font-bold text-indigo-600 text-sm select-all">{createdCredentials.email}</span>
                  <button
                    type="button"
                    onClick={() => handleCopyCredentials('email')}
                    className="px-2.5 py-1 bg-white hover:bg-indigo-50 border border-slate-200 text-indigo-600 rounded-lg text-[10px] font-bold transition-all shadow-sm flex items-center gap-1 active:scale-95 cursor-pointer"
                    title="Copy Email"
                  >
                    {copiedField === 'email' ? '✓ Copied' : '📋 Copy'}
                  </button>
                </div>
              </div>

              <div>
                <span className="text-slate-400 font-bold block text-[10px] uppercase tracking-wider">Generated Password</span>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <span className="font-mono font-bold text-emerald-700 text-sm select-all">{createdCredentials.password}</span>
                  <button
                    type="button"
                    onClick={() => handleCopyCredentials('password')}
                    className="px-2.5 py-1 bg-white hover:bg-emerald-50 border border-slate-200 text-emerald-700 rounded-lg text-[10px] font-bold transition-all shadow-sm flex items-center gap-1 active:scale-95 cursor-pointer"
                    title="Copy Password"
                  >
                    {copiedField === 'password' ? '✓ Copied' : '📋 Copy'}
                  </button>
                </div>
              </div>

              {createdCredentials.allottedExams && createdCredentials.allottedExams.length > 0 && (
                <div>
                  <span className="text-slate-400 font-bold block text-[10px] uppercase tracking-wider mb-1.5">
                    Allotted Examination{createdCredentials.allottedExams.length > 1 ? 's' : ''} ({createdCredentials.allottedExams.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {createdCredentials.allottedExams.map((title, idx) => (
                      <span key={idx} className="bg-slate-900 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg">
                        {title}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <span className="text-slate-400 font-bold block text-[10px] uppercase tracking-wider">Portal Login URL</span>
                <span className="font-mono text-slate-500 text-[11px] block mt-0.5">https://www.harvardlearning.in/login</span>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={() => handleCopyCredentials('all')}
                className={`w-full py-3.5 px-6 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg active:scale-95 cursor-pointer ${
                  copiedField === 'all'
                    ? 'bg-emerald-600 text-white shadow-emerald-500/30'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/25'
                }`}
              >
                <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  {copiedField === 'all' ? (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                  )}
                </svg>
                {copiedField === 'all' ? '✓ Copied All Details to Clipboard!' : '📋 Copy All Details'}
              </button>

              <button
                type="button"
                onClick={() => setCreatedCredentials(null)}
                className="w-full py-3 bg-[#0f172a] hover:bg-[#1e293b] text-white font-black text-xs uppercase tracking-wider rounded-2xl shadow-md transition-all active:scale-95 cursor-pointer"
              >
                Done & Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CreateUser;
