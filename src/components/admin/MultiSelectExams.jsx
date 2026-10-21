import React, { useState, useRef, useEffect } from 'react';

const MultiSelectExams = ({ exams = [], selectedIds = [], onToggle, onChange, label = "Allotted Examinations", readOnly = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleToggle = (examId) => {
    if (readOnly) return;
    if (onToggle) {
      onToggle(examId);
    }
    if (onChange) {
      const next = selectedIds.includes(examId)
        ? selectedIds.filter(id => id !== examId)
        : [...selectedIds, examId];
      onChange(next);
    }
  };

  const handleSelectAll = () => {
    if (readOnly) return;
    const allIds = exams.map(e => e.id);
    if (onChange) {
      onChange(allIds);
    }
    if (onToggle) {
      allIds.forEach(id => {
        if (!selectedIds.includes(id)) onToggle(id);
      });
    }
  };

  const handleClearAll = () => {
    if (readOnly) return;
    if (onChange) {
      onChange([]);
    }
    if (onToggle) {
      selectedIds.forEach(id => onToggle(id));
    }
  };

  const filteredExams = exams.filter(exam => 
    (exam.title || '').toLowerCase().includes(search.toLowerCase())
  );

  const selectedExams = exams.filter(exam => selectedIds.includes(exam.id));

  return (
    <div className="space-y-2 w-full" ref={wrapperRef}>
      <div className="flex items-center justify-between">
        <label className="text-xs font-black uppercase tracking-[0.2em] text-[color:var(--text-light)]">
          {label}
        </label>
        {selectedExams.length > 0 && (
          <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            {selectedExams.length} selected
          </span>
        )}
      </div>

      <div className="relative w-full">
        {/* Toggle / Selection display bar */}
        <div 
          onClick={() => !readOnly && setIsOpen(!isOpen)}
          className={`w-full border rounded-2xl px-4 py-3 min-h-[52px] transition-all flex flex-wrap gap-2 items-center bg-white ${
            readOnly ? 'cursor-default opacity-85' : 'cursor-pointer hover:border-slate-400'
          } ${isOpen ? 'ring-2 ring-slate-900/10 border-slate-900' : 'border-slate-200'}`}
        >
          {selectedExams.length === 0 ? (
            <span className="text-slate-400 font-medium text-xs">
              {readOnly ? 'No examinations allotted' : `Select examinations to allot (${exams.length} available)...`}
            </span>
          ) : (
            selectedExams.map(exam => (
              <div 
                key={exam.id}
                className={`bg-slate-900 text-white px-3 py-1 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm ${
                  !readOnly ? 'hover:bg-rose-700' : ''
                }`}
                onClick={(e) => {
                  if (readOnly) return;
                  e.stopPropagation();
                  handleToggle(exam.id);
                }}
                title={!readOnly ? "Click to remove this exam" : exam.title}
              >
                <span>{exam.title}</span>
                {!readOnly && (
                  <svg width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24" className="opacity-70 hover:opacity-100">
                    <path d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                )}
              </div>
            ))
          )}

          {!readOnly && (
            <div className="ml-auto text-slate-400 pl-2 flex items-center gap-1">
              <span className="text-[10px] font-bold uppercase text-slate-400">
                {isOpen ? 'Close' : 'Choose'}
              </span>
              <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}>
                <path d="M19 9l-7 7-7-7"/>
              </svg>
            </div>
          )}
        </div>

        {/* In-flow Expandable Dropdown Container (Never clipped by modal overflow) */}
        {isOpen && !readOnly && (
          <div className="mt-2 w-full bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-fade-in">
            {/* Search Box Header */}
            <div className="p-3 border-b border-slate-100 bg-slate-50/70">
              <div className="relative">
                <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                  <path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                </svg>
                <input 
                  type="text"
                  placeholder="Search available examinations..."
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-10 pr-9 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:outline-none focus:border-slate-900 transition-all placeholder:font-normal placeholder:text-slate-400"
                />
                {search && (
                  <button 
                    type="button" 
                    onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-600 flex items-center justify-center text-[10px] font-bold"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Exam List Body */}
            <div className="max-h-56 overflow-y-auto p-2 divide-y divide-slate-50 custom-scrollbar-light">
              {exams.length === 0 ? (
                <div className="py-6 px-4 text-center text-slate-400 text-xs space-y-1">
                  <p className="font-bold">No examinations found in database.</p>
                  <p className="text-[11px] text-slate-400 font-normal">Please add examinations in the Curriculum tab first.</p>
                </div>
              ) : filteredExams.length === 0 ? (
                <div className="py-6 px-4 text-center text-slate-400 text-xs space-y-2">
                  <p className="font-bold text-slate-600">No examination matches "{search}"</p>
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="text-[11px] text-indigo-600 hover:text-indigo-800 font-bold underline"
                  >
                    Clear search and view all ({exams.length})
                  </button>
                </div>
              ) : (
                filteredExams.map(exam => {
                  const isSelected = selectedIds.includes(exam.id);
                  return (
                    <div 
                      key={exam.id}
                      onClick={() => handleToggle(exam.id)}
                      className={`flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all ${
                        isSelected 
                          ? 'bg-slate-900 text-white font-bold shadow-sm' 
                          : 'hover:bg-slate-100 text-slate-800 font-medium'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        <span className="text-xs tracking-tight truncate">{exam.title}</span>
                        {exam.duration && (
                          <span className={`text-[10px] px-2 py-0.5 rounded-md ${
                            isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
                          }`}>
                            {exam.duration}m
                          </span>
                        )}
                      </div>
                      <div className={`w-5 h-5 rounded-lg border-2 flex items-center justify-center shrink-0 transition-all ${
                        isSelected 
                          ? 'bg-emerald-500 border-emerald-500 text-white' 
                          : 'border-slate-300 bg-white'
                      }`}>
                        {isSelected && (
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4">
                            <path d="M5 13l4 4L19 7"/>
                          </svg>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Quick Actions Footer */}
            <div className="p-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button 
                  type="button"
                  onClick={handleSelectAll}
                  disabled={exams.length === 0}
                  className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-700 hover:bg-slate-200 rounded-lg transition-all disabled:opacity-40"
                >
                  Select All
                </button>
                <button 
                  type="button"
                  onClick={handleClearAll}
                  disabled={selectedIds.length === 0}
                  className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-rose-600 hover:bg-rose-50 rounded-lg transition-all disabled:opacity-40"
                >
                  Clear All
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-all shadow-sm"
              >
                Done ✓
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MultiSelectExams;
