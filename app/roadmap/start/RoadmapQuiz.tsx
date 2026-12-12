"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import Script from "next/script";
import { useRouter } from "next/navigation";
import {
  AGE_CONSENT_TEXT,
  DELIVERY_NOTICE_PREFIX,
  MARKETING_CONSENT_TEXT,
  ROADMAP_INTRO,
  ROADMAP_LONG_TEXT_MAX,
  ROADMAP_QUESTIONS,
  ROADMAP_SECTIONS,
  ROADMAP_SHORT_TEXT_MAX,
  ROADMAP_SUBMIT_LABEL,
  SETUP_EXCLUSIVE,
  sectionForQuestion,
  type QuestionDefinition,
} from "@/lib/roadmap/questions";
import styles from "./quiz.module.css";

const STORAGE_KEY = "dreki-roadmap-quiz-v1";
const TOTAL = ROADMAP_QUESTIONS.length;
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
const FALLBACK_EMAIL = "brett@dreki-solutions.ai";

interface Answers {
  productType: string;
  productTypeOther: string;
  channels: string[];
  channelsOther: string;
  website: string;
  setup: string[];
  products: string;
  working: string;
  holdingBack: string;
  revenue: string;
  averageOrder: string;
  margin: string;
  adBudget: string;
  triedFailed: string;
  wontDo: string;
  anythingElse: string;
  firstName: string;
  businessName: string;
  email: string;
  ageConsent: boolean;
  marketingConsent: boolean;
}

const EMPTY: Answers = {
  productType: "",
  productTypeOther: "",
  channels: [],
  channelsOther: "",
  website: "",
  setup: [],
  products: "",
  working: "",
  holdingBack: "",
  revenue: "",
  averageOrder: "",
  margin: "",
  adBudget: "",
  triedFailed: "",
  wontDo: "",
  anythingElse: "",
  firstName: "",
  businessName: "",
  email: "",
  ageConsent: false,
  marketingConsent: false,
};

interface Saved {
  answers: Answers;
  step: number;
  submissionId: string;
  startedAt: number | null;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: Record<string, unknown>) => string;
  remove: (widgetId: string) => void;
  reset: (widgetId?: string) => void;
}

function turnstileApi(): TurnstileApi | undefined {
  return (window as unknown as { turnstile?: TurnstileApi }).turnstile;
}

function track(event: string, params: Record<string, string | number> = {}) {
  try {
    const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
    gtag?.("event", event, params);
  } catch {
    // Analytics must never break the quiz.
  }
}

function loadSaved(): Saved | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Saved>;
    if (!parsed || typeof parsed !== "object" || !parsed.answers) return null;
    return {
      answers: { ...EMPTY, ...parsed.answers },
      step: Math.min(Math.max(Number(parsed.step) || 0, 0), TOTAL),
      submissionId: typeof parsed.submissionId === "string" ? parsed.submissionId : crypto.randomUUID(),
      startedAt: typeof parsed.startedAt === "number" ? parsed.startedAt : null,
    };
  } catch {
    return null;
  }
}

function save(state: Saved) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private browsing or a full quota: keep going without saving.
  }
}

function clearSaved() {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}

export function looksLikeWebsite(value: string): boolean {
  const raw = value.trim();
  if (!raw || /\s/u.test(raw)) return false;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//iu.test(raw) ? raw : `https://${raw}`);
    return /^(https?):$/u.test(url.protocol) && /\.[a-z]{2,63}$/iu.test(url.hostname);
  } catch {
    return false;
  }
}

