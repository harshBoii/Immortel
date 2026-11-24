/**
 * Form steps for the Ask AI widget. Anything a visitor enters goes through a form step, never
 * as typed chat. Form values are posted to /api/public/ask-ai/form only — never to engines.
 */
import { z } from "zod";

export type FieldType = "chips" | "multichips" | "text" | "phone" | "email" | "select" | "slot";
export type FormField = {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  required?: boolean;
  /** contact data: encrypted at rest, never sent anywhere else */
  pii?: boolean;
  placeholder?: string;
};
export type FormStep = { title?: string; fields: FormField[]; note?: string };
export type FormDef = {
  id: string;
  label: string;
  steps: FormStep[];
  receipt: string; // shown in the receipt bubble prefix, e.g. "Sent to Acme"
  thankYou: string;
};
export type QualificationField = { key: string; label: string; options: string[]; required?: boolean };

export const MAX_FIELDS_PER_STEP = 3;
export const MAX_STEPS = 2;
export const MAX_UNPROMPTED_OFFERS = 2;
export const SKIP_COOLDOWN_TURNS = 2;

export const DEFAULT_QUALIFICATION: QualificationField[] = [
  { key: "size", label: "Team size", options: ["Just me", "2–10", "11–50", "50+"], required: true },
  { key: "timeline", label: "Timeline", options: ["This month", "1–3 months", "Just exploring"], required: true },
];

export function contactStep(brand: string): FormStep {
  return {
    title: "How should the team reach you?",
    note: `Only ${brand} sees this. It is never sent to AI engines.`,
    fields: [
      { key: "name", label: "Name", type: "text", pii: true, required: false, placeholder: "Your name" },
      { key: "phone", label: "WhatsApp / phone", type: "phone", pii: true, placeholder: "+91 98xxx xxxxx" },
      { key: "email", label: "Email", type: "email", pii: true, placeholder: "you@company.com" },
    ],
  };
}

/** Default forms built from the site's qualification fields. */
export function defaultForms(brand: string, qual: QualificationField[] = DEFAULT_QUALIFICATION): FormDef[] {
  const qualStep: FormStep = {
    title: "A couple of quick questions",
    fields: qual.slice(0, MAX_FIELDS_PER_STEP).map((q) => ({ key: q.key, label: q.label, type: "chips", options: q.options, required: q.required })),
  };
  return [
    { id: "pricing", label: "Get pricing", steps: [qualStep, contactStep(brand)], receipt: `Sent to ${brand}`, thankYou: `Thanks! The ${brand} team will reach out with pricing.` },
    { id: "contact", label: "Talk to the team", steps: [contactStep(brand)], receipt: `Sent to ${brand}`, thankYou: `Thanks! Someone from ${brand} will get back to you.` },
    ...qual.map((q) => ({
      id: `micro:${q.key}`, label: q.label,
      steps: [{ fields: [{ key: q.key, label: q.label, type: "chips" as FieldType, options: q.options }] }],
      receipt: "Noted", thankYou: "",
    })),
  ];
}

export const FORGET_FORM: FormDef = {
  id: "forget",
  label: "Delete my data",
  steps: [{ title: "Delete your chats and details", fields: [{ key: "email", label: "Email you used", type: "email", pii: true, required: true }] }],
  receipt: "Deletion requested",
  thankYou: "Check your email for a confirmation code.",
};

export function validateFormDefs(forms: FormDef[]): string | null {
  for (const f of forms) {
    if (!f.id || !f.steps?.length) return `Form ${f.id || "?"} has no steps`;
    if (f.steps.length > MAX_STEPS) return `Form ${f.id} has more than ${MAX_STEPS} steps`;
    for (const s of f.steps) if (s.fields.length > MAX_FIELDS_PER_STEP) return `Form ${f.id} has a step with more than ${MAX_FIELDS_PER_STEP} fields`;
  }
  return null;
}

const phoneRe = /^\+?[0-9 ()\-.]{7,20}$/;
const digits = (s: string) => s.replace(/\D/g, "").length;

/** Validate one step's values. Returns field → error message. */
export function validateStep(step: FormStep, values: Record<string, unknown>): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of step.fields) {
    const v = values[f.key];
    const empty = v == null || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && !v.length);
    if (empty) {
      if (f.required) errors[f.key] = "Required";
      continue;
    }
    if (f.type === "email" && !z.string().email().safeParse(String(v).trim()).success) errors[f.key] = "Enter a valid email";
    if (f.type === "phone" && (!phoneRe.test(String(v).trim()) || digits(String(v)) < 8)) errors[f.key] = "Enter a valid phone number";
    if ((f.type === "chips" || f.type === "select") && f.options && !f.options.includes(String(v))) errors[f.key] = "Pick an option";
    if (f.type === "multichips" && f.options && !(Array.isArray(v) && v.every((x) => f.options!.includes(String(x))))) errors[f.key] = "Pick from the options";
    if (f.type === "text" && String(v).length > 200) errors[f.key] = "Too long";
  }
  // Contact step: at least one way to reach the visitor.
  const keys = step.fields.map((f) => f.key);
  if (keys.includes("phone") && keys.includes("email") && !values.phone && !values.email && !Object.keys(errors).length) {
    errors.phone = "Add a phone number or an email";
  }
  return errors;
}

export function splitPii(step: FormStep, values: Record<string, unknown>) {
  const pii: Record<string, unknown> = {};
  const qual: Record<string, unknown> = {};
  for (const f of step.fields) {
    if (values[f.key] == null || values[f.key] === "") continue;
    (f.pii ? pii : qual)[f.key] = typeof values[f.key] === "string" ? String(values[f.key]).trim() : values[f.key];
  }
  return { pii, qual };
}

export function maskContact(pii: Record<string, unknown>): string {
  const parts: string[] = [];
  if (pii.phone) {
    const p = String(pii.phone).replace(/\s+/g, " ").trim();
    parts.push(p.slice(0, Math.min(6, p.length)) + "••••");
  }
  if (pii.email) {
    const [u, d] = String(pii.email).split("@");
    parts.push(`${u.slice(0, 2)}•••@${d}`);
  }
  return parts.join(" · ");
}
