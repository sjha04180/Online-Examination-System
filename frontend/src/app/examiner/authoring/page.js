'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/services/api';

const path = '/authoring';
const fieldClass =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20';
const primaryBtn =
  'inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50';
const publishBtn =
  'inline-flex items-center justify-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryBtn =
  'inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';
const dangerBtn =
  'inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50';

const choice = (text = '', isCorrect = false) => ({ text, isCorrect });

const blankQuestion = () => ({
  title: '',
  prompt: '',
  subject: 'General',
  category: 'General',
  difficulty: 'medium',
  type: 'mcq',
  marks: 1,
  negativeMarks: 0,
  options: [choice(), choice()],
  correctAnswer: '',
  tags: [],
});

const blankInlineExamQuestion = () => ({
  localKey: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  question: '',
  title: '',
  prompt: '',
  type: 'mcq',
  difficulty: 'medium',
  marks: 1,
  negativeMarks: 0,
  marksOverride: '',
  options: [choice(), choice()],
  correctAnswer: '',
});

const blankExam = () => ({
  title: '',
  description: '',
  subject: 'General',
  durationMinutes: 60,
  passingMarks: 0,
  scheduledStart: '',
  scheduledEnd: '',
  allowedCandidates: [],
  questions: [blankInlineExamQuestion()],
});

function toDatetimeLocalValue(isoOrDate) {
  if (!isoOrDate) return '';
  const dt = new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) return '';
  const offset = dt.getTimezoneOffset() * 60000;
  return new Date(dt.getTime() - offset).toISOString().slice(0, 16);
}

const types = {
  mcq: 'Multiple choice',
  true_false: 'True / False',
  short_answer: 'Short answer',
  descriptive: 'Descriptive',
};

function Field({ label, hint, children }) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      <span>{label}</span>
      {hint && <span className="ml-1 text-xs font-normal text-slate-400">{hint}</span>}
      {children}
    </label>
  );
}

function TextInput({ value, set, opts = {} }) {
  return (
    <input
      className={fieldClass}
      value={value}
      onChange={(e) => set(e.target.value)}
      {...opts}
    />
  );
}

function NumInput({ value, set, props = {} }) {
  return (
    <TextInput
      value={value}
      set={set}
      opts={{ type: 'number', step: 0.01, min: 0, required: true, ...props }}
    />
  );
}

function SelectInput({ value, set, values }) {
  return (
    <select className={fieldClass} value={value} onChange={(e) => set(e.target.value)}>
      {Object.entries(values).map(([v, label]) => (
        <option key={v} value={v}>
          {label}
        </option>
      ))}
    </select>
  );
}

async function listAll(resource, extraParams = {}) {
  const rows = [];
  for (let page = 1; ; page++) {
    const { data, pagination } = await api.get(`${path}/${resource}`, {
      params: { page, ...extraParams },
    });
    rows.push(...data);
    if (!pagination?.hasNext) return rows;
  }
}

function toInlineExamQuestion(source, marksOverride = '') {
  return {
    localKey: `${source._id}-${Math.random().toString(36).slice(2, 7)}`,
    question: source._id,
    title: source.title || '',
    prompt: source.prompt || '',
    type: source.type || 'mcq',
    difficulty: source.difficulty || 'medium',
    marks: source.marks ?? 1,
    negativeMarks: source.negativeMarks ?? 0,
    marksOverride: marksOverride ?? '',
    options:
      source.type === 'true_false'
        ? (source.options?.length === 2
            ? source.options.map((o) => ({ text: o.text, isCorrect: Boolean(o.isCorrect) }))
            : [choice('True', true), choice('False', false)])
        : source.type === 'mcq'
          ? (source.options?.length >= 2
              ? source.options.map((o) => ({ text: o.text, isCorrect: Boolean(o.isCorrect) }))
              : [choice(), choice()])
          : [],
    correctAnswer: source.correctAnswer || '',
  };
}

