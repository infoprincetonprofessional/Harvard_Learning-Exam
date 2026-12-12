import React, { useState, useEffect } from 'react';
import supabase from '../../utils/supabase';
import * as XLSX from 'xlsx';
import { useToast, useConfirm } from '../common/AlertProvider';
import { normalizeOptionIndex } from '../../utils/examScoring';
import { useUrlParam } from '../../utils/useUrlParam';

const REQUIRED_QUESTION_COUNT = 40;

const BASE_SAMPLE_QUESTIONS = [
  {
    question: 'Which governance process ensures that program benefits are sustained after transition to operations?',
    options: [
      'Program Initiation',
      'Benefits Sustainment',
      'Risk Identification',
      'Vendor Solicitation',
    ],
    correctOption: 1,
    explanation: 'Benefits Sustainment transfers ongoing realization accountability to operational owners after program closure.',
  },
  {
    question: 'In Quality Management, which tool plots causes sorted from most frequent to least frequent alongside a cumulative percentage line?',
    options: [
      'Control Chart',
      'Scatter Diagram',
      'Pareto Chart',
      'Affinity Diagram',
    ],
    correctOption: 2,
    explanation: 'A Pareto Chart combines bars in descending frequency with a cumulative percentage curve based on the 80/20 principle.',
  },
  {
    question: 'What is the primary purpose of an information security risk assessment?',
    options: [
      'Identify threats, vulnerabilities, and business impact to prioritize controls',
      'Eliminate all organizational budgets for IT',
      'Replace Disaster Recovery Testing',
      'Publish confidential incident logs publicly',
    ],
    correctOption: 0,
    explanation: 'Risk assessments quantify likelihood and business impact so security investments focus on the highest-priority risks.',
  },
];

function buildSampleQuestionSet(count = REQUIRED_QUESTION_COUNT) {
  return Array.from({ length: count }, (_, idx) => {
    if (idx < BASE_SAMPLE_QUESTIONS.length) {
      return BASE_SAMPLE_QUESTIONS[idx];
    }
    const qNum = idx + 1;
    return {
      question: `Sample Question ${qNum}: Replace with your actual assessment question text?`,
      options: [
        `Option A for Question ${qNum}`,
        `Option B for Question ${qNum}`,
        `Option C for Question ${qNum}`,
        `Option D for Question ${qNum}`,
      ],
      correctOption: idx % 4,
      explanation: `Brief explanation for the correct answer to Question ${qNum}.`,
    };
  });
}

const DEMO_QUESTION_TXT = `======================================================================
HARVARD LEARNING EXAM PORTAL - CHATGPT / AI QUESTION FORMAT DEMO
======================================================================
HOW TO USE WITH CHATGPT OR ANY AI AGENT:
1. Copy this entire file or upload it to ChatGPT / Claude / Gemini.
2. Ask: "Generate EXACTLY 40 multiple-choice questions on [YOUR TOPIC] using the EXACT same JSON array format shown below."
3. Copy ONLY the JSON array output and paste it into Direct Code Injection.

STRICT PORTAL RULE:
- Every upload MUST contain EXACTLY 40 valid questions (not fewer and not more than 40).

FIELD RULES:
- "question"      : Question text (string, required)
- "options"       : Array of exactly 4 answer strings [Option A, Option B, Option C, Option D]
- "correctOption" : 0-based index of the correct answer -> 0 = A, 1 = B, 2 = C, 3 = D
                    (Note: "A"-"D" letters or 1-4 numbering are also auto-detected, but 0-3 is recommended)
- "explanation"   : Brief explanation of why the answer is correct (optional string)
======================================================================

${JSON.stringify(BASE_SAMPLE_QUESTIONS, null, 2)}
`;

function resolveBatchCorrectIndex(rawAns, options, batchUsesZeroIndex) {
  if (rawAns === undefined || rawAns === null || rawAns === '') return 0;
  const cleanAns = String(rawAns).trim();
  const upperAns = cleanAns.toUpperCase();

  if (/^\d+$/.test(cleanAns)) {
    const num = parseInt(cleanAns, 10);
    if (batchUsesZeroIndex) {
      return Math.min(Math.max(num, 0), 3);
    }
    if (num >= 1 && num <= 4) {
      return num - 1;
    }
    return Math.min(Math.max(num, 0), 3);
  }

  if (['A', 'B', 'C', 'D'].includes(upperAns)) {
    return ['A', 'B', 'C', 'D'].indexOf(upperAns);
  }

  const normalized = normalizeOptionIndex(cleanAns, options);
  if (normalized !== null && normalized >= 0 && normalized < options.length) {
    return normalized;
  }

  const softMatchIdx = options.findIndex(
    (opt) => opt && (opt.toLowerCase().includes(cleanAns.toLowerCase()) || cleanAns.toLowerCase().includes(opt.toLowerCase()))
  );
  return softMatchIdx !== -1 ? softMatchIdx : 0;
}

