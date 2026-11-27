import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Atom,
  BookOpen,
  Calculator,
  Check,
  Copy,
  Cpu,
  FileText,
  GraduationCap,
  Languages,
  Lightbulb,
  ListChecks,
  Loader2,
  Sparkles,
  Target,
} from "lucide-react";

const SUBJECTS = [
  {
    id: "urdu",
    label: "Urdu",
    icon: Languages,
    suggestions: ["Formal Letter Writing", "Essay"],
  },
  {
    id: "math",
    label: "Math",
    icon: Calculator,
    suggestions: ["Fractions", "Linear Equations"],
  },
  {
    id: "english",
    label: "English",
    icon: BookOpen,
    suggestions: ["Formal Letter Writing", "Summary Writing"],
  },
  {
    id: "science",
    label: "Science",
    icon: Atom,
    suggestions: ["Photosynthesis", "Electricity"],
  },
  {
    id: "cs",
    label: "Computer Science",
    icon: Cpu,
    suggestions: ["Algorithms", "Number Systems"],
  },
];

const MODES = [
  {
    id: "summary",
    label: "Quick Summary",
    caption: "Short revision notes",
    icon: FileText,
  },
  {
    id: "quiz",
    label: "Practice Quiz (MCQs)",
    caption: "Four exam-style questions",
    icon: ListChecks,
  },
  {
    id: "points",
    label: "Key Exam Points",
    caption: "What markers reward",
    icon: Sparkles,
  },
];

const MODE_LABEL = {
  summary: "Quick Summary",
  quiz: "Practice Quiz (MCQs)",
  points: "Key Exam Points",
};

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.8-flash",
];

