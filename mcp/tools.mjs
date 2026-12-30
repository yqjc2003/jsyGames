/**
 * MCP 工具定义与处理函数。
 * 工具业务错误通过 result.isError=true 返回；协议层错误由 server.mjs 处理。
 */
import {
  QuestionBankError,
  deleteQuestions,
  getOverview,
  getQuestion,
  listQuestions,
  previewQuestions,
  saveQuestions
} from '../lib/question-bank.mjs';
import {
  EDITIONS,
  EDITION_LABELS,
  EDITIONS_BY_SUBJECT,
  GRADES,
  SUBJECTS,
  SUBJECT_LABELS
} from '../lib/question-schema.mjs';

const QUESTION_PROPERTIES = {
  id: {
    type: 'string',
    description:
      '可选。已有题目 ID 表示更新；新 ID 表示新增；不传则由服务端生成 {subject}-g{grade}-{3位序号}。'
  },
  subject: {
    type: 'string',
    enum: SUBJECTS,
    description: '科目：chinese=语文，math=数学，english=英语。'
  },
  grade: {
    type: 'integer',
    enum: GRADES,
    description: '年级：1–6 的整数。'
  },
  edition: {
    type: 'string',
    enum: EDITIONS,
    description:
      '教材版本，可选，缺省 rjb（人教/统编版）。math 可选 rjb/sjb（苏教版），english 可选 rjb/yl（译林版），chinese 仅 rjb。'
  },
  stem: {
    type: 'string',
    description: '题干，非空。'
  },
  options: {
    type: 'array',
    items: { type: 'string' },
    minItems: 2,
    maxItems: 6,
    description: '选项数组，2–6 项，每项非空且去重后至少 2 个不同选项；一般用 4 项。'
  },
  answer: {
    type: 'integer',
    minimum: 0,
    description: '正确选项的下标，从 0 开始（0 表示 A，1 表示 B，依此类推）。'
  },
  explain: {
    type: 'string',
    description: '解析，建议填写；可为空字符串。'
  }
};

const QUESTION_INPUT_SCHEMA = {
  type: 'object',
  properties: QUESTION_PROPERTIES,
  required: ['subject', 'grade', 'stem', 'options', 'answer'],
  additionalProperties: false
};

