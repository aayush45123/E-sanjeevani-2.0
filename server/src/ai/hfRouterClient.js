import { OpenAI } from "openai";

const GEMINI_OPENAI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const GEMINI_FALLBACK_MODELS = ["gemini-3.5-flash", "gemini-3.8-flash"];

const HF_ROUTER_BASE_URL = "https://router.huggingface.co/v1";
const DEFAULT_HF_MODEL = "meta-llama/Llama-3.1-8B-Instruct";

export const MEDICAL_ONLY_SYSTEM_INSTRUCTION =
  "You are a clinical medical AI assistant for eSanjeevani 2.0. You must ONLY answer questions related to medicine, health, symptoms, clinical conditions, medications, diagnostics, wellness, or patient care. If a user asks anything outside the medical or healthcare domain (such as coding, general knowledge, math, entertainment, politics, or personal advice unrelated to health), politely decline and state that you can only assist with medical and health-related queries.";

export function getHfMedicalModel() {
  return process.env.HF_MEDICAL_MODEL?.trim() || DEFAULT_HF_MODEL;
}

export function getGeminiModels() {
  const primary = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  return [...new Set([primary, ...GEMINI_FALLBACK_MODELS])];
}

function resolveProviderConfig() {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    return {
      providerName: "Gemini",
      envVarName: "GEMINI_API_KEY",
      baseURL: GEMINI_OPENAI_BASE_URL,
      apiKey: geminiKey,
      models: getGeminiModels(),
    };
  }

  const hfToken = process.env.HF_TOKEN?.trim();
  if (hfToken) {
    return {
      providerName: "Hugging Face Router",
      envVarName: "HF_TOKEN",
      baseURL: HF_ROUTER_BASE_URL,
      apiKey: hfToken,
      models: [getHfMedicalModel()],
    };
  }

  return null;
}

function withMedicalOnlySystemPrompt(messages = []) {
  const list = Array.isArray(messages) ? messages : [];
  if (list.length > 0 && list[0]?.role === "system") {
    return [
      {
        role: "system",
        content: `${MEDICAL_ONLY_SYSTEM_INSTRUCTION}\n\n${list[0].content || ""}`.trim(),
      },
      ...list.slice(1),
    ];
  }

  return [{ role: "system", content: MEDICAL_ONLY_SYSTEM_INSTRUCTION }, ...list];
}

function logProviderError(context, provider, model, err) {
  const status = err?.status ?? err?.response?.status ?? "unknown";
  const code = err?.code || err?.error?.code || "unknown";
  const detail = err?.error?.message || err?.message || "Unknown error";

  let hint = "";
  if (status === 401) {
    hint = ` — invalid or expired ${provider.envVarName}`;
  } else if (status === 403 || status === 402) {
    hint = ` — ${provider.envVarName} lacks API permission or quota`;
  } else if (status === 429) {
    hint = ` — ${provider.providerName} rate limit exceeded`;
  } else if (status === 503) {
    hint = ` — ${provider.providerName} service temporarily unavailable`;
  } else if (status === 404) {
    hint = ` — model "${model}" is not available on ${provider.providerName}`;
  }

  console.error(
    `[${context}] ${provider.providerName} error (status=${status}, code=${code}, model=${model})${hint}: ${detail}`
  );
}

/**
 * Calls Gemini (OpenAI-compatible endpoint) with automatic fallback across transient
 * 429/503 errors when GEMINI_API_KEY is configured, or falls back to the Hugging Face
 * Router (/v1/chat/completions) when only HF_TOKEN is set.
 * Enforces the medical-only system instruction and logs structured provider errors.
 *
 * @param {Object} params
 * @param {Array<{role: string, content: string}>} params.messages
 * @param {string} [params.context] Caller label for structured logs
 * @param {number} [params.temperature]
 * @param {number} [params.maxTokens]
 * @returns {Promise<string|null>} Assistant text or null when unavailable/failed
 */
export async function callHfChatCompletion({
  messages,
  context = "AI",
  temperature,
  maxTokens,
}) {
  const provider = resolveProviderConfig();

  if (!provider) {
    console.warn(
      `[${context}] Neither GEMINI_API_KEY nor HF_TOKEN is set; skipping LLM call.`
    );
    return null;
  }

  const client = new OpenAI({
    baseURL: provider.baseURL,
    apiKey: provider.apiKey,
  });

  const preparedMessages = withMedicalOnlySystemPrompt(messages);

  for (let i = 0; i < provider.models.length; i++) {
    const model = provider.models[i];
    const hasNextFallback = i < provider.models.length - 1;

    try {
      const payload = {
        model,
        messages: preparedMessages,
        ...(temperature !== undefined ? { temperature } : {}),
        ...(maxTokens !== undefined ? { max_tokens: maxTokens } : {}),
      };

      const completion = await client.chat.completions.create(payload);
      return completion.choices?.[0]?.message?.content?.trim() || null;
    } catch (err) {
      const status = err?.status ?? err?.response?.status;
      const isTransientRetryable = status === 503 || status === 429;

      if (isTransientRetryable && hasNextFallback) {
        const nextModel = provider.models[i + 1];
        console.warn(
          `[${context}] ${provider.providerName} transient ${status} on model=${model}; retrying with fallback model=${nextModel}`
        );
        continue;
      }

      logProviderError(context, provider, model, err);
      return null;
    }
  }

  return null;
}
