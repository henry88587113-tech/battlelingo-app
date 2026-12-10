const HANGUL = /[\u3131-\u318E\uAC00-\uD7A3]/;

export const hasHangul = (text) => typeof text === "string" && HANGUL.test(text);

// English rows always show the English sentence as the question and the Korean
// translation as the small hint. Rows saved the other way round are turned back
// the right way here, so no game has to guess.
export function orientEnglish(question) {
  const prompt = question.prompt || "";
  const hint = question.prompt_en || "";
  if (!hasHangul(prompt) || !hint || hasHangul(hint)) return question;
  return {
    ...question,
    prompt: hint,
    prompt_en: prompt,
    answer: hasHangul(question.answer) ? hint : question.answer,
  };
}