export const SCHEMA_GUIDE = {
  description: 'jsyGames「老师点名」题库格式说明。',
  subjects: SUBJECT_LABELS,
  grades: GRADES,
  editions: EDITION_LABELS,
  editionsBySubject: EDITIONS_BY_SUBJECT,
  fields: [
    {
      name: 'id',
      type: 'string',
      required: false,
      description: '题目唯一标识；省略时自动生成 {subject}-g{grade}-{3位序号}。'
    },
    {
      name: 'subject',
      type: 'string',
      required: true,
      values: SUBJECTS,
      description: '科目。'
    },
    {
      name: 'grade',
      type: 'integer',
      required: true,
      values: GRADES,
      description: '年级（1–6）。'
    },
    {
      name: 'edition',
      type: 'string',
      required: false,
      default: 'rjb',
      values: EDITIONS,
      description: '教材版本：rjb=人教/统编版（默认），sjb=苏教版（仅 math），yl=译林版（仅 english）。'
    },
    {
      name: 'stem',
      type: 'string',
      required: true,
      description: '题干，不能为空。'
    },
    {
      name: 'options',
      type: 'array<string>',
      required: true,
      description: '2–6 个非空选项（推荐 4 个四选一）；去重后至少 2 个不同选项。'
    },
    {
      name: 'answer',
      type: 'integer',
      required: true,
      description: '正确选项下标，从 0 开始（A=0，B=1，C=2，D=3…）。'
    },
    {
      name: 'explain',
      type: 'string',
      required: false,
      description: '解析，建议填写；为空不阻断保存。'
    },
    {
      name: 'weight',
      type: 'number',
      required: false,
      readOnly: true,
      description: '运行时出题权重（只读，初始 1.0）：答对降低、答错升高，由答题记录接口维护；保存题目时不能写入。'
    }
  ],
  rules: [
    '所有题目统一为选择题，英语题干与选项均为文本，不含听力。',
    '同 subject + edition + grade 下，题干经去空白、全角转半角、转小写后相同即视为重复；不同教材版本允许同题干并存；没有 id 的重复题会被跳过。',
    '批量保存是全有或全无：任意一条校验失败，整批都不会写入。',
    '带 id 且题库中已存在该 id 的题目按更新处理（upsert 模式）；append 模式下已存在的 id 会报错。',
    '保存后网页刷新即可看到新题，无需重启服务。',
    '题目 weight 是只读的运行时出题权重（初始 1.0，答对降权、答错提权），由答题结果自动更新，不能通过 save_questions 写入。'
  ],
  example: {
    subject: 'math',
    grade: 3,
    stem: '24 × 3 = ?',
    options: ['62', '72', '82', '69'],
    answer: 1,
    explain: '20×3=60，4×3=12，60+12=72。'
  },
  recommendedWorkflow: [
    '1. 用户提供文档（txt / md / docx 等）时，先用你自己的文件读取能力读取并理解内容。',
    '2. 把知识点拆成适合小学 1–6 年级的选择题，按本 schema 生成题目数组；确保题干、选项、答案、解析事实正确。',
    '3. 先用 validate_questions 校验全部题目并查看动作预览（新增 / 更新 / 跳过重复）。',
    '4. 根据 errors 修正后，再用 save_questions 保存；默认 upsert，只追加新题可用 append。',
    '5. 用 get_question_bank_overview 或 list_questions 复核结果，并提示用户刷新网页。'
  ]
};

export const TOOL_DEFINITIONS = [
  {
    name: 'get_question_bank_overview',
    description:
      '查看题库概况：SQLite 数据库路径、总题数、按科目/年级的计数矩阵、版本与更新时间。适合在导入前后确认题量分布。',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: 'get_question_schema',
    description:
      '获取题库字段说明、合法枚举、校验规则、示例题目与推荐导入流程。把文档整理成题库前先调用本工具确认格式。',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: 'list_questions',
    description:
      '分页列出题目摘要（id、subject、edition、grade、stem、options、weight），可按年级、科目和教材版本筛选，用于浏览或确认已有题目。完整答案与解析请用 get_question。',
    inputSchema: {
      type: 'object',
      properties: {
        grade: { type: 'integer', enum: GRADES, description: '可选，按年级筛选（1–6）。' },
        subject: { type: 'string', enum: SUBJECTS, description: '可选，按科目筛选。' },
        edition: { type: 'string', enum: EDITIONS, description: '可选，按教材版本筛选（rjb/sjb/yl）。' },
        limit: { type: 'integer', minimum: 1, maximum: 200, default: 50, description: '每页条数，默认 50，最大 200。' },
        offset: { type: 'integer', minimum: 0, default: 0, description: '跳过的条数，默认 0。' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_question',
    description: '按 id 获取一道题的完整内容（含 options、answer、explain 与只读 weight）。',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', minLength: 1, description: '题目 ID，例如 math-g3-001。' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'validate_questions',
    description:
      '只校验不写入。传入题目数组，返回整体是否合法、逐条错误/警告、即将执行的动作（add / update / skipDuplicate）与将生成的 ID 预览。有不合法的题目时返回 isError=true 的详细诊断。',
    inputSchema: {
      type: 'object',
      properties: {
        questions: {
          type: 'array',
          items: QUESTION_INPUT_SCHEMA,
          minItems: 1,
          description: '待校验的题目数组。'
        }
      },
      required: ['questions'],
      additionalProperties: false
    }
  },
  {
    name: 'save_questions',
    description:
      '批量保存题目到题库（整批校验，全有或全无；原子写入）。默认 mode=upsert：带已有 id 则更新、新 id 则新增、无 id 且题干重复则跳过并计入 skippedDuplicates。mode=append 对已存在 id 报错。推荐先调用 validate_questions 再保存。',
    inputSchema: {
      type: 'object',
      properties: {
        questions: {
          type: 'array',
          items: QUESTION_INPUT_SCHEMA,
          minItems: 1,
          description: '待保存的题目数组。'
        },
        mode: {
          type: 'string',
          enum: ['upsert', 'append'],
          default: 'upsert',
          description: 'upsert（默认）允许按 id 更新；append 只追加，遇到已存在 id 会报错。'
        }
      },
      required: ['questions'],
      additionalProperties: false
    }
  },
  {
    name: 'delete_questions',
    description: '按 id 批量删除题目。不存在的 id 不报错，会列入 notFound。',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'array',
          items: { type: 'string', minLength: 1 },
          minItems: 1,
          description: '要删除的题目 ID 数组。'
        }
      },
      required: ['ids'],
      additionalProperties: false
    }
  }
];

