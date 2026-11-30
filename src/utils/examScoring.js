/**
 * Shared option normalization and score calculation helpers for exams and submissions.
 * Ensures consistent scoring regardless of whether correct_option or selected answers
 * are stored as numbers, numeric strings, option letters (A-D), or option text.
 */

const LETTER_INDEX_MAP = { A: 0, B: 1, C: 2, D: 3 };

/**
 * Normalizes a raw answer value (index, numeric string, letter, prefixed letter, or text)
 * into a 0-based option index, or null if it cannot be resolved.
 */
export function normalizeOptionIndex(rawAnswer, options = []) {
  if (rawAnswer === undefined || rawAnswer === null || rawAnswer === '') {
    return null;
  }

  if (typeof rawAnswer === 'number' && Number.isInteger(rawAnswer)) {
    return rawAnswer >= 0 ? rawAnswer : null;
  }

  const trimmed = String(rawAnswer).trim();
  if (!trimmed) return null;

  const upper = trimmed.toUpperCase();
  if (Object.prototype.hasOwnProperty.call(LETTER_INDEX_MAP, upper)) {
    return LETTER_INDEX_MAP[upper];
  }

  if (/^\d+$/.test(trimmed)) {
    const parsed = parseInt(trimmed, 10);
    return parsed >= 0 ? parsed : null;
  }

  const prefixMatch = trimmed.match(/^([A-D])[.)\s:-]/i);
  if (prefixMatch) {
    const letter = prefixMatch[1].toUpperCase();
    if (Object.prototype.hasOwnProperty.call(LETTER_INDEX_MAP, letter)) {
      return LETTER_INDEX_MAP[letter];
    }
  }

  if (Array.isArray(options) && options.length > 0) {
    const lower = trimmed.toLowerCase();
    const exactIdx = options.findIndex(
      (opt) => String(opt || '').trim().toLowerCase() === lower
    );
    if (exactIdx !== -1) return exactIdx;
  }

  return null;
}

/**
 * Resolves the candidate's selected 0-based option index for a question.
 * Checks question index keys (number/string) and question id keys for resilience.
 */
export function resolveSelectedAnswerIndex(answers, question, questionIndex) {
  if (!answers || typeof answers !== 'object') return null;

  let rawSelection;
  if (question?.id !== undefined && answers[question.id] !== undefined) {
    rawSelection = answers[question.id];
  } else if (answers[questionIndex] !== undefined) {
    rawSelection = answers[questionIndex];
  } else if (answers[String(questionIndex)] !== undefined) {
    rawSelection = answers[String(questionIndex)];
  }

  return normalizeOptionIndex(rawSelection, question?.options);
}

/**
 * Checks whether the candidate's answer for a question matches its correct option.
 */
export function isQuestionAnswerCorrect(question, questionIndex, answers) {
  const selectedIdx = resolveSelectedAnswerIndex(answers, question, questionIndex);
  const correctIdx = normalizeOptionIndex(question?.correct_option, question?.options);
  return selectedIdx !== null && correctIdx !== null && selectedIdx === correctIdx;
}

/**
 * Calculates total score across all exam questions.
 */
export function calculateExamScore(questions = [], answers = {}, pointsPerQuestion = 5) {
  if (!Array.isArray(questions) || questions.length === 0) return 0;
  let score = 0;
  questions.forEach((question, index) => {
    if (isQuestionAnswerCorrect(question, index, answers)) {
      score += pointsPerQuestion;
    }
  });
  return score;
}

/**
 * Normalizes an exam title for duplicate comparison (trim, collapse whitespace, lowercase).
 */
export function normalizeExamTitle(title) {
  return String(title || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Extracts per-exam attempt breakdown counts (Not Visited, Not Answered, Answered, Reviewed)
 * matching the ExamPortal MAP legend counters. Falls back cleanly for legacy submissions.
 */
export function getSubmissionAttemptStats(submission) {
  const total = Math.max(0, Number(submission?.total_questions) || 0);
  const rawAnswers = submission?.answers && typeof submission.answers === 'object' ? submission.answers : {};
  const meta = rawAnswers._meta && typeof rawAnswers._meta === 'object' ? rawAnswers._meta : null;

  if (meta) {
    return {
      notVisited: Math.max(0, Number(meta.not_visited) || 0),
      notAnswered: Math.max(0, Number(meta.not_answered) || 0),
      answered: Math.max(0, Number(meta.answered) || 0),
      reviewed: Math.max(0, Number(meta.reviewed) || 0),
      hasDetailedMeta: true,
    };
  }

  const answered = Object.entries(rawAnswers).filter(
    ([key, val]) => key !== '_meta' && val !== undefined && val !== null && val !== ''
  ).length;

  return {
    notVisited: 0,
    notAnswered: Math.max(0, total - answered),
    answered,
    reviewed: 0,
    hasDetailedMeta: false,
  };
}

