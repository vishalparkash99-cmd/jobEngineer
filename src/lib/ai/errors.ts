export type AiErrorCode =
  | "MISSING_KEY"
  | "INVALID_KEY"
  | "RATE_LIMIT"
  | "MODEL_NOT_FOUND"
  | "CONTEXT_LENGTH"
  | "PROVIDER_UNAVAILABLE"
  | "NETWORK"
  | "INVALID_OUTPUT"
  | "UNKNOWN";

export class AiError extends Error {
  code: AiErrorCode;
  provider: string;
  retryable: boolean;

  constructor(code: AiErrorCode, message: string, provider = "unknown", retryable = false) {
    super(message);
    this.name = "AiError";
    this.code = code;
    this.provider = provider;
    this.retryable = retryable;
  }
}

const PATTERNS: Array<{ code: AiErrorCode; retryable: boolean; match: RegExp }> = [
  { code: "RATE_LIMIT", retryable: true, match: /rate.?limit|429|too many requests|quota exceeded/i },
  { code: "INVALID_KEY", retryable: false, match: /api.?key|unauthorized|401|403|authentication|permission denied/i },
  { code: "MODEL_NOT_FOUND", retryable: false, match: /model.*(not found|does not exist|unsupported|invalid)|404/i },
  { code: "CONTEXT_LENGTH", retryable: false, match: /context length|too many tokens|maximum context|token limit/i },
  { code: "PROVIDER_UNAVAILABLE", retryable: true, match: /503|502|504|overloaded|unavailable|server error/i },
  { code: "NETWORK", retryable: true, match: /fetch failed|network|ECONNRESET|ETIMEDOUT|ENOTFOUND|socket hang up/i },
];

export function classifyAiError(error: unknown, provider: string): AiError {
  if (error instanceof AiError) return error;
  const message = error instanceof Error ? error.message : String(error);
  const hit = PATTERNS.find((p) => p.match.test(message));
  if (hit) {
    return new AiError(
      hit.code,
      humanMessage(hit.code, message),
      provider,
      hit.retryable,
    );
  }
  return new AiError("UNKNOWN", message, provider, false);
}

function humanMessage(code: AiErrorCode, raw: string) {
  switch (code) {
    case "MISSING_KEY":
      return "No API key is configured for the selected AI provider.";
    case "INVALID_KEY":
      return "The AI provider rejected the API key. Check your key and permissions.";
    case "RATE_LIMIT":
      return "The AI provider rate limit was reached. Please retry in a moment.";
    case "MODEL_NOT_FOUND":
      return "The configured model is not available for this provider. Update the model id.";
    case "CONTEXT_LENGTH":
      return "The request is too large for the selected model. Try a shorter resume or job description.";
    case "PROVIDER_UNAVAILABLE":
      return "The AI provider is temporarily unavailable. Retry shortly.";
    case "NETWORK":
      return "Could not reach the AI provider. Check network connectivity.";
    case "INVALID_OUTPUT":
      return "The AI returned an invalid structured response.";
    default:
      return raw || "Unexpected AI provider error.";
  }
}
