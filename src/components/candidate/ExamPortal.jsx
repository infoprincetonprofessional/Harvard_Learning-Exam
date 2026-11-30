import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import supabase from '../../utils/supabase';
import { useToast } from '../common/AlertProvider';
import { calculateExamScore } from '../../utils/examScoring';

// Format date: e.g. "30 Oct 2026, 7:00:54 pm"
const formatAuditTimestamp = (dateInput) => {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (isNaN(d.getTime())) return new Date().toLocaleString();
  const day = d.getDate();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[d.getMonth()];
  const year = d.getFullYear();

  let hours = d.getHours();
  const minutes = d.getMinutes().toString().padStart(2, '0');
  const seconds = d.getSeconds().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'pm' : 'am';
  hours = hours % 12 || 12;

  return `${day} ${month} ${year}, ${hours}:${minutes}:${seconds} ${ampm}`;
};

// Format duration: e.g. "30 sec" or "19 sec" or "2 min 15 sec"
const formatDurationHuman = (ms) => {
  if (ms < 0) ms = 0;
  const totalSeconds = Math.max(1, Math.round(ms / 1000));
  if (totalSeconds < 60) {
    return `${totalSeconds} sec`;
  }
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts = [];
  if (hours > 0) parts.push(`${hours} hr${hours > 1 ? 's' : ''}`);
  if (minutes > 0) parts.push(`${minutes} min`);
  if (seconds > 0 || parts.length === 0) parts.push(`${seconds} sec`);
  return parts.join(' ');
};