function validate(question: QuestionDefinition, answers: Answers): string {
  switch (question.id) {
    case "productType":
      if (!answers.productType) return "Pick one to keep going.";
      if (answers.productType === "Other" && !answers.productTypeOther.trim()) {
        return "Tell us what you make.";
      }
      return "";
    case "channels":
      if (!answers.channels.length) return "Pick at least one.";
      if (answers.channels.includes("Other") && !answers.channelsOther.trim()) {
        return "Tell us how else you get customers.";
      }
      return "";
    case "setup":
      return answers.setup.length ? "" : "Pick at least one. \"Not sure\" is fine.";
    case "website":
      return looksLikeWebsite(answers.website)
        ? ""
        : "Enter the web address where people buy, like yourbrand.com.";
    case "revenue":
    case "adBudget":
      return answers[question.id] ? "" : "Pick one to keep going.";
    case "orderAndMargin": {
      const order = Number(answers.averageOrder.replace(/[$,\s]/gu, ""));
      if (!answers.averageOrder.trim() || !Number.isFinite(order) || order <= 0 || order > 100_000) {
        return "Enter your average order in dollars, like 38.";
      }
      if (answers.margin.trim()) {
        const margin = Number(answers.margin.replace(/[%\s]/gu, ""));
        if (!Number.isFinite(margin) || margin < 0 || margin > 100) {
          return "Margin should be a number from 0 to 100, or leave it blank.";
        }
      }
      return "";
    }
    case "contact":
      if (!answers.firstName.trim()) return "Add your first name.";
      if (!answers.businessName.trim()) return "Add your business name.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/u.test(answers.email.trim())) {
        return "Enter a valid email address.";
      }
      if (!answers.ageConsent) {
        return "Check the first box to get your roadmap.";
      }
      return "";
    default: {
      const value = answers[question.id as keyof Answers];
      if (question.required && (typeof value !== "string" || !value.trim())) {
        return "Add a few words. Specific answers make a better roadmap.";
      }
      return "";
    }
  }
}

function errorMessage(code: string, status: number) {
  if (status === 429) return "Too many tries. Please wait 10 minutes, or email us instead.";
  if (code === "verification_failed") {
    return "We couldn't confirm you're a person. Complete the check below and try again.";
  }
  if (status === 400) return "Something in your answers didn't go through. Check each question and try again.";
  return "We couldn't send your answers. They're still saved here. Please try again in a minute, or email us instead.";
}

