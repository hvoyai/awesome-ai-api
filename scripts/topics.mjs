export const topics = [
  {
    slug: "claude", name: "Claude", vendor: "Anthropic",
    focus: "Messages 接口与工具调用",
    description: "挑选 Claude API 中转站时，先看客户端用的是原生 Messages 接口还是兼容接口。能完成一轮对话，不代表工具调用结果能正确传回。",
    checks: [
      "用自己的客户端发送两轮带上下文的对话。确认请求路径、模型名和鉴权方式，不要只看控制台的聊天演示。",
      "定义一个只读的查天气工具，返回一段固定测试数据。把结果与原调用 ID 一起发回，检查模型能否利用结果完成回答。",
      "长文档场景下，重复发送相同前缀，对比两次响应的用量和账单，确认缓存读写怎么收费。",
    ],
  },
  {
    slug: "gpt", name: "GPT", vendor: "OpenAI",
    focus: "接口兼容与结构化输出",
    description: "GPT API 中转站对 Responses 和 Chat Completions 的支持可能不同。按项目实际使用的接口测试，再比较延迟和每次成功请求的成本。",
    checks: [
      "核对项目请求的是 /v1/responses 还是 /v1/chat/completions。使用同一段脱敏输入分别测试普通返回与流式返回。",
      "要求返回带必填字段和枚举值的 JSON，并用项目现有的校验器解析。记录缺字段、类型错误和截断次数。",
      "固定输入与输出上限，核对账单中的输入、输出和重试费用。比较完成同一批任务的总价，而不是只看标价。",
    ],
  },
  {
    slug: "gemini", name: "Gemini", vendor: "Google",
    focus: "图片输入与长文档处理",
    description: "选择 Gemini API 中转站时，文字对话和多模态输入要分开验证。用同一份样本检查图像传输、上下文截断和文件大小限制。",
    checks: [
      "制作一张带随机编号的小图，让模型只读出编号。编号不写进提示词，以免把纯文本回答误判为看到了图片。",
      "在测试文档的开头、中间和末尾放入不同标记，逐步增加长度，要求按顺序找回标记，记录首次遗漏的位置。",
      "分别测试内联图片和应用实际使用的文件上传方式。若上传失败，区分请求体超限、格式不支持和文件引用失效。",
    ],
  },
  {
    slug: "deepseek", name: "DeepSeek", vendor: "DeepSeek",
    focus: "推理模式与高峰期延迟",
    description: "对比 DeepSeek API 中转站时，把首个有效输出的等待时间与总耗时分开记录。推理模式、排队和输出长度都会影响实际体验。",
    checks: [
      "先核实目标模型和推理开关的映射。用一个答案已知的小任务，检查流式输出结束后能否提取最终答案。",
      "在工作时段与晚高峰各重复一组相同请求。分别记录首个正文片段时间、完成时间和超时次数，避免只取最快一次。",
      "把推理与普通请求的用量、缓存命中和实际扣费分开核对。若客户端自动重试，也要核查失败请求是否计费。",
    ],
  },
  {
    slug: "codex", name: "Codex", vendor: "OpenAI",
    focus: "命令行接入与多轮编程任务",
    description: "Codex 中转站要验证客户端能否完成一次完整的代码任务。支持 OpenAI 对话接口，不等于支持 Codex 所需的事件流、工具调用和会话续接。",
    checks: [
      "使用没有密钥和业务代码的临时项目，配置单独的限额凭证。先确认客户端所需的接入地址、认证方式和目标模型名。",
      "准备一个失败的加法测试，要求客户端先读文件，再修复函数并运行测试。逐步检查工具事件、执行结果和最终回复是否完整。",
      "在同一会话追加一个边界条件，确认客户端仍能读取上一步的修改。中断后检查是否重复执行命令或产生重复扣费。",
    ],
  },
];

export function renderTopic(topic, sites, table, year) {
  const { slug, vendor, name, description, focus, checks } = topic;
  const explicit = sites.filter(s => s.models.some(tag => tag.toLowerCase().includes(slug)));
  // An OpenAI vendor tag alone is not evidence of Codex client support.
  const candidates = explicit.length || slug === "codex" ? explicit : sites.filter(s => s.models.includes(vendor));
  const label = explicit.length ? name : vendor;
  const list = candidates.length ? `
    <h2>${label} 标签候选站点</h2>
    <p>共有 ${candidates.length} 家标注 ${label}，按总榜顺序列出前 ${Math.min(10, candidates.length)} 家。名次、在线率和延迟均为站点整体数据，不是 ${name} 单模型实测。请在接入前核对具体版本和接口。</p>
    ${table(candidates.slice(0, 10), slug)}` : `
    <h2>如何查找候选站点？</h2>
    <p>当前公开榜单没有明确标注 ${name} 的站点。可先在<a href="../#ranking">总榜</a>搜索 ${vendor}，再向服务商核实${focus}。仅凭厂商名称无法确认兼容性。</p>`;
  return {
    title: `${name} ${slug === "codex" ? "" : "API "}中转站怎么选？${focus}｜${year}`,
    description,
    content: `<article class="topic">
      <h1>${name} 中转站：${focus}</h1>
      <p>${description}</p>
      <h2>接入前的三项检查</h2>
      <ol>${checks.map(check => `<li>${check}</li>`).join("\n")}</ol>
      ${list.trim()}
      <p><a href="../#ranking">查看全部 API 中转站 →</a></p>
    </article>`,
  };
}