export default function Authoring() {
  const [tab, setTab] = useState('exams');
  const [questions, setQuestions] = useState([]);
  const [exams, setExams] = useState([]);
  const [candidates, setCandidates] = useState([]);

  // Standalone Question Bank editor state
  const [q, setQuestion] = useState(blankQuestion);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [tags, setTags] = useState('');

  // Exam Builder state (with inline Q&A cards)
  const [exam, setExam] = useState(blankExam);
  const [archivedBankMap, setArchivedBankMap] = useState(new Map());
  const [bankPick, setBankPick] = useState('');
  const [editingCandidatesId, setEditingCandidatesId] = useState('');
  const [candidateDraft, setCandidateDraft] = useState([]);

  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState(0);

  const load = useCallback(async () => {
    const [allQs, es, candRes] = await Promise.all([
      listAll('questions', { includeArchived: 'true' }),
      listAll('exams'),
      api.get(`${path}/candidates`).catch(() => ({ data: [] })),
    ]);
    setQuestions(allQs.filter((item) => !item.archivedAt));
    setArchivedBankMap(new Map(allQs.map((item) => [item._id, item])));
    setExams(es);
    setCandidates(candRes?.data || []);
  }, []);

  function errorFrom(e) {
    setError(e.message || 'Request failed.');
    setStatus(e.status || 0);
  }

  useEffect(() => {
    load().catch(errorFrom).finally(() => setBusy(false));
  }, [load]);

  const setQ = (key, value) => setQuestion((prev) => ({ ...prev, [key]: value }));
  const setE = (key, value) => setExam((prev) => ({ ...prev, [key]: value }));
  const byId = new Map(questions.map((item) => [item._id, item]));

  const totalExamMarks = Number(
    exam.questions
      .reduce((sum, row) => {
        const effectiveMarks =
          row.marksOverride !== '' && row.marksOverride != null
            ? Number(row.marksOverride)
            : Number(row.marks || 0);
        return sum + (Number.isFinite(effectiveMarks) ? effectiveMarks : 0);
      }, 0)
      .toFixed(2)
  );

  const passingExceedsTotal = Number(exam.passingMarks || 0) > totalExamMarks;

  const updateChoice = (i, k, v) =>
    setQ(
      'options',
      q.options.map((o, j) => (i === j ? { ...o, [k]: v } : o))
    );

  const editQuestion = (item) => {
    setQuestion(item);
    setTags((item.tags || []).join(', '));
    setTab('questions');
    setMessage('');
    setError('');
  };

  const resetQuestion = () => {
    setQuestion(blankQuestion());
    setTags('');
  };

  // Inline Exam Question helpers
  function updateExamQuestion(idx, updater) {
    setExam((prev) => ({
      ...prev,
      questions: prev.questions.map((item, i) =>
        i === idx ? (typeof updater === 'function' ? updater(item) : { ...item, ...updater }) : item
      ),
    }));
  }

  function changeExamQuestionType(idx, nextType) {
    updateExamQuestion(idx, (item) => ({
      ...item,
      type: nextType,
      negativeMarks: nextType === 'descriptive' ? 0 : item.negativeMarks,
      correctAnswer: nextType === 'short_answer' ? item.correctAnswer : '',
      options:
        nextType === 'true_false'
          ? [choice('True', true), choice('False', false)]
          : nextType === 'mcq'
            ? item.type === 'mcq' && item.options.length >= 2
              ? item.options
              : [choice(), choice()]
            : [],
    }));
  }

  function addInlineQuestion() {
    setExam((prev) => ({
      ...prev,
      questions: [...prev.questions, blankInlineExamQuestion()],
    }));
  }

  function duplicateInlineQuestion(idx) {
    setExam((prev) => {
      const copy = {
        ...prev.questions[idx],
        localKey: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        question: '',
        options: prev.questions[idx].options.map((o) => ({ ...o })),
      };
      const next = [...prev.questions];
      next.splice(idx + 1, 0, copy);
      return { ...prev, questions: next };
    });
  }

  function moveExamQuestion(idx, delta) {
    const target = idx + delta;
    if (target < 0 || target >= exam.questions.length) return;
    setExam((prev) => {
      const next = [...prev.questions];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, questions: next };
    });
  }

  function removeExamQuestion(idx) {
    setExam((prev) => ({
      ...prev,
      questions: prev.questions.filter((_, i) => i !== idx),
    }));
  }

  function addFromQuestionBank() {
    if (!bankPick) return;
    const found = byId.get(bankPick);
    if (!found) return;
    setExam((prev) => ({
      ...prev,
      questions: [...prev.questions, toInlineExamQuestion(found, '')],
    }));
    setBankPick('');
  }

  function toggleExamCandidate(candidateId) {
    setExam((prev) => {
      const exists = prev.allowedCandidates.includes(candidateId);
      return {
        ...prev,
        allowedCandidates: exists
          ? prev.allowedCandidates.filter((id) => id !== candidateId)
          : [...prev.allowedCandidates, candidateId],
      };
    });
  }

  const request = async (fn, note) => {
    setBusy(true);
    setMessage('');
    setError('');
    setStatus(0);
    try {
      await fn();
      setMessage(note);
      await load();
    } catch (e) {
      errorFrom(e);
    } finally {
      setBusy(false);
    }
  };

  function saveQuestion(e) {
    e.preventDefault();
    const body = {
      ...q,
      marks: Number(q.marks),
      negativeMarks: q.type === 'descriptive' ? 0 : Number(q.negativeMarks),
      tags: tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };
    request(async () => {
      if (q._id) await api.put(`${path}/questions/${q._id}`, body);
      else await api.post(`${path}/questions`, body);
      resetQuestion();
    }, 'Question saved to Question Bank.');
  }

  function validateInlineExam() {
    if (!exam.title.trim()) return 'Please enter an exam title.';
    if (!exam.questions.length) return 'Add at least one question to the exam.';
    if (passingExceedsTotal) {
      return `Passing marks (${exam.passingMarks}) cannot exceed total marks (${totalExamMarks}).`;
    }
    if (exam.scheduledStart && exam.scheduledEnd) {
      if (new Date(exam.scheduledEnd).getTime() <= new Date(exam.scheduledStart).getTime()) {
        return 'Scheduled end time must be after scheduled start time.';
      }
    }

    for (let i = 0; i < exam.questions.length; i++) {
      const item = exam.questions[i];
      const numLabel = `Question ${i + 1}`;
      if (!item.prompt.trim()) return `${numLabel}: Please enter the question text.`;
      if (Number(item.marks) <= 0) return `${numLabel}: Marks must be greater than 0.`;

      if (item.type === 'mcq' || item.type === 'true_false') {
        if (!item.options || item.options.length < 2) {
          return `${numLabel}: Provide at least 2 answer choices.`;
        }
        if (item.options.some((o) => !o.text.trim())) {
          return `${numLabel}: Fill in all answer choice boxes.`;
        }
        const uniqueTexts = new Set(item.options.map((o) => o.text.trim().toLowerCase()));
        if (uniqueTexts.size !== item.options.length) {
          return `${numLabel}: Answer choices must be distinct.`;
        }
        if (!item.options.some((o) => o.isCorrect)) {
          return `${numLabel}: Mark at least one correct answer.`;
        }
      } else if (item.type === 'short_answer' && !item.correctAnswer.trim()) {
        return `${numLabel}: Enter the expected answer in the answer box.`;
      }
    }
    return null;
  }

  function buildExamPayload() {
    return {
      title: exam.title.trim(),
      description: exam.description.trim(),
      subject: exam.subject.trim() || 'General',
      durationMinutes: Number(exam.durationMinutes),
      passingMarks: Number(exam.passingMarks || 0),
      scheduledStart: exam.scheduledStart ? new Date(exam.scheduledStart).toISOString() : null,
      scheduledEnd: exam.scheduledEnd ? new Date(exam.scheduledEnd).toISOString() : null,
      allowedCandidates: exam.allowedCandidates,
      questions: exam.questions.map((item) => ({
        ...(item.question ? { question: item.question } : {}),
        title: (item.title || '').trim() || item.prompt.trim().slice(0, 120),
        prompt: item.prompt.trim(),
        subject: exam.subject.trim() || 'General',
        category: exam.subject.trim() || 'General',
        difficulty: item.difficulty || 'medium',
        type: item.type,
        marks: Number(item.marks),
        negativeMarks: item.type === 'descriptive' ? 0 : Number(item.negativeMarks || 0),
        options:
          item.type === 'mcq' || item.type === 'true_false'
            ? item.options.map((o) => ({ text: o.text.trim(), isCorrect: Boolean(o.isCorrect) }))
            : [],
        correctAnswer: item.type === 'short_answer' ? item.correctAnswer.trim() : '',
        marksOverride:
          item.marksOverride === '' || item.marksOverride == null
            ? null
            : Number(item.marksOverride),
      })),
    };
  }

  function handleSaveExam(publishImmediately = false) {
    const clientError = validateInlineExam();
    if (clientError) {
      setError(clientError);
      setMessage('');
      return;
    }

    const body = buildExamPayload();
    request(
      async () => {
        let saved;
        if (exam._id) {
          const res = await api.put(`${path}/exams/${exam._id}`, body);
          saved = res.data;
        } else {
          const res = await api.post(`${path}/exams`, body);
          saved = res.data;
        }
        if (publishImmediately && saved?._id) {
          await api.post(`${path}/exams/${saved._id}/publish`, {
            allowedCandidates: exam.allowedCandidates,
          });
        }
        setExam(blankExam());
      },
      publishImmediately
        ? 'Exam saved and published! Assigned candidates can now take it.'
        : 'Draft exam saved along with its questions.'
    );
  }

  function loadExamForEditing(item) {
    const sorted = [...(item.questions || [])].sort((a, b) => a.order - b.order);
    const mapped = sorted.map((row) => {
      const bankItem = byId.get(row.question) || archivedBankMap.get(row.question);
      if (bankItem) {
        const inlineItem = toInlineExamQuestion(bankItem, row.marksOverride ?? '');
        if (bankItem.archivedAt) {
          inlineItem.question = '';
        }
        return inlineItem;
      }
      return {
        ...blankInlineExamQuestion(),
        question: row.question,
        title: 'Question',
        prompt: '(Archived bank question)',
        marksOverride: row.marksOverride ?? '',
      };
    });

    setExam({
      _id: item._id,
      title: item.title || '',
      description: item.description || '',
      subject: item.subject || 'General',
      durationMinutes: item.durationMinutes || 60,
      passingMarks: item.passingMarks ?? 0,
      scheduledStart: toDatetimeLocalValue(item.scheduledStart),
      scheduledEnd: toDatetimeLocalValue(item.scheduledEnd),
      allowedCandidates: item.allowedCandidates || [],
      questions: mapped.length ? mapped : [blankInlineExamQuestion()],
    });
    setTab('exams');
    setError('');
    setMessage('');
  }

  const visible = questions.filter(
    (item) =>
      (!difficulty || item.difficulty === difficulty) &&
      (!category || item.category === category) &&
      (item.title + ' ' + item.prompt + ' ' + item.subject)
        .toLowerCase()
        .includes(search.trim().toLowerCase())
  );

  const availableBankQuestions = questions.filter(
    (item) => !exam.questions.some((r) => r.question === item._id)
  );

  const blocked = status === 401 || status === 403;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Question Bank & Exam Management</h2>
        <p className="text-sm text-slate-600">
          Create exams directly with inline question and answer boxes, or manage reusable questions in the bank.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800">
          {error}
          {blocked && (
            <>
              {' '}
              <Link className="font-semibold underline" href="/login">
                Sign in as an examiner or admin
              </Link>
              .
            </>
          )}
        </p>
      )}

      {message && (
        <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">
          {message}
        </p>
      )}

      {!blocked && (
        <>
          <div className="flex flex-wrap gap-2" aria-label="Authoring sections">
            <button
              type="button"
              className={tab === 'exams' ? primaryBtn : secondaryBtn}
              onClick={() => setTab('exams')}
              aria-pressed={tab === 'exams'}
            >
              Exam Builder ({exams.length})
            </button>
            <button
              type="button"
              className={tab === 'questions' ? primaryBtn : secondaryBtn}
              onClick={() => setTab('questions')}
              aria-pressed={tab === 'questions'}
            >
              Question Bank ({questions.length})
            </button>
          </div>

          {tab === 'exams' ? (
            <div className="grid items-start gap-6 xl:grid-cols-12">
              {/* Exam Builder Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSaveExam(false);
                }}
                className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">
                      {exam._id ? 'Edit Draft Exam' : 'Create New Exam'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Enter exam details and add questions with their answer keys right below.
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                    Total Marks: {totalExamMarks}
                  </div>
                </div>

                <div className="space-y-3">
                  <Field label="Exam title">
                    <TextInput
                      value={exam.title}
                      set={(v) => setE('title', v)}
                      opts={{ required: true, maxLength: 200, placeholder: 'e.g., Soft Skill and Interpersonal Skills' }}
                    />
                  </Field>

                  <Field label="Description">
                    <textarea
                      rows={2}
                      className={fieldClass}
                      value={exam.description}
                      maxLength={5000}
                      placeholder="Brief instructions or scope for candidates..."
                      onChange={(e) => setE('description', e.target.value)}
                    />
                  </Field>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Subject">
                      <TextInput
                        value={exam.subject}
                        set={(v) => setE('subject', v)}
                        opts={{ required: true, maxLength: 100 }}
                      />
                    </Field>
                    <Field label="Duration (minutes)">
                      <NumInput
                        value={exam.durationMinutes}
                        set={(v) => setE('durationMinutes', v)}
                        props={{ step: 1, min: 1, max: 1440 }}
                      />
                    </Field>
                    <Field label="Passing marks" hint={`(max ${totalExamMarks})`}>
                      <NumInput
                        value={exam.passingMarks}
                        set={(v) => setE('passingMarks', v)}
                        props={{ max: 10000 }}
                      />
                    </Field>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Scheduled start" hint="(optional)">
                      <input
                        type="datetime-local"
                        className={fieldClass}
                        value={exam.scheduledStart || ''}
                        onChange={(e) => setE('scheduledStart', e.target.value)}
                      />
                    </Field>
                    <Field label="Scheduled end" hint="(optional)">
                      <input
                        type="datetime-local"
                        className={fieldClass}
                        value={exam.scheduledEnd || ''}
                        onChange={(e) => setE('scheduledEnd', e.target.value)}
                      />
                    </Field>
                  </div>

                  {passingExceedsTotal && (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      Passing marks ({exam.passingMarks}) cannot exceed total question marks ({totalExamMarks}). Increase question marks or lower passing marks.
                    </p>
                  )}
                </div>

                {/* Inline Questions & Answers Section */}
                <div className="space-y-4 border-t border-slate-200 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-base font-semibold text-slate-900">
                        Questions & Answers ({exam.questions.length})
                      </h4>
                      <p className="text-xs text-slate-500">
                        Type each question and configure its answer box directly.
                      </p>
                    </div>
                    <button
                      type="button"
                      className={secondaryBtn}
                      disabled={exam.questions.length >= 100}
                      onClick={addInlineQuestion}
                    >
                      + Add Question
                    </button>
                  </div>

                  <div className="space-y-4">
                    {exam.questions.map((item, idx) => (
                      <div
                        key={item.localKey}
                        className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
                              {idx + 1}
                            </span>
                            Question {idx + 1}
                            {item.question && (
                              <span className="rounded bg-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-800">
                                Linked to Bank
                              </span>
                            )}
                          </span>

                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              className={secondaryBtn}
                              disabled={idx === 0}
                              onClick={() => moveExamQuestion(idx, -1)}
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              className={secondaryBtn}
                              disabled={idx === exam.questions.length - 1}
                              onClick={() => moveExamQuestion(idx, 1)}
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              className={secondaryBtn}
                              disabled={exam.questions.length >= 100}
                              onClick={() => duplicateInlineQuestion(idx)}
                            >
                              Duplicate
                            </button>
                            {exam.questions.length > 1 && (
                              <button
                                type="button"
                                className={dangerBtn}
                                onClick={() => removeExamQuestion(idx)}
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Question Input Box */}
                        <Field label="Question">
                          <textarea
                            rows={2}
                            required
                            maxLength={8000}
                            className={fieldClass}
                            placeholder="Enter your question here..."
                            value={item.prompt}
                            onChange={(e) => updateExamQuestion(idx, { prompt: e.target.value })}
                          />
                        </Field>

                        <div className="grid gap-3 sm:grid-cols-4">
                          <div className="sm:col-span-2">
                            <Field label="Question type">
                              <select
                                className={fieldClass}
                                value={item.type}
                                onChange={(e) => changeExamQuestionType(idx, e.target.value)}
                              >
                                {Object.entries(types).map(([val, label]) => (
                                  <option key={val} value={val}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                            </Field>
                          </div>

                          <Field label="Marks">
                            <NumInput
                              value={item.marks}
                              set={(v) => updateExamQuestion(idx, { marks: v })}
                              props={{ min: 0.01, max: 10000 }}
                            />
                          </Field>

                          {item.type !== 'descriptive' ? (
                            <Field label="Penalty">
                              <NumInput
                                value={item.negativeMarks}
                                set={(v) => updateExamQuestion(idx, { negativeMarks: v })}
                                props={{ min: 0, max: 10000 }}
                              />
                            </Field>
                          ) : (
                            <Field label="Difficulty">
                              <SelectInput
                                value={item.difficulty}
                                set={(v) => updateExamQuestion(idx, { difficulty: v })}
                                values={{ easy: 'Easy', medium: 'Medium', hard: 'Hard' }}
                              />
                            </Field>
                          )}
                        </div>

                        {/* Answer Box */}
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          {item.type === 'mcq' && (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                  Answer Choices (check the correct answer)
                                </span>
                                {item.options.length < 8 && (
                                  <button
                                    type="button"
                                    className="text-xs font-semibold text-brand-600 hover:underline"
                                    onClick={() =>
                                      updateExamQuestion(idx, {
                                        options: [...item.options, choice()],
                                      })
                                    }
                                  >
                                    + Add option
                                  </button>
                                )}
                              </div>

                              {item.options.map((opt, optIdx) => (
                                <div key={optIdx} className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    required
                                    maxLength={500}
                                    placeholder={`Option ${optIdx + 1}`}
                                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                                    value={opt.text}
                                    onChange={(e) =>
                                      updateExamQuestion(idx, {
                                        options: item.options.map((o, j) =>
                                          j === optIdx ? { ...o, text: e.target.value } : o
                                        ),
                                      })
                                    }
                                  />
                                  <label className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                                    <input
                                      type="checkbox"
                                      checked={opt.isCorrect}
                                      onChange={(e) =>
                                        updateExamQuestion(idx, {
                                          options: item.options.map((o, j) =>
                                            j === optIdx ? { ...o, isCorrect: e.target.checked } : o
                                          ),
                                        })
                                      }
                                    />
                                    Correct
                                  </label>
                                  {item.options.length > 2 && (
                                    <button
                                      type="button"
                                      className="text-xs font-medium text-rose-600 hover:underline"
                                      onClick={() =>
                                        updateExamQuestion(idx, {
                                          options: item.options.filter((_, j) => j !== optIdx),
                                        })
                                      }
                                    >
                                      Remove
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          {item.type === 'true_false' && (
                            <div className="space-y-2">
                              <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                                Correct Answer
                              </span>
                              <div className="flex gap-2">
                                {item.options.map((opt, optIdx) => (
                                  <button
                                    key={opt.text}
                                    type="button"
                                    onClick={() =>
                                      updateExamQuestion(idx, {
                                        options: item.options.map((o, j) => ({
                                          ...o,
                                          isCorrect: j === optIdx,
                                        })),
                                      })
                                    }
                                    className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                                      opt.isCorrect
                                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                    }`}
                                  >
                                    {opt.text} {opt.isCorrect ? '✓' : ''}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {item.type === 'short_answer' && (
                            <Field label="Expected Answer">
                              <input
                                type="text"
                                required
                                maxLength={1000}
                                className={fieldClass}
                                placeholder="Enter the expected short answer..."
                                value={item.correctAnswer}
                                onChange={(e) =>
                                  updateExamQuestion(idx, { correctAnswer: e.target.value })
                                }
                              />
                            </Field>
                          )}

                          {item.type === 'descriptive' && (
                            <p className="text-xs text-slate-600">
                              Descriptive answer box will be shown to candidates during the exam and sent to your Review Queue for manual grading.
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      className={secondaryBtn}
                      disabled={exam.questions.length >= 100}
                      onClick={addInlineQuestion}
                    >
                      + Add Another Question
                    </button>

                    {availableBankQuestions.length > 0 && (
                      <div className="flex flex-1 items-center justify-end gap-2">
                        <select
                          aria-label="Reuse saved question from bank"
                          className="max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
                          value={bankPick}
                          onChange={(e) => setBankPick(e.target.value)}
                        >
                          <option value="">Reuse from Question Bank...</option>
                          {availableBankQuestions.map((item) => (
                            <option key={item._id} value={item._id}>
                              {item.title} ({item.marks} marks)
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className={secondaryBtn}
                          disabled={!bankPick || exam.questions.length >= 100}
                          onClick={addFromQuestionBank}
                        >
                          Insert
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Candidate Assignment */}
                <div className="space-y-2 border-t border-slate-200 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        Assign Candidates ({exam.allowedCandidates.length} selected)
                      </h4>
                      <p className="text-xs text-slate-500">
                        Required before publishing so candidates can see and take the exam.
                      </p>
                    </div>
                    {candidates.length > 0 && (
                      <div className="flex gap-2 text-xs">
                        <button
                          type="button"
                          className="font-medium text-brand-600 hover:underline"
                          onClick={() =>
                            setE(
                              'allowedCandidates',
                              candidates.map((c) => c._id)
                            )
                          }
                        >
                          Select all
                        </button>
                        <button
                          type="button"
                          className="font-medium text-slate-500 hover:underline"
                          onClick={() => setE('allowedCandidates', [])}
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {candidates.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-500">
                      No active candidate accounts found yet. Register a Candidate account to assign and test taking this exam.
                    </p>
                  ) : (
                    <div className="grid max-h-40 gap-2 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
                      {candidates.map((c) => (
                        <label
                          key={c._id}
                          className="flex cursor-pointer items-center gap-2 rounded-md bg-white px-2.5 py-1.5 text-xs shadow-sm"
                        >
                          <input
                            type="checkbox"
                            checked={exam.allowedCandidates.includes(c._id)}
                            onChange={() => toggleExamCandidate(c._id)}
                          />
                          <span className="truncate font-medium text-slate-800">{c.name}</span>
                          <span className="truncate text-slate-400">({c.email})</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Submit Actions */}
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4">
                  <button type="submit" className={primaryBtn} disabled={busy || !exam.questions.length}>
                    {exam._id ? 'Update Draft Exam' : 'Save Draft Exam'}
                  </button>
                  <button
                    type="button"
                    className={publishBtn}
                    disabled={busy || !exam.questions.length}
                    onClick={() => handleSaveExam(true)}
                  >
                    Save & Publish Exam
                  </button>
                  {exam._id && (
                    <button
                      type="button"
                      className={secondaryBtn}
                      onClick={() => setExam(blankExam())}
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </form>

              {/* Saved Exams Panel */}
              <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-4">
                <h3 className="text-lg font-semibold text-slate-900">
                  Saved Exams ({exams.length})
                </h3>

                {!exams.length && (
                  <p className="text-sm text-slate-500">
                    {busy ? 'Loading…' : 'No exams created yet. Use the Exam Builder on the left to create your first exam.'}
                  </p>
                )}

                <div className="space-y-3">
                  {exams.map((item) => {
                    const isManaging = editingCandidatesId === item._id;
                    return (
                      <article
                        key={item._id}
                        className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="break-words font-semibold text-slate-900">{item.title}</h4>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                              item.status === 'published'
                                ? 'bg-emerald-100 text-emerald-800'
                                : item.status === 'archived'
                                  ? 'bg-slate-200 text-slate-700'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600">
                          {item.questions?.length || 0} questions · {item.totalMarks} marks ·{' '}
                          {item.durationMinutes} min · {(item.allowedCandidates || []).length} candidates
                        </p>
                        {(item.scheduledStart || item.scheduledEnd) && (
                          <p className="text-[11px] text-slate-500">
                            Window: {item.scheduledStart ? new Date(item.scheduledStart).toLocaleString() : 'Now'} →{' '}
                            {item.scheduledEnd ? new Date(item.scheduledEnd).toLocaleString() : 'No end'}
                          </p>
                        )}

                        <div className="flex flex-wrap gap-2">
                          {item.status === 'draft' && (
                            <>
                              <button
                                type="button"
                                className={secondaryBtn}
                                onClick={() => loadExamForEditing(item)}
                              >
                                Edit Draft
                              </button>
                              <button
                                type="button"
                                className={publishBtn}
                                disabled={busy}
                                onClick={() =>
                                  request(
                                    () => api.post(`${path}/exams/${item._id}/publish`),
                                    'Exam published!'
                                  )
                                }
                              >
                                Publish
                              </button>
                              <button
                                type="button"
                                className={dangerBtn}
                                disabled={busy}
                                onClick={() => {
                                  if (window.confirm('Delete this draft exam?')) {
                                    request(async () => {
                                      await api.delete(`${path}/exams/${item._id}`);
                                      if (exam._id === item._id) setExam(blankExam());
                                    }, 'Draft exam deleted.');
                                  }
                                }}
                              >
                                Delete
                              </button>
                            </>
                          )}

                          {item.status === 'published' && (
                            <>
                              <button
                                type="button"
                                className={secondaryBtn}
                                disabled={busy}
                                onClick={() =>
                                  request(
                                    () => api.post(`${path}/exams/${item._id}/unpublish`),
                                    'Exam moved back to draft.'
                                  )
                                }
                              >
                                Unpublish
                              </button>
                              <button
                                type="button"
                                className={dangerBtn}
                                disabled={busy}
                                onClick={() => {
                                  if (window.confirm('Archive/cancel this exam? Candidates will no longer be able to start it.')) {
                                    request(
                                      () => api.post(`${path}/exams/${item._id}/archive`),
                                      'Exam archived.'
                                    );
                                  }
                                }}
                              >
                                Archive
                              </button>
                            </>
                          )}

                          {item.status !== 'archived' && (
                            <button
                              type="button"
                              className={secondaryBtn}
                              onClick={() => {
                                if (isManaging) {
                                  setEditingCandidatesId('');
                                } else {
                                  setEditingCandidatesId(item._id);
                                  setCandidateDraft(item.allowedCandidates || []);
                                }
                              }}
                            >
                              {isManaging ? 'Close Candidates' : 'Candidates'}
                            </button>
                          )}
                        </div>

                        {isManaging && (
                          <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
                            <p className="text-xs font-semibold text-slate-700">
                              Assign Candidates
                            </p>
                            {candidates.length === 0 ? (
                              <p className="text-xs text-slate-500">No active candidates found.</p>
                            ) : (
                              <div className="max-h-36 space-y-1 overflow-y-auto">
                                {candidates.map((c) => (
                                  <label key={c._id} className="flex items-center gap-2 text-xs">
                                    <input
                                      type="checkbox"
                                      checked={candidateDraft.includes(c._id)}
                                      onChange={() =>
                                        setCandidateDraft((prev) =>
                                          prev.includes(c._id)
                                            ? prev.filter((id) => id !== c._id)
                                            : [...prev, c._id]
                                        )
                                      }
                                    />
                                    <span>
                                      {c.name} ({c.email})
                                    </span>
                                  </label>
                                ))}
                              </div>
                            )}
                            <button
                              type="button"
                              className={primaryBtn}
                              disabled={busy}
                              onClick={() =>
                                request(async () => {
                                  await api.patch(`${path}/exams/${item._id}/candidates`, {
                                    allowedCandidates: candidateDraft,
                                  });
                                  setEditingCandidatesId('');
                                }, 'Assigned candidates updated.')
                              }
                            >
                              Save Candidates
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            </div>
          ) : (
            /* Question Bank Tab */
            <div className="grid items-start gap-5 xl:grid-cols-2">
              <form
                onSubmit={saveQuestion}
                className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <h3 className="text-lg font-semibold text-slate-900">
                  {q._id ? 'Edit question' : 'New question'}
                </h3>
                <Field label="Title">
                  <TextInput
                    value={q.title}
                    set={(v) => setQ('title', v)}
                    opts={{ required: true, maxLength: 200 }}
                  />
                </Field>
                <Field label="Prompt">
                  <textarea
                    className={fieldClass}
                    value={q.prompt}
                    required
                    maxLength={8000}
                    onChange={(e) => setQ('prompt', e.target.value)}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Subject">
                    <TextInput
                      value={q.subject}
                      set={(v) => setQ('subject', v)}
                      opts={{ required: true, maxLength: 100 }}
                    />
                  </Field>
                  <Field label="Category">
                    <TextInput
                      value={q.category ?? 'General'}
                      set={(v) => setQ('category', v)}
                      opts={{ required: true, maxLength: 100 }}
                    />
                  </Field>
                  <Field label="Difficulty">
                    <SelectInput
                      value={q.difficulty}
                      set={(v) => setQ('difficulty', v)}
                      values={{ easy: 'Easy', medium: 'Medium', hard: 'Hard' }}
                    />
                  </Field>
                  <Field label="Question type">
                    <SelectInput
                      value={q.type}
                      set={(v) =>
                        setQuestion((prev) => ({
                          ...prev,
                          type: v,
                          options:
                            v === 'true_false'
                              ? [choice('True', true), choice('False', false)]
                              : [choice(), choice()],
                          correctAnswer: '',
                        }))
                      }
                      values={types}
                    />
                  </Field>
                  <Field label="Marks">
                    <NumInput
                      value={q.marks}
                      set={(v) => setQ('marks', v)}
                      props={{ min: 0.01, max: 10000 }}
                    />
                  </Field>
                  {q.type !== 'descriptive' && (
                    <Field label="Wrong-answer penalty">
                      <NumInput
                        value={q.negativeMarks}
                        set={(v) => setQ('negativeMarks', v)}
                        props={{ max: 10000 }}
                      />
                    </Field>
                  )}
                </div>

                {['mcq', 'true_false'].includes(q.type) && (
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium text-slate-700">
                      Answer choices (mark the correct ones)
                    </legend>
                    {q.options.map((o, i) => (
                      <div className="flex items-end gap-2" key={i}>
                        <div className="flex-1">
                          <Field label={`Choice ${i + 1}`}>
                            <TextInput
                              value={o.text}
                              set={(v) => updateChoice(i, 'text', v)}
                              opts={{
                                required: true,
                                maxLength: 500,
                                readOnly: q.type === 'true_false',
                              }}
                            />
                          </Field>
                        </div>
                        <label className="flex h-10 items-center gap-1 text-sm">
                          <input
                            type={q.type === 'true_false' ? 'radio' : 'checkbox'}
                            name={q.type === 'true_false' ? 'correct-boolean' : undefined}
                            checked={o.isCorrect}
                            onChange={(e) =>
                              q.type === 'true_false'
                                ? setQ(
                                    'options',
                                    q.options.map((item, j) => ({
                                      ...item,
                                      isCorrect: j === i,
                                    }))
                                  )
                                : updateChoice(i, 'isCorrect', e.target.checked)
                            }
                          />
                          Correct
                        </label>
                        {q.type === 'mcq' && q.options.length > 2 && (
                          <button
                            className={secondaryBtn}
                            type="button"
                            aria-label={`Remove choice ${i + 1}`}
                            onClick={() =>
                              setQ(
                                'options',
                                q.options.filter((_, j) => j !== i)
                              )
                            }
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    ))}
                    {q.type === 'mcq' && q.options.length < 8 && (
                      <button
                        className={secondaryBtn}
                        type="button"
                        onClick={() => setQ('options', [...q.options, choice()])}
                      >
                        Add choice
                      </button>
                    )}
                  </fieldset>
                )}

                {q.type === 'short_answer' && (
                  <Field label="Expected answer">
                    <TextInput
                      value={q.correctAnswer}
                      set={(v) => setQ('correctAnswer', v)}
                      opts={{ required: true, maxLength: 1000 }}
                    />
                  </Field>
                )}

                {q.type === 'descriptive' && (
                  <p className="text-sm text-slate-600">
                    Descriptive answers are sent for manual evaluation.
                  </p>
                )}

                <Field label="Tags (comma-separated)">
                  <TextInput value={tags} set={setTags} />
                </Field>

                <div className="flex gap-2">
                  <button className={primaryBtn} disabled={busy}>
                    Save question
                  </button>
                  {q._id && (
                    <button className={secondaryBtn} type="button" onClick={resetQuestion}>
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-lg font-semibold text-slate-900">
                  Saved questions ({visible.length})
                </h3>
                <Field label="Search questions">
                  <TextInput value={search} set={setSearch} opts={{ type: 'search' }} />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Filter by category">
                    <SelectInput
                      value={category}
                      set={setCategory}
                      values={Object.fromEntries([
                        ['', 'All categories'],
                        ...[...new Set(questions.map((i) => i.category || 'General'))]
                          .sort()
                          .map((v) => [v, v]),
                      ])}
                    />
                  </Field>
                  <Field label="Filter by difficulty">
                    <SelectInput
                      value={difficulty}
                      set={setDifficulty}
                      values={{ '': 'All levels', easy: 'Easy', medium: 'Medium', hard: 'Hard' }}
                    />
                  </Field>
                </div>
                {!visible.length && (
                  <p className="text-sm text-slate-500">
                    {busy ? 'Loading…' : 'No matching questions.'}
                  </p>
                )}
                {visible.map((item) => (
                  <article className="rounded-lg border border-slate-200 p-3" key={item._id}>
                    <h4 className="break-words font-semibold text-slate-900">{item.title}</h4>
                    <p className="text-xs text-slate-600">
                      {item.category || 'General'} · {item.difficulty} · {types[item.type]} ·{' '}
                      {item.marks} marks
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        className={secondaryBtn}
                        onClick={() => editQuestion(item)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className={dangerBtn}
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              'Remove this question from the bank? Saved exam snapshots are preserved.'
                            )
                          ) {
                            request(async () => {
                              await api.delete(`${path}/questions/${item._id}`);
                              if (q._id === item._id) resetQuestion();
                            }, 'Question removed from the bank.');
                          }
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                ))}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