export default function RoadmapQuiz() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [answers, setAnswers] = useState<Answers>(EMPTY);
  const [step, setStep] = useState(0);
  const [submissionId, setSubmissionId] = useState("");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [token, setToken] = useState("");
  const [scriptFailed, setScriptFailed] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const widgetRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    const saved = loadSaved();
    // Restoring from sessionStorage has to happen after hydration.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (saved) {
      setAnswers(saved.answers);
      setStep(saved.step);
      setSubmissionId(saved.submissionId);
      setStartedAt(saved.startedAt);
    } else {
      setSubmissionId(crypto.randomUUID());
    }
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (ready) save({ answers, step, submissionId, startedAt });
  }, [ready, answers, step, submissionId, startedAt]);

  useEffect(() => {
    if (!ready) return;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step, ready]);

  useEffect(() => {
    if (step !== TOTAL || !TURNSTILE_SITE_KEY) return;
    let cancelled = false;
    const mount = () => {
      const api = turnstileApi();
      if (cancelled || !widgetRef.current || !api?.render) return false;
      widgetId.current = api.render(widgetRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        action: "lead_form",
        theme: "dark",
        size: "flexible",
        callback: (value: string) => setToken(value),
        "expired-callback": () => setToken(""),
        "error-callback": () => setToken(""),
      });
      return true;
    };
    const timer = mount() ? null : window.setInterval(() => {
      if (mount() && timer) window.clearInterval(timer);
    }, 250);
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
      if (widgetId.current) turnstileApi()?.remove(widgetId.current);
      widgetId.current = null;
      setToken("");
    };
  }, [step]);

  const update = useCallback(<K extends keyof Answers>(key: K, value: Answers[K]) => {
    setAnswers((current) => ({ ...current, [key]: value }));
    setError("");
  }, []);

  const toggle = (key: "channels" | "setup", option: string) => {
    setAnswers((current) => {
      const selected = current[key];
      let next = selected.includes(option)
        ? selected.filter((item) => item !== option)
        : [...selected, option];
      if (key === "setup" && !selected.includes(option)) {
        const exclusive = (SETUP_EXCLUSIVE as readonly string[]).includes(option);
        next = exclusive
          ? [option]
          : next.filter((item) => !(SETUP_EXCLUSIVE as readonly string[]).includes(item));
      }
      return { ...current, [key]: next };
    });
    setError("");
  };

  const start = () => {
    const now = Date.now();
    setStartedAt((value) => value ?? now);
    setStep(1);
    track("roadmap_quiz_start");
  };

  const question = step > 0 ? ROADMAP_QUESTIONS[step - 1] : null;

  async function submit() {
    if (!question) return;
    const problem = validate(question, answers);
    if (problem) {
      setError(problem);
      return;
    }
    if (TURNSTILE_SITE_KEY && !token) {
      setError("Complete the quick check below so we know you're a person.");
      return;
    }
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/roadmap/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...answers,
          submissionId,
          fax: "",
          elapsedMs: startedAt ? Date.now() - startedAt : 0,
          turnstileToken: token,
        }),
        signal: AbortSignal.timeout(25_000),
      });
      const result = (await response.json().catch(() => ({}))) as { ok?: boolean; code?: string };
      if (!response.ok || result.ok !== true) {
        track("roadmap_quiz_error", { code: result.code ?? String(response.status) });
        setError(errorMessage(result.code ?? "", response.status));
        if (widgetId.current) turnstileApi()?.reset(widgetId.current);
        setToken("");
        setSending(false);
        return;
      }
      track("roadmap_quiz_submit");
      clearSaved();
      router.push("/roadmap/thanks");
    } catch {
      setError(errorMessage("", 0));
      setSending(false);
    }
  }

  function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question) return;
    if (step === TOTAL) {
      void submit();
      return;
    }
    const problem = validate(question, answers);
    if (problem) {
      setError(problem);
      return;
    }
    track("roadmap_quiz_step", { step_number: step, step_id: question.id });
    setError("");
    setStep(step + 1);
  }

  function back() {
    setError("");
    setStep((value) => Math.max(0, value - 1));
  }

  if (step === 0 || !question) {
    return (
      <section className={styles.card} aria-labelledby="quiz-intro-title">
        <h1 id="quiz-intro-title" className={styles.introTitle}>{ROADMAP_INTRO.title}</h1>
        {ROADMAP_INTRO.paragraphs.map((paragraph) => (
          <p key={paragraph} className={styles.introText}>{paragraph}</p>
        ))}
        <button type="button" className={`button button-primary ${styles.primary}`} onClick={start} disabled={!ready}>
          {ROADMAP_INTRO.button}<span aria-hidden="true">→</span>
        </button>
        <noscript>
          <p className={styles.introText}>
            This quiz needs JavaScript. You can also email your answers to{" "}
            <a href={`mailto:${FALLBACK_EMAIL}?subject=Free%2090-day%20ad%20roadmap`}>{FALLBACK_EMAIL}</a>.
          </p>
        </noscript>
      </section>
    );
  }

  const section = sectionForQuestion(step);
  const errorId = `q${step}-error`;
  const helperId = `q${step}-helper`;
  const describedBy = [question.helper ? helperId : "", error ? errorId : ""].filter(Boolean).join(" ") || undefined;

  return (
    <section className={styles.card} aria-labelledby="quiz-question">
      <div className={styles.progress}>
        <p className={styles.progressLabel}>
          <span>{section.label}</span>
          <span className={styles.mono}>{step} of {TOTAL}</span>
        </p>
        <ol className={styles.segments} aria-hidden="true">
          {ROADMAP_SECTIONS.map((item) => {
            const done = step > item.last;
            const active = step >= item.first && step <= item.last;
            const fill = done ? 1 : active ? (step - item.first + 1) / (item.last - item.first + 1) : 0;
            return (
              <li key={item.label} className={active ? styles.segmentActive : undefined}>
                <span style={{ transform: `scaleX(${fill})` }} />
              </li>
            );
          })}
        </ol>
        <p className={styles.srOnly} aria-live="polite">
          Question {step} of {TOTAL}, {section.label}
        </p>
      </div>

      <form className={styles.form} onSubmit={next} noValidate>
        <fieldset className={styles.fieldset} disabled={sending} aria-describedby={describedBy}>
          <legend className={styles.srOnly}>{question.question}</legend>
          <h1 id="quiz-question" ref={headingRef} tabIndex={-1} className={styles.question}>
            {question.question}
            {!question.required && <span className={styles.optional}> (optional)</span>}
          </h1>
          {question.helper && <p id={helperId} className={styles.helper}>{question.helper}</p>}

          <QuestionInput
            question={question}
            answers={answers}
            update={update}
            toggle={toggle}
            invalid={Boolean(error)}
            describedBy={describedBy}
          />

          {step === TOTAL && (
            <>
              <div className={styles.honeypot} aria-hidden="true">
                <label>Fax<input name="fax" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
              </div>
              {TURNSTILE_SITE_KEY && (
                <>
                  <Script
                    id="dreki-roadmap-turnstile"
                    src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
                    strategy="afterInteractive"
                    onError={() => setScriptFailed(true)}
                  />
                  <div ref={widgetRef} className={styles.turnstile} />
                  {scriptFailed && (
                    <p className={styles.error}>
                      The person check didn&apos;t load. Turn off blockers for this page, or email{" "}
                      <a href={`mailto:${FALLBACK_EMAIL}`}>{FALLBACK_EMAIL}</a>.
                    </p>
                  )}
                </>
              )}
            </>
          )}

          {error && (
            <p id={errorId} role="alert" className={styles.error}>
              {error}
              {step === TOTAL && !error.startsWith("Check") && !error.startsWith("Add") && !error.startsWith("Enter") && (
                <> <a href={`mailto:${FALLBACK_EMAIL}?subject=Free%2090-day%20ad%20roadmap`}>Email Brett</a></>
              )}
            </p>
          )}

          <div className={styles.nav}>
            <button type="button" className={`button button-secondary ${styles.backButton}`} onClick={back}>
              Back
            </button>
            <button type="submit" className={`button button-primary ${styles.primary}`}>
              {step === TOTAL ? (sending ? "Sending your answers…" : ROADMAP_SUBMIT_LABEL) : "Next"}
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}

