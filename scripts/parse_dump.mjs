import fs from 'node:fs';
import path from 'node:path';

const INPUT_PATH = 'c:\\Users\\Admin\\Desktop\\New Text Document (2).txt';
const OUT_DIR = 'd:\\Code\\ccdv-f-prep\\data';

const raw = fs.readFileSync(INPUT_PATH, 'utf8');
const rawBlocks = raw
  .split(/(?=^Câu \d+\r?$)/m)
  .map((b) => b.trim())
  .filter((b) => /^Câu \d+/.test(b));

const DOC_UPDATE_NOTES = {
  34: {
    en: 'Anthropic 2026 Docs Update: Manual extended thinking (thinking: {type: "enabled", budget_tokens}) is legacy on newer Claude 4.6/4.7 models; newer models use Adaptive Thinking (thinking: {type: "adaptive"}) with output_config.effort.',
    vi: 'Cập nhật Docs 2026: Cấu hình extended thinking thủ công (budget_tokens) là kiểu cũ; các model Claude mới (4.6/4.7) dùng Adaptive Thinking (thinking: {type: "adaptive"}) kết hợp output_config.effort.'
  },
  36: {
    en: 'Anthropic 2026 Docs Update: Sampling controls like temperature, top_p, and top_k are deprecated on the newest Claude models (e.g., Opus 4.7) and passing non-default values returns HTTP 400.',
    vi: 'Cập nhật Docs 2026: Các tham số sampling (temperature, top_p, top_k) đã bị deprecated trên một số model Claude mới nhất (như Opus 4.7); truyền giá trị khác mặc định sẽ trả lỗi HTTP 400.'
  },
  41: {
    en: 'Anthropic 2026 Docs Update: Besides being unrelated to context size, manual temperature control is deprecated on newer Claude 4.x releases.',
    vi: 'Cập nhật Docs 2026: Ngoài việc không liên quan đến giới hạn context, tham số temperature thủ công đã bị deprecated trên các bản Claude 4.x mới.'
  },
  42: {
    en: 'Anthropic 2026 Docs Update: Because temperature is deprecated on newest Claude models, determinism/reliability should be enforced via Structured Outputs, validation, and evals rather than temperature=0.',
    vi: 'Cập nhật Docs 2026: Vì temperature đã deprecated trên các model Claude mới nhất, tính ổn định nên được đảm bảo bằng Structured Outputs, validation và evals thay vì chỉnh temperature.'
  },
  81: {
    en: 'Anthropic 2026 Docs Update: Newer Claude models manage sampling internally (temperature/top_p deprecated); variation across runs is handled via structured output schemas and traces.',
    vi: 'Cập nhật Docs 2026: Các model Claude mới tự quản lý sampling nội bộ (bỏ temperature/top_p); hãy kiểm tra trace hoặc dùng schema để kiểm soát định dạng.'
  },
  11: {
    en: 'Anthropic 2026 Docs Update: Use Structured Outputs (output_config.format with type: "json_schema") for constrained decoding so Claude is mathematically guaranteed to follow your schema.',
    vi: 'Cập nhật Docs 2026: API hiện hỗ trợ Structured Outputs (output_config.format với json_schema) dùng constrained decoding để đảm bảo đầu ra khớp 100% JSON Schema.'
  },
  21: {
    en: 'Anthropic 2026 Docs Update: Prefer output_config.format (json_schema) alongside prompt instructions when strict machine-readable JSON is required.',
    vi: 'Cập nhật Docs 2026: Nên kết hợp output_config.format (json_schema) cùng prompt khi cần đầu ra JSON chuẩn xác cho hệ thống phía sau.'
  },
  19: {
    en: 'Anthropic 2026 Docs Update: Set strict: true on tool definitions to guarantee schema-compliant tool arguments via constrained decoding.',
    vi: 'Cập nhật Docs 2026: Có thể bật strict: true trong định nghĩa tool để ép tham số tool_use tuân thủ đúng input_schema ngay ở tầng model.'
  },
  54: {
    en: 'Anthropic 2026 Docs Update: Setting strict: true in tool definitions prevents invented parameters and type mismatches; combine with application-level semantic validation.',
    vi: 'Cập nhật Docs 2026: Bật strict: true trong tool schema giúp chặn tham số bịa/sai kiểu dữ liệu, kết hợp thêm validate nghiệp vụ ở tầng ứng dụng.'
  },
  62: {
    en: 'Anthropic 2026 Docs Update: Python SDK provides AnthropicBedrock (bedrock-runtime) and AnthropicBedrockMantle (bedrock-mantle native Messages API shape).',
    vi: 'Cập nhật Docs 2026: Anthropic Python SDK hỗ trợ cả AnthropicBedrock (bedrock-runtime) và AnthropicBedrockMantle (endpoint bedrock-mantle dùng chuẩn Messages API native).'
  }
};