export default function App() {
  const [subjectId, setSubjectId] = useState("english");
  const [topic, setTopic] = useState("");
  const [mode, setMode] = useState("summary");
  const [material, setMaterial] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);
  const loadingRef = useRef(false);

  const subject =
    SUBJECTS.find((item) => item.id === subjectId) ?? SUBJECTS[0];

  useEffect(() => {
    return () => {
      clearTimeout(copyTimerRef.current);
    };
  }, []);

  async function handleGenerate() {
    const cleanTopic = topic.trim();
    if (!cleanTopic) {
      setError("Enter a topic to generate study material.");
      return;
    }
    if (loadingRef.current) return;

    setError("");
    setCopied(false);
    loadingRef.current = true;
    setLoading(true);

    const apiKey = import.meta.env.VITE_GEMINI_API_KEY;

    try {
      if (!apiKey) {
        throw new Error("Missing VITE_GEMINI_API_KEY in .env");
      }

      const languageHint =
        subject.id === "urdu"
          ? "Write the Urdu content in natural, clear Urdu script (with helpful headings) suitable for school exam prep."
          : "Write in clear, student-friendly English.";

      const prompt = `You are a helpful school exam preparation tutor. Create study material for:
Subject: ${subject.label}
Topic: ${cleanTopic}
Focus Mode: ${MODE_LABEL[mode]}
${languageHint}

Return ONLY valid JSON (no markdown fences) matching this exact structure:
{
  "summary": {
    "headline": "string",
    "overview": "string",
    "sections": [
      { "title": "string", "body": "string" }
    ],
    "remember": "string"
  },
  "quiz": {
    "intro": "string",
    "questions": [
      {
        "id": "q1",
        "prompt": "string",
        "options": ["option A", "option B", "option C", "option D"],
        "answer": 0,
        "why": "string"
      }
    ]
  },
  "points": {
    "intro": "string",
    "items": [
      { "title": "string", "marks": "string", "detail": "string" }
    ]
  }
}

Rules:
- Include 3 helpful sections in summary.
- Include 4 multiple-choice questions in quiz, where "answer" is the 0-based index (0, 1, 2, or 3) of the correct option.
- Include 4 to 5 exam tips in points with realistic mark tags like "Layout", "1 mark", "Accuracy", "Content", or "Method".`;

      let data = null;
      let usedModel = GEMINI_MODELS[0];
      let lastError = null;

      for (const modelName of GEMINI_MODELS) {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: "application/json",
              },
            }),
          }
        );

        if (response.ok) {
          data = await response.json();
          usedModel = modelName;
          break;
        }

        const errData = await response.json().catch(() => ({}));
        lastError = new Error(
          errData?.error?.message || `API request failed (${response.status})`
        );

        if (response.status !== 503 && response.status !== 429) {
          throw lastError;
        }
      }

      if (!data) {
        throw lastError || new Error("All Gemini models are currently busy.");
      }

      const rawText =
        data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      const parsed = JSON.parse(rawText);
      const fallback = buildFallbackMaterial(subject, cleanTopic);

      setMaterial({
        id: Date.now(),
        source: `Live Gemini AI · ${usedModel}`,
        subjectId: subject.id,
        subject: subject.label,
        topic: cleanTopic,
        mode,
        summary: parsed.summary || fallback.summary,
        quiz: parsed.quiz || fallback.quiz,
        points: parsed.points || fallback.points,
      });
    } catch (err) {
      const fallback = buildFallbackMaterial(subject, cleanTopic);
      setError(`AI notice: ${err.message}. Showing offline backup notes.`);
      setMaterial({
        id: Date.now(),
        source: "Offline Backup",
        subjectId: subject.id,
        subject: subject.label,
        topic: cleanTopic,
        mode,
        summary: fallback.summary,
        quiz: fallback.quiz,
        points: fallback.points,
      });
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!material) return;
    try {
      await navigator.clipboard.writeText(notesToText(material, mode));
      setCopied(true);
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy notes. Select the cards and copy them manually.");
    }
  }

  const notesAreStale =
    material &&
    (material.subjectId !== subject.id ||
      material.topic.toLowerCase() !== topic.trim().toLowerCase());

  const isRtl = material?.subjectId === "urdu";

  return (
    <div className="relative min-h-screen bg-slate-950 text-slate-100">
      <div
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top_left,rgba(99,102,241,0.22),transparent_34%),radial-gradient(circle_at_bottom_right,rgba(56,189,248,0.1),transparent_28%)]"
        aria-hidden="true"
      />
      <div className="relative lg:flex">
        <aside className="border-b border-white/10 bg-slate-950/80 px-5 py-6 backdrop-blur lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-80 lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-500 text-white shadow-lg shadow-indigo-500/30">
              <GraduationCap className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight">
                Exam Prep Agent
              </p>
              <p className="text-xs text-slate-400">Cosmic study dashboard</p>
            </div>
          </div>

          <div className="mt-8">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-500">
              Subject
            </p>
            <div className="mt-3 space-y-2">
              {SUBJECTS.map((item) => {
                const Icon = item.icon;
                const selected = item.id === subject.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSubjectId(item.id)}
                    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 ${
                      selected
                        ? "border-indigo-400/40 bg-indigo-500/15 text-indigo-100"
                        : "border-white/5 bg-white/[0.03] text-slate-300 hover:border-white/15 hover:bg-white/[0.05]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-8">
            <label
              htmlFor="topic"
              className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-500"
            >
              Topic
            </label>
            <input
              id="topic"
              value={topic}
              onChange={(event) => {
                setTopic(event.target.value);
                if (error) setError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") handleGenerate();
              }}
              placeholder={`e.g. ${subject.suggestions[0]}`}
              className="mt-3 w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm text-slate-100 outline-none ring-indigo-400/0 placeholder:text-slate-500 focus:border-indigo-400/50 focus:ring-2 focus:ring-indigo-400/30"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              {subject.suggestions.map((suggestion) => {
                const selected = topic.trim() === suggestion;
                return (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setTopic(suggestion);
                      setError("");
                    }}
                    className={`rounded-full border px-3 py-1 text-xs transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 ${
                      selected
                        ? "border-indigo-400/50 bg-indigo-500/15 text-indigo-100"
                        : "border-white/10 text-slate-400 hover:border-white/20 hover:text-slate-200"
                    }`}
                  >
                    {suggestion}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="mt-auto hidden pt-8 text-xs leading-5 text-slate-500 lg:block">
            Connected to Gemini AI with automatic model fallback for live
            summaries, practice quizzes, and exam marking tips.
          </p>
        </aside>

        <main className="min-w-0 flex-1 px-5 py-6 sm:px-8 lg:px-10 lg:py-8">
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-indigo-300/80">
            Agent Study Workspace
          </p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-3xl font-semibold tracking-tight text-white">
                {topic.trim() || "Choose a topic"}
              </h1>
              <p className="mt-2 text-sm text-slate-400">
                {subject.label} · {MODE_LABEL[mode]}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {MODES.map((item) => {
              const Icon = item.icon;
              const selected = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setMode(item.id)}
                  className={`rounded-2xl border px-4 py-3 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 ${
                    selected
                      ? "border-indigo-400/50 bg-indigo-500/15 shadow-lg shadow-indigo-950/40"
                      : "border-white/10 bg-slate-900/60 hover:border-white/20"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${selected ? "text-indigo-300" : "text-slate-400"}`}
                    aria-hidden="true"
                  />
                  <span className="mt-3 block text-sm font-medium text-slate-100">
                    {item.label}
                  </span>
                  <span className="mt-1 block text-xs text-slate-400">
                    {item.caption}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              {loading ? "Generating…" : "Generate Study Material"}
            </button>
            <button
              type="button"
              onClick={handleCopy}
              disabled={!material || loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-slate-100 transition hover:bg-white/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              {copied ? "Copied" : "Copy Notes"}
            </button>
          </div>

          {error && (
            <p
              role="alert"
              className="mt-4 flex items-start gap-2 text-sm text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}

          <section className="mt-6" aria-live="polite">
            {loading && <LoadingCards />}
            {!loading && material && (
              <div
                dir={isRtl ? "rtl" : "ltr"}
                className={`space-y-4 ${isRtl ? "text-right" : "text-left"}`}
              >
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-1 text-indigo-200">
                    {material.source}
                  </span>
                  <span>
                    {material.subject} · {MODE_LABEL[mode]} · {material.topic}
                  </span>
                </div>
                {notesAreStale && (
                  <p className="rounded-xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
                    Subject or topic changed since these notes were made. Click
                    Generate Study Material to refresh for the new topic.
                  </p>
                )}
                {mode === "summary" && (
                  <SummaryCards summary={material.summary} />
                )}
                {mode === "quiz" && (
                  <QuizCards key={`${material.id}-${mode}`} quiz={material.quiz} />
                )}
                {mode === "points" && (
                  <PointsCards points={material.points} />
                )}
              </div>
            )}
            {!loading && !material && <EmptyState />}
          </section>
        </main>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-3xl border border-dashed border-white/15 bg-slate-900/40 px-6 py-16 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-300">
        <GraduationCap className="h-7 w-7" aria-hidden="true" />
      </div>
      <h2 className="mt-5 text-lg font-medium text-white">
        Your study notes will appear here
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">
        Pick a subject, enter any topic such as Photosynthesis, Fractions, or
        Formal Letter Writing, choose a study mode, then generate.
      </p>
    </div>
  );
}

function LoadingCards() {
  return (
    <div className="space-y-4" aria-hidden="true">
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="animate-pulse rounded-2xl border border-white/10 bg-slate-900/70 p-6"
        >
          <div className="h-3 w-28 rounded-full bg-white/10" />
          <div className="mt-4 h-3 w-full rounded-full bg-white/10" />
          <div className="mt-2 h-3 w-4/5 rounded-full bg-white/10" />
        </div>
      ))}
    </div>
  );
}

function SummaryCards({ summary }) {
  return (
    <div className="space-y-4">
      <article className="rounded-2xl border border-white/10 bg-slate-900/75 p-6">
        <h2 className="text-xl font-semibold tracking-tight text-white">
          {summary.headline}
        </h2>
        <p className="mt-3 text-sm leading-7 text-slate-300">{summary.overview}</p>
      </article>
      {summary.sections.map((section, index) => (
        <article
          key={`${section.title}-${index}`}
          className="rounded-2xl border border-white/10 bg-slate-900/75 p-6"
        >
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-indigo-300">
            0{index + 1}
          </p>
          <h3 className="mt-2 text-base font-medium text-white">
            {section.title}
          </h3>
          <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-300">
            {section.body}
          </p>
        </article>
      ))}
      <article className="rounded-2xl border border-indigo-400/30 bg-indigo-500/10 p-6">
        <div className="flex items-center gap-2 text-indigo-200">
          <Lightbulb className="h-4 w-4" aria-hidden="true" />
          <h3 className="text-sm font-medium">Remember in the exam</h3>
        </div>
        <p className="mt-2 text-sm leading-7 text-indigo-50/90">
          {summary.remember}
        </p>
      </article>
    </div>
  );
}

function QuizCards({ quiz }) {
  const [picks, setPicks] = useState({});
  const answered = Object.keys(picks).length;

  return (
    <div className="space-y-4">
      <article className="rounded-2xl border border-white/10 bg-slate-900/75 p-6">
        <h2 className="text-xl font-semibold tracking-tight text-white">
          Practice quiz
        </h2>
        <p className="mt-2 text-sm leading-7 text-slate-300">{quiz.intro}</p>
        <p className="mt-3 text-xs text-slate-400">
          {answered} of {quiz.questions.length} answered
        </p>
      </article>
      {quiz.questions.map((question, questionIndex) => {
        const qKey = question.id || `q-${questionIndex}`;
        const pick = picks[qKey];
        const revealed = pick !== undefined;
        return (
          <article
            key={qKey}
            className="rounded-2xl border border-white/10 bg-slate-900/75 p-6"
          >
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-indigo-300">
              Question {questionIndex + 1}
            </p>
            <h3 className="mt-2 text-base font-medium leading-6 text-white">
              {question.prompt}
            </h3>
            <div className="mt-4 space-y-2">
              {question.options.map((option, optionIndex) => {
                const letter = "ABCD"[optionIndex] || String(optionIndex + 1);
                const isPick = pick === optionIndex;
                const isAnswer = optionIndex === question.answer;
                let tone =
                  "border-white/10 bg-white/[0.03] hover:border-indigo-400/40";
                if (revealed && isAnswer) {
                  tone = "border-emerald-400/50 bg-emerald-500/10";
                } else if (revealed && isPick) {
                  tone = "border-rose-400/50 bg-rose-500/10";
                }
                return (
                  <button
                    key={`${option}-${optionIndex}`}
                    type="button"
                    disabled={revealed}
                    onClick={() =>
                      setPicks((current) => ({
                        ...current,
                        [qKey]: optionIndex,
                      }))
                    }
                    className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 disabled:cursor-default ${tone}`}
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-950 text-[11px] font-medium text-slate-300">
                      {letter}
                    </span>
                    <span className="text-slate-200">{option}</span>
                  </button>
                );
              })}
            </div>
            {revealed && (
              <p
                className={`mt-4 text-sm leading-6 ${
                  pick === question.answer ? "text-emerald-200" : "text-rose-200"
                }`}
              >
                {pick === question.answer
                  ? "Correct. "
                  : `Answer: ${"ABCD"[question.answer] || ""}. `}
                {question.why}
              </p>
            )}
          </article>
        );
      })}
    </div>
  );
}

function PointsCards({ points }) {
  return (
    <div className="space-y-4">
      <article className="rounded-2xl border border-white/10 bg-slate-900/75 p-6">
        <h2 className="text-xl font-semibold tracking-tight text-white">
          Key exam points
        </h2>
        <p className="mt-2 text-sm leading-7 text-slate-300">{points.intro}</p>
      </article>
      {points.items.map((item, index) => (
        <article
          key={`${item.title}-${index}`}
          className="rounded-2xl border border-white/10 bg-slate-900/75 p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-medium text-white">
              {index + 1}. {item.title}
            </h3>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-1 text-xs text-indigo-200">
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              {item.marks}
            </span>
          </div>
          <p className="mt-3 text-sm leading-7 text-slate-300">{item.detail}</p>
        </article>
      ))}
    </div>
  );
}

function notesToText(material, activeMode = material.mode) {
  const header = `${material.subject} — ${material.topic} (${MODE_LABEL[activeMode]})\n\n`;
  if (activeMode === "summary") {
    const sections = material.summary.sections
      .map((s, i) => `${i + 1}. ${s.title}\n${s.body}`)
      .join("\n\n");
    return `${header}${material.summary.headline}\n${material.summary.overview}\n\n${sections}\n\nRemember: ${material.summary.remember}`;
  }
  if (activeMode === "quiz") {
    const questions = material.quiz.questions
      .map(
        (q, i) =>
          `Q${i + 1}: ${q.prompt}\n${q.options
            .map((o, idx) => `  ${"ABCD"[idx]}. ${o}`)
            .join("\n")}\nAnswer: ${"ABCD"[q.answer]} — ${q.why}`
      )
      .join("\n\n");
    return `${header}${questions}`;
  }
  const pts = material.points.items
    .map((p, i) => `${i + 1}. ${p.title} [${p.marks}]\n${p.detail}`)
    .join("\n\n");
  return `${header}${pts}`;
}

function buildFallbackMaterial(subject, topic) {
  return {
    summary: {
      headline: `${topic} (${subject.label}) — Quick Revision`,
      overview: `Core exam revision notes for ${topic} in ${subject.label}. Focus on clear definitions, worked steps, and structured answers.`,
      sections: [
        {
          title: "Core Concept",
          body: `Define ${topic} clearly in your opening sentence and connect it to the main principle tested in ${subject.label}.`,
        },
        {
          title: "Step-by-Step Method",
          body: `Break ${topic} into logical steps, show every intermediate step clearly, and label units or terms accurately.`,
        },
        {
          title: "Common Exam Pitfall",
          body: `Avoid skipping steps or using informal wording when explaining ${topic}.`,
        },
      ],
      remember: `Read the question carefully, underline command words (define, explain, calculate), and double-check your final answer for ${topic}.`,
    },
    quiz: {
      intro: `Backup practice questions on ${topic}.`,
      questions: [
        {
          id: "fb-1",
          prompt: `What is the best first step when answering an exam question on ${topic}?`,
          options: [
            "Identify the command word and define the core term",
            "Write unrelated background stories",
            "Skip showing working steps",
            "Leave the conclusion blank",
          ],
          answer: 0,
          why: "Examiners award early marks for accurate definitions and addressing the exact command word.",
        },
      ],
    },
    points: {
      intro: `Key scoring checklist for ${topic}:`,
      items: [
        {
          title: "Accurate Definition",
          marks: "1–2 marks",
          detail: `Start with a clear, textbook-accurate definition of ${topic}.`,
        },
        {
          title: "Clear Working & Structure",
          marks: "Method",
          detail: "Present steps in logical order so partial credit is easy to award.",
        },
      ],
    },
  };
}