function normalizeQuestionKey(text) {
  return String(text || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function findDuplicateOptionText(options) {
  const seen = new Set();
  for (const rawOpt of options) {
    const clean = String(rawOpt || '').trim();
    if (!clean) continue;
    const key = clean.replace(/\s+/g, ' ').toLowerCase();
    if (seen.has(key)) return clean;
    seen.add(key);
  }
  return null;
}

function validateExactBatchUpload(questionsToInsert, existingQuestions, invalidCount = 0) {
  if (invalidCount > 0) {
    return `Found ${invalidCount} incomplete or invalid question${invalidCount === 1 ? '' : 's'} (missing question text or options). Fix all rows so there are strictly ${REQUIRED_QUESTION_COUNT} complete questions.`;
  }
  if (!Array.isArray(questionsToInsert) || questionsToInsert.length === 0) {
    return 'No valid questions found. Please check your file format and columns.';
  }
  if (questionsToInsert.length !== REQUIRED_QUESTION_COUNT) {
    return questionsToInsert.length < REQUIRED_QUESTION_COUNT
      ? `Only ${questionsToInsert.length} valid question${questionsToInsert.length === 1 ? '' : 's'} found. Strictly ${REQUIRED_QUESTION_COUNT} questions are required (cannot upload below ${REQUIRED_QUESTION_COUNT}).`
      : `Found ${questionsToInsert.length} questions. Strictly ${REQUIRED_QUESTION_COUNT} questions are required (cannot upload above ${REQUIRED_QUESTION_COUNT}).`;
  }

  const existingList = Array.isArray(existingQuestions) ? existingQuestions : [];
  if (existingList.length + questionsToInsert.length > REQUIRED_QUESTION_COUNT) {
    return `This exam already has ${existingList.length} question${existingList.length === 1 ? '' : 's'}. Delete existing questions first so the exam contains strictly ${REQUIRED_QUESTION_COUNT} questions.`;
  }

  const seenBatch = new Map();
  const existingKeys = new Set(existingList.map((q) => normalizeQuestionKey(q.question_text)));

  for (let i = 0; i < questionsToInsert.length; i++) {
    const q = questionsToInsert[i];
    const key = normalizeQuestionKey(q.question_text);
    const preview = q.question_text.length > 55 ? `${q.question_text.slice(0, 55)}...` : q.question_text;

    if (seenBatch.has(key)) {
      return `Duplicate question found inside upload: Question #${i + 1} duplicates Question #${seenBatch.get(key)} ("${preview}"). Please remove duplicates so all ${REQUIRED_QUESTION_COUNT} questions are unique.`;
    }
    if (existingKeys.has(key)) {
      return `Duplicate question detected: Question #${i + 1} ("${preview}") already exists in this exam.`;
    }

    const dupOption = findDuplicateOptionText(q.options);
    if (dupOption) {
      return `Duplicate option found in Question #${i + 1} ("${dupOption}"). All options within a question must be unique.`;
    }

    seenBatch.set(key, i + 1);
  }

  return null;
}

function parseJsonQuestionItems(rawInput) {
  let rawText = String(rawInput || '').trim();
  if (!rawText) return [];

  // Extract fenced code block content if markdown fences are included
  const fenceMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    rawText = fenceMatch[1].trim();
  }

  // Handle outer escaped string wrapper if copied as a JSON string literal
  if (rawText.startsWith('"') && rawText.endsWith('"') && (rawText.includes('\\"') || rawText.includes('{'))) {
    try {
      const unquoted = JSON.parse(rawText);
      if (typeof unquoted === 'string') rawText = unquoted.trim();
    } catch {
      // ignore
    }
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (firstErr) {
    // Fallback: extract embedded JSON array [...] or object {...} from prompt/prose text
    const firstBracket = rawText.indexOf('[');
    const lastBracket = rawText.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      parsed = JSON.parse(rawText.slice(firstBracket, lastBracket + 1));
    } else {
      throw firstErr;
    }
  }

  if (typeof parsed === 'string') {
    parsed = JSON.parse(parsed);
  }

  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    if (Array.isArray(parsed.data)) return parsed.data;
    if (Array.isArray(parsed.questions)) return parsed.questions;
    if (Array.isArray(parsed.items)) return parsed.items;
    if (Array.isArray(parsed.mcqs)) return parsed.mcqs;
    if (Array.isArray(parsed.quiz)) return parsed.quiz;
    if (Array.isArray(parsed.records)) return parsed.records;
    const arrayProperty = Object.values(parsed).find((v) => Array.isArray(v));
    return arrayProperty || [parsed];
  }
  return [parsed];
}