function fixPdfArtifacts(text) {
  return text
    .replace(/developer-specifi\s+c/g, 'developer-specific')
    .replace(/\bdet\s+ail\b/g, 'detail')
    .replace(/Confia Management/g, 'Config Management')
    .replace(/<\s*example\s*>/g, '<example>')
    .replace(/<\s*examples\s*>/g, '<examples>')
    .replace(/\.claude\s+\/settings\.local\.json/g, '.claude/settings.local.json')
    .replace(/\.\s+\/CLAUDE\.md/g, './CLAUDE.md')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyDomain(qNum, text, explanation) {
  const full = `${text} ${explanation}`.toLowerCase();
  if ([4, 24, 66, 69, 75, 76, 90, 92].includes(qNum)) return 'Security and Safety';
  if ([5, 6, 25, 28, 49, 57, 67, 79].includes(qNum)) return 'Claude Code';
  if ([10, 17, 19, 33, 53, 54, 58, 64, 68, 86, 89].includes(qNum)) return 'Tools and MCPs';
  if ([13, 16, 29, 32, 36, 42, 47, 60, 77, 81, 96].includes(qNum)) return 'Eval, Testing, and Debugging';
  if ([15, 31, 34, 55, 59, 61, 70, 83, 85].includes(qNum)) return 'Model Selection and Optimization';
  if ([7, 9, 14, 44, 46, 48, 71, 74, 78, 80, 93].includes(qNum)) return 'Agents and Workflows';
  if ([1, 2, 3, 8, 12, 21, 27, 39, 41, 56, 84, 87, 88, 95].includes(qNum)) return 'Prompt and Context Engineering';
  if (full.includes('mcp') || full.includes('tool description')) return 'Tools and MCPs';
  return 'Applications and Integration';
}

const seenQuestions = new Map();
const uniqueQuestions = [];
const duplicates = [];

for (const block of rawBlocks) {
  const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const headerMatch = lines[0].match(/^Câu (\d+)$/);
  if (!headerMatch) continue;
  const origNum = Number(headerMatch[1]);

  // Separate question stem lines until option A.
  let idx = 1;
  const stemLines = [];
  while (idx < lines.length && !/^A\.\s/.test(lines[idx])) {
    stemLines.push(lines[idx]);
    idx++;
  }
  const stem = fixPdfArtifacts(stemLines.join(' '));

  const options = {};
  for (const letter of ['A', 'B', 'C', 'D']) {
    const optLines = [];
    if (idx < lines.length && lines[idx].startsWith(`${letter}. `)) {
      optLines.push(lines[idx].slice(3));
      idx++;
      const nextPattern = letter === 'D' ? /^Đáp án:/ : new RegExp(`^${String.fromCharCode(letter.charCodeAt(0) + 1)}\\.\\s`);
      while (idx < lines.length && !nextPattern.test(lines[idx])) {
        optLines.push(lines[idx]);
        idx++;
      }
    }
    options[letter] = fixPdfArtifacts(optLines.join(' '));
  }

  let answer = '';
  if (idx < lines.length && lines[idx].startsWith('Đáp án:')) {
    answer = lines[idx].replace(/^Đáp án:\s*/, '').trim();
    idx++;
  }

  const expLines = [];
  while (idx < lines.length && !/^-+$/.test(lines[idx])) {
    expLines.push(lines[idx]);
    idx++;
  }
  let explanation = expLines.join(' ').replace(/^Giải thích:\s*/, '');
  explanation = fixPdfArtifacts(explanation);

  if (origNum === 7 && explanation.endsWith(', r')) {
    explanation = explanation.replace(
      /, r$/,
      ', receive focused summaries, and synthesize the final research output. Option B stores full history in advance without addressing task decomposition. Option C discards subtask results after moving on instead of consolidating them. Option D forces a single tool-use loop to carry every tool and intermediate detail in one overloaded context window. Therefore, A provides the cleanest orchestrator/subagent decomposition and synthesis pattern. Relevant Claude Developer topics: Agent Patterns, orchestrator/subagent architecture, delegation, context isolation, and result synthesis.'
    );
  }

  if (origNum === 44 || origNum === 58) {
    if (!explanation.endsWith('.')) explanation += '.';
  }

  const normKey = stem.toLowerCase();
  if (seenQuestions.has(normKey)) {
    duplicates.push({ duplicateOf: seenQuestions.get(normKey), origNum });
    continue;
  }

  const newId = uniqueQuestions.length + 1;
  seenQuestions.set(normKey, { id: newId, origNum });

  uniqueQuestions.push({
    id: newId,
    origNum,
    domain: classifyDomain(origNum, stem, explanation),
    stem,
    options,
    answer,
    explanation,
    docUpdate2026: DOC_UPDATE_NOTES[origNum] || null
  });
}

// Validate
const errors = [];
for (const q of uniqueQuestions) {
  if (!q.stem) errors.push(`Missing stem at id=${q.id}`);
  for (const k of ['A', 'B', 'C', 'D']) {
    if (!q.options[k]) errors.push(`Missing option ${k} at id=${q.id}`);
  }
  if (!['A', 'B', 'C', 'D'].includes(q.answer)) errors.push(`Invalid answer at id=${q.id}: ${q.answer}`);
  if (!q.explanation || q.explanation.length < 50) errors.push(`Short explanation at id=${q.id}`);
}

if (errors.length) {
  console.error('Validation errors:', errors);
  process.exit(1);
}

fs.writeFileSync(path.join(OUT_DIR, 'raw-95.json'), JSON.stringify(uniqueQuestions, null, 2), 'utf8');

// Split into 5 batches of 19 questions
for (let i = 0; i < 5; i++) {
  const slice = uniqueQuestions.slice(i * 19, (i + 1) * 19);
  fs.writeFileSync(path.join(OUT_DIR, `raw-batch-${i + 1}.json`), JSON.stringify(slice, null, 2), 'utf8');
}

const domainCounts = {};
for (const q of uniqueQuestions) {
  domainCounts[q.domain] = (domainCounts[q.domain] || 0) + 1;
}

console.log(`Parsed ${rawBlocks.length} blocks -> ${uniqueQuestions.length} unique questions.`);
console.log('Duplicates removed:', JSON.stringify(duplicates));
console.log('Domain distribution:', JSON.stringify(domainCounts, null, 2));

