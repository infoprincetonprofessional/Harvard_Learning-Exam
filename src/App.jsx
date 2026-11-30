import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation, useParams } from 'react-router-dom';
import Header from './components/common/Header';
import AdminDashboard from './components/admin/AdminDashboard';
import ManageQuestions from './components/admin/ManageQuestions';
import CandidateDashboard from './components/candidate/CandidateDashboard';
import ExamPortal from './components/candidate/ExamPortal';
import Login from './pages/Login';
import Profile from './pages/Profile';
import Users from './pages/admin/Users';
import CreateUser from './components/admin/CreateUser';
import EditUser from './components/admin/EditUser';
import ServiceDelivery from './pages/admin/ServiceDelivery';
import CompleteProfile from './pages/candidate/CompleteProfile';
import TermsAndConditions from './pages/TermsAndConditions';
import MasterRecovery from './pages/MasterRecovery';
import ResetPassword from './pages/ResetPassword';
import Admission from './pages/Admission';
import supabase from './utils/supabase';
import { useToast } from './components/common/AlertProvider';
import { normalizeExamTitle } from './utils/examScoring';
import './index.css';

function useResolvedExam(examId, exams) {
  const [fetchedResult, setFetchedResult] = useState({ examId: null, exam: null });

  const matchedExam = React.useMemo(
    () => (Array.isArray(exams) ? exams.find((e) => String(e.id) === String(examId)) : null),
    [exams, examId]
  );

  useEffect(() => {
    if (matchedExam || !examId) return;
    let cancelled = false;
    supabase
      .from('exams')
      .select('*')
      .eq('id', examId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) {
          setFetchedResult({ examId, exam: data || null });
        }
      });
    return () => { cancelled = true; };
  }, [examId, matchedExam]);

  const resolving = !matchedExam && !!examId && fetchedResult.examId !== examId;
  const resolvedExam = matchedExam || (fetchedResult.examId === examId ? fetchedResult.exam : null);
  return { exam: resolvedExam, resolving };
}

function ManageQuestionsRoute({ exams, onRefresh }) {
  const { examId } = useParams();
  const navigate = useNavigate();
  const { exam, resolving } = useResolvedExam(examId, exams);

  if (resolving) {
    return (
      <div className="min-h-[60dvh] flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-[#A51C30] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="min-h-[60dvh] flex flex-col items-center justify-center gap-4 px-4 text-center">
        <h2 className="text-2xl font-black text-[#1e293b] font-serif">Examination Not Found</h2>
        <button
          type="button"
          onClick={() => navigate('/admin/exams')}
          className="btn-premium !py-3 !px-6"
        >
          Back to Exams
        </button>
      </div>
    );
  }

  return (
    <ManageQuestions
      exam={exam}
      onBack={() => {
        onRefresh?.();
        navigate('/admin/exams');
      }}
    />
  );
}

