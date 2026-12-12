import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import CreateUser from './CreateUser';
import AdmissionsManagement from './AdmissionsManagement';
import { useToast, useConfirm } from '../common/AlertProvider';
import { normalizeExamTitle } from '../../utils/examScoring';

const TAB_ROUTES = {
  admissions: '/admin/admissions',
  exams: '/admin/exams',
  candidates: '/admin/records',
  staff: '/admin/registry',
};

const AdminDashboard = ({ user, profile, exams, addExam, deleteExam, defaultTab = 'admissions' }) => {
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();
  const isSuperAdmin = user?.email === 'support@harvardlearning.in' || user?.email === 'kabirhaldar4444@gmail.com';
  const [newTitle, setNewTitle] = useState('');
  const [newDuration, setNewDuration] = useState('');
  const [examSearchQuery, setExamSearchQuery] = useState('');
  const [isInitializing, setIsInitializing] = useState(false);

  const activeTab = React.useMemo(() => {
    if (location.pathname === '/admin/exams') return 'exams';
    if (location.pathname === '/admin/records') return 'candidates';
    if (location.pathname === '/admin/registry') return 'staff';
    if (location.pathname === '/admin/admissions') return 'admissions';
    return defaultTab;
  }, [location.pathname, defaultTab]);

  const handleTabChange = (tab) => {
    const target = TAB_ROUTES[tab] || '/admin/admissions';
    if (location.pathname !== target) {
      navigate(target);
    }
  };

  // Smartly sort exams so newly added ones appear at the top
  const sortedExams = React.useMemo(() => {
    if (!Array.isArray(exams)) return [];
    return [...exams].sort((a, b) => {
      if (a.created_at && b.created_at) {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      return 0;
    });
  }, [exams]);

  const filteredExams = React.useMemo(() => {
    const query = examSearchQuery.trim().toLowerCase();
    if (!query) return sortedExams;
    return sortedExams.filter((exam) =>
      String(exam.title || '').toLowerCase().includes(query)
    );
  }, [sortedExams, examSearchQuery]);

  const isDuplicateTitle = React.useMemo(() => {
    const normalizedInput = normalizeExamTitle(newTitle);
    if (!normalizedInput) return false;
    return sortedExams.some((exam) => normalizeExamTitle(exam.title) === normalizedInput);
  }, [newTitle, sortedExams]);

  const handleSubmitExam = async (e) => {
    e.preventDefault();
    if (isInitializing) return;
    const trimmedTitle = newTitle.trim();
    const parsedDuration = parseInt(newDuration, 10);

    if (!trimmedTitle) {
      toast('Please enter an exam title.', 'error');
      return;
    }
    if (!parsedDuration || parsedDuration < 1) {
      toast('Please enter a valid exam duration in minutes.', 'error');
      return;
    }
    if (isDuplicateTitle) {
      toast(`Duplicate exam title: "${trimmedTitle}" already exists. Please use a different title.`, 'error');
      return;
    }

    setIsInitializing(true);
    try {
      const created = await addExam({ title: trimmedTitle, duration: parsedDuration });
      if (created) {
        setNewTitle('');
        setNewDuration('');
      }
    } finally {
      setIsInitializing(false);
    }
  };

  const handleDeleteExam = async (exam) => {
    const confirmed = await confirm({
      title: 'Delete Exam',
      message: `Do you want to delete "${exam.title}"? All questions and submissions linked to this exam will be permanently removed.`,
      type: 'error',
      confirmText: 'Yes, Delete',
      cancelText: 'Cancel'
    });
    if (!confirmed) return;
    await deleteExam(exam.id);
  };

  return (
    <div className="admin-dashboard container-premium min-h-[calc(100dvh-80px)] p-4 sm:p-6 lg:p-10 relative overflow-x-hidden font-sans">
      {/* Background Ambience - Harvard Crimson & Gold */}
      <div className="absolute top-0 -left-12 w-[40rem] h-[40rem] bg-[#A51C30]/5 rounded-full blur-[160px] animate-blob pointer-events-none"></div>
      <div className="absolute top-1/4 -right-12 w-[40rem] h-[40rem] bg-[#C49619]/5 rounded-full blur-[160px] animate-blob animation-delay-2000 pointer-events-none"></div>

      <div className="relative z-10 w-full max-w-[1600px] mx-auto animate-fade-in">
        {/* Header Title */}
        <div className="mb-8 md:mb-12 text-center md:text-left flex flex-col md:flex-row md:items-end justify-between gap-4 md:gap-6 border-b border-slate-200 pb-6 md:pb-8">
          <div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-[#1e293b] mb-2 font-serif">
               Executive Dashboard
            </h1>
            <p className="text-[#A51C30] font-black text-[11px] sm:text-xs uppercase tracking-[0.3em] sm:tracking-[0.4em]">Administrative Intelligence Command</p>
          </div>
        </div>

        {/* Tab Switcher - Academic Registry Style */}
        <div className="flex flex-col md:flex-row justify-center md:justify-start mb-8 md:mb-12">
          <div className="flex p-1.5 sm:p-2 rounded-2xl sm:rounded-[2rem] border bg-white shadow-xl border-slate-100 flex-wrap gap-1.5 sm:gap-2 w-full md:w-auto">
            <button
              type="button"
              onClick={() => handleTabChange('admissions')}
              className={`relative flex-1 sm:flex-initial px-4 sm:px-7 py-3 sm:py-3.5 rounded-xl sm:rounded-[1.5rem] font-black text-[11px] sm:text-xs uppercase tracking-[0.15em] sm:tracking-[0.2em] transition-all duration-300 font-serif ${activeTab === 'admissions' ? 'bg-[#0f172a] text-white shadow-xl shadow-slate-900/20' : 'text-slate-400 hover:text-slate-600'}`}
            >
              Admissions
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('exams')}
              className={`relative flex-1 sm:flex-initial px-4 sm:px-7 py-3 sm:py-3.5 rounded-xl sm:rounded-[1.5rem] font-black text-[11px] sm:text-xs uppercase tracking-[0.15em] sm:tracking-[0.2em] transition-all duration-300 font-serif ${activeTab === 'exams' ? 'bg-[#A51C30] text-white shadow-xl shadow-[#A51C30]/20' : 'text-slate-400 hover:text-slate-600'}`}
            >
              Exams
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('candidates')}
              className={`relative flex-1 sm:flex-initial px-4 sm:px-7 py-3 sm:py-3.5 rounded-xl sm:rounded-[1.5rem] font-black text-[11px] sm:text-xs uppercase tracking-[0.15em] sm:tracking-[0.2em] transition-all duration-300 font-serif ${activeTab === 'candidates' ? 'bg-[#A51C30] text-white shadow-xl shadow-[#A51C30]/20' : 'text-slate-400 hover:text-slate-600'}`}
            >
              Create Records
            </button>

            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => handleTabChange('staff')}
                className={`relative flex-1 sm:flex-initial px-4 sm:px-7 py-3 sm:py-3.5 rounded-xl sm:rounded-[1.5rem] font-black text-[11px] sm:text-xs uppercase tracking-[0.15em] sm:tracking-[0.2em] transition-all duration-300 font-serif ${activeTab === 'staff' ? 'bg-[#A51C30] text-white shadow-xl shadow-[#A51C30]/20' : 'text-slate-400 hover:text-slate-600'}`}
              >
                Master Registry
              </button>
            )}
          </div>
        </div>

        {/* Dynamic Content Views */}
        <div className="transition-all duration-700 relative">
          {activeTab === 'admissions' ? (
            <div className="admissions-tab animate-slide-up">
              <AdmissionsManagement user={user} profile={profile} />
            </div>
          ) : activeTab === 'exams' ? (
            <div className="exams-tab animate-slide-up">
              {/* Creation Module */}
              <div className="glass-card-saas p-6 sm:p-8 lg:p-12 mb-10 md:mb-14 border-t-8 border-t-[#A51C30] relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-12 opacity-[0.03] group-hover:opacity-[0.07] transition-opacity duration-1000 pointer-events-none">
                  <svg width="250" height="250" fill="#A51C30" viewBox="0 0 24 24"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" /></svg>
                </div>

                <div className="mb-6 md:mb-8">
                  <h3 className="text-2xl sm:text-3xl font-black tracking-tight text-[#1e293b] font-serif mb-1.5">
                    Initialize Assessment
                  </h3>
                  <p className="text-slate-400 text-sm font-medium">Deploy new examinations to the exams registry.</p>
                </div>

                <form onSubmit={handleSubmitExam} className="grid grid-cols-1 md:grid-cols-12 gap-5 md:gap-6 items-end relative z-10">
                  <div className="md:col-span-6 space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-[0.3em] ml-2 text-slate-400">Evaluation Title</label>
                    <input
                      type="text"
                      placeholder="e.g. Theoretical Physics Final Examination"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      className={`input-premium w-full !bg-white shadow-sm ${isDuplicateTitle ? '!border-amber-500 ring-2 ring-amber-500/20' : ''}`}
                    />
                    {isDuplicateTitle && (
                      <p className="text-xs font-bold text-amber-600 ml-2">
                        An exam with this exact name already exists in the registry.
                      </p>
                    )}
                  </div>
                  <div className="md:col-span-3 space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-[0.3em] ml-2 text-slate-400">Duration (Minutes)</label>
                    <input
                      type="number"
                      placeholder="60"
                      value={newDuration}
                      min="1"
                      onChange={(e) => setNewDuration(e.target.value)}
                      className="input-premium w-full !bg-white shadow-sm"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <button type="submit" disabled={isInitializing} className="w-full btn-premium disabled:opacity-60 disabled:cursor-not-allowed">
                      {isInitializing ? 'Initializing...' : 'Initialize'}
                      <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24"><path d="M12 4.5v15m7.5-7.5h-15" /></svg>
                    </button>
                  </div>
                </form>
              </div>

              {/* Grid Module */}
              <div className="exam-list">
                <div className="mb-8 pb-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3 flex-wrap">
                    <h3 className="text-2xl sm:text-3xl font-black tracking-tight text-[#1e293b] font-serif">Exams Registry</h3>
                    <span className="text-[10px] font-black bg-[#A51C30]/10 text-[#A51C30] px-3.5 py-1.5 rounded-full uppercase tracking-widest">
                      {filteredExams.length} {examSearchQuery ? 'Matching' : 'Total'}
                    </span>
                  </div>

                  {/* Exam Search Input */}
                  <div className="relative group w-full sm:w-80 md:w-96">
                    <span className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#A51C30] transition-colors pointer-events-none">
                      <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                    </span>
                    <input
                      type="text"
                      placeholder="Search added exams..."
                      value={examSearchQuery}
                      onChange={(e) => setExamSearchQuery(e.target.value)}
                      className="input-premium !rounded-full !pl-12 !pr-11 !py-3 w-full !bg-white shadow-sm"
                    />
                    {examSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setExamSearchQuery('')}
                        aria-label="Clear exam search"
                        className="absolute right-4 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-xs font-bold"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 lg:gap-7">
                  {filteredExams.length === 0 ? (
                    <div className="col-span-full py-20 px-6 flex flex-col items-center justify-center bg-white rounded-[2.5rem] border-2 border-dashed border-slate-100 text-center">
                      <div className="w-16 h-16 rounded-full bg-slate-50 flex items-center justify-center text-slate-300 mb-5">
                        <svg width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24"><path d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18c-2.305 0-4.408.867-6 2.292m0-14.25v14.25" /></svg>
                      </div>
                      {examSearchQuery ? (
                        <>
                          <p className="text-slate-500 font-serif text-xl">No exams found matching "{examSearchQuery}"</p>
                          <button
                            type="button"
                            onClick={() => setExamSearchQuery('')}
                            className="mt-4 text-xs font-black uppercase tracking-[0.25em] text-[#A51C30] border-b border-[#A51C30]"
                          >
                            Clear Search
                          </button>
                        </>
                      ) : (
                        <>
                          <p className="text-slate-400 font-serif text-xl">The exams registry is currently vacant.</p>
                          <p className="text-slate-300 font-black text-[9px] uppercase tracking-[0.4em] mt-2">Initialize an evaluation above to begin.</p>
                        </>
                      )}
                    </div>
                  ) : (
                    filteredExams.map((exam, i) => (
                      <div key={exam.id} className="group relative bg-white p-6 sm:p-7 rounded-[2rem] shadow-xl border border-slate-100 hover:border-[#A51C30]/20 hover:shadow-2xl transition-all duration-500 h-full flex flex-col overflow-hidden" style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>
                        {/* Decorative Corner */}
                        <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-[#A51C30]/5 to-transparent rounded-bl-[5rem] group-hover:from-[#C49619]/10 transition-colors duration-700 pointer-events-none"></div>

                        <div className="flex-1 relative z-10">
                          <div className="w-12 h-12 rounded-2xl bg-[#A51C30] flex items-center justify-center text-white mb-5 shadow-xl shadow-[#A51C30]/30 group-hover:scale-105 transition-all duration-500">
                            <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18c-2.305 0-4.408.867-6 2.292m0-14.25v14.25" /></svg>
                          </div>
                          <h4 className="text-lg sm:text-xl font-black mb-3 text-[#1e293b] font-serif group-hover:text-[#A51C30] transition-colors leading-snug break-words">{exam.title}</h4>
                          <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 rounded-full w-fit mb-6">
                             <svg width="14" height="14" fill="none" stroke="#A51C30" strokeWidth="3" viewBox="0 0 24 24"><path d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                             <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{exam.duration} Min Session</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 pt-5 border-t border-slate-100 relative z-10">
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/exams/${exam.id}/questions`)}
                            className="bg-slate-900 hover:bg-[#A51C30] text-white text-[10px] font-black uppercase tracking-widest py-3 px-2 rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-lg active:scale-95"
                          >
                            Intelligence
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteExam(exam)}
                            className="bg-white hover:bg-rose-50 text-rose-500 border border-rose-200 text-[10px] font-black uppercase tracking-widest py-3 px-2 rounded-xl flex items-center justify-center gap-1.5 transition-all active:scale-95"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : activeTab === 'candidates' ? (
            <div className="candidates-tab animate-slide-up">
              <CreateUser user={user} profile={profile} />
            </div>
          ) : (
            <div className="staff-tab animate-slide-up">
              <div className="bg-white p-6 sm:p-10 lg:p-14 rounded-[2.5rem] sm:rounded-[3.5rem] shadow-2xl border border-slate-100 border-t-8 border-t-[#C49619]">
                <div className="mb-8 md:mb-12">
                  <h3 className="text-2xl sm:text-4xl font-black mb-3 text-[#1e293b] font-serif">
                    Master Registry Access
                  </h3>
                  <p className="text-slate-400 font-medium text-base sm:text-lg max-w-3xl">As a Master Administrator, you possess the authority to initialize administrative credentials for collegiate personnel.</p>
                </div>
                <CreateUser user={user} profile={profile} initialRole="admin" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
