import OpenAI from "openai";

const apiKey =
  process.env.AI_INTEGRATIONS_OPENAI_API_KEY || process.env.OPENAI_API_KEY;
const baseURL =
  process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ||
  process.env.OPENAI_BASE_URL ||
  undefined;

if (!apiKey) {
  throw new Error(
    "OPENAI_API_KEY (or AI_INTEGRATIONS_OPENAI_API_KEY on Replit) must be set.",
  );
}

const isAzureOpenAI = baseURL && URL.canParse(baseURL) &&
  /\.(?:openai|cognitiveservices)\.azure\.com$/.test(new URL(baseURL).hostname);

export const openai = new OpenAI({
  apiKey,
  ...(baseURL ? { baseURL } : {}),
  ...(isAzureOpenAI ? { defaultHeaders: { "api-key": apiKey } } : {}),
});
