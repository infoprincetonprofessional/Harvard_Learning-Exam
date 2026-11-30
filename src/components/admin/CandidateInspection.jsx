import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import UserSubmissions from './UserSubmissions';
import MultiSelectExams from './MultiSelectExams';

function CandidateInspectionAvatar({ candidate, className = "w-full h-full", showBadge = true }) {
  const [imgError, setImgError] = useState(false);
  const photo = candidate?.profile_photo_url;
  const video = candidate?.video_url;

  const isVideo = (url) => {
    if (!url || typeof url !== 'string') return false;
    return url.includes('statement_video') || 
           url.includes('profile_video') || 
           url.endsWith('.webm') || 
           url.endsWith('.mp4') || 
           url.startsWith('blob:') || 
           url.startsWith('data:video');
  };

  const isPhotoAVideo = isVideo(photo);
  const videoSrc = isPhotoAVideo ? photo : (isVideo(video) ? video : '');
  const imageSrc = (!isPhotoAVideo && photo) ? photo : '';

  const getInitials = (name) => {
    if (!name) return 'HL';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  if (imageSrc && !imgError) {
    return (
      <img
        src={imageSrc}
        alt={candidate.full_name || 'Candidate'}
        className={`${className} object-cover`}
        onError={() => setImgError(true)}
      />
    );
  }

  if (videoSrc) {
    return (
      <div className={`${className} bg-slate-900 relative flex items-center justify-center overflow-hidden`}>
        <video
          src={`${videoSrc}#t=0.5`}
          className="w-full h-full object-cover pointer-events-none"
          muted
          playsInline
          preload="metadata"
          onError={(e) => {
            if (e.target.src.includes('#t=')) {
              e.target.src = videoSrc;
            }
          }}
        />
        {showBadge && (
          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-slate-900/90 text-[9px] font-bold text-white flex items-center gap-1 shadow">
            <span>🎥</span> Live Video
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`${className} bg-gradient-to-br from-[#A51C30] via-[#821424] to-[#1e293b] text-white flex items-center justify-center font-serif font-black text-2xl tracking-wider select-none`}>
      {getInitials(candidate.full_name)}
    </div>
  );
}

const CandidateInspection = ({ candidate, onClose, exams = [], onToggleExam, isSuperAdmin = true }) => {
  if (!candidate) return null;

  // Lock background scrolling when modal is mounted
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // Close on Escape key press
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const artifacts = [
    { label: 'Aadhar Front', url: candidate.aadhaar_front_url, type: 'doc' },
    { label: 'Aadhar Back', url: candidate.aadhaar_back_url, type: 'doc' },
    { label: 'PAN Card', url: candidate.pan_url, type: 'doc' },
    { label: 'Digital Signature', url: candidate.signature_url, type: 'sign' },
    { label: 'Video Statement', url: candidate.video_url || (candidate.profile_photo_url?.includes('video') ? candidate.profile_photo_url : null), type: 'video' }
  ];

  const modalContent = (
    <div 
      className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-5 md:p-8 backdrop-blur-md bg-slate-950/75 animate-fade-in font-sans"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div 
        className="relative w-full max-w-6xl bg-white shadow-2xl rounded-3xl md:rounded-[2.5rem] overflow-hidden flex flex-col max-h-[92dvh] border border-slate-200 animate-scale-up my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Header Bar */}
        <div className="px-6 md:px-10 py-4 md:py-5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white/95 backdrop-blur-md sticky top-0 z-10">
          <div className="flex items-center gap-3.5 md:gap-4 min-w-0">
            <div className="w-11 h-11 md:w-12 md:h-12 rounded-2xl overflow-hidden border border-slate-200 shadow-sm shrink-0">
              <CandidateInspectionAvatar candidate={candidate} showBadge={false} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg md:text-xl font-black text-slate-900 leading-none tracking-tight truncate">{candidate.full_name}</h2>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1.5 truncate">{candidate.email}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-900 flex items-center justify-center transition-all hover:rotate-90 shrink-0 shadow-sm"
            title="Close dossier"
          >
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 md:p-10 custom-scrollbar-light">
          <div className="space-y-10">
            
            {/* Identification Data Section */}
            <section className="flex flex-col md:flex-row gap-8 items-start">
              <div className="w-44 h-44 rounded-[2.5rem] bg-slate-50 border-2 border-slate-200 overflow-hidden shrink-0 shadow-md group relative">
                <CandidateInspectionAvatar candidate={candidate} />
              </div>

              <div className="flex-1 space-y-6 py-1">
                <div className="inline-flex items-center gap-2 px-3.5 py-1 bg-slate-900 rounded-full text-[9px] font-black text-white uppercase tracking-widest">
                  <svg width="10" height="10" fill="white" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"/></svg>
                  Identification Data
                </div>

                <h1 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight font-serif">{candidate.full_name}</h1>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                  <div>
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2">Electronic Node (Email)</p>
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600">
                        <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" /></svg>
                      </div>
                      <span className="text-sm font-bold text-slate-900 select-all">{candidate.email}</span>
                    </div>
                  </div>

                  <div>
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2">Physical Location (Address)</p>
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 shrink-0 mt-0.5">
                        <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" /></svg>
                      </div>
                      <span className="text-sm font-bold text-slate-900 leading-relaxed">
                        {candidate.address || <span className="text-slate-400 italic font-normal">No location recorded</span>}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Identity Artifacts Section */}
            <section className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-900">
                  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"/></svg>
                </div>
                <h3 className="text-lg font-black text-slate-900">Identity Artifacts & Documentation</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
                {artifacts.map((doc, idx) => (
                  <div key={idx} className="bg-slate-50/80 rounded-[1.75rem] border border-slate-200/80 p-5 space-y-4 shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-slate-600 border border-slate-200">
                          {doc.type === 'video' ? '🎥' : doc.type === 'sign' ? '✍️' : '📄'}
                        </div>
                        <div>
                          <p className="text-xs font-black text-slate-900 tracking-tight">{doc.label}</p>
                          <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                            {doc.url ? 'Verified Artifact' : 'Pending Upload'}
                          </p>
                        </div>
                      </div>
                      <div className={`w-2 h-2 rounded-full ${doc.url ? 'bg-emerald-500 shadow-emerald-500/30' : 'bg-slate-300'} shadow-md`}></div>
                    </div>

                    <div className="aspect-video bg-white rounded-xl border border-slate-200 flex flex-col items-center justify-center relative overflow-hidden group">
                      {doc.url ? (
                        doc.type === 'video' || doc.url.includes('.webm') || doc.url.includes('.mp4') || doc.url.includes('video') ? (
                          <video 
                            src={doc.url} 
                            controls 
                            playsInline 
                            className="w-full h-full object-cover" 
                          />
                        ) : doc.url.toLowerCase().includes('.pdf') ? (
                          <a href={doc.url} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-2 text-indigo-600 hover:text-indigo-800 transition-colors p-4 text-center">
                            <svg width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                            <span className="text-[10px] font-black uppercase tracking-widest">Open PDF Document ↗</span>
                          </a>
                        ) : (
                          <a href={doc.url} target="_blank" rel="noopener noreferrer" className="w-full h-full block relative" title="Click to view full size">
                            <img src={doc.url} alt={doc.label} className="w-full h-full object-contain p-1 transition-transform group-hover:scale-105" />
                            <div className="absolute inset-0 bg-slate-900/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-[10px] font-black uppercase tracking-wider backdrop-blur-[2px]">
                              View Full Size ↗
                            </div>
                          </a>
                        )
                      ) : (
                        <div className="flex flex-col items-center gap-1.5 text-slate-300">
                          <svg width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24"><path d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"/></svg>
                          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Not Uploaded</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* ALLOCATED EXAMINATIONS (Interactive assignment) */}
            <section className="space-y-3 relative z-[60] bg-slate-50/60 p-6 rounded-[2rem] border border-slate-200">
              <MultiSelectExams 
                exams={exams}
                selectedIds={candidate.allotted_exam_ids || []}
                onToggle={onToggleExam}
                label="Allocated Examinations"
                readOnly={false}
              />
              <p className="text-[11px] font-medium text-slate-500 ml-1">
                ⚡ Click examinations to allocate or remove. Assignments save automatically to the candidate's account.
              </p>
            </section>

            {/* Performance & Exam Data Section */}
            <section className="space-y-4 pb-6">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-900">
                  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M7.5 14.25v2.25m3-4.5v4.5m3-6.75v6.75m3-9v9M6 20.25h12A2.25 2.25 0 0020.25 18V6A2.25 2.25 0 0018 3.75H6A2.25 2.25 0 003.75 6v12A2.25 2.25 0 006 20.25z"/></svg>
                </div>
                <h3 className="text-lg font-black text-slate-900">Performance & Exam Records</h3>
              </div>
              <div className="p-6 md:p-8 rounded-[2rem] bg-slate-50 border border-slate-200">
                 <UserSubmissions userId={candidate.id} />
              </div>
            </section>

          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 md:px-10 py-4 md:py-5 border-t border-slate-100 bg-slate-50/95 backdrop-blur-md shrink-0 flex justify-center sticky bottom-0 z-10">
          <button
            onClick={onClose}
            className="px-10 md:px-12 py-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-black text-xs uppercase tracking-[0.2em] shadow-xl shadow-slate-900/20 hover:shadow-slate-900/40 hover:-translate-y-0.5 transition-all active:scale-95"
          >
            Terminate Inspection
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

export default CandidateInspection;