function ExamPortalRoute({ exams, submitSignal, exitSignal, user, profile, onResetSignals }) {
  const { examId } = useParams();
  const navigate = useNavigate();
  const { exam, resolving } = useResolvedExam(examId, exams);

  if (resolving) {
    return (
      <div className="min-h-[60dvh] flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-[#A51C30] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="min-h-[60dvh] flex flex-col items-center justify-center gap-4 px-4 text-center">
        <h2 className="text-2xl font-black text-[#1e293b] font-serif">Assessment Not Found</h2>
        <button
          type="button"
          onClick={() => {
            onResetSignals?.();
            navigate('/');
          }}
          className="btn-premium !py-3 !px-6"
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <ExamPortal
      key={exam.id}
      exam={exam}
      onFinish={() => {
        onResetSignals?.();
        navigate('/');
      }}
      submitSignal={submitSignal}
      exitSignal={exitSignal}
      user={user}
      profile={profile}
    />
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const validateUser = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }

      const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (error || !profile) {
        console.error('Session validation failed:', error);
        await supabase.auth.signOut();
        setUser(null);
        setProfile(null);
      } else {
        // Auto-complete candidate profile: Candidate already completed KYC in Admission portal
        if (profile.role === 'candidate' && (!profile.profile_completed || !profile.profile_photo_url || !profile.address)) {
          try {
            const localAdmissions = JSON.parse(localStorage.getItem('harvard_admissions') || '[]');
            const match = localAdmissions.find(a => 
              a.email && profile.email && a.email.trim().toLowerCase() === profile.email.trim().toLowerCase()
            );

            const updatePayload = { 
              profile_completed: true,
              disclaimer_accepted: true 
            };

            if (match) {
              const combinedAddress = [
                match.address,
                match.city,
                match.state ? `${match.state}${match.pincode ? ' - ' + match.pincode : ''}` : match.pincode
              ].filter(Boolean).join(', ');

              if (!profile.address && (combinedAddress || match.address)) updatePayload.address = combinedAddress || match.address;
              if (!profile.profile_photo_url && (match.profile_photo_url || match.video_url)) updatePayload.profile_photo_url = match.profile_photo_url || match.video_url;
              if (!profile.video_url && match.video_url) updatePayload.video_url = match.video_url;
              if (!profile.aadhaar_front_url && match.aadhaar_front_url) updatePayload.aadhaar_front_url = match.aadhaar_front_url;
              if (!profile.aadhaar_back_url && match.aadhaar_back_url) updatePayload.aadhaar_back_url = match.aadhaar_back_url;
              if (!profile.pan_url && match.pan_url) updatePayload.pan_url = match.pan_url;
              if (!profile.signature_url && match.signature_url) updatePayload.signature_url = match.signature_url;
              if (!profile.ip_address && match.ip_address) updatePayload.ip_address = match.ip_address;
            }

            await supabase.from('profiles').update(updatePayload).eq('id', user.id);
            Object.assign(profile, updatePayload);
          } catch (healErr) {
            console.warn('Candidate profile auto-completion notice:', healErr);
            profile.profile_completed = true;
          }
        }

        if (!sessionStorage.getItem('hl_portal_entry_time')) {
          sessionStorage.setItem('hl_portal_entry_time', Date.now().toString());
        }
        if (!localStorage.getItem('hl_portal_login_time')) {
          localStorage.setItem('hl_portal_login_time', Date.now().toString());
        }

        setUser(user);
        setProfile(profile);
      }
    } catch (err) {
      console.error('Auth Guard Exception:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    validateUser();

    // REALTIME: Listen for profile changes (exam allotment, role changes, etc.)
    const profileSubscription = supabase
      .channel('profile-updates')
      .on('postgres_changes', { 
        event: 'UPDATE', 
        schema: 'public', 
        table: 'profiles',
        filter: `id=eq.${user?.id}`
      }, (payload) => {
        setProfile(payload.new);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(profileSubscription);
    };
  }, [user?.id]);

  const checkAuth = () => validateUser();

  useEffect(() => {
    if (user) fetchExams();
  }, [user, profile?.profile_completed]);

  const fetchExams = async () => {
    try {
      const { data, error } = await supabase
        .from('exams')
        .select('*')
        .order('created_at', { ascending: false });
      if (data) {
        // Smart sort ensuring newest evaluations always appear at the top
        const sorted = [...data].sort((a, b) => {
          if (a.created_at && b.created_at) {
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
          }
          return 0;
        });
        setExams(sorted);
      }
      if (error) console.error('Fetch Exams Error:', error);
    } catch (err) {
      console.error('Fetch Exams Exception:', err);
    }
  };

  const addExam = async (newExam) => {
    try {
      const trimmedTitle = String(newExam?.title || '').trim();
      const normalizedTarget = normalizeExamTitle(trimmedTitle);
      if (!trimmedTitle) {
        toast('Please enter an exam title.', 'warning');
        return false;
      }

      // Check both local state and live database to block duplicate exam names
      const localDup = exams.some((ex) => normalizeExamTitle(ex.title) === normalizedTarget);
      if (localDup) {
        toast(`An exam named "${trimmedTitle}" already exists. Please use a unique exam title.`, 'warning');
        return false;
      }

      const { data: existingExams, error: lookupError } = await supabase
        .from('exams')
        .select('id, title');
      if (!lookupError && Array.isArray(existingExams)) {
        const dbDup = existingExams.some((ex) => normalizeExamTitle(ex.title) === normalizedTarget);
        if (dbDup) {
          toast(`An exam named "${trimmedTitle}" already exists. Please use a unique exam title.`, 'warning');
          fetchExams();
          return false;
        }
      }

      const { data, error } = await supabase
        .from('exams')
        .insert([{ ...newExam, title: trimmedTitle }])
        .select();
      
      if (error) {
        console.error('Add Exam Error:', error);
        toast(`Error creating exam: ${error.message}`, 'error');
        return false;
      }

      if (data && data.length > 0) {
        toast('New examination session created successfully', 'success');
        // Optimistically prepend newly created exam at the very top of the list
        setExams((prev) => [data[0], ...prev.filter((e) => e.id !== data[0].id)]);
        fetchExams();
        return true;
      }
      return false;
    } catch (err) {
      console.error('Add Exam Exception:', err);
      toast('Failed to reach the database. Please try again.', 'error');
      return false;
    }
  };

  const deleteExam = async (id) => {
    try {
      const { error } = await supabase.from('exams').delete().eq('id', id);
      if (error) {
        toast(`Error deleting exam: ${error.message}`, 'error');
        return false;
      } else {
        toast('Exam session deleted permanently', 'success');
        setExams((prev) => prev.filter((e) => e.id !== id));
        fetchExams();
        return true;
      }
    } catch (err) {
      console.error('Delete Exam Exception:', err);
      toast('Failed to delete exam. Connection issue.', 'error');
      return false;
    }
  };

  const handleLogout = async () => {
    sessionStorage.removeItem('hl_portal_entry_time');
    localStorage.removeItem('hl_portal_login_time');
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    navigate('/login');
  };

  const [submitSignal, setSubmitSignal] = useState(0);
  const [exitSignal, setExitSignal] = useState(0);

  const resetExamSignals = () => {
    setSubmitSignal(0);
    setExitSignal(0);
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'light');
    localStorage.setItem('theme', 'light');
  }, []);

  const isLoginRoute = location.pathname === '/login' || 
                       location.pathname === '/admission' || 
                       location.pathname === '/complete-profile' || 
                       location.pathname === '/master-recovery' || 
                       location.pathname === '/reset-password';
  const isExamRoute = location.pathname.startsWith('/exam/');
  const isExamQuestionsRoute = /^\/exam\/[^/]+\/questions/.test(location.pathname);

  if (loading) return (
    <div className="min-h-screen min-h-[100dvh] flex items-center justify-center bg-slate-950 text-white font-sans">
      <div className="w-12 h-12 border-4 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
    </div>
  );

  return (
    <div className="premium-container relative min-h-screen min-h-[100dvh]">
      {!isLoginRoute && (
        <Header 
          isAdmin={profile?.role === 'admin'} 
          isCandidate={profile?.role === 'candidate'}
          isExamActive={isExamRoute}
          isExamSession={isExamQuestionsRoute}
          onLogout={handleLogout}
          onSubmitExam={() => setSubmitSignal(prev => prev + 1)}
          onExitExam={() => setExitSignal(prev => prev + 1)}
        />
      )}
      <main className={isLoginRoute ? 'p-0 max-w-none' : ''}>
        <Routes>
          <Route path="/admission" element={<Admission />} />
          <Route path="/login" element={
            user ? (
              !loading && !profile ? (
                <div className="flex flex-col items-center justify-center min-h-[80vh] gap-6 text-center px-4 animate-fade-in">
                  <h2 className="text-4xl font-black text-red-500 tracking-tight">Profile Not Found</h2>
                  <p className="text-slate-400 max-w-md">Your account exists but we couldn't find your profile details.</p>
                  <button onClick={handleLogout} className="bg-white/10 hover:bg-white/20 text-white px-8 py-3 rounded-full font-bold transition-all">Back to Login</button>
                </div>
              ) : (
                profile?.role === 'admin' ? <Navigate to="/admin/admissions" /> : <Navigate to="/" />
              )
            ) : <Login onLoginSuccess={checkAuth} />
          } />
          
          <Route path="/" element={
            !user ? <Navigate to="/login" /> :
            profile?.role === 'candidate' ? (
              <CandidateDashboard
                exams={exams}
                onStartExam={(exam) => {
                  resetExamSignals();
                  navigate(`/exam/${exam.id}`);
                }}
                profile={profile}
                user={user}
              />
            ) : profile?.role === 'admin' ? <Navigate to="/admin/admissions" /> : (
              <div className="flex flex-col items-center justify-center min-h-[80vh] gap-6 text-center px-4 animate-fade-in">
                <h2 className="text-4xl font-black text-red-500 tracking-tight">Identity Mismatch</h2>
                <p className="text-slate-400 max-w-md">We found your account but your profile details are missing or corrupted.</p>
                <button onClick={handleLogout} className="bg-white/10 hover:bg-white/20 text-white px-8 py-3 rounded-full font-bold transition-all">Sign Out & Retry</button>
              </div>
            )
          } />

          <Route path="/exam/:examId" element={
            !user ? <Navigate to="/login" /> :
            profile?.role === 'candidate' ? (
              <ExamPortalRoute
                exams={exams}
                submitSignal={submitSignal}
                exitSignal={exitSignal}
                user={user}
                profile={profile}
                onResetSignals={resetExamSignals}
              />
            ) : <Navigate to="/admin/admissions" />
          } />

          <Route path="/exam/:examId/questions" element={
            !user ? <Navigate to="/login" /> :
            profile?.role === 'candidate' ? (
              <ExamPortalRoute
                exams={exams}
                submitSignal={submitSignal}
                exitSignal={exitSignal}
                user={user}
                profile={profile}
                onResetSignals={resetExamSignals}
              />
            ) : <Navigate to="/admin/admissions" />
          } />

          <Route path="/complete-profile" element={
            profile?.role === 'candidate' ? (
              <Navigate to="/" replace />
            ) : <Navigate to="/login" />
          } />

          <Route path="/profile" element={
            profile?.role === 'candidate' ? (
              <Profile profile={profile} />
            ) : <Navigate to="/login" />
          } />
          <Route path="/admin" element={
            profile?.role === 'admin' ? (
              <AdminDashboard user={user} profile={profile} exams={exams} addExam={addExam} deleteExam={deleteExam} onRefresh={fetchExams} defaultTab="admissions" />
            ) : <Navigate to="/login" />
          } />

          <Route path="/admin/admissions" element={
            profile?.role === 'admin' ? (
              <AdminDashboard user={user} profile={profile} exams={exams} addExam={addExam} deleteExam={deleteExam} onRefresh={fetchExams} defaultTab="admissions" />
            ) : <Navigate to="/login" />
          } />

          <Route path="/admin/exams" element={
            profile?.role === 'admin' ? (
              <AdminDashboard user={user} profile={profile} exams={exams} addExam={addExam} deleteExam={deleteExam} onRefresh={fetchExams} defaultTab="exams" />
            ) : <Navigate to="/login" />
          } />

          <Route path="/admin/exams/:examId/questions" element={
            profile?.role === 'admin' ? (
              <ManageQuestionsRoute exams={exams} onRefresh={fetchExams} />
            ) : <Navigate to="/login" />
          } />

          <Route path="/admin/records" element={
            profile?.role === 'admin' ? (
              <AdminDashboard user={user} profile={profile} exams={exams} addExam={addExam} deleteExam={deleteExam} onRefresh={fetchExams} defaultTab="candidates" />
            ) : <Navigate to="/login" />
          } />

          <Route path="/admin/registry" element={
            profile?.role === 'admin' ? (
              <AdminDashboard user={user} profile={profile} exams={exams} addExam={addExam} deleteExam={deleteExam} onRefresh={fetchExams} defaultTab="staff" />
            ) : <Navigate to="/login" />
          } />

          <Route path="/admin/users" element={
            profile?.role === 'admin' ? (
              <Users user={user} profile={profile} />
            ) : <Navigate to="/login" />
          } />

          <Route path="/admin/users/new" element={
            profile?.role === 'admin' ? (
              <CreateUser user={user} profile={profile} />
            ) : <Navigate to="/login" />
          } />

          <Route path="/admin/users/edit/:id" element={
            profile?.role === 'admin' ? (
              <EditUser user={user} profile={profile} />
            ) : <Navigate to="/login" />
          } />

          <Route path="/admin/service-delivery" element={
            profile?.role === 'admin' ? (
              <ServiceDelivery user={user} profile={profile} />
            ) : <Navigate to="/login" />
          } />
          
          <Route path="/terms" element={<TermsAndConditions />} />
          <Route path="/master-recovery" element={<MasterRecovery />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>

    </div>
  );
}

export default App;
