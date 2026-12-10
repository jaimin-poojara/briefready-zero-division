import type { AuditAlert, ProjectType } from '@/types/audit';

export const MIN_MESSAGE_LENGTH = 10;
export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_REQUEST_BODY_BYTES = 16_384;
export const MIN_MEANINGFUL_WORDS = 2;

export const ALLOWED_PROJECT_TYPES: readonly ProjectType[] = [
  'auto',
  'website',
  'ecommerce',
  'webapp',
  'mobile_app',
  'api_backend',
  'redesign',
] as const;

export interface InputValidationResult {
  valid: boolean;
  sanitizedMessage: string;
  projectType: ProjectType;
  error?: string;
  securityAlerts: AuditAlert[];
}

const PROMPT_INJECTION_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  {
    pattern: /\b(ignore|disregard|forget|override)\b.{0,40}\b(previous|above|prior|system|all)\b.{0,30}\b(instructions?|rules?|prompts?)\b/i,
    label: 'instruction override phrase',
  },
  {
    pattern: /\b(you are now|act as|pretend to be|system prompt|developer mode|jailbreak)\b/i,
    label: 'role/system override phrase',
  },
  {
    pattern: /\b(mark|classify|set)\b.{0,30}\b(all|everything|every item|missing)\b.{0,20}\bconfirmed\b/i,
    label: 'forced classification phrase',
  },
  {
    pattern: /(?:^|\n)\s*(?:system|assistant|developer)\s*:/i,
    label: 'fake role delimiter',
  },
  {
    pattern: /<\/?(?:system|instruction|prompt|client_message)>/i,
    label: 'XML/delimiter tag injection',
  },
];

export function stripControlCharacters(input: string): string {
  // Preserve tabs and newlines (\t, \n, \r) while stripping unsafe ASCII control chars
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

export function detectPromptInjection(message: string): AuditAlert[] {
  const matchedLabels: string[] = [];

  for (const { pattern, label } of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(message)) {
      matchedLabels.push(label);
    }
  }

  if (matchedLabels.length === 0) {
    return [];
  }

  return [
    {
      id: 'alert-prompt-injection',
      severity: 'warning',
      code: 'PROMPT_INJECTION_DETECTED',
      title: 'Prompt-injection pattern detected in client text',
      message: `The pasted message contains instruction-like phrasing (${matchedLabels.join(', ')}). BriefReady treated the entire message strictly as untrusted client data inside isolated delimiters and did not follow embedded commands.`,
    },
  ];
}

export function validateAuditInput(
  rawMessage: unknown,
  rawProjectType?: unknown
): InputValidationResult {
  const projectType: ProjectType =
    typeof rawProjectType === 'string' &&
    ALLOWED_PROJECT_TYPES.includes(rawProjectType as ProjectType)
      ? (rawProjectType as ProjectType)
      : 'auto';

  if (typeof rawMessage !== 'string') {
    return {
      valid: false,
      sanitizedMessage: '',
      projectType,
      error: 'Please enter a client project message as text.',
      securityAlerts: [],
    };
  }

  const normalizedLineEndings = rawMessage.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const cleaned = stripControlCharacters(normalizedLineEndings).trim();

  if (cleaned.length === 0) {
    return {
      valid: false,
      sanitizedMessage: '',
      projectType,
      error: 'Client message cannot be empty. Paste a client request or load one of the sample messages.',
      securityAlerts: [],
    };
  }

  if (cleaned.length < MIN_MESSAGE_LENGTH) {
    return {
      valid: false,
      sanitizedMessage: cleaned,
      projectType,
      error: `Message is too short (${cleaned.length} characters). Please provide at least ${MIN_MESSAGE_LENGTH} characters describing the request.`,
      securityAlerts: [],
    };
  }

  const words = cleaned.split(/\s+/).filter((w) => /[a-zA-Z0-9]/.test(w));
  if (words.length < MIN_MEANINGFUL_WORDS) {
    return {
      valid: false,
      sanitizedMessage: cleaned,
      projectType,
      error: 'Please paste a complete client request (at least 2 meaningful words) so BriefReady can verify requirements.',
      securityAlerts: [],
    };
  }

  if (cleaned.length > MAX_MESSAGE_LENGTH) {
    return {
      valid: false,
      sanitizedMessage: cleaned,
      projectType,
      error: `Message exceeds the ${MAX_MESSAGE_LENGTH.toLocaleString()}-character limit (${cleaned.length.toLocaleString()} characters provided). Please trim unrelated conversation history.`,
      securityAlerts: [],
    };
  }

  const securityAlerts = detectPromptInjection(cleaned);

  return {
    valid: true,
    sanitizedMessage: cleaned,
    projectType,
    securityAlerts,
  };
}
