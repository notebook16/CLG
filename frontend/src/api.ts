const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4000";

export type Mood = "Formal" | "Confident" | "Friendly" | "Direct";

export interface JobDetailsResponse {
  data: {
    recruiterName: string | null;
    recruiterEmail: string | null;
    companyName: string | null;
    jobTitle: string | null;
    jobDescription: string;
    jobDescriptionId: string;
    recruiterDetailsFound?: boolean;
    isDetailsFullyExtracted?: boolean;
    missingFields?: string[];
    message?: string;
  };
}

export interface GenerateResponse {
  data: {
    coverLetterId: string;
    content: string;
  };
}

export interface HistoryItem {
  id: string;
  companyName: string | null;
  recruiterEmail: string | null;
  mood: Mood;
  sendStatus: string | null;
  createdAt: string;
}

export interface Profile {
  username: string;
  name: string;
  email: string;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error ?? "Request failed");
  }
  return payload as T;
}

export const api = {
  getJobDetailsByLink: (body: { url: string }) =>
    request<JobDetailsResponse>("/api/job-details-by-link", {
      method: "POST",
      body: JSON.stringify(body)
    }),
  generateCoverLetter: (body: {
    jobDescriptionId: string;
    mood: Mood;
    recruiterName: string | null;
    recruiterEmail: string | null;
    companyName: string | null;
    jobTitle: string | null;
  }) =>
    request<GenerateResponse>("/api/cover-letter/generate", {
      method: "POST",
      body: JSON.stringify(body)
    }),
  sendEmailSmtp: (body: { coverLetterId: string; recruiterEmail: string; subject?: string }) =>
    request<{ data: { status: string } }>("/api/email/send", {
      method: "POST",
      body: JSON.stringify({ ...body, delivery: "smtp" })
    }),
  markEmailStatus: (body: {
    coverLetterId: string;
    recruiterEmail: string;
    status: "sent" | "not_yet";
    subject?: string;
  }) =>
    request<{ data: { status: string } }>("/api/email/send", {
      method: "POST",
      body: JSON.stringify({ ...body, delivery: "manual" })
    }),
  getHistory: () => request<{ data: HistoryItem[] }>("/api/history"),
  getProfile: () => request<{ data: Profile }>("/api/profile"),
  updateProfile: (body: Pick<Profile, "name" | "email">) =>
    request<{ data: Profile }>("/api/profile", {
      method: "PATCH",
      body: JSON.stringify(body)
    })
};