const ExamPortal = ({ exam, onFinish, submitSignal, exitSignal, user: propUser, profile: propProfile }) => {
  const toast = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const initialDurationSeconds = Math.max(1, Number(exam?.duration) || 60) * 60;
  const [questions, setQuestions] = useState([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [timeLeft, setTimeLeft] = useState(initialDurationSeconds);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isReEntry, setIsReEntry] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [timeExpired, setTimeExpired] = useState(false);
  const hasAcceptedDeclaration = location.pathname.endsWith('/questions');
  const [acceptedCheckbox, setAcceptedCheckbox] = useState(hasAcceptedDeclaration);

  // Timelines and Session Audit Refs
  const examStartTimeRef = React.useRef(Date.now());
  const hasSentAuditRef = React.useRef(false);
  const isSubmittingRef = React.useRef(false);
  const capturedIpRef = React.useRef(propProfile?.ip_address || '49.15.229.67');

  // New states for tracking progress
  const [visitedQuestions, setVisitedQuestions] = useState(new Set([0]));
  const [reviewedQuestions, setReviewedQuestions] = useState(new Set());

  // Capture real IP address for audit report
  useEffect(() => {
    const fetchIp = async () => {
      if (propProfile?.ip_address && propProfile.ip_address !== '0.0.0.0') {
        capturedIpRef.current = propProfile.ip_address;
        return;
      }
      try {
        const res = await fetch('https://api4.ipify.org?format=json');
        const data = await res.json();
        if (data && data.ip) {
          capturedIpRef.current = data.ip;
        }
      } catch (e) {
        try {
          const res2 = await fetch('https://api.ipify.org?format=json');
          const data2 = await res2.json();
          if (data2 && data2.ip) capturedIpRef.current = data2.ip;
        } catch (err) {}
      }
    };
    fetchIp();
  }, [propProfile?.ip_address]);

  const answersRef = React.useRef(answers);
  const visitedQuestionsRef = React.useRef(visitedQuestions);
  const reviewedQuestionsRef = React.useRef(reviewedQuestions);
  useEffect(() => {
    answersRef.current = answers;
    visitedQuestionsRef.current = visitedQuestions;
    reviewedQuestionsRef.current = reviewedQuestions;
    // Save answers and index to localStorage
    if (exam?.id) {
      localStorage.setItem(`exam_progress_${exam.id}`, JSON.stringify({
        answers,
        currentQuestionIndex,
        timeLeft,
        visitedQuestions: Array.from(visitedQuestions),
        reviewedQuestions: Array.from(reviewedQuestions)
      }));
    }
  }, [answers, currentQuestionIndex, timeLeft, exam.id, visitedQuestions, reviewedQuestions]);

  const [confirmedSignal, setConfirmedSignal] = useState(0);
  const [confirmedExitSignal, setConfirmedExitSignal] = useState(0);

  useEffect(() => {
    if (hasAcceptedDeclaration && submitSignal > 0 && submitSignal !== confirmedSignal && !isSubmitted) {
      setShowConfirm(true);
      setConfirmedSignal(submitSignal);
    }
  }, [submitSignal, hasAcceptedDeclaration]);

  // Handle header or parent exit signal ("Go Back" clicked)
  useEffect(() => {
    if (exitSignal > 0 && exitSignal !== confirmedExitSignal && !isSubmitted) {
      setConfirmedExitSignal(exitSignal);
      if (!hasAcceptedDeclaration) {
        onFinish();
      } else {
        setShowExitConfirm(true);
      }
    }
  }, [exitSignal, hasAcceptedDeclaration]);

  // Core function to dispatch Candidate Exam Session Audit Report via Web3Forms
  const sendAuditReportEmail = async (exitCondition = "Exam Submitted Successfully by Candidate", isUnload = false) => {
    if (hasSentAuditRef.current) return;
    hasSentAuditRef.current = true;

    try {
      const portalExitTimeMs = Date.now();
      const rawEntryTime = sessionStorage.getItem('hl_portal_entry_time') || localStorage.getItem('hl_portal_login_time');
      const portalEntryTimeMs = rawEntryTime ? parseInt(rawEntryTime, 10) : examStartTimeRef.current;
      
      const totalTimePortalMs = Math.max(1000, portalExitTimeMs - portalEntryTimeMs);
      const timeSpentExamMs = Math.max(1000, portalExitTimeMs - examStartTimeRef.current);

      const totalTimeHuman = formatDurationHuman(totalTimePortalMs);
      const timeSpentExamHuman = formatDurationHuman(timeSpentExamMs);

      const portalEntryFormatted = formatAuditTimestamp(portalEntryTimeMs);
      const portalExitFormatted = formatAuditTimestamp(portalExitTimeMs);

      const candidateEmail = propProfile?.email || propUser?.email || 'scholar@harvardlearning.in';
      const candidateName = propProfile?.full_name || propUser?.user_metadata?.full_name || candidateEmail;
      const candidateIp = capturedIpRef.current && capturedIpRef.current !== 'Fetching...' ? capturedIpRef.current : (propProfile?.ip_address || '49.15.229.67');

      const auditMessage = `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CANDIDATE EXAM SESSION AUDIT REPORT
[STRICTLY CONFIDENTIAL — FOR ADMIN ONLY]
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

CANDIDATE DETAILS:
• Full Name: ${candidateName}
• Email Address: ${candidateEmail}
• IP Address: ${candidateIp}

EXAM INFORMATION:
• Exam Title: ${exam.title || 'Certificate in Project Coordination'}
• Allowed Exam Duration: ${exam.duration || 60} Minutes

PORTAL & EXAM DURATION TIMELINES:
• Portal Entry / Login Time: ${portalEntryFormatted}
• Portal Exit / Stop Time: ${portalExitFormatted}
• Total Time Used in Portal: ${totalTimeHuman}
• Time Spent on Exam Screen: ${timeSpentExamHuman}

EXIT CIRCUMSTANCE:
• Trigger Condition: ${exitCondition}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Automated Security Tracking System • Harvard Learning Portal
Website: https://www.harvardlearning.in`;

      const web3Key = import.meta.env.VITE_WEB3FORMS_ACCESS_KEY || '8fbf8c09-a0b5-416f-bb5d-e12afafdd1e2';

      const formData = new FormData();
      formData.append('access_key', web3Key);
      formData.append('subject', `Exam Session Ended — ${candidateEmail} (${totalTimeHuman})`);
      formData.append('from_name', 'Harvard Learning Examination Audit');
      formData.append('name', candidateName);
      formData.append('email', candidateEmail);
      formData.append('message', auditMessage);
      formData.append('candidate_name', candidateName);
      formData.append('candidate_email', candidateEmail);
      formData.append('candidate_ip', candidateIp);
      formData.append('exam_title', exam.title || 'Examination');
      formData.append('exit_condition', exitCondition);
      formData.append('portal_time_used', totalTimeHuman);
      formData.append('exam_screen_time', timeSpentExamHuman);

      // fetch with keepalive: true ensures completion even if window is closing
      await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        body: formData,
        keepalive: true
      });
      console.log('Web3Forms Notice: Exam audit report dispatched successfully!');
    } catch (auditErr) {
      console.warn('Web3Forms Exam Audit Error:', auditErr);
    }
  };

  // Browser Close / Refresh and Offline Interruption Listeners
  useEffect(() => {
    const handleOffline = () => {
      if (!isSubmitted && !hasSentAuditRef.current) {
        sendAuditReportEmail("Internet Network Connectivity Disrupted / Connection Lost During Examination");
        toast("Internet connection lost. Your examination session audit has been logged.", "warning");
      }
    };

    const handleBeforeUnload = () => {
      if (!isSubmitted && !hasSentAuditRef.current) {
        sendAuditReportEmail("Candidate Closed Browser Tab / Window or Refreshed Exam Page During Examination", true);
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
    };
  }, [isSubmitted]);

  useEffect(() => {
    // Load persisted state safely on mount (iOS private browsing / corrupted cache safe)
    try {
      const savedProgress = localStorage.getItem(`exam_progress_${exam.id}`);
      if (savedProgress) {
        const parsed = JSON.parse(savedProgress);
        if (parsed?.answers && typeof parsed.answers === 'object') {
          answersRef.current = parsed.answers;
          setAnswers(parsed.answers);
        }
        if (typeof parsed?.currentQuestionIndex === 'number' && parsed.currentQuestionIndex >= 0) {
          setCurrentQuestionIndex(parsed.currentQuestionIndex);
        }
        if (typeof parsed?.timeLeft === 'number' && parsed.timeLeft > 0) {
          setTimeLeft(parsed.timeLeft);
        }
        if (Array.isArray(parsed?.visitedQuestions)) {
          const restoredVisited = new Set(parsed.visitedQuestions);
          visitedQuestionsRef.current = restoredVisited;
          setVisitedQuestions(restoredVisited);
        }
        if (Array.isArray(parsed?.reviewedQuestions)) {
          const restoredReviewed = new Set(parsed.reviewedQuestions);
          reviewedQuestionsRef.current = restoredReviewed;
          setReviewedQuestions(restoredReviewed);
        }
      }
    } catch (storageErr) {
      console.warn('Exam progress restore notice:', storageErr);
    }
    fetchQuestions();
  }, [exam.id]);

  const fetchQuestions = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // 1. Check if already submitted (use maybeSingle to avoid 406 on 0 rows)
      const { data: existingSub } = await supabase
        .from('submissions')
        .select('id')
        .eq('user_id', user.id)
        .eq('exam_id', exam.id)
        .maybeSingle();

      if (existingSub) {
        setIsSubmitted(true);
        setIsReEntry(true);
        setLoading(false);
        return;
      }

      // 2. Fetch questions in consistent deterministic order matching admin breakdown
      const { data, error } = await supabase
        .from('questions')
        .select('*')
        .eq('exam_id', exam.id)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true });

      if (data && data.length > 0) {
        setQuestions(data);
      } else {
        setQuestions([]);
        if (error) {
          toast('Database access error: ' + error.message, 'error');
        }
      }
    } catch (err) {
      console.error('Error in ExamPortal init:', err);
      toast('Failed to load examination questions.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isSubmitted || !hasAcceptedDeclaration || loading || questions.length === 0) return;

    if (timeLeft <= 0) {
      // Time is up! Automatic submission
      setTimeExpired(true);
      setShowConfirm(true);
      const autoSubmitTimer = setTimeout(() => {
        if (!isSubmitted && !isSubmittingRef.current) {
          setShowConfirm(false);
          handleSubmitWithAnswers(answersRef.current, "Temporal Expiration — Allocated Exam Duration Expired (Auto-Submitted)");
        }
      }, 3000);
      return () => clearTimeout(autoSubmitTimer);
    }

    const timer = setInterval(() => {
      setTimeLeft(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [timeLeft, isSubmitted, hasAcceptedDeclaration, loading, questions.length]);

  const formatTime = (seconds) => {
    const safeSeconds = Math.max(0, Number(seconds) || 0);
    const mins = Math.floor(safeSeconds / 60);
    const secs = safeSeconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const handleOptionSelect = (optionIdx) => {
    const nextAnswers = { ...answersRef.current, [currentQuestionIndex]: optionIdx };
    answersRef.current = nextAnswers;
    setAnswers(nextAnswers);
  };

  const toggleReview = () => {
    const newReviewed = new Set(reviewedQuestionsRef.current);
    if (newReviewed.has(currentQuestionIndex)) {
      newReviewed.delete(currentQuestionIndex);
    } else {
      newReviewed.add(currentQuestionIndex);
    }
    reviewedQuestionsRef.current = newReviewed;
    setReviewedQuestions(newReviewed);
  };

  const handleNext = () => {
    if (currentQuestionIndex < questions.length - 1) {
      const nextIdx = currentQuestionIndex + 1;
      setCurrentQuestionIndex(nextIdx);
      const nextVisited = new Set(visitedQuestionsRef.current);
      nextVisited.add(nextIdx);
      visitedQuestionsRef.current = nextVisited;
      setVisitedQuestions(nextVisited);
    }
  };

  const handlePrev = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(currentQuestionIndex - 1);
    }
  };

  const handleSubmitWithAnswers = async (currentAnswers, exitReason = "Exam Submitted Successfully by Candidate") => {
    if (isSubmitted || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      const finalAnswers = currentAnswers && typeof currentAnswers === 'object' ? currentAnswers : {};
      const score = calculateExamScore(questions, finalAnswers, 5);

      const visitedSet = visitedQuestionsRef.current || new Set([0]);
      const reviewedSet = reviewedQuestionsRef.current || new Set();
      const visitedList = Array.from(visitedSet);
      const notVisitedCount = Math.max(0, questions.length - visitedSet.size);
      const notAnsweredCount = visitedList.filter(
        (idx) => finalAnswers[idx] === undefined && !reviewedSet.has(idx)
      ).length;
      const answeredCount = visitedList.filter(
        (idx) => finalAnswers[idx] !== undefined && !reviewedSet.has(idx)
      ).length;

      const answersPayload = {
        ...finalAnswers,
        _meta: {
          not_visited: notVisitedCount,
          not_answered: notAnsweredCount,
          answered: answeredCount,
          reviewed: reviewedSet.size,
          visited: visitedSet.size,
        },
      };

      const { data } = await supabase.auth.getUser();
      const user = data?.user;

      if (user) {
        const { error } = await supabase.from('submissions').insert([{
          user_id: user.id,
          exam_id: exam.id,
          score: score,
          total_questions: questions.length,
          answers: answersPayload,
          is_released: false
        }]);

        if (error) {
          toast('Error saving submission: ' + error.message, 'error');
          isSubmittingRef.current = false;
          setIsSubmitting(false);
          return;
        }
      }

      setIsSubmitted(true);
      try {
        localStorage.removeItem(`exam_progress_${exam.id}`);
      } catch {}

      // Dispatch Web3Forms Audit Email with audit details
      await sendAuditReportEmail(exitReason);

      toast('Your exam has been submitted successfully!', 'success');
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleSubmit = () => {
    setShowConfirm(true);
  };

  const confirmAndSubmit = () => {
    setShowConfirm(false);
    handleSubmitWithAnswers(answersRef.current, "Exam Submitted Successfully by Candidate");
  };

  const confirmAndExit = async () => {
    setShowExitConfirm(false);
    await sendAuditReportEmail("Candidate Exited Exam Session Prematurely via 'Go Back' Navigation");
    onFinish();
  };

  const handleDeclarationExit = async () => {
    await sendAuditReportEmail("Candidate Exited Exam Session Prematurely via 'Go Back' Navigation");
    onFinish();
  };

  if (loading) return (
    <div className="min-h-screen min-h-[100dvh] flex items-center justify-center bg-slate-950 text-white">
      <div className="w-12 h-12 border-4 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
    </div>
  );

  if (isSubmitted) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[70vh] py-12 px-6 animate-fade-in relative z-10 w-full">
        {/* Animated Background Ambience */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[40rem] h-[40rem] bg-[#22c55e]/5 rounded-full blur-[160px] pointer-events-none"></div>

        <div className="bg-white p-12 md:p-20 text-center max-w-2xl w-full relative z-10 animate-slide-up border-t-8 border-t-[#22c55e] rounded-[4rem] shadow-2xl">
          <div className="w-28 h-28 mx-auto bg-[#22c55e] text-white rounded-[2rem] flex items-center justify-center mb-10 shadow-2xl shadow-[#22c55e]/30 border-4 border-white">
            <svg width="48" height="48" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24"><path d="M5 13l4 4L19 7" /></svg>
          </div>
          <h2 className="text-4xl md:text-5xl font-black tracking-tight mb-6 text-[#1e293b] font-serif">Evaluation Concluded</h2>
          <p className="text-slate-500 text-lg font-medium leading-relaxed mb-12 italic">
            Your academic responses have been securely archived.<br />
            <span className="text-[#A51C30] font-black uppercase tracking-[0.3em] text-xs mt-4 inline-block">Institutional Review Pending</span>
          </p>

          {!isReEntry && (
            <div className="mb-12 p-8 rounded-[2rem] flex flex-col items-center gap-2 border border-slate-100 bg-slate-50/50">
              <span className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-400">Temporal Duration</span>
              <span className="text-3xl font-black text-[#1e293b] font-serif">{formatTime(exam.duration * 60 - timeLeft)}</span>
            </div>
          )}

          <button onClick={onFinish} className="w-full py-6 rounded-[2rem] font-black text-[10px] uppercase tracking-[0.4em] flex items-center justify-center gap-4 transition-all duration-700 bg-slate-900 text-white hover:bg-[#A51C30] shadow-2xl shadow-slate-900/20 hover:shadow-[#A51C30]/30 hover:scale-[1.02]">
            Return to Faculty Dashboard
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24"><path d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
          </button>
        </div>
      </div>
    );
  }

  if (!hasAcceptedDeclaration) {
    return (
      <div className="min-h-[calc(100dvh-72px)] md:min-h-[calc(100dvh-88px)] flex items-center justify-center p-3 sm:p-5 lg:p-6 animate-fade-in relative z-10 w-full overflow-x-hidden font-sans">
        {/* Ambient background decoration - Harvard Crimson & Gold */}
        <div className="absolute top-0 right-0 w-[40rem] h-[40rem] bg-[#A51C30]/5 rounded-full blur-[160px] pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-[40rem] h-[40rem] bg-[#C49619]/5 rounded-full blur-[160px] pointer-events-none" />

        <div className="relative w-full max-w-[1440px] bg-white shadow-2xl rounded-3xl lg:rounded-[2.5rem] border border-slate-100 z-10 p-4 sm:p-6 lg:p-8 animate-slide-up border-t-8 border-t-[#A51C30]">
          {/* Top Navigation: Go Back Button */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleDeclarationExit}
              className="group inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 hover:text-[#A51C30] font-black text-[11px] uppercase tracking-widest transition-all shadow-sm active:scale-95 cursor-pointer"
            >
              <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" className="group-hover:-translate-x-1 transition-transform">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
              </svg>
              Go Back to Dashboard
            </button>
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Evaluation Code: {exam.id ? exam.id.slice(0, 8).toUpperCase() : 'HL-EXAM'}
            </span>
          </div>

          {/* Compact Header Section */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 lg:gap-8 mb-5 pb-5 border-b border-slate-100">
            <div className="flex items-center gap-4 sm:gap-5 min-w-0">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#A51C30] text-white flex items-center justify-center shrink-0 shadow-xl shadow-[#A51C30]/30">
                <svg width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18c-2.305 0-4.408.867-6 2.292m0-14.25v14.25" />
                </svg>
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-[#1e293b] font-serif leading-tight break-words">{exam.title}</h1>
                <p className="text-[#A51C30] font-black text-[10px] sm:text-xs uppercase tracking-[0.3em] mt-1">Scholastic Examination Hall</p>
              </div>
            </div>

            <div className="flex bg-slate-50 p-1.5 rounded-2xl border border-slate-100 shadow-inner self-start lg:self-auto shrink-0">
              <div className="px-5 sm:px-6 py-2 text-center border-r border-slate-200">
                <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest mb-0.5">Duration</p>
                <p className="text-base sm:text-lg font-black text-[#1e293b] font-serif">{exam.duration} Min</p>
              </div>
              <div className="px-5 sm:px-6 py-2 text-center">
                <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest mb-0.5">Load</p>
                <p className="text-base sm:text-lg font-black text-[#1e293b] font-serif">{questions.length} Items</p>
              </div>
            </div>
          </div>

          {/* Instructions & Merit Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 mb-5">
            <section className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="w-1.5 h-6 bg-[#A51C30] rounded-full"></span>
                <h3 className="text-base sm:text-lg font-black text-[#1e293b] font-serif uppercase tracking-tight">Institutional Directives</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-slate-600 font-medium">
                {[
                  "Maintain a persistent network connection for integrity tracking.",
                  "Atomic submission protocol initiates upon temporal expiration.",
                  "Collegiate proctoring logs all navigational diversions.",
                  "Session state persistence is active; avoid manual refreshes."
                ].map((text, i) => (
                  <div key={i} className="flex gap-2.5 bg-slate-50/80 border border-slate-100 rounded-xl p-3">
                    <span className="text-[#A51C30] font-black shrink-0">†</span>
                    <p className="text-xs sm:text-[13px] leading-snug italic">{text}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="w-1.5 h-6 bg-[#C49619] rounded-full"></span>
                <h3 className="text-base sm:text-lg font-black text-[#1e293b] font-serif uppercase tracking-tight">Merit Assessment</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-2xl p-4 border border-slate-100">
                <div className="flex justify-between sm:flex-col sm:justify-center items-center sm:items-start gap-1 bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                  <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Successful Validation</span>
                  <span className="text-base font-black text-[#22c55e] font-serif">+5 Points / Question</span>
                </div>
                <div className="flex justify-between sm:flex-col sm:justify-center items-center sm:items-start gap-1 bg-[#A51C30]/5 p-4 rounded-xl border border-[#A51C30]/10 shadow-sm">
                  <span className="text-[10px] font-black uppercase text-[#A51C30] tracking-widest">Deduction Penalty</span>
                  <span className="px-3.5 py-1 rounded-full bg-[#A51C30] text-white text-[10px] font-black tracking-widest uppercase">Nullified (0 Negative)</span>
                </div>
              </div>
            </section>
          </div>

          {/* Candidate Oath & Acceptance - Compact Single-Screen Layout */}
          <div className="bg-slate-50 rounded-2xl lg:rounded-[2rem] p-5 sm:p-6 lg:p-7 border border-slate-200">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 lg:gap-8">
              <div className="flex-1 space-y-2.5">
                <h4 className="text-[10px] font-black uppercase tracking-[0.35em] text-[#A51C30]">Honor Declaration</h4>
                <p className="text-sm sm:text-base font-bold text-slate-700 leading-relaxed italic font-serif">
                  "I solemnly affirm that I have comprehended all collegiate mandates. I shall execute this evaluation with uncompromised intellectual honesty and adherence to the Institutional Code of Conduct."
                </p>

                <label className="flex items-center gap-3.5 cursor-pointer group pt-1 select-none min-h-[44px]">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={acceptedCheckbox}
                    onClick={() => setAcceptedCheckbox((prev) => !prev)}
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl border-2 shrink-0 transition-all flex items-center justify-center ${
                      acceptedCheckbox
                        ? 'bg-[#A51C30] border-[#A51C30] shadow-md shadow-[#A51C30]/25'
                        : 'bg-white border-slate-300 group-hover:border-[#A51C30]'
                    }`}
                  >
                    <svg className={`w-4 h-4 sm:w-5 sm:h-5 text-white transition-transform duration-200 ${acceptedCheckbox ? 'scale-100' : 'scale-0'}`} fill="none" stroke="currentColor" strokeWidth="4" viewBox="0 0 24 24"><path d="M5 13l4 4L19 7" /></svg>
                  </button>
                  <span
                    onClick={() => setAcceptedCheckbox((prev) => !prev)}
                    className="text-xs sm:text-[13px] font-black text-[#1e293b] uppercase tracking-wider group-hover:text-[#A51C30] transition-colors"
                  >
                    I signify my agreement to the institutional mandates
                  </span>
                </label>
              </div>

              <div className="lg:w-80 shrink-0 flex flex-col gap-2.5">
                <button
                  type="button"
                  disabled={!acceptedCheckbox}
                  onClick={() => {
                    if (!acceptedCheckbox) return;
                    examStartTimeRef.current = Date.now();
                    navigate(`/exam/${exam.id}/questions`);
                  }}
                  className={`w-full py-4 px-6 rounded-2xl font-black tracking-[0.25em] flex items-center justify-center gap-3 transition-all duration-300 uppercase text-xs min-h-[52px] ${
                    acceptedCheckbox
                      ? 'bg-[#A51C30] hover:bg-[#821424] text-white shadow-xl shadow-[#A51C30]/25 active:scale-95 cursor-pointer'
                      : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  Commence Evaluation
                  <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24"><path d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" /></svg>
                </button>
                <p className="text-[10px] text-center text-slate-400 font-bold uppercase tracking-widest">
                  {acceptedCheckbox ? 'Examination timer starts on click' : 'Check agreement box to enable'}
                </p>
                <button
                  type="button"
                  onClick={handleDeclarationExit}
                  className="text-[11px] font-black text-slate-400 hover:text-[#A51C30] transition-colors uppercase tracking-widest flex items-center justify-center gap-1.5 hover:underline cursor-pointer pt-1"
                >
                  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
                  </svg>
                  Cancel & Return to Dashboard
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ── Confirm Submit Modal ── */
  const ConfirmModal = () => (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-[#1e293b]/80 backdrop-blur-md" onClick={() => setShowConfirm(false)} />
      {/* Card */}
      <div className="relative bg-white p-10 max-w-md w-full animate-slide-up border-t-8 border-t-[#C49619] shadow-2xl rounded-[3rem] text-center z-10">
        <div className="w-20 h-20 mx-auto mb-8 rounded-[1.5rem] bg-[#C49619]/10 text-[#C49619] flex items-center justify-center border border-[#C49619]/20">
          <svg width="36" height="36" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" /></svg>
        </div>
        <h3 className="text-3xl font-black mb-4 text-[#1e293b] font-serif">Finalize Session?</h3>
        <p className="text-slate-500 text-sm leading-relaxed mb-4">
          You have successfully validated <span className="font-black text-[#A51C30]">{Object.keys(answers).length}</span> out of <span className="font-black text-[#1e293b]">{questions.length}</span> academic items.
        </p>
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#C49619] mb-10">
          Submitting will conclude the proctored evaluation.
        </p>
        <div className="flex gap-4">
          <button
            onClick={() => setShowConfirm(false)}
            className="flex-1 py-4 px-6 rounded-2xl font-black text-[9px] uppercase tracking-widest border border-slate-100 hover:bg-slate-50 text-slate-400 transition-all"
          >
            Return
          </button>
          <button
            onClick={confirmAndSubmit}
            className="flex-1 py-4 px-6 rounded-2xl font-black text-[9px] uppercase tracking-widest bg-slate-900 text-white hover:bg-[#A51C30] hover:shadow-xl hover:shadow-[#A51C30]/20 transition-all active:scale-95"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );

  if (questions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] py-12 px-6 animate-fade-in relative z-10 w-full">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-amber-500/10 rounded-full blur-[128px] pointer-events-none"></div>
        <div className="glass-card-saas p-10 md:p-14 text-center max-w-xl w-full relative z-10 animate-slide-up border-t-4 border-t-amber-500">
          <div className="w-20 h-20 mx-auto bg-amber-500/10 text-amber-500 rounded-full flex items-center justify-center mb-8">
            <svg width="40" height="40" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          </div>
          <h2 className="text-3xl font-black mb-4" style={{ color: 'var(--text-dark)' }}>No Questions Available</h2>
          <p className="mb-8" style={{ color: 'var(--text-light)' }}>
            This exam has been scheduled but no questions have been added yet. Please contact the administrator.
          </p>
          <button onClick={onFinish} className="btn-premium w-full py-4">Return to Dashboard</button>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentQuestionIndex];

  return (
    <>
      {/* Confirm Submit Modal Overlay */}
      {showConfirm && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowConfirm(false)} />
          {/* Card */}
          <div className="relative bg-white p-10 max-w-md w-full animate-slide-up border-t-8 shadow-2xl rounded-[3rem] text-center z-10" style={{ borderTopColor: timeExpired ? '#A51C30' : '#22c55e' }}>
            <div className={`w-20 h-20 mx-auto mb-8 rounded-[1.5rem] flex items-center justify-center border-2 ${timeExpired ? 'bg-[#A51C30]/5 text-[#A51C30] border-[#A51C30]/20' : 'bg-[#22c55e]/5 text-[#22c55e] border-[#22c55e]/20'}`}>
              {timeExpired ? (
                <svg width="36" height="36" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24"><path d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              ) : (
                <svg width="36" height="36" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24"><path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" /></svg>
              )}
            </div>
            <h3 className="text-3xl font-black mb-4 text-[#1e293b] font-serif">
              {timeExpired ? "Temporal Expiration" : 'Finalize Session?'}
            </h3>
            <p className="text-slate-500 text-sm leading-relaxed mb-6">
              {timeExpired
                ? 'The institutional chronometer has reached zero. Your current progress will be archived immediately.'
                : <>You have validated <span className="font-black text-[#A51C30]">{Object.keys(answers).length}</span> out of <span className="font-black text-[#1e293b]">{questions.length}</span> academic items.</>
              }
            </p>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#C49619] mb-10">
              This action concludes the proctored evaluation.
            </p>
            <div className="flex gap-4">
              {!timeExpired && (
                <button
                  onClick={() => setShowConfirm(false)}
                  className="flex-1 py-4 px-6 rounded-2xl font-black text-[9px] uppercase tracking-widest border border-slate-100 hover:bg-slate-50 text-slate-400 transition-all"
                >
                  Return
                </button>
              )}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={confirmAndSubmit}
                className={`flex-1 py-4 px-6 rounded-2xl font-black text-[9px] uppercase tracking-widest text-white transition-all active:scale-95 shadow-xl disabled:opacity-50 ${timeExpired ? 'bg-[#A51C30] shadow-[#A51C30]/20' : 'bg-slate-900 shadow-slate-900/20'}`}
              >
                {isSubmitting ? 'Saving...' : (timeExpired ? 'Archive Now' : 'Confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Exit Confirmation Modal Overlay */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-[#1e293b]/80 backdrop-blur-md" onClick={() => setShowExitConfirm(false)} />
          <div className="relative bg-white p-6 sm:p-10 max-w-md w-full animate-slide-up border-t-8 border-t-rose-600 shadow-2xl rounded-3xl sm:rounded-[3rem] text-center z-10">
            <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-5 sm:mb-6 rounded-[1.5rem] bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100">
              <svg width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              </svg>
            </div>
            <h3 className="text-2xl font-black mb-3 text-[#1e293b] font-serif">Exit Examination?</h3>
            <p className="text-slate-500 text-xs leading-relaxed mb-4">
              Are you sure you want to go back? Your current examination session will be ended and logged in the institutional audit report.
            </p>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-rose-600 mb-6 sm:mb-8">
              Session exit will be audited immediately.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="flex-1 py-3.5 px-4 sm:px-5 rounded-2xl font-black text-[10px] uppercase tracking-widest border border-slate-200 hover:bg-slate-50 text-slate-600 transition-all cursor-pointer"
              >
                Continue Exam
              </button>
              <button
                type="button"
                onClick={confirmAndExit}
                className="flex-1 py-3.5 px-4 sm:px-5 rounded-2xl font-black text-[10px] uppercase tracking-widest bg-rose-600 hover:bg-rose-700 text-white transition-all active:scale-95 shadow-lg shadow-rose-600/20 cursor-pointer"
              >
                Exit & Log Session
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="exam-portal w-full animate-fade-in relative z-10 pt-3 sm:pt-4 pb-8 sm:pb-12 px-3 sm:px-6 lg:px-10 max-w-[1600px] mx-auto">
        <div className="flex flex-col lg:flex-row gap-5 lg:gap-8 items-start">
          {/* Main Examination Area */}
          <div className="flex-1 w-full bg-white p-4 sm:p-8 lg:p-10 rounded-3xl lg:rounded-[2.5rem] border border-slate-100 flex flex-col min-h-[70dvh] shadow-xl relative">

            {/* Header Info */}
            <div className="flex items-center justify-between gap-3 mb-6 sm:mb-8 border-b border-slate-100 pb-5 sm:pb-6">
              <div className="flex items-center gap-3 sm:gap-4">
                <div className="flex flex-col">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Question</span>
                  <div className="flex items-center gap-2">
                    <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-slate-900 text-white flex items-center justify-center font-black text-sm">{currentQuestionIndex + 1}</span>
                    <span className="text-slate-300 font-bold">/</span>
                    <span className="text-slate-400 font-bold">{questions.length}</span>
                  </div>
                </div>
              </div>

              {/* Mobile Timer & Map Toggle */}
              <div className="flex items-center gap-2.5 lg:hidden">
                <div className={`px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-sm font-black ${timeLeft < 300 ? 'text-rose-600 animate-pulse' : 'text-slate-800'}`}>
                  {formatTime(timeLeft)}
                </div>
                <button
                  type="button"
                  onClick={() => setIsSidebarOpen(true)}
                  aria-label="Open question map"
                  className="p-2.5 rounded-xl bg-slate-900 text-white hover:bg-[#A51C30] transition-all flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider"
                >
                  <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
                  <span>MAP</span>
                </button>
              </div>
            </div>

            <div className="flex-1 animate-slide-up" key={currentQuestionIndex}>
              <h3 className="text-lg sm:text-xl lg:text-2xl font-bold leading-relaxed mb-6 sm:mb-10 text-[#1e293b] border-l-4 border-[#A51C30] pl-4 sm:pl-6 break-words">
                {currentQuestion.question_text}
              </h3>

              <div className="grid gap-3 sm:gap-4" role="radiogroup" aria-label={`Options for question ${currentQuestionIndex + 1}`}>
                {(currentQuestion.options || []).map((option, idx) => {
                  const isSelected = Number(answers[currentQuestionIndex]) === idx;
                  const label = String.fromCharCode(65 + idx); // A, B, C, D
                  return (
                    <button
                      type="button"
                      key={idx}
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => handleOptionSelect(idx)}
                      className={`relative w-full text-left p-4 sm:p-5 rounded-2xl border-2 cursor-pointer transition-all duration-200 flex items-center gap-3.5 sm:gap-5 group min-h-[56px] ${
                        isSelected
                          ? 'border-[#A51C30] bg-[#A51C30]/5 ring-2 ring-[#A51C30]/15 shadow-md'
                          : 'hover:border-slate-300 border-slate-100 bg-white'
                      }`}
                    >
                      <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center shrink-0 font-black text-sm transition-all duration-200 ${
                        isSelected
                          ? 'bg-[#A51C30] border-[#A51C30] text-white shadow-sm'
                          : 'bg-slate-50 border-slate-200 text-slate-500 group-hover:border-slate-300'
                      }`}>
                        {label}
                      </div>
                      <span className={`text-sm sm:text-base font-semibold transition-colors flex-1 break-words ${isSelected ? 'text-slate-900 font-bold' : 'text-slate-700'}`}>
                        {option}
                      </span>
                      {isSelected && (
                        <span className="shrink-0 w-6 h-6 rounded-full bg-[#A51C30] text-white flex items-center justify-center">
                          <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-8 sm:mt-12 pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={toggleReview}
                className={`flex items-center gap-2 sm:gap-3 px-4 sm:px-6 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all min-h-[44px] ${reviewedQuestions.has(currentQuestionIndex)
                    ? 'text-purple-600 bg-purple-50 border border-purple-200'
                    : 'text-slate-500 hover:text-slate-700 bg-slate-50'
                  }`}
              >
                <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" /></svg>
                {reviewedQuestions.has(currentQuestionIndex) ? 'REVIEWED' : 'REVIEW'}
              </button>

              <div className="flex gap-2.5 sm:gap-4 ml-auto">
                {currentQuestionIndex > 0 && (
                  <button
                    type="button"
                    onClick={handlePrev}
                    className="px-5 sm:px-8 py-3 rounded-xl bg-slate-100 text-slate-700 font-bold hover:bg-slate-200 transition-all text-xs sm:text-sm uppercase tracking-widest min-h-[44px]"
                  >
                    PREV
                  </button>
                )}
                {currentQuestionIndex === questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={handleSubmit}
                    className="px-6 sm:px-8 py-3 rounded-xl bg-[#22c55e] text-white font-bold hover:bg-[#1db954] transition-all text-xs sm:text-sm uppercase tracking-widest shadow-lg shadow-green-500/20 min-h-[44px]"
                  >
                    FINISH
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="px-6 sm:px-8 py-3 rounded-xl bg-[#1e293b] text-white font-bold hover:bg-black transition-all text-xs sm:text-sm uppercase tracking-widest flex items-center gap-2 min-h-[44px]"
                  >
                    NEXT
                    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right Sidebar MAP - Persistent on Large screens, Drawer on small */}
          <div
            className={`fixed inset-0 z-[100] bg-black/40 backdrop-blur-sm transition-opacity duration-300 lg:hidden ${isSidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
            onClick={() => setIsSidebarOpen(false)}
          ></div>

          <aside className={`fixed top-0 right-0 h-[100dvh] w-80 max-w-[85vw] bg-white z-[101] p-6 sm:p-8 shadow-2xl transition-transform duration-500 overflow-y-auto pb-[max(2rem,env(safe-area-inset-bottom))] lg:static lg:h-auto lg:w-80 lg:rounded-[2.5rem] lg:shadow-xl lg:border lg:border-slate-100 lg:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : 'translate-x-full'}`}>
            <div className="flex items-center justify-between mb-6 pb-5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center text-slate-400">
                  <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h7" /></svg>
                </div>
                <h4 className="text-sm font-black uppercase tracking-widest text-slate-900">MAP</h4>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex flex-col items-end">
                  <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">TIME LEFT</span>
                  <div className={`text-xl font-black font-mono ${timeLeft < 300 ? 'text-red-500 animate-pulse' : 'text-slate-900'}`}>
                    {formatTime(timeLeft)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSidebarOpen(false)}
                  aria-label="Close question map"
                  className="lg:hidden w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center font-bold"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3 mb-10">
              {questions.map((_, idx) => {
                const isCurrent = currentQuestionIndex === idx;
                const isReviewed = reviewedQuestions.has(idx);
                const isAnswered = answers[idx] !== undefined;
                const isVisited = visitedQuestions.has(idx);

                let status = 'not-visited';
                if (isReviewed) status = 'reviewed';
                else if (isAnswered) status = 'answered';
                else if (isVisited) status = 'not-answered';

                // Shape styling
                let shapeClass = "rounded-xl border-slate-200 text-slate-400";
                let style = {};

                if (isCurrent) {
                  shapeClass = "bg-[#1e293b] text-white border-transparent scale-110 z-10 font-bold";
                  style = { clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)' };
                } else {
                  switch (status) {
                    case 'reviewed':
                      shapeClass = "bg-purple-600 text-white border-transparent rounded-full font-bold";
                      break;
                    case 'answered':
                      shapeClass = "bg-[#22c55e] text-white border-transparent font-bold";
                      style = { clipPath: 'polygon(50% 0%, 100% 38%, 81% 100%, 19% 100%, 0% 38%)' };
                      break;
                    case 'not-answered':
                      shapeClass = "bg-[#f97316] text-white border-transparent font-bold";
                      style = { clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)' };
                      break;
                    default:
                      shapeClass = "bg-white border-slate-200 text-slate-400 font-bold";
                  }
                }

                return (
                  <button
                    key={idx}
                    onClick={() => {
                      setCurrentQuestionIndex(idx);
                      const nextVisited = new Set(visitedQuestionsRef.current);
                      nextVisited.add(idx);
                      visitedQuestionsRef.current = nextVisited;
                      setVisitedQuestions(nextVisited);
                      setIsSidebarOpen(false);
                    }}
                    className={`aspect-square w-full flex items-center justify-center text-xs transition-all duration-300 border-2 ${shapeClass}`}
                    style={style}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {/* Legend */}
            <div className="space-y-4 pt-6 border-t border-slate-50">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-5 h-5 rounded-md border border-slate-200"></div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">NOT VISITED</span>
                </div>
                <span className="text-sm font-black text-slate-900">{questions.length - visitedQuestions.size}</span>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-5 h-5 bg-[#f97316]" style={{ clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)' }}></div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">NOT ANSWERED</span>
                </div>
                <span className="text-sm font-black text-slate-900">
                  {Array.from(visitedQuestions).filter(idx => answers[idx] === undefined && !reviewedQuestions.has(idx)).length}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-5 h-5 bg-[#22c55e]" style={{ clipPath: 'polygon(50% 0%, 100% 38%, 81% 100%, 19% 100%, 0% 38%)' }}></div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">ANSWERED</span>
                </div>
                <span className="text-sm font-black text-slate-900">
                  {Array.from(visitedQuestions).filter(idx => answers[idx] !== undefined && !reviewedQuestions.has(idx)).length}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-5 h-5 rounded-full bg-purple-600"></div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">REVIEWED</span>
                </div>
                <span className="text-sm font-black text-slate-900">{reviewedQuestions.size}</span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
};

export default ExamPortal;

