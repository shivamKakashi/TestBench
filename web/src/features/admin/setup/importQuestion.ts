/**
 * Question JSON → form data. The logic lives in shared/question-format.mjs so the
 * server (e.g. an MCP server) applies exactly the same rules as the Import box.
 */
export { parseQuestionJson, normalizeQuestion, extractJson } from '@shared/question-format.mjs';