const TOOL_NAMES = new Set(TOOL_DEFINITIONS.map((tool) => tool.name));

export function hasTool(name) {
  return TOOL_NAMES.has(name);
}

function ok(data) {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }]
  };
}

function fail(message, extra = undefined) {
  const payload = extra ? { error: message, ...extra } : { error: message };
  return {
    isError: true,
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }]
  };
}

const HANDLERS = {
  async get_question_bank_overview() {
    return ok(await getOverview());
  },

  async get_question_schema() {
    return ok(SCHEMA_GUIDE);
  },

  async list_questions(args) {
    const { grade, subject, edition, limit, offset } = args;
    return ok(await listQuestions({ grade, subject, edition, limit, offset }));
  },

  async get_question(args) {
    if (typeof args.id !== 'string' || args.id.trim() === '') {
      return fail('id 必须是非空字符串', { code: 'INVALID_INPUT' });
    }
    const question = await getQuestion(args.id);
    if (!question) {
      return fail(`未找到 id 为 "${args.id.trim()}" 的题目`, { code: 'NOT_FOUND', id: args.id.trim() });
    }
    return ok(question);
  },

  async validate_questions(args) {
    if (!Array.isArray(args.questions)) {
      return fail('questions 必须是数组', { code: 'INVALID_INPUT' });
    }
    const result = await previewQuestions(args.questions);
    if (!result.valid) {
      return fail('校验未通过，请根据 items 中的 errors 修正后再保存。', {
        code: 'VALIDATION_FAILED',
        ...result
      });
    }
    return ok(result);
  },

  async save_questions(args) {
    if (!Array.isArray(args.questions)) {
      return fail('questions 必须是数组', { code: 'INVALID_INPUT' });
    }
    const result = await saveQuestions(args.questions, { mode: args.mode ?? 'upsert' });
    return ok(result);
  },

  async delete_questions(args) {
    if (!Array.isArray(args.ids)) {
      return fail('ids 必须是字符串数组', { code: 'INVALID_INPUT' });
    }
    const result = await deleteQuestions(args.ids);
    return ok(result);
  }
};

/**
 * 调用工具，永远返回 MCP CallToolResult（业务错误放在 isError 里）。
 */
export async function callTool(name, args = {}) {
  const handler = HANDLERS[name];
  if (!handler) {
    return fail(`未知工具：${name}`, { code: 'UNKNOWN_TOOL' });
  }
  const safeArgs = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
  try {
    return await handler(safeArgs);
  } catch (error) {
    if (error instanceof QuestionBankError) {
      const extra = { code: error.code };
      if (error.details !== null && error.details !== undefined) extra.details = error.details;
      return fail(error.message, extra);
    }
    return fail(`工具执行失败：${error?.message ?? String(error)}`, { code: 'INTERNAL_ERROR' });
  }
}
