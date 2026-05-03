import { useEffect, useMemo, useState } from "react";
import { api, type HistoryItem, type Mood, type Profile } from "./api";
import { generateGmailLink } from "./utils/gmail";

type Tab = "generator" | "history" | "profile";

type EmailMode = "GMAIL_STYLE" | "SERVER_SEND";

const moods: Mood[] = ["Formal", "Confident", "Friendly", "Direct"];

const appName = import.meta.env.VITE_APP_NAME ?? "CoverAI";

function defaultEmailModeFromEnv(): EmailMode {
  const raw = import.meta.env.VITE_EMAIL_MODE_DEFAULT;
  return raw === "SERVER_SEND" ? "SERVER_SEND" : "GMAIL_STYLE";
}

export function App() {
  const [tab, setTab] = useState<Tab>("generator");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [jobLink, setJobLink] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [recruiterName, setRecruiterName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [jobDescriptionId, setJobDescriptionId] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [mood, setMood] = useState<Mood>("Formal");
  const [coverLetterId, setCoverLetterId] = useState("");
  const [coverLetter, setCoverLetter] = useState("");
  const [zoom, setZoom] = useState(1);
  const [fallbackMessage, setFallbackMessage] = useState("");
  const [showRecruiterDetailsAlert, setShowRecruiterDetailsAlert] = useState(false);
  const [missingExtractionFields, setMissingExtractionFields] = useState<string[]>([]);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSendConfirmation, setShowSendConfirmation] = useState(false);
  const [showOpenEmailAgain, setShowOpenEmailAgain] = useState(false);
  const [emailMode, setEmailMode] = useState<EmailMode>(defaultEmailModeFromEnv);
  const [successToast, setSuccessToast] = useState("");
  const [sendFailed, setSendFailed] = useState(false);

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);

  const canGenerate = useMemo(() => Boolean(jobDescriptionId), [jobDescriptionId]);

  const emailSubject = useMemo(
    () => `${appName} — Application for ${jobTitle || "the role"} at ${companyName || "your company"}`,
    [jobTitle, companyName]
  );

  useEffect(() => {
    if (!successToast) return;
    const t = window.setTimeout(() => setSuccessToast(""), 4000);
    return () => window.clearTimeout(t);
  }, [successToast]);

  async function onExtract() {
    setLoading("extract");
    setError(null);
    setFallbackMessage("");
    setShowRecruiterDetailsAlert(false);
    setMissingExtractionFields([]);
    try {
      const res = await api.getJobDetailsByLink({ url: jobLink });
      setJobDescription(res.data.jobDescription);
      setJobDescriptionId(res.data.jobDescriptionId);
      setRecruiterName((prev) => prev || res.data.recruiterName || "");
      setRecipientEmail((prev) => prev || res.data.recruiterEmail || "");
      setCompanyName((prev) => prev || res.data.companyName || "");
      setJobTitle((prev) => prev || res.data.jobTitle || "");
      if (res.data.message) {
        setFallbackMessage(res.data.message);
      }
      if (res.data.isDetailsFullyExtracted === false || (res.data.missingFields?.length ?? 0) > 0) {
        setShowRecruiterDetailsAlert(true);
        setMissingExtractionFields(res.data.missingFields ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to extract job details");
    } finally {
      setLoading(null);
    }
  }

  async function onGenerate() {
    setLoading("generate");
    setError(null);
    try {
      const res = await api.generateCoverLetter({
        jobDescriptionId,
        mood,
        recruiterName: recruiterName || null,
        recruiterEmail: recipientEmail,
        companyName: companyName || null,
        jobTitle: jobTitle || null
      });
      setCoverLetter(res.data.content);
      setCoverLetterId(res.data.coverLetterId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate letter");
    } finally {
      setLoading(null);
    }
  }

  async function onSend() {
    if (!coverLetter || !recipientEmail || !coverLetterId) return;
    setLoading("send");
    setError(null);
    setSendFailed(false);
    setShowSendConfirmation(false);
    setShowOpenEmailAgain(false);

    if (emailMode === "GMAIL_STYLE") {
      const gmailLink = generateGmailLink({
        to: recipientEmail,
        subject: emailSubject,
        body: coverLetter
      });
      window.setTimeout(() => {
        window.location.href = gmailLink;
      }, 120);
      window.setTimeout(() => {
        setLoading(null);
        setShowSendConfirmation(true);
      }, 1500);
      return;
    }

    try {
      await api.sendEmailSmtp({
        coverLetterId,
        recruiterEmail: recipientEmail,
        subject: emailSubject
      });
      setSuccessToast("Email sent");
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send email");
      setSendFailed(true);
    } finally {
      setLoading(null);
    }
  }

  async function onConfirmSent() {
    if (!coverLetterId || !recipientEmail) return;
    setLoading("send");
    setError(null);
    try {
      await api.markEmailStatus({
        coverLetterId,
        recruiterEmail: recipientEmail,
        status: "sent",
        subject: emailSubject
      });
      setShowSendConfirmation(false);
      await loadHistory();
      setTab("history");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to mark as sent");
    } finally {
      setLoading(null);
    }
  }

  function onNotYet() {
    setShowSendConfirmation(true);
    setShowOpenEmailAgain(true);
  }

  function onOpenEmailAgain() {
    if (!coverLetter || !recipientEmail) return;
    const gmailLink = generateGmailLink({
      to: recipientEmail,
      subject: emailSubject,
      body: coverLetter
    });
    window.location.href = gmailLink;
  }

  async function onCopyAndSendManually() {
    try {
      await navigator.clipboard.writeText(coverLetter);
      setSuccessToast("Letter copied — paste into your email");
    } catch {
      setError("Could not copy to clipboard");
    }
  }

  function onOpenGmailFallback() {
    if (!coverLetter || !recipientEmail) return;
    window.location.href = generateGmailLink({
      to: recipientEmail,
      subject: emailSubject,
      body: coverLetter
    });
  }

  async function loadHistory() {
    try {
      const res = await api.getHistory();
      setHistory(res.data);
    } catch {
      setHistory([]);
    }
  }

  async function loadProfile() {
    try {
      const res = await api.getProfile();
      setProfile(res.data);
    } catch {
      setProfile(null);
    }
  }

  async function saveProfile() {
    if (!profile) return;
    setLoading("profile");
    setError(null);
    try {
      const res = await api.updateProfile({ name: profile.name, email: profile.email });
      setProfile(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setLoading(null);
    }
  }

  useEffect(() => {
    void loadHistory();
    void loadProfile();
  }, []);

  return (
    <main className="mx-auto min-h-screen max-w-3xl p-4 sm:p-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">CLG</h1>
        <p className="text-sm text-slate-600">Cover letter generator with recruiter email workflow</p>
      </header>

      <nav className="mb-6 grid grid-cols-3 gap-2">
        {(["generator", "history", "profile"] as Tab[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg border px-3 py-2 text-sm ${
              tab === key ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-300 text-slate-700"
            }`}
          >
            {key}
          </button>
        ))}
      </nav>

      {successToast ? (
        <div className="mb-4 rounded-md bg-emerald-100 p-3 text-sm font-medium text-emerald-900">{successToast}</div>
      ) : null}
      {error ? <div className="mb-4 rounded-md bg-red-100 p-3 text-sm text-red-700">{error}</div> : null}
      {fallbackMessage ? (
        <div
          className={`mb-4 rounded-md p-3 text-sm ${
            showRecruiterDetailsAlert ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
          }`}
        >
          {fallbackMessage}
        </div>
      ) : null}

      {tab === "generator" && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <input
            value={recipientEmail}
            onChange={(e) => setRecipientEmail(e.target.value)}
            className={`w-full rounded-lg border p-2 ${
              showRecruiterDetailsAlert && missingExtractionFields.includes("recruiterEmail")
                ? "border-red-400 bg-red-50"
                : "border-slate-300"
            }`}
            placeholder="Recipient Email"
          />
          <input
            value={jobLink}
            onChange={(e) => setJobLink(e.target.value)}
            className={`w-full rounded-lg border p-2 ${
              showRecruiterDetailsAlert ? "border-red-400 bg-red-50" : "border-slate-300"
            }`}
            placeholder="Job Posting Link"
          />
          <input
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            className={`w-full rounded-lg border p-2 ${
              showRecruiterDetailsAlert && missingExtractionFields.includes("companyName")
                ? "border-red-400 bg-red-50"
                : "border-slate-300"
            }`}
            placeholder="Company Name"
          />
          <input
            value={recruiterName}
            onChange={(e) => setRecruiterName(e.target.value)}
            className={`w-full rounded-lg border p-2 ${
              showRecruiterDetailsAlert && missingExtractionFields.includes("recruiterName")
                ? "border-red-400 bg-red-50"
                : "border-slate-300"
            }`}
            placeholder="Recruiter Name"
          />
          <input
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
            className={`w-full rounded-lg border p-2 ${
              showRecruiterDetailsAlert && missingExtractionFields.includes("jobTitle")
                ? "border-red-400 bg-red-50"
                : "border-slate-300"
            }`}
            placeholder="Job Role"
          />
          <select
            value={mood}
            onChange={(e) => setMood(e.target.value as Mood)}
            className="w-full rounded-lg border border-slate-300 p-2"
          >
            {moods.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <label className="block text-xs font-medium text-slate-600">Send mode</label>
          <select
            value={emailMode}
            onChange={(e) => {
              setEmailMode(e.target.value as EmailMode);
              setSendFailed(false);
              setShowSendConfirmation(false);
            }}
            className="w-full rounded-lg border border-slate-300 p-2 text-sm"
          >
            <option value="GMAIL_STYLE">Send via Gmail (Recommended)</option>
            <option value="SERVER_SEND">Send Instantly</option>
          </select>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={onExtract}
              disabled={loading !== null || !jobLink}
              className="rounded-lg bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-50"
            >
              {loading === "extract" ? "Extracting..." : "Extract"}
            </button>
            <button
              type="button"
              onClick={onGenerate}
              disabled={loading !== null || !canGenerate}
              className="rounded-lg bg-brand-500 px-3 py-2 text-sm text-white disabled:opacity-50"
            >
              {loading === "generate" ? "Generating..." : "Generate"}
            </button>
            <button
              type="button"
              onClick={() => void onSend()}
              disabled={loading !== null || !coverLetter || !recipientEmail || !coverLetterId}
              className="rounded-lg bg-emerald-600 px-3 py-3 text-base font-medium text-white disabled:opacity-50"
            >
              {loading === "send" && emailMode === "GMAIL_STYLE"
                ? "Opening Gmail..."
                : loading === "send" && emailMode === "SERVER_SEND"
                  ? "Sending..."
                  : "Send"}
            </button>
          </div>

          {sendFailed && emailMode === "SERVER_SEND" ? (
            <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <p>Instant send failed. You can copy the letter or open Gmail.</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => void onCopyAndSendManually()}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-3 text-base font-medium text-slate-800"
                >
                  Copy &amp; Send Manually
                </button>
                <button
                  type="button"
                  onClick={onOpenGmailFallback}
                  className="rounded-lg bg-slate-900 px-3 py-3 text-base font-medium text-white"
                >
                  Open Gmail
                </button>
              </div>
            </div>
          ) : null}

          {showSendConfirmation && emailMode === "GMAIL_STYLE" ? (
            <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
              <p className="text-sm font-medium text-emerald-900">Did you send the email?</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => void onConfirmSent()}
                  disabled={loading !== null}
                  className="rounded-lg bg-emerald-600 px-3 py-3 text-base font-medium text-white disabled:opacity-50"
                >
                  YES
                </button>
                <button
                  type="button"
                  onClick={onNotYet}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-3 text-base font-medium text-slate-800"
                >
                  NOT YET
                </button>
              </div>
              {showOpenEmailAgain ? (
                <button
                  type="button"
                  onClick={onOpenEmailAgain}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-base font-medium text-slate-800"
                >
                  Open Gmail Again
                </button>
              ) : null}
            </div>
          ) : null}

          {coverLetter ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="mb-3 flex items-center gap-2">
                <button
                  type="button"
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                  onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.1).toFixed(1))))}
                >
                  -
                </button>
                <input
                  type="range"
                  min={0.8}
                  max={1.5}
                  step={0.1}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full"
                />
                <button
                  type="button"
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                  onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(1))))}
                >
                  +
                </button>
              </div>
              <article style={{ fontSize: `${zoom}rem` }} className="whitespace-pre-wrap text-slate-800">
                {coverLetter}
              </article>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Generate a cover letter to preview it here.</p>
          )}

          {jobDescription ? (
            <details className="rounded-lg border border-slate-200 bg-slate-50 p-2">
              <summary className="cursor-pointer text-sm text-slate-700">Extracted job description preview</summary>
              <p className="mt-2 whitespace-pre-wrap text-xs text-slate-600">{jobDescription.slice(0, 800)}</p>
            </details>
          ) : null}
        </section>
      )}

      {tab === "history" && (
        <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <button
            type="button"
            onClick={() => void loadHistory()}
            className="rounded border border-slate-300 px-3 py-1 text-sm"
          >
            Refresh
          </button>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">No history yet.</p>
          ) : (
            history.map((item) => (
              <div key={item.id} className="rounded border border-slate-200 p-3 text-sm">
                <p className="font-medium">{item.companyName ?? "Unknown company"}</p>
                <p>{item.recruiterEmail ?? "No recruiter email found"}</p>
                <p>Mood: {item.mood}</p>
                <p>Status: {item.sendStatus ?? "generated_only"}</p>
              </div>
            ))
          )}
        </section>
      )}

      {tab === "profile" && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <input
            value={profile?.username ?? ""}
            disabled
            className="w-full rounded-lg border border-slate-300 bg-slate-100 p-2"
            placeholder="Username"
          />
          <input
            value={profile?.name ?? ""}
            onChange={(e) => setProfile((p) => (p ? { ...p, name: e.target.value } : p))}
            className="w-full rounded-lg border border-slate-300 p-2"
            placeholder="Name"
          />
          <input
            value={profile?.email ?? ""}
            onChange={(e) => setProfile((p) => (p ? { ...p, email: e.target.value } : p))}
            className="w-full rounded-lg border border-slate-300 p-2"
            placeholder="Email"
          />
          <button
            type="button"
            onClick={() => void saveProfile()}
            disabled={loading !== null}
            className="rounded-lg bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-50"
          >
            {loading === "profile" ? "Saving..." : "Save Profile"}
          </button>
        </section>
      )}
    </main>
  );
}
