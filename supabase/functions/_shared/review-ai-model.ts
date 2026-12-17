export const DEFAULT_REVIEW_MODEL = 'gpt-6-luna';

// Keep review configuration separate from other applications sharing this project.
// The former default and its snapshot shut down on 2026-12-11.
export function reviewAiModel() {
  const configured = (Deno.env.get('GOOGLE_REVIEW_OPENAI_MODEL') || Deno.env.get('OPENAI_MODEL') || '').trim();
  return !configured || /^gpt-5-mini(?:-2025-08-07)?$/.test(configured) ? DEFAULT_REVIEW_MODEL : configured;
}

export function reviewAiReasoning(model: string) {
  return model === DEFAULT_REVIEW_MODEL || /^gpt-5(?:-mini|-nano)?(?:-\d{4}-\d{2}-\d{2})?$/.test(model)
    ? { reasoning: { effort: 'low' } } : {};
}

// Published Standard USD rates, verified 2026-12-16:
// https://developers.openai.com/api/docs/pricing
// An explicit exact-model server price always takes precedence.
export function reviewAiPricing(model: string, configuredJson: string | undefined) {
  try {
    const configured = JSON.parse(configuredJson || '{}');
    if (Object.prototype.hasOwnProperty.call(configured, model)) return configured[model];
  } catch (_) { /* Preserve published fallback only for the exact known model. */ }
  return model === DEFAULT_REVIEW_MODEL
    ? { input_per_million: 0.10, cached_input_per_million: 0.01, output_per_million: 0.50 }
    : null;
}
