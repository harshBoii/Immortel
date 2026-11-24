export type EngineRef = { engine: string; label: string };
export type FieldType = "chips" | "multichips" | "text" | "phone" | "email" | "select" | "slot";
export type FormField = { key: string; label: string; type: FieldType; options?: string[]; required?: boolean; pii?: boolean; placeholder?: string };
export type FormStep = { title?: string; fields: FormField[]; note?: string };
export type FormDef = { id: string; label: string; steps: FormStep[]; receipt: string; thankYou: string };
export type Theme = { fontFamily: string; text: string; background: string; muted: string; accent: string; border: string; radius: number; scheme: string };

export type WidgetConfig = {
  siteId: string;
  brandName: string;
  status: string;
  engines: EngineRef[];
  followUpEngines: EngineRef[];
  questions: Array<{ id: string; text: string }>;
  theme: Theme;
  placement: Record<string, unknown>;
  notice: { version: number; text: string };
  consentMode: string;
  forms: FormDef[];
  ctas: Array<{ formId: string; label: string }>;
  limits: { maxMsgsPerChat: number; maxEnginesPerMsg: number };
};

export type AnswerCard = {
  engine: string; label: string; model: string | null; status: "OK" | "UNAVAILABLE" | "ERROR"; text: string;
  sources: Array<{ url: string; title: string; domain: string }>; generatedAt: string | null; cached: boolean; stale: boolean;
  stats: { named: number; runs: number }; openUrl: string | null;
};

export type Ctx = {
  base: string;
  key: string;
  config: WidgetConfig;
  visitorId: string;
  optedOut: boolean;
  track: (type: string, data?: Record<string, unknown>, sessionId?: string) => void;
  /** survives panel close/open within this page view */
  store: Record<string, unknown>;
  hostDark: () => boolean;
};
