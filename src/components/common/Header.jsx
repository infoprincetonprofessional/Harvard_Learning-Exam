import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';

const Header = ({ isAdmin, isCandidate, onLogout, isExamActive, isExamSession = false, onSubmitExam, onExitExam }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isAdminRoute = location.pathname.startsWith('/admin') && location.pathname !== '/admin/login';

  const isNavActive = (path) => {
    if (path === '/admin/admissions') {
      return location.pathname === '/admin' || location.pathname === '/admin/admissions';
    }
    if (path === '/admin/exams') {
      return location.pathname.startsWith('/admin/exams') || location.pathname === '/admin/records' || location.pathname === '/admin/registry';
    }
    if (path === '/admin/users') {
      return location.pathname.startsWith('/admin/users');
    }
    if (path === '/admin/service-delivery') {
      return location.pathname.startsWith('/admin/service-delivery');
    }
    return location.pathname === path;
  };

  const navLinkClass = (path) => `
    relative px-4 lg:px-5 py-2.5 rounded-full text-xs font-black transition-all duration-300 uppercase tracking-widest font-serif whitespace-nowrap
    ${isNavActive(path)
      ? 'bg-[#A51C30] text-white shadow-lg shadow-[#A51C30]/20'
      : 'text-[#1e293b] hover:text-[#A51C30] hover:bg-[#A51C30]/5'}
  `;

  const mobileNavLinkClass = (path) => `
    block w-full text-left px-4 py-3 rounded-2xl text-xs font-black uppercase tracking-widest font-serif transition-all
    ${isNavActive(path)
      ? 'bg-[#A51C30] text-white shadow-md'
      : 'text-[#1e293b] hover:bg-slate-100'}
  `;

  return (
    <div className="w-full sticky top-0 z-[1000] glass-navbar pt-[env(safe-area-inset-top)]">
      <header className="px-4 sm:px-6 lg:px-10 h-16 sm:h-20 md:h-24 flex items-center w-full max-w-[1600px] mx-auto transition-all duration-300">
        <div className="flex items-center justify-between w-full gap-3">
          {/* Left Section: Logo */}
          <div className="flex items-center shrink-0">
            {isExamActive ? (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (onExitExam) onExitExam();
                }}
                className="flex items-center group cursor-pointer"
                title="Exit exam"
              >
                <div className="bg-white p-1.5 sm:p-2 rounded-xl shadow-sm border border-slate-100 group-hover:scale-105 transition-transform duration-300">
                  <img src="/Elitetoolistic.png" alt="Harvard Learning" className="h-7 sm:h-9 object-contain" />
                </div>
              </button>
            ) : (
              <Link
                to={isAdmin ? '/admin/admissions' : '/'}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center group"
              >
                <div className="bg-white p-1.5 sm:p-2 rounded-xl shadow-sm border border-slate-100 group-hover:scale-105 transition-transform duration-300">
                  <img src="/Elitetoolistic.png" alt="Harvard Learning" className="h-7 sm:h-9 object-contain" />
                </div>
              </Link>
            )}
          </div>

          {/* Center Section: Desktop Navigation */}
          <nav className="hidden md:flex justify-center items-center gap-2 lg:gap-5">
            {!isExamActive && isAdminRoute && (
              <>
                <Link to="/admin/admissions" className={navLinkClass('/admin/admissions')}>
                  Admissions
                </Link>
                <Link to="/admin/users" className={navLinkClass('/admin/users')}>
                  User
                </Link>
                <Link to="/admin/exams" className={navLinkClass('/admin/exams')}>
                  Exams
                </Link>
                <Link to="/admin/service-delivery" className={navLinkClass('/admin/service-delivery')}>
                  Service Delivery
                </Link>
              </>
            )}

            {!isExamActive && isCandidate && !isAdminRoute && (
              <>
                <Link to="/" className={navLinkClass('/')}>
                  Assessments
                </Link>
                <Link to="/profile" className={navLinkClass('/profile')}>
                  Archive
                </Link>
              </>
            )}
          </nav>

          {/* Right Section: Actions */}
          <div className="flex justify-end gap-2 sm:gap-3 items-center shrink-0">
            {isExamActive ? (
              <div className="flex items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={onExitExam}
                  className="px-3 sm:px-5 py-2 sm:py-2.5 rounded-full border border-slate-200 text-slate-600 hover:text-[#A51C30] hover:bg-slate-50 text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 sm:gap-2 transition-all active:scale-95 shadow-sm bg-white cursor-pointer"
                  title="Exit and return to dashboard"
                >
                  <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
                  </svg>
                  <span className="hidden xs:inline sm:inline">Go Back</span>
                </button>
                {isExamSession && (
                  <button
                    type="button"
                    onClick={onSubmitExam}
                    className="bg-[#22c55e] hover:bg-[#1db954] text-white px-3.5 sm:px-6 py-2 sm:py-2.5 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 sm:gap-2 shadow-lg shadow-green-500/20 transition-all active:scale-95"
                  >
                    SUBMIT EXAM
                    <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="4" viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg>
                  </button>
                )}
              </div>
            ) : (isAdmin || isCandidate) ? (
              <>
                <button
                  type="button"
                  onClick={() => { setMobileMenuOpen(false); onLogout(); navigate('/'); }}
                  className="hidden md:flex group items-center gap-2.5 text-xs font-black uppercase tracking-widest text-slate-900 hover:text-[#A51C30] transition-colors"
                >
                  Sign Out
                  <div className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center group-hover:border-[#A51C30]/30 group-hover:bg-[#A51C30]/5 transition-all">
                    <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24"><path d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75"/></svg>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((prev) => !prev)}
                  aria-label="Toggle navigation menu"
                  className="md:hidden w-11 h-11 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-700 hover:text-[#A51C30]"
                >
                  {mobileMenuOpen ? (
                    <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                  ) : (
                    <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16"/></svg>
                  )}
                </button>
              </>
            ) : (
              <div className="flex gap-3 sm:gap-6 items-center">
                <Link to="/login" className="text-xs font-black uppercase tracking-widest text-[color:var(--text-dark)] hover:text-primary-color transition-colors">Portal Access</Link>
                <Link to="/admin" className="btn-premium !py-2.5 !px-4 sm:!px-6 !text-[10px]">Admin Intelligence</Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Dropdown Navigation Menu */}
      {mobileMenuOpen && !isExamActive && (isAdmin || isCandidate) && (
        <div className="md:hidden border-t border-slate-100 bg-white/95 px-4 py-4 space-y-2 shadow-lg animate-fade-in">
          {isAdminRoute && (
            <>
              <Link to="/admin/admissions" onClick={() => setMobileMenuOpen(false)} className={mobileNavLinkClass('/admin/admissions')}>
                Admissions
              </Link>
              <Link to="/admin/users" onClick={() => setMobileMenuOpen(false)} className={mobileNavLinkClass('/admin/users')}>
                User
              </Link>
              <Link to="/admin/exams" onClick={() => setMobileMenuOpen(false)} className={mobileNavLinkClass('/admin/exams')}>
                Exams
              </Link>
              <Link to="/admin/service-delivery" onClick={() => setMobileMenuOpen(false)} className={mobileNavLinkClass('/admin/service-delivery')}>
                Service Delivery
              </Link>
            </>
          )}
          {isCandidate && !isAdminRoute && (
            <>
              <Link to="/" onClick={() => setMobileMenuOpen(false)} className={mobileNavLinkClass('/')}>
                Assessments
              </Link>
              <Link to="/profile" onClick={() => setMobileMenuOpen(false)} className={mobileNavLinkClass('/profile')}>
                Archive
              </Link>
            </>
          )}
          <button
            type="button"
            onClick={() => { setMobileMenuOpen(false); onLogout(); navigate('/'); }}
            className="w-full text-left px-4 py-3 rounded-2xl text-xs font-black uppercase tracking-widest text-rose-600 hover:bg-rose-50 flex items-center justify-between"
          >
            <span>Sign Out</span>
            <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75"/></svg>
          </button>
        </div>
      )}
    </div>
  );
};

export default Header;