interface InputProps {
  question: QuestionDefinition;
  answers: Answers;
  update: <K extends keyof Answers>(key: K, value: Answers[K]) => void;
  toggle: (key: "channels" | "setup", option: string) => void;
  invalid: boolean;
  describedBy?: string;
}

function Counter({ value, max }: { value: string; max: number }) {
  return (
    <span className={styles.counter}>
      {value.length.toLocaleString("en-US")} / {max.toLocaleString("en-US")}
    </span>
  );
}

function QuestionInput({ question, answers, update, toggle, invalid, describedBy }: InputProps) {
  const id = question.id;
  if (question.kind === "single") {
    const key = id as "productType" | "revenue" | "adBudget";
    return (
      <div className={styles.options} role="radiogroup" aria-labelledby="quiz-question">
        {question.options?.map((option) => (
          <label key={option} className={styles.option}>
            <input
              type="radio"
              name={key}
              value={option}
              checked={answers[key] === option}
              onChange={() => update(key, option)}
            />
            <span className={id === "productType" ? undefined : styles.mono}>{option}</span>
          </label>
        ))}
        {id === "productType" && answers.productType === "Other" && (
          <label className={styles.textLabel}>
            What do you make?
            <input
              className={styles.input}
              value={answers.productTypeOther}
              maxLength={120}
              onChange={(event) => update("productTypeOther", event.target.value)}
              aria-invalid={invalid || undefined}
            />
          </label>
        )}
      </div>
    );
  }

  if (question.kind === "multi") {
    const key = id as "channels" | "setup";
    return (
      <div className={styles.options} role="group" aria-labelledby="quiz-question">
        {question.options?.map((option) => (
          <label key={option} className={styles.option}>
            <input
              type="checkbox"
              name={key}
              value={option}
              checked={answers[key].includes(option)}
              onChange={() => toggle(key, option)}
            />
            <span>{option}</span>
          </label>
        ))}
        {key === "channels" && answers.channels.includes("Other") && (
          <label className={styles.textLabel}>
            How else do you get customers?
            <input
              className={styles.input}
              value={answers.channelsOther}
              maxLength={120}
              onChange={(event) => update("channelsOther", event.target.value)}
              aria-invalid={invalid || undefined}
            />
          </label>
        )}
      </div>
    );
  }

  if (question.kind === "url") {
    return (
      <input
        className={styles.input}
        type="text"
        inputMode="url"
        autoComplete="url"
        autoCapitalize="none"
        spellCheck={false}
        placeholder={question.placeholder}
        value={answers.website}
        maxLength={300}
        onChange={(event) => update("website", event.target.value)}
        aria-labelledby="quiz-question"
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
      />
    );
  }

  if (question.kind === "long" || question.kind === "short") {
    const key = id as "products" | "working" | "holdingBack" | "triedFailed" | "wontDo" | "anythingElse";
    const max = question.kind === "long" ? ROADMAP_LONG_TEXT_MAX : ROADMAP_SHORT_TEXT_MAX;
    return (
      <div className={styles.textWrap}>
        <textarea
          className={styles.textarea}
          rows={question.kind === "long" ? 7 : 4}
          value={answers[key]}
          maxLength={max}
          onChange={(event) => update(key, event.target.value)}
          aria-labelledby="quiz-question"
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
        />
        <Counter value={answers[key]} max={max} />
      </div>
    );
  }

  if (question.kind === "numbers") {
    return (
      <div className={styles.numbers}>
        <label className={styles.textLabel}>
          Average order ($)
          <span className={styles.affix}>
            <span className={styles.mono} aria-hidden="true">$</span>
            <input
              className={`${styles.input} ${styles.mono}`}
              inputMode="decimal"
              placeholder="38"
              value={answers.averageOrder}
              maxLength={10}
              onChange={(event) => update("averageOrder", event.target.value)}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              required
            />
          </span>
        </label>
        <label className={styles.textLabel}>
          Rough margin (%) <span className={styles.optional}>(optional)</span>
          <span className={styles.affix}>
            <input
              className={`${styles.input} ${styles.mono}`}
              inputMode="decimal"
              placeholder="55"
              value={answers.margin}
              maxLength={6}
              onChange={(event) => update("margin", event.target.value)}
              aria-describedby={describedBy}
            />
            <span className={styles.mono} aria-hidden="true">%</span>
          </span>
        </label>
      </div>
    );
  }

  return (
    <div className={styles.contact}>
      <label className={styles.textLabel}>
        First name
        <input className={styles.input} autoComplete="given-name" maxLength={80} value={answers.firstName}
          onChange={(event) => update("firstName", event.target.value)} required />
      </label>
      <label className={styles.textLabel}>
        Business name
        <input className={styles.input} autoComplete="organization" maxLength={160} value={answers.businessName}
          onChange={(event) => update("businessName", event.target.value)} required />
      </label>
      <label className={styles.textLabel}>
        Email
        <input className={styles.input} type="email" inputMode="email" autoComplete="email" maxLength={254}
          autoCapitalize="none" spellCheck={false} value={answers.email}
          onChange={(event) => update("email", event.target.value)} required />
      </label>
      <label className={styles.check}>
        <input type="checkbox" checked={answers.ageConsent}
          onChange={(event) => update("ageConsent", event.target.checked)} required />
        <span>{AGE_CONSENT_TEXT} <span className={styles.optional}>(Required)</span></span>
      </label>
      <label className={styles.check}>
        <input type="checkbox" checked={answers.marketingConsent}
          onChange={(event) => update("marketingConsent", event.target.checked)} />
        <span>{MARKETING_CONSENT_TEXT} <span className={styles.optional}>(Optional)</span></span>
      </label>
      <p className={styles.helper}>
        {DELIVERY_NOTICE_PREFIX}
        <Link href="https://www.dreki-solutions.ai/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</Link>
        {" and "}
        <Link href="https://www.dreki-solutions.ai/terms" target="_blank" rel="noopener noreferrer">Terms</Link>
        .
      </p>
    </div>
  );
}