const ManageQuestions = ({ exam, onBack }) => {
  const toast = useToast();
  const confirm = useConfirm();
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newQuestion, setNewQuestion] = useState({
    question_text: '',
    options: ['', '', '', ''],
    correct_option: 0,
    explanation: ''
  });
  const [isUploading, setIsUploading] = useState(false);
  const [isInjectingJson, setIsInjectingJson] = useState(false);
  const [isAddingSingle, setIsAddingSingle] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [jsonError, setJsonError] = useState('');
  const [jsonModalParam, setJsonModalParam] = useUrlParam('json');
  const showJsonModal = jsonModalParam === '1';
  const setShowJsonModal = (open) => {
    setJsonError('');
    setJsonModalParam(open ? '1' : '');
  };
  const [jsonInput, setJsonInput] = useState('');
  const [isDeletingAll, setIsDeletingAll] = useState(false);

  useEffect(() => {
    fetchQuestions();
  }, [exam.id]);

  const fetchQuestions = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('questions')
      .select('*')
      .eq('exam_id', exam.id)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true });
    
    if (data) setQuestions(data);
    if (error) toast('Failed to load questions: ' + error.message, 'error');
    setLoading(false);
  };

  const handleAddQuestion = async (e) => {
    e.preventDefault();
    if (isAddingSingle) return;
    setUploadError('');

    if (questions.length >= REQUIRED_QUESTION_COUNT) {
      const msg = `Maximum limit reached: Each exam can contain strictly ${REQUIRED_QUESTION_COUNT} questions.`;
      setUploadError(msg);
      toast(msg, 'error');
      return;
    }

    const trimmedQuestion = newQuestion.question_text.trim();
    const trimmedOptions = newQuestion.options.map((opt) => opt.trim());
    if (!trimmedQuestion || trimmedOptions.some((opt) => !opt)) {
      const msg = 'Please enter the question text and all 4 options.';
      setUploadError(msg);
      toast(msg, 'error');
      return;
    }

    const newKey = normalizeQuestionKey(trimmedQuestion);
    if (questions.some((q) => normalizeQuestionKey(q.question_text) === newKey)) {
      const msg = 'Duplicate question detected: This question already exists in this exam.';
      setUploadError(msg);
      toast(msg, 'error');
      return;
    }

    const dupOpt = findDuplicateOptionText(trimmedOptions);
    if (dupOpt) {
      const msg = `Duplicate option detected ("${dupOpt}"). All 4 options must be unique.`;
      setUploadError(msg);
      toast(msg, 'error');
      return;
    }

    setIsAddingSingle(true);
    try {
      const { error } = await supabase
        .from('questions')
        .insert([{
          exam_id: exam.id,
          question_text: trimmedQuestion,
          options: trimmedOptions,
          correct_option: parseInt(newQuestion.correct_option, 10),
          explanation: newQuestion.explanation.trim()
        }]);

      if (!error) {
        setNewQuestion({
          question_text: '',
          options: ['', '', '', ''],
          correct_option: 0,
          explanation: ''
        });
        toast('Question added successfully!', 'success');
        fetchQuestions();
      } else {
        setUploadError('Error adding question: ' + error.message);
        toast('Error adding question: ' + error.message, 'error');
      }
    } finally {
      setIsAddingSingle(false);
    }
  };

  const handleDeleteQuestion = async (id) => {
    const isConfirmed = await confirm({
      title: 'Delete Question',
      message: 'Are you sure you want to delete this question? This cannot be undone.',
      type: 'error',
      confirmText: 'Delete'
    });
    if (!isConfirmed) return;
    const { error } = await supabase.from('questions').delete().eq('id', id);
    if (!error) fetchQuestions();
  };

  const handleDeleteAllQuestions = async () => {
    if (questions.length === 0) return;
    const countToDelete = questions.length;
    const isConfirmed = await confirm({
      title: 'Delete All Questions',
      message: `Are you sure you want to permanently delete all ${countToDelete} questions from this exam? This action cannot be reversed.`,
      type: 'error',
      confirmText: `Delete All (${countToDelete})`
    });
    if (!isConfirmed) return;

    try {
      setIsDeletingAll(true);

      // Collect all question IDs currently loaded
      const questionIds = questions.map(q => q.id).filter(Boolean);

      // 1. Delete by Primary Key in batches (avoids URL length limits and ensures direct row deletion)
      if (questionIds.length > 0) {
        for (let i = 0; i < questionIds.length; i += 30) {
          const batch = questionIds.slice(i, i + 30);
          const { error: batchErr } = await supabase
            .from('questions')
            .delete()
            .in('id', batch);
          if (batchErr) {
            console.warn('Batch delete warning:', batchErr);
          }
        }
      }

      // 2. Also delete by exam_id filter to catch any remaining questions
      if (exam?.id) {
        await supabase
          .from('questions')
          .delete()
          .eq('exam_id', exam.id);
      }

      // 3. Immediately clear local state
      setQuestions([]);

      // 4. Check for any stubborn rows and delete individually if needed
      if (exam?.id) {
        const { data: remaining } = await supabase
          .from('questions')
          .select('id')
          .eq('exam_id', exam.id);

        if (remaining && remaining.length > 0) {
          await Promise.all(
            remaining.map(r => supabase.from('questions').delete().eq('id', r.id))
          );
        }
      }

      // 5. Final sync from database
      await fetchQuestions();
      toast(`All ${countToDelete} questions deleted permanently`, 'success');
    } catch (err) {
      console.error('Delete All Questions Error:', err);
      toast('Failed to delete questions: ' + err.message, 'error');
      fetchQuestions();
    } finally {
      setIsDeletingAll(false);
    }
  };

  // Real-time detection of question count in pasted JSON
  const detectedQuestionCount = React.useMemo(() => {
    if (!jsonInput.trim()) return 0;
    try {
      const items = parseJsonQuestionItems(jsonInput);
      return items.filter(it => it && (it.question || it.question_text || it.text)).length;
    } catch {
      return 0;
    }
  }, [jsonInput]);

  const triggerTextDownload = (content, filename, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadDemoTxt = () => {
    triggerTextDownload(DEMO_QUESTION_TXT, 'harvard_questions_demo.txt', 'text/plain;charset=utf-8');
    toast('Demo prompt file (harvard_questions_demo.txt) downloaded!', 'success');
  };

  const handleDownloadDemoJson = () => {
    const sampleJson = JSON.stringify(buildSampleQuestionSet(REQUIRED_QUESTION_COUNT), null, 2);
    triggerTextDownload(sampleJson, 'harvard_questions_example_40.json', 'application/json;charset=utf-8');
    toast('40-question JSON example (harvard_questions_example_40.json) downloaded!', 'success');
  };

  const handleDownloadDemoExcel = () => {
    const letters = ['A', 'B', 'C', 'D'];
    const sampleRows = buildSampleQuestionSet(REQUIRED_QUESTION_COUNT).map((q) => ({
      Question: q.question,
      'Option A': q.options[0],
      'Option B': q.options[1],
      'Option C': q.options[2],
      'Option D': q.options[3],
      'Correct Answer': letters[q.correctOption] || 'A',
      Explanation: q.explanation,
    }));

    const worksheet = XLSX.utils.json_to_sheet(sampleRows);
    worksheet['!cols'] = [
      { wch: 62 },
      { wch: 28 },
      { wch: 28 },
      { wch: 28 },
      { wch: 28 },
      { wch: 16 },
      { wch: 48 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Questions_40');
    XLSX.writeFile(workbook, 'harvard_questions_example_40.xlsx');
    toast('40-question Excel example (harvard_questions_example_40.xlsx) downloaded!', 'success');
  };

  const handleExcelUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsUploading(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        setUploadError('');
        const data = new Uint8Array(event.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        if (jsonData.length < 2) throw new Error('Excel file is empty or missing data rows');

        const headers = jsonData[0].map(h => String(h || '').trim().toLowerCase());
        const rows = jsonData
          .slice(1)
          .filter((row) => Array.isArray(row) && row.some((cell) => cell !== undefined && cell !== null && String(cell).trim() !== ''));

        // 1. Intelligent Column Mapping
        const findColumn = (keywords) => {
          return headers.findIndex(h => keywords.some(k => h.includes(k)));
        };

        const colIdx = {
          question: findColumn(['question', 'ques', 'text']),
          options: [
            findColumn(['opt1', 'option a', ' a', 'opt_1']),
            findColumn(['opt2', 'option b', ' b', 'opt_2']),
            findColumn(['opt3', 'option c', ' c', 'opt_3']),
            findColumn(['opt4', 'option d', ' d', 'opt_4'])
          ],
          answer: findColumn(['correct', 'answer', 'ans', 'right']),
          explanation: findColumn(['explanation', 'description', 'desc', 'solution', 'sol'])
        };

        // Fallback for options if direct keywords fail (Case 2: a, b, c, d columns)
        if (colIdx.options.some(idx => idx === -1)) {
          colIdx.options = [
            headers.findIndex(h => h === 'a' || h === '1'),
            headers.findIndex(h => h === 'b' || h === '2'),
            headers.findIndex(h => h === 'c' || h === '3'),
            headers.findIndex(h => h === 'd' || h === '4')
          ];
        }

        const batchUsesZeroIndex = rows.some((row) => {
          const raw = colIdx.answer !== -1 ? row[colIdx.answer] : undefined;
          return raw === 0 || String(raw).trim() === '0';
        });

        let successCount = 0;
        let skipCount = 0;

        const questionsToInsert = rows.map((row) => {
          const rawQuestion = row[colIdx.question];
          const rawOptions = colIdx.options.map(idx => row[idx]);
          const rawAnswer = colIdx.answer !== -1 ? row[colIdx.answer] : undefined;
          const rawExp = colIdx.explanation !== -1 ? row[colIdx.explanation] : '';

          // Data Cleaning & Validation
          const questionText = String(rawQuestion || '').trim();
          const options = rawOptions.map(opt => String(opt || '').trim());
          const explanation = String(rawExp || '').trim();

          if (!questionText || options.filter(o => o).length < 2) {
            skipCount++;
            return null;
          }

          const correctIdx = resolveBatchCorrectIndex(rawAnswer, options, batchUsesZeroIndex);

          successCount++;
          return {
            exam_id: exam.id,
            question_text: questionText,
            options: options.slice(0, 4), // Ensure exactly 4 options
            correct_option: correctIdx,
            explanation: explanation
          };
        }).filter(q => q !== null);

        const validationError = validateExactBatchUpload(questionsToInsert, questions, skipCount);
        if (validationError) {
          setUploadError(validationError);
          toast(validationError, 'error');
          return;
        }

        const { error } = await supabase.from('questions').insert(questionsToInsert);
        if (error) throw error;
        setUploadError('');
        toast(`Uploaded all ${successCount} unique questions successfully!`, 'success');
        fetchQuestions();
      } catch (err) {
        console.error('Excel parse error:', err);
        const errMsg = 'Excel Upload Error: ' + err.message;
        setUploadError(errMsg);
        toast(errMsg, 'error');
      } finally {
        setIsUploading(false);
        e.target.value = ''; 
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleJsonInject = async () => {
    if (isInjectingJson) return;
    setJsonError('');

    try {
      if (!jsonInput.trim()) {
        const msg = 'Please paste JSON containing strictly 40 questions.';
        setJsonError(msg);
        toast(msg, 'error');
        return;
      }

      let items = [];
      try {
        items = parseJsonQuestionItems(jsonInput);
      } catch (e) {
        throw new Error('Invalid JSON format: ' + e.message);
      }

      let successCount = 0;
      let skipCount = 0;

      const extractRawAnswer = (item) => {
        if (!item || typeof item !== 'object') return undefined;
        return item.correctOption !== undefined ? item.correctOption :
          item.correct_option !== undefined ? item.correct_option :
          item.correctAnswer !== undefined ? item.correctAnswer :
          item.correct_answer !== undefined ? item.correct_answer :
          item.right_answer !== undefined ? item.right_answer :
          item.answer !== undefined ? item.answer : item.ans;
      };

      // Detect whether numeric answers in this batch are 0-indexed (0..3) or 1-indexed (1..4)
      const batchUsesZeroIndex = items.some((item) => {
        const raw = extractRawAnswer(item);
        return raw === 0 || String(raw).trim() === '0';
      });

      const questionsToInsert = items.map((item) => {
        // Smart mapping logic
        const questionText = (item.question || item.question_text || item.text || '').trim();
        let options = [];
        
        if (Array.isArray(item.options)) {
          options = item.options.map(opt => String(opt || '').trim());
        } else {
          // Check for opt1, opt2 etc
          options = [
            item.opt1 || item.option1 || item.a || '',
            item.opt2 || item.option2 || item.b || '',
            item.opt3 || item.option3 || item.c || '',
            item.opt4 || item.option4 || item.d || ''
          ].map(opt => String(opt || '').trim());
        }

        const explanation = (item.explanation || item.description || item.desc || item.solution || '').trim();
        
        if (!questionText || options.filter(o => o).length < 2) {
          skipCount++;
          return null;
        }

        const rawAns = extractRawAnswer(item);
        const correctIdx = resolveBatchCorrectIndex(rawAns, options, batchUsesZeroIndex);

        successCount++;
        return {
          exam_id: exam.id,
          question_text: questionText,
          options: options.slice(0, 4),
          correct_option: correctIdx,
          explanation: explanation
        };
      }).filter(q => q !== null);

      const validationError = validateExactBatchUpload(questionsToInsert, questions, skipCount);
      if (validationError) {
        setJsonError(validationError);
        toast(validationError, 'error');
        return;
      }

      setIsInjectingJson(true);
      const { error } = await supabase.from('questions').insert(questionsToInsert);
      if (error) throw error;
      toast(`Injected all ${successCount} unique questions successfully!`, 'success');
      setJsonInput('');
      setJsonError('');
      setUploadError('');
      setShowJsonModal(false);
      fetchQuestions();
    } catch (err) {
      setJsonError(err.message);
      toast(err.message, 'error');
    } finally {
      setIsInjectingJson(false);
    }
  };

  return (
    <div className="manage-questions animate-fade-in relative z-10 w-full min-h-[500px]">
      {/* Header Container */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10 pb-8 border-b" style={{ borderColor: 'var(--glass-border)' }}>
        <div>
          <button 
            onClick={onBack} 
            className="flex items-center gap-2 mb-4 text-primary-500 hover:text-primary-400 transition-colors font-bold text-sm tracking-wide"
          >
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
            Back to Exams
          </button>
          <h2 className="text-3xl md:text-4xl font-black tracking-tight flex flex-col md:flex-row md:items-baseline gap-2" style={{ color: 'var(--text-dark)' }}>
            {exam.title} 
            <span className="font-medium opacity-50 text-xl tracking-normal" style={{ color: 'var(--text-light)' }}>- Questions</span>
          </h2>
        </div>
        
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <label className="btn-premium flex items-center justify-center gap-2 cursor-pointer !px-6 !py-3.5 h-13 flex-1 sm:flex-none">
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
            {isUploading ? 'Uploading...' : 'Upload Excel (40)'}
            <input type="file" accept=".xlsx, .xls" onChange={handleExcelUpload} style={{ display: 'none' }} disabled={isUploading} />
          </label>

          <button
            type="button"
            onClick={handleDownloadDemoExcel}
            className="flex items-center justify-center gap-2 !px-4 !py-3.5 h-13 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 border border-emerald-500/25 transition-all font-bold text-xs uppercase tracking-wider active:scale-95 flex-1 sm:flex-none"
            title="Download 40-question Example Excel (.xlsx) file"
          >
            <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
            Sample Excel
          </button>

          <button 
            type="button"
            onClick={() => setShowJsonModal(true)}
            className="flex items-center justify-center gap-2 !px-6 !py-3.5 h-13 rounded-2xl bg-[#0F172A] text-white hover:bg-[#1E293B] transition-all font-bold shadow-xl border border-white/10 flex-1 sm:flex-none"
          >
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5" /></svg>
            Paste JSON (40)
          </button>

          <button
            type="button"
            onClick={handleDownloadDemoJson}
            className="flex items-center justify-center gap-2 !px-4 !py-3.5 h-13 rounded-2xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 border border-indigo-500/25 transition-all font-bold text-xs uppercase tracking-wider active:scale-95 flex-1 sm:flex-none"
            title="Download 40-question Example JSON (.json) file"
          >
            <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
            Sample JSON
          </button>
        </div>
      </div>

      {uploadError && (
        <div className="mb-8 p-4 sm:p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start justify-between gap-4 shadow-sm animate-fade-in">
          <div className="flex items-start gap-3">
            <svg className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" /></svg>
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-rose-800 mb-0.5">Upload Rejected</p>
              <p className="text-sm font-semibold">{uploadError}</p>
            </div>
          </div>
          <button type="button" onClick={() => setUploadError('')} className="p-1 hover:bg-rose-100 rounded-lg text-rose-500 font-bold text-xs shrink-0">✕</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start relative max-w-full">
        {/* Add Question Form - Sticky on Desktop */}
        <div className="lg:col-span-5 glass-card-saas p-5 sm:p-8 lg:sticky lg:top-8 w-full order-2 lg:order-1 animate-slide-up">
          <h3 className="text-xl font-black tracking-tight mb-6 flex items-center gap-3" style={{ color: 'var(--text-dark)' }}>
            <span className="w-8 h-8 rounded-lg bg-primary-500/10 text-primary-500 flex items-center justify-center">
              <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/></svg>
            </span>
            Add Single Question
          </h3>
          
          <form onSubmit={handleAddQuestion} className="flex flex-col gap-5">
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--text-light)] ml-2">Question Text</label>
              <textarea 
                placeholder="Enter question text here..." 
                value={newQuestion.question_text}
                onChange={(e) => setNewQuestion({...newQuestion, question_text: e.target.value})}
                required
                className="input-premium w-full resize-y min-h-[120px] py-4"
              />
            </div>

            <div className="space-y-3">
              <label className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--text-light)] ml-2">Options</label>
              {newQuestion.options.map((opt, idx) => (
                <div key={idx} className="relative group">
                  <div className="absolute inset-y-0 left-0 w-12 flex items-center justify-center font-black pointer-events-none transition-colors group-focus-within:text-primary-500" style={{ color: 'var(--text-light)' }}>
                    {String.fromCharCode(65 + idx)}
                  </div>
                  <input 
                    type="text" 
                    placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                    value={opt}
                    onChange={(e) => {
                      const newOpts = [...newQuestion.options];
                      newOpts[idx] = e.target.value;
                      setNewQuestion({...newQuestion, options: newOpts});
                    }}
                    required
                    className="input-premium w-full py-3"
                    style={{ paddingLeft: '3.5rem' }}
                  />
                </div>
              ))}
            </div>

            <div className="space-y-1 pt-2">
              <label className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--text-light)] ml-2">Correct Option</label>
              <div className="relative">
                <select 
                  value={newQuestion.correct_option}
                  onChange={(e) => setNewQuestion({...newQuestion, correct_option: e.target.value})}
                  className="input-premium w-full appearance-none py-3 cursor-pointer"
                >
                  {newQuestion.options.map((_, idx) => (
                    <option key={idx} value={idx}>Option {String.fromCharCode(65 + idx)}</option>
                  ))}
                </select>
                <div className="absolute inset-y-0 right-4 flex items-center pointer-events-none text-[color:var(--text-light)]">
                  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--text-light)] ml-2">Explanation (Optional)</label>
              <textarea 
                placeholder="Optional explanation for the correct answer..." 
                value={newQuestion.explanation}
                onChange={(e) => setNewQuestion({...newQuestion, explanation: e.target.value})}
                className="input-premium w-full resize-y min-h-[80px] py-3 text-sm"
              />
            </div>
            
            <button type="submit" disabled={isAddingSingle} className="btn-premium w-full !py-4 font-black tracking-wide flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed">
              {isAddingSingle ? 'Adding...' : 'Add Question'}
              <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
            </button>
          </form>
          
          {/* Documentation Block */}
          <div className="mt-8 p-5 rounded-2xl border bg-primary-500/5" style={{ borderColor: 'var(--glass-border)' }}>
            <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
              <h4 className="font-black text-primary-500 text-sm tracking-wide flex items-center gap-2">
                <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                Excel & JSON Rules (Strictly {REQUIRED_QUESTION_COUNT})
              </h4>
              <button
                type="button"
                onClick={handleDownloadDemoExcel}
                className="text-[11px] font-black uppercase tracking-wider text-emerald-700 hover:underline flex items-center gap-1"
              >
                Download .xlsx Example
              </button>
            </div>
            <div className="space-y-2 text-xs font-medium" style={{ color: 'var(--text-light)' }}>
              <p>Batch uploads (Excel & JSON) accept <strong>strictly {REQUIRED_QUESTION_COUNT} questions</strong> (neither below nor above {REQUIRED_QUESTION_COUNT}).</p>
              <p>Supported Excel Column Headers:</p>
              <div className="flex flex-col gap-3 mt-2">
                <div className="flex flex-wrap gap-2 text-[10px]">
                  {['question', 'opt1', 'opt2', 'opt3', 'opt4', 'correct_option', 'description'].map(h => (
                    <span key={h} className="px-2 py-1 rounded bg-blue-500/10 text-blue-500 font-bold font-mono">{h}</span>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 text-[10px]">
                  {['Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Answer', 'Explanation'].map(h => (
                    <span key={h} className="px-2 py-1 rounded bg-slate-500/10 text-slate-500 font-bold font-mono">{h}</span>
                  ))}
                </div>
              </div>
              <p className="mt-2 text-[11px] opacity-70">* Answer can be A/B/C/D, 0-3, 1-4, or exact option text.</p>
            </div>
          </div>
        </div>

        {/* Question Schema List */}
        <div className="lg:col-span-7 flex flex-col gap-6 order-1 lg:order-2 w-full">
          <div className="flex items-center justify-between mb-2 flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <h3 className="text-xl font-black tracking-tight" style={{ color: 'var(--text-dark)' }}>Existing Questions</h3>
              <span className="text-sm font-black bg-primary-500/10 text-primary-500 px-3.5 py-1 rounded-full border border-primary-500/20 shadow-sm">
                {questions.length} / {REQUIRED_QUESTION_COUNT} Added
              </span>
            </div>

            {questions.length > 0 && (
              <button
                type="button"
                onClick={handleDeleteAllQuestions}
                disabled={isDeletingAll}
                className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all active:scale-95 shadow-sm"
                title="Delete all questions in this exam"
              >
                <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                {isDeletingAll ? 'Deleting All...' : 'Delete All Questions'}
              </button>
            )}
          </div>
          
          <div className="flex flex-col gap-5 min-w-0 w-full animate-slide-up" style={{ animationDelay: '100ms' }}>
            {loading ? (
              <div className="py-12 flex justify-center w-full">
                <div className="w-10 h-10 border-4 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
              </div>
            ) : questions.length === 0 ? (
              <div className="py-16 flex flex-col items-center justify-center border-2 border-dashed rounded-3xl w-full" style={{ borderColor: 'var(--glass-border)' }}>
                <svg className="text-slate-400 mb-4 opacity-30" width="64" height="64" fill="none" stroke="currentColor" strokeWidth="1" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                <p className="text-[color:var(--text-light)] font-bold text-lg">No questions added for this exam yet.</p>
              </div>
            ) : (
              questions.map((q, qIdx) => (
                <div key={q.id} className="glass-card-saas p-6 group hover:-translate-y-1 transition-all duration-300 w-full overflow-hidden">
                  <div className="flex justify-between items-start gap-4 mb-4">
                    <p className="font-bold text-lg leading-snug w-full" style={{ color: 'var(--text-dark)', wordWrap: 'break-word', overflowWrap: 'break-word', hyphens: 'auto', maxWidth: '100%' }}>
                      <span className="text-primary-500 font-black mr-2">Q{qIdx + 1}.</span> 
                      <span className="break-words max-w-full">{q.question_text}</span>
                    </p>
                    <button 
                      onClick={() => handleDeleteQuestion(q.id)}
                      className="shrink-0 p-2 text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"
                      title="Delete Question"
                    >
                      <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4 w-full">
                    {q.options.map((opt, optIdx) => {
                      const isCorrect = q.correct_option === optIdx;
                      return (
                        <div 
                          key={optIdx} 
                          className={`px-4 py-3 rounded-xl border flex gap-3 transition-colors min-w-0 ${
                            isCorrect 
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-bold' 
                              : 'border-transparent font-medium'
                          }`}
                          style={!isCorrect ? { backgroundColor: 'var(--input-bg)', color: 'var(--text-light)' } : {}}
                        >
                          <span className={`${isCorrect ? 'text-emerald-500' : 'opacity-50 font-bold'} shrink-0`}>
                            {String.fromCharCode(65 + optIdx)}.
                          </span> 
                          <span className="break-words min-w-0" style={{ wordWrap: 'break-word', overflowWrap: 'break-word', maxWidth: '100%' }}>{opt}</span>
                          
                          {isCorrect && (
                            <span className="ml-auto shrink-0 flex items-center">
                              <svg width="18" height="18" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"/></svg>
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  
                  {q.explanation && (
                    <div className="p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 mt-4 flex gap-3 w-full break-words">
                      <div className="shrink-0 mt-0.5 text-blue-500">
                        <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                      </div>
                      <div style={{ wordWrap: 'break-word', overflowWrap: 'break-word', minWidth: 0, maxWidth: '100%' }}>
                        <span className="font-bold text-blue-600 dark:text-blue-400 text-sm uppercase tracking-wider block mb-1">Explanation</span>
                        <p className="text-sm font-medium leading-relaxed opacity-90 break-words" style={{ color: 'var(--text-dark)' }}>{q.explanation}</p>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}

            {/* Bottom Total & Actions Bar */}
            {questions.length > 0 && (
              <div className="p-6 rounded-3xl border bg-white shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4 mt-2" style={{ borderColor: 'var(--glass-border)' }}>
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-black">
                    <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">Registry Summary</span>
                    <p className="text-xl font-black text-[#1e293b] font-serif">
                      Total Questions Added: <span className="text-primary-500">{questions.length}</span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDeleteAllQuestions}
                  disabled={isDeletingAll}
                  className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-95 shadow-sm"
                >
                  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                  {isDeletingAll ? 'Deleting All...' : `Delete All ${questions.length} Questions`}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* JSON Injection Modal */}
      {showJsonModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="glass-card-saas w-full max-w-4xl max-h-[90dvh] overflow-y-auto animate-slide-up shadow-2xl border-white/20">
            <div className="p-5 sm:p-6 border-b border-white/10 flex flex-wrap justify-between items-center gap-3">
              <div>
                <h3 className="text-xl sm:text-2xl font-black tracking-tight" style={{ color: 'var(--text-dark)' }}>Direct Code Injection</h3>
                <p className="text-xs sm:text-sm font-medium opacity-60" style={{ color: 'var(--text-light)' }}>Paste strictly {REQUIRED_QUESTION_COUNT} JSON questions below</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadDemoJson}
                  className="px-3.5 py-2 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 border border-indigo-500/25 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all active:scale-95"
                  title="Download 40-question Example JSON (.json) file"
                >
                  <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                  Example (.json)
                </button>
                <button
                  type="button"
                  onClick={handleDownloadDemoTxt}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 border border-emerald-500/25 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all active:scale-95"
                  title="Download sample .txt format file to share with ChatGPT or AI"
                >
                  <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                  AI Prompt (.txt)
                </button>
                <button 
                  type="button"
                  onClick={() => setShowJsonModal(false)}
                  className="p-2 hover:bg-black/5 rounded-full transition-colors"
                >
                  <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              <div className="relative">
                <textarea
                  value={jsonInput}
                  onChange={(e) => {
                    setJsonInput(e.target.value);
                    if (jsonError) setJsonError('');
                  }}
                  placeholder={`[\n  {\n    "question": "Sample Question?",\n    "options": ["Opt 1", "Opt 2", "Opt 3", "Opt 4"],\n    "correctOption": 0\n  }\n]`}
                  className="w-full h-80 bg-slate-50/50 border-2 border-slate-200/50 rounded-2xl p-6 font-mono text-sm focus:border-primary-500/50 outline-none transition-all resize-none shadow-inner"
                  style={{ color: '#334155' }}
                />

                {/* Real-time Question Counter at bottom-right of textarea */}
                <div className="absolute bottom-4 right-4 z-10 pointer-events-none">
                  {detectedQuestionCount === REQUIRED_QUESTION_COUNT ? (
                    <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-black shadow-lg animate-fade-in border border-emerald-400/30">
                      <span className="w-2 h-2 rounded-full bg-white animate-ping"></span>
                      <span>{detectedQuestionCount} / {REQUIRED_QUESTION_COUNT} Questions Ready</span>
                    </div>
                  ) : detectedQuestionCount > 0 ? (
                    <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-600 text-white text-xs font-black shadow-lg animate-fade-in border border-amber-400/30">
                      <span>{detectedQuestionCount} / {REQUIRED_QUESTION_COUNT} Detected (Need exactly {REQUIRED_QUESTION_COUNT})</span>
                    </div>
                  ) : jsonInput.trim() ? (
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800 text-slate-300 text-xs font-bold shadow-md">
                      <span>0 / {REQUIRED_QUESTION_COUNT} questions detected</span>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="bg-blue-500/5 border border-blue-500/10 rounded-2xl p-4 flex gap-4">
                <div className="shrink-0 w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500">
                  <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                </div>
                <div>
                  <h4 className="font-black text-blue-600 text-[10px] uppercase tracking-[0.2em] mb-1">Smarter Mapping Engine</h4>
                  <p className="text-[11px] font-medium opacity-70" style={{ color: 'var(--text-light)' }}>
                    Strictly requires {REQUIRED_QUESTION_COUNT} questions per upload. Auto-detects: question/text, options/opt1, correctOption/ans (0-3, 1-4, or A-D).
                  </p>
                </div>
              </div>

              {jsonError && (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start justify-between gap-3 animate-fade-in">
                  <div className="flex items-start gap-2.5">
                    <svg className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" /></svg>
                    <p className="text-xs sm:text-sm font-semibold">{jsonError}</p>
                  </div>
                  <button type="button" onClick={() => setJsonError('')} className="text-rose-500 font-bold text-xs shrink-0">✕</button>
                </div>
              )}

              <button 
                type="button"
                disabled={isInjectingJson}
                onClick={handleJsonInject}
                className="w-full !py-4 rounded-2xl bg-[#0F172A] text-white hover:bg-[#1E293B] transition-all font-black tracking-widest flex items-center justify-center gap-3 group shadow-xl disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isInjectingJson
                  ? 'INJECTING QUESTIONS...'
                  : detectedQuestionCount === REQUIRED_QUESTION_COUNT 
                    ? `INJECT ALL ${REQUIRED_QUESTION_COUNT} QUESTIONS INTO DATABASE` 
                    : `VALIDATE & INJECT (${detectedQuestionCount} / ${REQUIRED_QUESTION_COUNT})`}
                <svg className="group-hover:translate-x-1 transition-transform" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageQuestions;

