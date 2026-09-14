"use client";

import {
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type DictionarySense = {
  partOfSpeech: string;
  label?: string;
  translation: string;
  explanation: string;
  emphasis?: string;
};

type PersonalizedDisplaySense = DictionarySense & {
  personalizationKey: string;
  personalizationIndex: number;
};

type RawDictionarySense = {
  partOfSpeech: string;
  label?: string;
  definition: string;
  translation?: string;
};

type ProfessionalContext = {
  domain: string;
  title: string;
  en: string;
  zh: string;
};

type WordEntry = {
  translation: string;
  senses: DictionarySense[];
  level: string;
  note: string;
  professional: ProfessionalContext;
};

type TestChoice = "remembered" | "partial" | "forgotten";

type TestStats = Record<TestChoice, number>;

type FavoriteWord = {
  word: string;
  translation: string;
  senses?: DictionarySense[];
  senseCandidates?: RawDictionarySense[];
  senseBatchIndex?: number;
  pinned?: boolean;
  knowledgePoint?: string;
  reviewSenseKeys?: string[];
  personalizedTranslations?: Record<string, string>;
  personalizedSenseLines?: Record<string, string[]>;
  testStats?: TestStats;
  lexiconRevision?: number;
  savedAt: number;
  reviewCount: number;
};

type FavoriteSort = "alphabetical" | "recent";
type TestMode = "ordinary" | "review";

const FAVORITES_STORAGE_KEY = "lexiscope-favorites-v1";
const LOOKUP_CACHE_STORAGE_KEY = "lexiscope-lookup-cache-v1";
const TEST_SESSION_STORAGE_KEYS: Record<TestMode, string> = {
  ordinary: "lexiscope-test-session-v1",
  review: "lexiscope-review-test-session-v1",
};
const LEGACY_PDF_STORAGE_KEYS = [
  "lexiscope-pdf-knowledge-v1",
  "lexiscope-document-report-v1",
] as const;
const REMOTE_SENSE_BATCH_SIZE = 6;
const FAVORITE_ACTIONS_WIDTH = 148;
const MAX_REVIEW_SENSES = 3;
const MAX_FAVORITE_SUMMARY_MEANINGS = 2;
const MAX_CARD_TRANSLATIONS_PER_SENSE = 2;
const CURRENT_LEXICON_REVISION = 5;
const FAVORITE_REFRESH_BATCH_SIZE = 6;
const MAX_KNOWLEDGE_POINT_LENGTH = 1200;
const MAX_PERSONALIZED_TRANSLATION_LENGTH = 1000;
const EMPTY_TEST_STATS: TestStats = {
  remembered: 0,
  partial: 0,
  forgotten: 0,
};

type TestSession = {
  queue: string[];
  index: number;
  flipped: boolean;
  skippedCount: number;
  results: TestStats;
};

const glossary: Record<string, WordEntry> = {
  algorithm: {
    translation: "算法；运算规则",
    senses: [
      {
        partOfSpeech: "noun · 名词",
        label: "计算机 / 数学",
        translation: "算法",
        explanation: "为解决某类问题而依次执行的一组明确规则或步骤。",
      },
      {
        partOfSpeech: "noun · 名词",
        label: "广义",
        translation: "运算程序；规则体系",
        explanation: "按照固定逻辑处理输入、产生结果的一套程序化方法。",
      },
    ],
    level: "核心术语",
    note: "解决一类问题的一组明确、有限的计算步骤。",
    professional: {
      domain: "计算机科学 · 算法复杂度",
      title: "算法不仅是代码，更是可分析的计算过程",
      en: "In computer science, an algorithm is a finite procedure that transforms input into output; its time complexity describes how the number of operations grows with input size, while its space complexity measures the memory required, so two algorithms that return the same answer may differ greatly in practical scalability.",
      zh: "在计算机科学中，算法是把输入转换为输出的有限过程；时间复杂度描述运算次数如何随输入规模增长，空间复杂度衡量所需内存，因此，即使两个算法得到相同答案，它们在实际可扩展性上也可能相差很大。",
    },
  },
  regression: {
    translation: "退回；倒退；回归分析",
    senses: [
      {
        partOfSpeech: "noun · 名词",
        label: "一般含义",
        translation: "退回；倒退",
        explanation: "回到较早、较不成熟或较不先进的状态。",
      },
      {
        partOfSpeech: "noun · 名词",
        label: "统计学",
        translation: "回归；回归分析",
        explanation: "分析一个结果变量与一个或多个解释变量之间关系的统计方法。",
      },
      {
        partOfSpeech: "noun · 名词",
        label: "软件工程",
        translation: "功能退化；回归问题",
        explanation: "软件修改后，原本正常的功能再次出现故障或性能下降。",
      },
    ],
    level: "统计学习",
    note: "研究因变量与一个或多个自变量之间关系的方法。",
    professional: {
      domain: "数据科学 · 监督学习",
      title: "回归把变量关系写成可估计的函数",
      en: "In supervised learning, regression estimates a continuous target from observed features: linear regression models the target as a weighted sum of features, while ridge regression adds an L2 penalty that shrinks coefficients and reduces variance when predictors are correlated, illustrating how regularization trades a small increase in bias for better generalization.",
      zh: "在监督学习中，回归根据观测特征估计连续目标：线性回归把目标表示为特征的加权和，而岭回归加入 L2 惩罚以收缩系数，并在预测变量相关时降低方差，这说明正则化如何用少量偏差换取更好的泛化能力。",
    },
  },
  vector: {
    translation: "向量；传播媒介；航向",
    senses: [
      {
        partOfSpeech: "noun · 名词",
        label: "数学 / 物理",
        translation: "向量",
        explanation: "同时具有大小和方向的量，也可表示按顺序排列的一组数。",
      },
      {
        partOfSpeech: "noun · 名词",
        label: "生物学",
        translation: "传播媒介；载体",
        explanation: "把疾病、基因或其他生物材料从一个主体传到另一个主体的生物或工具。",
      },
      {
        partOfSpeech: "noun · 名词",
        label: "航空",
        translation: "航向；航线",
        explanation: "飞行器采取的方向或路线。",
      },
    ],
    level: "基础概念",
    note: "既有大小又有方向的量，也可表示有序数值列表。",
    professional: {
      domain: "人工智能 · 向量嵌入",
      title: "向量把语义变成可以计算的坐标",
      en: "In artificial intelligence, a vector embedding represents an object such as a word, image, or user as coordinates in a high-dimensional space; cosine similarity compares the angle between two vectors, allowing a retrieval system to rank items by semantic closeness even when they do not share identical keywords.",
      zh: "在人工智能中，向量嵌入把单词、图像或用户等对象表示为高维空间中的坐标；余弦相似度比较两个向量的夹角，使检索系统即使面对没有相同关键词的内容，也能按照语义接近程度进行排序。",
    },
  },
  probability: {
    translation: "可能性；可能发生的事；概率",
    senses: [
      {
        partOfSpeech: "noun · 名词",
        label: "一般含义",
        translation: "可能性；可能程度",
        explanation: "某件事发生或成为事实的可能程度。",
      },
      {
        partOfSpeech: "noun · 名词",
        label: "具体事物",
        translation: "可能发生的事",
        explanation: "根据现有情况判断，很可能出现的事件或结果。",
      },
      {
        partOfSpeech: "noun · 名词",
        label: "数学",
        translation: "概率",
        explanation: "用数值或比例表示随机事件发生机会的数学量。",
      },
    ],
    level: "基础概念",
    note: "用于量化随机事件发生可能性的数值，范围通常在 0 到 1 之间。",
    professional: {
      domain: "应用数学 · 贝叶斯推断",
      title: "概率既描述不确定性，也支持证据更新",
      en: "In Bayesian inference, probability quantifies uncertainty about a hypothesis: Bayes' theorem combines a prior probability with the likelihood of observed data to obtain a posterior probability, which means a model can revise its belief when new evidence arrives instead of treating prediction as a fixed yes-or-no decision.",
      zh: "在贝叶斯推断中，概率用于量化对某个假设的不确定性：贝叶斯定理把先验概率与观测数据的似然结合，得到后验概率，因此模型能够在新证据出现时更新判断，而不是把预测当成固定的是非选择。",
    },
  },
  optimize: {
    translation: "充分利用；优化；使适合特定用途",
    senses: [
      {
        partOfSpeech: "verb · 动词",
        label: "一般含义",
        translation: "使尽可能好；充分利用",
        explanation: "改进某物或某种资源的使用方式，使其达到尽可能好的效果。",
      },
      {
        partOfSpeech: "verb · 动词",
        label: "计算机",
        translation: "优化",
        explanation: "调整数据、程序或系统，使其运行更高效或更适合特定用途。",
      },
      {
        partOfSpeech: "verb · 动词",
        label: "数学",
        translation: "求最优解",
        explanation: "在约束条件下寻找使目标函数达到最大值或最小值的变量取值。",
      },
    ],
    level: "常用术语",
    note: "在给定约束下寻找使目标函数达到最佳值的方案。",
    professional: {
      domain: "人工智能 · 梯度下降",
      title: "优化就是沿损失函数寻找更好的参数",
      en: "To optimize a differentiable machine-learning model, gradient descent computes the gradient of the loss function with respect to the parameters and moves them in the opposite direction; the learning rate controls the step size, so a rate that is too large may overshoot a minimum while one that is too small can make convergence impractically slow.",
      zh: "为了优化可微的机器学习模型，梯度下降计算损失函数关于参数的梯度，并沿相反方向更新参数；学习率控制每一步的大小，因此过大的学习率可能越过极小值，而过小的学习率会使收敛慢得难以实际使用。",
    },
  },
  perplexity: {
    translation: "困惑度；困惑；茫然",
    senses: [
      {
        partOfSpeech: "noun · 名词",
        label: "人工智能 / NLP / 信息论",
        translation: "困惑度",
        explanation:
          "衡量语言模型预测能力的关键指标。在相同数据集、分词方式和评测设置下，越低代表模型越聪明——更准确地说，表示模型对文本的预测越准确。在信息论和自然语言处理领域，它用于评估语言模型（包括 RNN）面对新数据时的不确定程度。",
        emphasis: "越低代表模型越聪明",
      },
      {
        partOfSpeech: "noun · 名词",
        label: "一般含义",
        translation: "困惑；茫然；费解",
        explanation: "因事情难以理解或无法确定如何处理而产生的困惑状态，也可指令人费解的事物。",
      },
    ],
    level: "人工智能术语",
    note: "困惑度通常由平均负对数似然的指数形式计算，用来衡量语言模型对序列的不确定程度。",
    professional: {
      domain: "人工智能 · 语言模型评估",
      title: "困惑度把语言模型的不确定性转化为可比较的数值",
      en: "Perplexity evaluates how much probability a language model assigns to an observed sequence. Under the same dataset, tokenization, and evaluation setup, lower perplexity means the model predicts the text more accurately; the metric is widely used for recurrent neural networks and other language-model architectures.",
      zh: "困惑度衡量语言模型为观测序列分配概率的能力。在数据集、分词方式和评测设置相同的前提下，困惑度越低，表示模型对文本的预测越准确；该指标广泛用于循环神经网络及其他语言模型架构。",
    },
  },
  "crude hack": {
    translation: "粗糙的权宜之计；临时拼凑的解决办法",
    senses: [
      {
        partOfSpeech: "noun phrase · 名词短语",
        label: "计算机 / 软件工程",
        translation: "粗糙的临时方案；应急补丁",
        explanation:
          "为快速绕过技术问题而采用的简单、粗糙且通常难以维护的解决办法。它可能暂时有效，但往往会增加技术债务，之后仍需用结构清晰、经过测试的方案替换。",
      },
      {
        partOfSpeech: "noun phrase · 名词短语",
        label: "一般含义",
        translation: "临时凑合的办法",
        explanation: "没有经过充分设计、主要为了尽快解决眼前问题而采取的粗略办法。",
      },
    ],
    level: "软件工程表达",
    note: "在技术讨论中，crude hack 通常带有自我批评或否定意味，强调方案能用但不够稳健、优雅或易维护。",
    professional: {
      domain: "计算机科学 · 软件工程",
      title: "临时补丁解决眼前问题，却可能累积技术债务",
      en: "A crude hack is a quick workaround that makes a system behave as needed without addressing the underlying design problem. It can be useful during diagnosis or prototyping, but production code should replace it with a tested and maintainable solution.",
      zh: "crude hack 是一种快速绕过问题、让系统暂时按预期工作的方案，但它没有解决底层设计缺陷。它可用于诊断或原型阶段，生产代码则应以经过测试且易维护的方案替换。",
    },
  },
  database: {
    translation: "数据库；资料库",
    senses: [
      {
        partOfSpeech: "noun · 名词",
        label: "计算机",
        translation: "数据库",
        explanation: "存放在计算机中、经过组织并能以多种方式查询和使用的数据集合。",
      },
      {
        partOfSpeech: "noun · 名词",
        label: "广义",
        translation: "资料库；信息库",
        explanation: "为某个主题或用途系统收集并整理的一组信息。",
      },
    ],
    level: "核心术语",
    note: "按一定结构组织、存储并支持查询的数据集合。",
    professional: {
      domain: "计算机科学 · 关系数据库",
      title: "数据库用结构、约束和索引保证数据可用",
      en: "In a relational database, a table stores entities as rows and attributes as columns, primary and foreign keys preserve relationships, and a B-tree index accelerates selective queries by avoiding a full table scan; normalization reduces redundant data, although analytical workloads may deliberately denormalize tables to improve read performance.",
      zh: "在关系数据库中，表用行存储实体、用列表示属性，主键和外键维护关系，B 树索引通过避免全表扫描来加速选择性查询；规范化能够减少冗余，但分析型工作负载有时会有意采用反规范化来提高读取性能。",
    },
  },
};

const supplementalGlossary: Record<string, WordEntry> = {
  glomming: {
    translation: "偷取；抓取；盯着看；黏附",
    senses: [
      {
        partOfSpeech: "verb · 动词",
        translation: "偷取；抓取",
        explanation: "glom 的现在分词，可表示迅速拿走、占有或抓住某物。",
      },
      {
        partOfSpeech: "verb · 动词",
        translation: "盯着看",
        explanation: "在非正式语境中，可表示持续注视某人或某物。",
      },
      {
        partOfSpeech: "verb · 动词",
        translation: "黏附；依附",
        explanation: "表示附着到某物上，或紧密地依附在一起。",
      },
    ],
    level: "非正式用语",
    note: "glomming 是 glom 的现在分词，具体含义取决于上下文。",
    professional: {
      domain: "通用英语 · 词形变化",
      title: "先还原词形，再根据上下文选择含义",
      en: "Glomming is the present participle of glom and can describe grabbing, staring, or attaching depending on context.",
      zh: "glomming 是 glom 的现在分词，可根据语境表示抓取、盯着看或黏附。",
    },
  },
  manifold: {
    translation: "流形；歧管；多种多样",
    senses: [
      {
        partOfSpeech: "noun · 名词",
        label: "应用数学",
        translation: "流形",
        explanation: "局部看起来像欧几里得空间的拓扑空间，是微分几何与拓扑学的基础对象。",
      },
      {
        partOfSpeech: "noun · 名词",
        label: "工程",
        translation: "歧管；集流管",
        explanation: "连接多个入口或出口、用于分配流体或气体的管件。",
      },
      {
        partOfSpeech: "adjective · 形容词",
        translation: "多种多样的；数量众多的",
        explanation: "表示种类繁多、形式多样或数量很多。",
      },
    ],
    level: "数学 / 工程术语",
    note: "数学中的 manifold 通常译为“流形”，工程语境中常译为“歧管”。",
    professional: {
      domain: "应用数学 · 拓扑与几何",
      title: "流形把局部欧几里得结构推广到弯曲空间",
      en: "A manifold is a topological space that locally resembles Euclidean space, allowing calculus to be extended to curved spaces.",
      zh: "流形是局部类似欧几里得空间的拓扑空间，使微积分能够推广到弯曲空间。",
    },
  },
  epsilon: {
    translation: "艾普西隆；任意小的正数；误差阈值",
    senses: [
      {
        partOfSpeech: "noun · 名词",
        translation: "艾普西隆（希腊字母 ε）",
        explanation: "希腊字母表的第五个字母，常写作 ε 或 Ε。",
      },
      {
        partOfSpeech: "noun · 名词",
        label: "应用数学",
        translation: "任意小的正数",
        explanation: "在极限与分析中，常用 ε 表示可以任意取小的正数。",
      },
      {
        partOfSpeech: "noun · 名词",
        label: "计算机科学",
        translation: "误差阈值；探索率",
        explanation: "在数值计算中可表示容差，在强化学习中也可表示 ε-贪心策略的探索概率。",
      },
    ],
    level: "数学 / 计算术语",
    note: "epsilon 的译法随领域变化，应结合公式或算法上下文判断。",
    professional: {
      domain: "应用数学 · 极限与数值计算",
      title: "epsilon 常用于描述可以控制的微小误差",
      en: "Epsilon commonly denotes an arbitrarily small positive quantity or a numerical tolerance.",
      zh: "epsilon 常表示任意小的正数或数值计算中的误差容限。",
    },
  },
  truncation: {
    translation: "截断；截短",
    senses: [
      {
        partOfSpeech: "noun · 名词",
        label: "计算机科学",
        translation: "截断；截短",
        explanation: "移除数据、字符串、数值或序列末端的一部分。",
      },
      {
        partOfSpeech: "noun · 名词",
        label: "应用数学",
        translation: "截断近似",
        explanation: "通过舍去无穷级数或展开式的一部分来获得有限近似。",
      },
    ],
    level: "计算 / 数学术语",
    note: "truncation 强调直接舍去一部分，与四舍五入并不相同。",
    professional: {
      domain: "计算机科学 · 数据处理",
      title: "截断会改变表示长度，也可能造成信息损失",
      en: "Truncation shortens a value or sequence by removing part of it rather than rounding it.",
      zh: "截断通过直接移除一部分来缩短数值或序列，而不是进行四舍五入。",
    },
  },
  refrain: {
    translation: "克制；避免；副歌",
    senses: [
      {
        partOfSpeech: "verb · 动词",
        translation: "克制；忍住；避免",
        explanation: "有意识地不去做某件事，常与 from 连用。",
      },
      {
        partOfSpeech: "noun · 名词",
        translation: "副歌；反复出现的话",
        explanation: "歌曲中重复出现的部分，也可指反复说出的观点或话语。",
      },
    ],
    level: "常用词汇",
    note: "作动词时常见 refrain from doing；作名词时表示副歌或反复出现的话。",
    professional: {
      domain: "通用英语 · 多词性",
      title: "词性决定 refrain 的中文含义",
      en: "As a verb, refrain means to avoid an action; as a noun, it means a repeated line or chorus.",
      zh: "refrain 作动词表示克制或避免，作名词表示反复出现的话或副歌。",
    },
  },
  "status quo": {
    translation: "现状；当前状态",
    senses: [
      {
        partOfSpeech: "noun phrase · 名词短语",
        translation: "现状；原有状态",
        explanation: "指某一时刻现有的社会、政治、组织或事务状态。",
      },
    ],
    level: "拉丁语来源表达",
    note: "status quo 源自拉丁语，已经成为英语中常用的固定表达。",
    professional: {
      domain: "通用英语 · 拉丁语借词",
      title: "status quo 指改变发生前的既有状态",
      en: "The status quo is the existing state of affairs, especially when discussing whether change is desirable.",
      zh: "status quo 指既有状态，常用于讨论是否需要改变现状。",
    },
  },
  "statu quo": {
    translation: "原状；现状",
    senses: [
      {
        partOfSpeech: "Latin phrase · 拉丁语短语",
        translation: "原状；现状",
        explanation: "拉丁语形式，多见于 in statu quo 等表达；现代英语日常用法通常写作 status quo。",
      },
    ],
    level: "拉丁语表达",
    note: "如果你想表达英语中的“现状”，更常见的拼写是 status quo。",
    professional: {
      domain: "语言 · 拉丁语借词",
      title: "保留原输入，同时提示现代英语常用形式",
      en: "Statu quo occurs in Latin constructions, while status quo is the conventional standalone phrase in modern English.",
      zh: "statu quo 可见于拉丁语结构，现代英语独立表达“现状”时通常使用 status quo。",
    },
  },
};

function getBuiltInEntry(word: string) {
  return glossary[word] ?? supplementalGlossary[word];
}

const suggestions = [
  "algorithm",
  "perplexity",
  "crude hack",
  "regression",
  "vector",
  "probability",
  "optimize",
];

const professionalContextLibrary: Record<string, ProfessionalContext> = {
  adherence: {
    domain: "数据科学 · 医疗分析",
    title: "治疗依从性可以成为预测变量，也可以成为预测目标",
    en: "In healthcare data science, adherence is often operationalized through the proportion of days covered (PDC), where values at or above a chosen threshold indicate that medication was available for most of the observation window; when an AI model predicts non-adherence, the split between training and validation data must respect time order so that future prescription records do not leak into earlier predictions.",
    zh: "在医疗数据科学中，治疗依从性常通过“用药覆盖天数比例”（PDC）量化，达到设定阈值表示患者在大部分观察期内都有药可用；当人工智能模型预测不依从风险时，训练集与验证集必须按照时间顺序划分，防止未来处方记录泄漏到更早的预测中。",
  },
  bias: {
    domain: "人工智能 · 偏差与公平性",
    title: "偏差既可能来自模型假设，也可能来自数据采集",
    en: "In machine learning, bias can describe systematic error caused by restrictive model assumptions, while dataset bias arises when the training sample does not represent the population of interest; fairness evaluation therefore compares error rates across groups and investigates whether labels, sampling, or proxy variables encode an avoidable disadvantage.",
    zh: "在机器学习中，偏差既可以指模型假设过强造成的系统误差，也可以来自训练样本无法代表目标人群；因此，公平性评估需要比较不同群体的错误率，并检查标签、抽样方式或代理变量是否编码了可避免的不利影响。",
  },
  variance: {
    domain: "应用数学 · 偏差—方差权衡",
    title: "方差衡量波动，也解释模型为何对训练数据过度敏感",
    en: "In statistics, variance is the expected squared distance from the mean; in supervised learning, a high-variance model changes substantially when the training sample changes, which is why regularization, bagging, or more data can improve generalization even when training accuracy is already high.",
    zh: "在统计学中，方差是随机变量与均值之差平方的期望；在监督学习中，高方差模型会随训练样本变化而显著改变，因此即使训练准确率已经很高，正则化、装袋法或增加数据仍可能改善泛化能力。",
  },
  feature: {
    domain: "数据科学 · 特征工程",
    title: "特征把原始记录转化为模型可以使用的变量",
    en: "In a predictive pipeline, a feature is a measurable representation supplied to a model, but useful feature engineering must preserve the information available at prediction time; calculating a customer’s future spending as a present feature would create target leakage and produce validation results that cannot be reproduced in deployment.",
    zh: "在预测流程中，特征是提供给模型的可测量表示，但有效的特征工程必须只使用预测当时可获得的信息；如果把客户未来消费额当作当前特征，就会造成目标泄漏，使验证结果在实际部署中无法复现。",
  },
  inference: {
    domain: "人工智能 · 模型推断",
    title: "推断是用训练完成的模型处理新输入",
    en: "In an AI system, inference applies learned parameters to unseen input to produce a prediction, probability distribution, or generated sequence; production inference must consider latency, memory, calibration, and distribution shift because a model that performs well offline may become unreliable when real-world inputs differ from its training data.",
    zh: "在人工智能系统中，推断使用已经学习的参数处理未见过的输入，从而产生预测、概率分布或生成序列；生产环境还必须考虑延迟、内存、概率校准和分布漂移，因为离线表现优秀的模型在真实输入偏离训练数据时仍可能失效。",
  },
  gradient: {
    domain: "应用数学 · 多元微积分",
    title: "梯度给出函数增长最快的方向",
    en: "For a differentiable scalar function, the gradient is the vector of partial derivatives and points toward the direction of steepest increase; optimization algorithms therefore move against the gradient to reduce a loss function, while automatic differentiation computes these derivatives efficiently through a computational graph.",
    zh: "对于可微的标量函数，梯度由各个偏导数组成，并指向函数增长最快的方向；因此优化算法沿梯度的反方向更新以降低损失函数，而自动微分则通过计算图高效获得这些导数。",
  },
  cluster: {
    domain: "数据科学 · 无监督学习",
    title: "聚类根据相似性发现没有预先标签的结构",
    en: "In unsupervised learning, a cluster is a group of observations that are more similar to one another than to observations outside the group; k-means minimizes within-cluster squared distance, so scaling features is essential because variables measured on larger numeric ranges would otherwise dominate the geometry.",
    zh: "在无监督学习中，聚类把彼此更相似的观测归为一组；K 均值通过最小化组内平方距离进行划分，因此必须缩放特征，否则数值范围较大的变量会不成比例地支配距离结构。",
  },
  kernel: {
    domain: "人工智能 · 核方法",
    title: "核函数在不显式升维的情况下计算高维相似性",
    en: "In a support vector machine, a kernel evaluates an inner product in an implicit feature space, enabling a linear separator there to represent a nonlinear boundary in the original input space; the kernel must satisfy mathematical conditions such as positive semidefiniteness so that the optimization problem remains well formed.",
    zh: "在支持向量机中，核函数计算隐式特征空间里的内积，使该空间中的线性分隔面能够表示原输入空间中的非线性边界；核还必须满足半正定等数学条件，才能保证优化问题具有良好形式。",
  },
  correlation: {
    domain: "数据科学 · 相关性分析",
    title: "相关性描述共同变化，但不能单独证明因果关系",
    en: "Pearson correlation measures linear association after standardizing two variables, but a high coefficient does not establish causation because confounding variables, selection effects, or common trends can move both variables together; causal claims require a design or model that addresses those alternative explanations.",
    zh: "皮尔逊相关系数在标准化两个变量后衡量线性关联，但较高的系数不能单独证明因果关系，因为混杂变量、选择效应或共同趋势都可能使两个变量同步变化；因果结论需要研究设计或模型排除这些替代解释。",
  },
  memory: {
    domain: "计算机科学 · 存储层次",
    title: "内存性能取决于容量，也取决于访问局部性",
    en: "A computer’s memory hierarchy places small, fast caches close to the processor and larger, slower storage farther away; algorithms with good temporal and spatial locality reuse nearby data, reducing cache misses and often running faster even when their asymptotic time complexity is unchanged.",
    zh: "计算机的存储层次把容量较小但速度快的缓存放在处理器附近，把更大、更慢的存储放在远处；具有良好时间局部性和空间局部性的算法会重复使用相邻数据，从而减少缓存未命中，即使渐近时间复杂度不变也可能运行得更快。",
  },
};

const fallbackProfessionalContexts: Array<
  (word: string, translation: string, senseHint: string) => ProfessionalContext
> = [
  (word, translation, senseHint) => ({
    domain: "人工智能 · 自然语言处理",
    title: `把 “${word}” 表示为可计算的语义`,
    en: `In natural-language processing, “${word}” is first tokenized and mapped to an embedding, after which a contextual model adjusts its representation according to surrounding words; this distinction matters because the dictionary sense “${senseHint}” may correspond to a different vector in each sentence rather than one fixed meaning.`,
    zh: `在自然语言处理中，“${translation}”会先被切分为词元并映射为嵌入向量，随后由上下文模型根据周围词语调整表示；这一过程很重要，因为词典义项“${senseHint}”在不同句子里可能对应不同向量，而不是一个固定含义。`,
  }),
  (word, translation, senseHint) => ({
    domain: "计算机科学 · 知识图谱",
    title: `用关系连接 “${word}” 的不同义项`,
    en: `In a knowledge graph, “${word}” should not be stored as an isolated string: each sense, such as “${senseHint},” becomes a separate concept node connected to domains, synonyms, and source documents, allowing a query engine to distinguish meanings that share the same spelling.`,
    zh: `在知识图谱中，“${translation}”不应只保存为孤立字符串；像“${senseHint}”这样的每个义项都应成为独立概念节点，并连接领域、同义词和来源文档，使查询引擎能够区分拼写相同但含义不同的概念。`,
  }),
  (word, translation, senseHint) => ({
    domain: "数据科学 · 变量定义",
    title: `把 “${word}” 转化为可验证的数据变量`,
    en: `Before “${word}” can be used in a dataset, an operational definition must specify how the concept “${senseHint}” is observed, encoded, and validated; otherwise two data sources may use the same column name while measuring different phenomena, making a merged analysis statistically misleading.`,
    zh: `在把“${translation}”用于数据集之前，操作性定义必须说明如何观测、编码和验证“${senseHint}”这一概念；否则两个数据源可能使用相同列名却测量不同现象，使合并后的统计分析产生误导。`,
  }),
  (word, translation, senseHint) => ({
    domain: "人工智能 · 信息检索",
    title: `利用上下文检索与 “${word}” 真正相关的内容`,
    en: `A semantic retrieval system expands “${word}” beyond exact string matching by comparing embeddings of the query and documents; relevance evaluation must still use judged examples for the intended sense “${senseHint},” because retrieving linguistically similar text is not the same as retrieving technically correct evidence.`,
    zh: `语义检索系统不会只对“${translation}”做精确字符串匹配，而会比较查询与文档的嵌入向量；但相关性评估仍需针对“${senseHint}”这一目标义项使用人工判定样本，因为语言上相似的文本不一定是技术上正确的证据。`,
  }),
  (word, translation, senseHint) => ({
    domain: "计算机科学 · 软件建模",
    title: `在软件系统中明确 “${word}” 的状态和约束`,
    en: `When software models “${word},” the concept “${senseHint}” must be translated into explicit states, validation rules, and transitions; this prevents a user interface, database, and analytics service from assigning incompatible meanings to the same field as data moves through the system.`,
    zh: `当软件系统建模“${translation}”时，必须把“${senseHint}”转化为明确的状态、校验规则和状态转换；这样可以防止界面、数据库和分析服务在数据流转时给同一字段赋予互不兼容的含义。`,
  }),
  (word, translation, senseHint) => ({
    domain: "应用数学 · 数学建模",
    title: `为 “${word}” 选择能够计算的数学表示`,
    en: `A mathematical model of “${word}” begins by replacing the qualitative sense “${senseHint}” with a variable, scale, or probability distribution; assumptions about that representation determine which operations are valid, so sensitivity analysis is needed to test whether conclusions survive reasonable alternative definitions.`,
    zh: `对“${translation}”进行数学建模时，首先要把“${senseHint}”这一定性含义替换为变量、量表或概率分布；这种表示所包含的假设决定了哪些运算有效，因此需要敏感性分析检验结论能否在其他合理定义下保持稳定。`,
  }),
];

function stableWordHash(word: string) {
  return Array.from(word).reduce((hash, character) => (hash * 31 + character.charCodeAt(0)) >>> 0, 7);
}

function buildProfessionalContext(
  word: string,
  translation: string,
  senses: DictionarySense[],
) {
  const curated = professionalContextLibrary[word];
  if (curated) return curated;

  const senseHint =
    senses[0]?.translation ||
    senses[0]?.explanation ||
    translation ||
    "该词在当前语境中的含义";
  const template = fallbackProfessionalContexts[stableWordHash(word) % fallbackProfessionalContexts.length];
  return template(word, translation, senseHint);
}

function genericEntry(word: string, translation: string, senses: DictionarySense[]): WordEntry {
  const display = translation || "正在查询";
  const isPhrase = word.includes(" ");
  const resolvedSenses =
    senses.length > 0
      ? senses
      : [
          {
            partOfSpeech: isPhrase ? "phrase · 短语" : "English word · 英语词汇",
            translation: display,
            explanation: isPhrase
              ? "系统会把整个短语作为一个表达处理，而不是逐词拼接；内置词库未收录时，再查询 LexiScope 后端词库。"
              : "系统会先检查内置词条与本机缓存，再查询 LexiScope 后端词库；暂时没有可靠中文的内容不会冒充中文释义。",
          },
        ];
  return {
    translation: display,
    senses: resolvedSenses,
    level: isPhrase ? "英语短语" : "拓展词汇",
    note: isPhrase
      ? `“${word}” 会作为完整短语保存、收藏和复习，其含义应结合整体搭配理解。`
      : `在专业语境中理解 “${word}”，要同时关注它的日常含义与学科中的具体用法。`,
    professional: buildProfessionalContext(word, display, resolvedSenses),
  };
}

const partOfSpeechLabels: Record<string, string> = {
  noun: "noun · 名词",
  verb: "verb · 动词",
  adjective: "adjective · 形容词",
  adverb: "adverb · 副词",
  determiner: "determiner · 限定词",
  article: "article · 冠词",
  pronoun: "pronoun · 代词",
  preposition: "preposition · 介词",
  conjunction: "conjunction · 连词",
  interjection: "interjection · 感叹词",
  numeral: "numeral · 数词",
  abbreviation: "abbreviation · 缩写",
  auxiliary: "auxiliary verb · 助动词",
  "auxiliary verb": "auxiliary verb · 助动词",
  modal: "modal verb · 情态动词",
  "modal verb": "modal verb · 情态动词",
};

const professionalDefinitionRules: Array<{ label: string; terms: string[] }> = [
  {
    label: "人工智能 / NLP",
    terms: [
      "artificial intelligence",
      "machine learning",
      "language model",
      "natural language",
      "neural network",
      "training data",
      "prediction model",
      "embedding",
      "tokenization",
    ],
  },
  {
    label: "数据科学 / 统计",
    terms: [
      "data science",
      "dataset",
      "data set",
      "statistical",
      "statistics",
      "probability distribution",
      "regression",
      "variance",
      "correlation",
      "estimator",
    ],
  },
  {
    label: "计算机科学",
    terms: [
      "computer science",
      "computer program",
      "software",
      "database",
      "data structure",
      "algorithm",
      "operating system",
      "compiler",
      "memory address",
      "network protocol",
    ],
  },
  {
    label: "应用数学",
    terms: [
      "mathematics",
      "mathematical",
      "linear algebra",
      "vector space",
      "matrix",
      "derivative",
      "integral",
      "objective function",
      "optimization",
    ],
  },
];

function detectProfessionalLabel(definition: string) {
  const normalizedDefinition = definition.toLowerCase();
  return professionalDefinitionRules.find((rule) =>
    rule.terms.some((term) => normalizedDefinition.includes(term)),
  )?.label;
}

function senseKey(sense: DictionarySense) {
  return `${sense.partOfSpeech}|${sense.translation}|${sense.explanation}`;
}

function personalizedTranslationKey(sense: DictionarySense) {
  return `${sense.partOfSpeech}|${sense.explanation}`;
}

function containsChinese(text: string) {
  return /[\u3400-\u9fff]/.test(text);
}

function cleanChineseTranslation(value: string) {
  const cleaned = value
    .replace(/<[^>]*>/g, " ")
    .replace(/&quot;|&#39;|&amp;/g, " ")
    .replace(/^\s*(?:n|v|adj|adv|prep|conj|pron)\.\s*/i, "")
    .replace(/^[\s。．.；;，,、:：!?！？-]+|[\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return containsChinese(cleaned) ? cleaned : "";
}

function summarizeChineseMeanings(
  translation: string,
  senses: DictionarySense[] | undefined,
) {
  const senseTranslations = (senses ?? [])
    .map((sense) => cleanChineseTranslation(sense.translation))
    .filter((value) => value && value !== "中文释义暂缺");
  const sources = senseTranslations.length
    ? senseTranslations
    : [cleanChineseTranslation(translation)].filter(Boolean);
  const meanings = sources
    .flatMap((value) => value.split(/[；;、]+/))
    .map((value) => value.trim())
    .filter(Boolean);
  const unique = meanings.filter(
    (meaning, index) => meanings.indexOf(meaning) === index,
  );
  return (
    unique.slice(0, MAX_FAVORITE_SUMMARY_MEANINGS).join("；") ||
    "中文释义暂缺"
  );
}

function getUsableFavoriteSenses(favorite: FavoriteWord) {
  return (favorite.senses ?? []).filter(
    (sense) => Boolean(cleanChineseTranslation(sense.translation)),
  );
}

function getPersonalizedSenseTranslations(
  favorite: FavoriteWord,
  sense: DictionarySense,
) {
  const key = personalizedTranslationKey(sense);
  if (
    favorite.personalizedSenseLines &&
    Object.prototype.hasOwnProperty.call(favorite.personalizedSenseLines, key)
  ) {
    return favorite.personalizedSenseLines[key]
      .map(cleanChineseTranslation)
      .filter(Boolean);
  }
  const legacyTranslation = cleanChineseTranslation(
    favorite.personalizedTranslations?.[key] ?? "",
  );
  return legacyTranslation
    ? [legacyTranslation]
    : [cleanChineseTranslation(sense.translation)].filter(Boolean);
}

function expandPersonalizedSense(
  favorite: FavoriteWord,
  sense: DictionarySense,
): PersonalizedDisplaySense[] {
  const personalizationKey = personalizedTranslationKey(sense);
  return getPersonalizedSenseTranslations(favorite, sense).map(
    (translation, personalizationIndex) => ({
      ...sense,
      translation,
      personalizationKey,
      personalizationIndex,
    }),
  );
}

function compactCardTranslation(value: string) {
  const cleaned = cleanChineseTranslation(value);
  if (!cleaned) return "";
  const meanings = cleaned
    .split(/[；;、]+/)
    .map((meaning) => meaning.trim())
    .filter(Boolean);
  return meanings
    .filter((meaning, index) => meanings.indexOf(meaning) === index)
    .slice(0, MAX_CARD_TRANSLATIONS_PER_SENSE)
    .join("；");
}

function getSelectableReviewSenses(favorite: FavoriteWord) {
  const senses = getUsableFavoriteSenses(favorite);
  if (senses.length) return senses;
  const fallbackTranslation = compactCardTranslation(favorite.translation);
  return fallbackTranslation
    ? [
        {
          partOfSpeech: "已收藏释义",
          translation: fallbackTranslation,
          explanation: "",
        },
      ]
    : [];
}

function getSelectedBaseReviewSenses(favorite: FavoriteWord) {
  const senses = getSelectableReviewSenses(favorite);
  const selectedKeys = favorite.reviewSenseKeys ?? [];
  const selected = selectedKeys
    .map((key) => senses.find((sense) => senseKey(sense) === key))
    .filter((sense): sense is DictionarySense => Boolean(sense));
  return (selected.length ? selected : senses).slice(0, MAX_REVIEW_SENSES);
}

function getSelectedReviewSenses(favorite: FavoriteWord) {
  const available = getSelectedBaseReviewSenses(favorite)
    .flatMap((sense) => expandPersonalizedSense(favorite, sense))
    .map((sense) => ({
      ...sense,
      translation: compactCardTranslation(sense.translation),
    }))
    .filter((sense) => Boolean(sense.translation));
  return available;
}

function getFavoriteDisplaySenses(favorite: FavoriteWord) {
  return getUsableFavoriteSenses(favorite).flatMap((sense) =>
    expandPersonalizedSense(favorite, sense),
  );
}

function readTestSession(mode: TestMode) {
  const storageKey = TEST_SESSION_STORAGE_KEYS[mode];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<TestSession>;
    if (
      !Array.isArray(parsed.queue) ||
      !parsed.queue.every((word) => typeof word === "string") ||
      typeof parsed.index !== "number" ||
      typeof parsed.flipped !== "boolean" ||
      typeof parsed.skippedCount !== "number"
    ) {
      throw new Error("Invalid test session");
    }
    return {
      ...(parsed as TestSession),
      results: {
        remembered:
          typeof parsed.results?.remembered === "number"
            ? parsed.results.remembered
            : 0,
        partial:
          typeof parsed.results?.partial === "number" ? parsed.results.partial : 0,
        forgotten:
          typeof parsed.results?.forgotten === "number"
            ? parsed.results.forgotten
            : 0,
      },
    };
  } catch {
    window.localStorage.removeItem(storageKey);
    return undefined;
  }
}

function isMastered(favorite: FavoriteWord) {
  return (favorite.testStats?.remembered ?? 0) >= 3;
}

function shuffleWords(words: string[]) {
  const shuffled = [...words];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [
      shuffled[randomIndex],
      shuffled[index],
    ];
  }
  return shuffled;
}

type CachedLookup = {
  translation: string;
  senses: DictionarySense[];
  candidates: RawDictionarySense[];
  lexiconRevision: number;
  savedAt: number;
};

function readCachedLookup(word: string) {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(LOOKUP_CACHE_STORAGE_KEY);
    if (!raw) return undefined;
    const cache = JSON.parse(raw) as Record<string, CachedLookup>;
    const item = cache[word];
    return item?.lexiconRevision === CURRENT_LEXICON_REVISION &&
      item.senses?.some((sense) => cleanChineseTranslation(sense.translation))
      ? item
      : undefined;
  } catch {
    return undefined;
  }
}

function writeCachedLookup(
  word: string,
  lookup: Omit<CachedLookup, "savedAt" | "lexiconRevision">,
) {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(LOOKUP_CACHE_STORAGE_KEY);
    const cache = raw ? (JSON.parse(raw) as Record<string, CachedLookup>) : {};
    cache[word] = {
      ...lookup,
      lexiconRevision: CURRENT_LEXICON_REVISION,
      savedAt: Date.now(),
    };
    const recentEntries = Object.entries(cache)
      .sort(([, left], [, right]) => right.savedAt - left.savedAt)
      .slice(0, 120);
    window.localStorage.setItem(
      LOOKUP_CACHE_STORAGE_KEY,
      JSON.stringify(Object.fromEntries(recentEntries)),
    );
  } catch {
    // Lookup caching is optional; favorites remain the authoritative notebook data.
  }
}

async function fetchWithTimeout(url: string, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

type DictionaryLookupFailureKind =
  | "not-found"
  | "missing-translation"
  | "service-unavailable";

class DictionaryLookupFailure extends Error {
  constructor(readonly kind: DictionaryLookupFailureKind) {
    super(kind);
    this.name = "DictionaryLookupFailure";
  }
}

function dictionaryFailureMessage(error: unknown) {
  if (error instanceof DictionaryLookupFailure) {
    if (error.kind === "not-found") return "当前词库尚未收录该词";
    if (error.kind === "missing-translation") {
      return "已找到英文义项，但中文释义仍在补充中";
    }
  }
  return "词典服务暂时无法访问，请稍后重试";
}

async function lookUpBackendSenseCandidates(word: string) {
  const response = await fetchWithTimeout(
    `/api/dictionary?q=${encodeURIComponent(word)}`,
  );
  if (response.status === 404) throw new DictionaryLookupFailure("not-found");
  if (!response.ok) throw new DictionaryLookupFailure("service-unavailable");
  const data = (await response.json()) as {
    found?: boolean;
    translation?: string;
    senses?: RawDictionarySense[];
  };
  if (!data.found || !data.senses?.length) {
    throw new DictionaryLookupFailure("not-found");
  }
  return {
    translation: cleanChineseTranslation(data.translation ?? ""),
    senses: data.senses,
  };
}

async function translateSenseCandidates(rawSenses: RawDictionarySense[]) {
  return rawSenses.map((sense) => {
    const translatedDefinition = cleanChineseTranslation(sense.translation ?? "");
    return {
      partOfSpeech:
        partOfSpeechLabels[sense.partOfSpeech.toLowerCase()] ??
        `${sense.partOfSpeech} · 词性`,
      label: sense.label ?? detectProfessionalLabel(sense.definition),
      translation: translatedDefinition || "中文释义暂缺",
      explanation: sense.definition,
    } satisfies DictionarySense;
  });
}

async function refreshFavoriteFromLexicon(favorite: FavoriteWord) {
  if (
    favorite.lexiconRevision === CURRENT_LEXICON_REVISION &&
    getUsableFavoriteSenses(favorite).length
  ) {
    return favorite;
  }

  const localEntry = getBuiltInEntry(favorite.word);
  try {
    const candidates = localEntry
      ? []
      : (await lookUpBackendSenseCandidates(favorite.word)).senses;
    const senses = localEntry
      ? localEntry.senses
      : await translateSenseCandidates(getSenseBatch(candidates, 0));
    const usableSenses = senses.filter((sense) =>
      Boolean(cleanChineseTranslation(sense.translation)),
    );
    if (!usableSenses.length) return favorite;
    const selectedKeys = favorite.reviewSenseKeys?.filter((key) =>
      usableSenses.some((sense) => senseKey(sense) === key),
    );
    return {
      ...favorite,
      translation: summarizeChineseMeanings(
        localEntry?.translation ?? favorite.translation,
        usableSenses,
      ),
      senses: usableSenses,
      senseCandidates: candidates,
      senseBatchIndex: 0,
      reviewSenseKeys: selectedKeys?.length ? selectedKeys : undefined,
      lexiconRevision: CURRENT_LEXICON_REVISION,
    };
  } catch {
    return favorite;
  }
}

function getSenseBatch(candidates: RawDictionarySense[], batchIndex: number) {
  const batchCount = Math.ceil(candidates.length / REMOTE_SENSE_BATCH_SIZE);
  if (batchCount === 0) return [];
  const safeBatchIndex = ((batchIndex % batchCount) + batchCount) % batchCount;
  const start = safeBatchIndex * REMOTE_SENSE_BATCH_SIZE;
  return candidates.slice(start, start + REMOTE_SENSE_BATCH_SIZE);
}

function renderSenseExplanation(sense: DictionarySense) {
  if (!sense.emphasis || !sense.explanation.includes(sense.emphasis)) {
    return sense.explanation;
  }
  const emphasisStart = sense.explanation.indexOf(sense.emphasis);
  return (
    <>
      {sense.explanation.slice(0, emphasisStart)}
      <strong>{sense.emphasis}</strong>
      {sense.explanation.slice(emphasisStart + sense.emphasis.length)}
    </>
  );
}

export default function Home() {
  const [input, setInput] = useState("algorithm");
  const [translation, setTranslation] = useState(glossary.algorithm.translation);
  const [remoteSenses, setRemoteSenses] = useState<DictionarySense[]>([]);
  const [remoteSenseCandidates, setRemoteSenseCandidates] = useState<RawDictionarySense[]>([]);
  const [senseBatchIndex, setSenseBatchIndex] = useState(0);
  const [isRefreshingSenses, setIsRefreshingSenses] = useState(false);
  const [draggedSenseIndex, setDraggedSenseIndex] = useState<number | null>(null);
  const [dragOverSenseIndex, setDragOverSenseIndex] = useState<number | null>(null);
  const [status, setStatus] = useState<"ready" | "loading" | "error">("ready");
  const [favorites, setFavorites] = useState<FavoriteWord[]>([]);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [favoriteSort, setFavoriteSort] = useState<FavoriteSort>("recent");
  const [favoriteQuery, setFavoriteQuery] = useState("");
  const [reviewNavigationActive, setReviewNavigationActive] = useState(false);
  const [reviewFlipped, setReviewFlipped] = useState(false);
  const [reviewSensePickerOpen, setReviewSensePickerOpen] = useState(false);
  const [reviewSenseDraft, setReviewSenseDraft] = useState<string[]>([]);
  const [knowledgeDraft, setKnowledgeDraft] = useState("");
  const [storageMessage, setStorageMessage] = useState("");
  const [testModeOpen, setTestModeOpen] = useState(false);
  const [testMode, setTestMode] = useState<TestMode>("ordinary");
  const [isPreparingTest, setIsPreparingTest] = useState(false);
  const [testQueue, setTestQueue] = useState<string[]>([]);
  const [testSkippedCount, setTestSkippedCount] = useState(0);
  const [testIndex, setTestIndex] = useState(0);
  const [testFlipped, setTestFlipped] = useState(false);
  const [testFinished, setTestFinished] = useState(false);
  const [testResults, setTestResults] = useState<TestStats>({
    ...EMPTY_TEST_STATS,
  });
  const [editingTestSenseKey, setEditingTestSenseKey] = useState<string | null>(null);
  const [addingTestSenseKey, setAddingTestSenseKey] = useState<string | null>(null);
  const [testSenseDraft, setTestSenseDraft] = useState("");
  const [testLibraryOpen, setTestLibraryOpen] = useState(false);
  const [openFavoriteActions, setOpenFavoriteActions] = useState<string | null>(null);
  const [favoriteSwipeOffset, setFavoriteSwipeOffset] = useState<{
    word: string;
    offset: number;
  } | null>(null);
  const requestId = useRef(0);
  const wordInputRef = useRef<HTMLInputElement>(null);
  const favoritesListRef = useRef<HTMLDivElement>(null);
  const favoriteSwipeRef = useRef<{
    word: string;
    startX: number;
    baseOffset: number;
    offset: number;
    moved: boolean;
  } | null>(null);
  const favoriteSwipeConsumed = useRef(false);
  const favoriteWheelRef = useRef<{
    word: string;
    offset: number;
  } | null>(null);
  const favoriteWheelTimerRef = useRef<number | null>(null);

  const normalized = input.trim().toLowerCase().replace(/\s+/g, " ");
  const isPhrase = normalized.includes(" ");
  const localEntry = getBuiltInEntry(normalized);
  const currentFavorite = favorites.find((favorite) => favorite.word === normalized);
  const savedFavoriteSenses = currentFavorite?.senses;
  const entry = useMemo(
    () => {
      const baseEntry = localEntry ?? genericEntry(normalized || "word", translation, remoteSenses);
      if (!savedFavoriteSenses?.length || !currentFavorite) return baseEntry;
      const displaySenses = getFavoriteDisplaySenses(currentFavorite);
      return {
        ...baseEntry,
        translation: summarizeChineseMeanings(
          currentFavorite?.translation || baseEntry.translation,
          displaySenses,
        ),
        senses: displaySenses,
      };
    },
    [currentFavorite, localEntry, normalized, remoteSenses, savedFavoriteSenses, translation],
  );
  const isFavorite = Boolean(currentFavorite);
  const activeSenseCandidates =
    currentFavorite?.senseCandidates?.length
      ? currentFavorite.senseCandidates
      : remoteSenseCandidates;
  const activeSenseBatchIndex =
    currentFavorite?.senseBatchIndex ?? senseBatchIndex;
  const senseBatchCount = Math.ceil(
    activeSenseCandidates.length / REMOTE_SENSE_BATCH_SIZE,
  );
  const canRefreshSenses = !localEntry && senseBatchCount > 1;
  const sortedFavorites = useMemo(() => {
    const next = [...favorites];
    return next.sort((a, b) => {
      const pinnedDifference =
        Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
      if (pinnedDifference !== 0) return pinnedDifference;
      if (favoriteSort === "alphabetical") {
        return a.word.localeCompare(b.word, "en");
      }
      return b.savedAt - a.savedAt;
    });
  }, [favorites, favoriteSort]);
  const visibleFavorites = useMemo(() => {
    const query = favoriteQuery.trim().toLowerCase();
    if (!query) return sortedFavorites;
    return sortedFavorites.filter((favorite) => {
      const meanings = getFavoriteDisplaySenses(favorite)
        .map((sense) => sense.translation)
        .join(" ");
      return (
        favorite.word.toLowerCase().includes(query) ||
        favorite.translation.toLowerCase().includes(query) ||
        meanings.toLowerCase().includes(query) ||
        favorite.knowledgePoint?.toLowerCase().includes(query)
      );
    });
  }, [favoriteQuery, sortedFavorites]);
  const reviewedFavoriteIndex = reviewNavigationActive
    ? sortedFavorites.findIndex((favorite) => favorite.word === normalized)
    : -1;
  const previousReviewedFavorite =
    reviewedFavoriteIndex > 0
      ? sortedFavorites[reviewedFavoriteIndex - 1]
      : undefined;
  const nextReviewedFavorite =
    reviewedFavoriteIndex >= 0 &&
    reviewedFavoriteIndex < sortedFavorites.length - 1
      ? sortedFavorites[reviewedFavoriteIndex + 1]
      : undefined;
  const cachedFavorite =
    currentFavorite?.senses?.length ? currentFavorite : undefined;
  const cachedFavoriteTranslation = cachedFavorite?.translation;
  const cachedFavoriteSenses = cachedFavorite?.senses;
  const reviewSenses = currentFavorite
    ? getSelectedReviewSenses(currentFavorite)
    : [];
  const testFavorite = favorites.find(
    (favorite) => favorite.word === testQueue[testIndex],
  );
  const testSenseGroups = useMemo(() => {
    const groups = new Map<
      string,
      { sourceSense: DictionarySense; senses: PersonalizedDisplaySense[] }
    >();
    for (const sourceSense of testFavorite
      ? getSelectedBaseReviewSenses(testFavorite)
      : []) {
      const group = groups.get(sourceSense.partOfSpeech) ?? {
        sourceSense,
        senses: [],
      };
      group.senses.push(
        ...expandPersonalizedSense(testFavorite!, sourceSense)
          .map((sense) => ({
            ...sense,
            translation: compactCardTranslation(sense.translation),
          }))
          .filter((sense) => Boolean(sense.translation)),
      );
      groups.set(sourceSense.partOfSpeech, group);
    }
    return Array.from(groups, ([partOfSpeech, group]) => ({
      partOfSpeech,
      ...group,
    }));
  }, [testFavorite]);
  const remainingTestCount = favorites.filter((favorite) => !isMastered(favorite)).length;
  const masteredTestCount = favorites.filter(isMastered).length;
  const storageBytes = useMemo(
    () => new TextEncoder().encode(JSON.stringify(favorites)).length,
    [favorites],
  );

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (!stored) return;
      const parsed = JSON.parse(stored) as FavoriteWord[];
      if (Array.isArray(parsed)) {
        const migratedFavorites = parsed
          .filter(
            (item) =>
              typeof item.word === "string" &&
              typeof item.translation === "string" &&
              typeof item.savedAt === "number" &&
              typeof item.reviewCount === "number",
          )
          .map((item) => {
            const senses = Array.isArray(item.senses)
              ? item.senses
                  .filter(
                    (sense) =>
                      typeof sense.partOfSpeech === "string" &&
                      typeof sense.translation === "string" &&
                      typeof sense.explanation === "string",
                  )
                  .map((sense) => ({
                    ...sense,
                    translation: cleanChineseTranslation(sense.translation),
                    label:
                      sense.label ?? detectProfessionalLabel(sense.explanation),
                    emphasis:
                      typeof sense.emphasis === "string"
                        ? sense.emphasis
                        : undefined,
                  }))
                  .filter((sense) => Boolean(sense.translation))
              : undefined;
            const testStats = item.testStats;
            const storedPersonalizedSenseLines =
              item.personalizedSenseLines &&
              typeof item.personalizedSenseLines === "object"
                ? Object.fromEntries(
                    Object.entries(item.personalizedSenseLines)
                      .filter(
                        ([key, values]) =>
                          typeof key === "string" && Array.isArray(values),
                      )
                      .map(([key, values]) => [
                        key,
                        values
                          .filter((value) => typeof value === "string")
                          .map((value) =>
                            cleanChineseTranslation(value).slice(
                              0,
                              MAX_PERSONALIZED_TRANSLATION_LENGTH,
                            ),
                          )
                          .filter(Boolean),
                      ]),
                  )
                : undefined;
            const legacyPersonalizedTranslations =
              item.personalizedTranslations &&
              typeof item.personalizedTranslations === "object"
                ? Object.fromEntries(
                    Object.entries(item.personalizedTranslations).filter(
                      ([key, value]) =>
                        typeof key === "string" &&
                        typeof value === "string" &&
                        Boolean(cleanChineseTranslation(value)),
                    ),
                  )
                : undefined;
            const personalizedSenseLines =
              storedPersonalizedSenseLines ??
              (legacyPersonalizedTranslations
                ? Object.fromEntries(
                    Object.entries(legacyPersonalizedTranslations).map(
                      ([key, value]) => [key, [value]],
                    ),
                  )
                : undefined);
            return {
              ...item,
              translation: summarizeChineseMeanings(item.translation, senses),
              senses,
              senseCandidates: Array.isArray(item.senseCandidates)
                ? item.senseCandidates.filter(
                    (sense) =>
                      typeof sense.partOfSpeech === "string" &&
                      typeof sense.definition === "string",
                  )
                : undefined,
              senseBatchIndex:
                typeof item.senseBatchIndex === "number"
                  ? item.senseBatchIndex
                  : undefined,
              pinned: item.pinned === true,
              knowledgePoint:
                typeof item.knowledgePoint === "string"
                  ? item.knowledgePoint.slice(0, MAX_KNOWLEDGE_POINT_LENGTH)
                  : undefined,
              reviewSenseKeys: Array.isArray(item.reviewSenseKeys)
                ? item.reviewSenseKeys
                    .filter((key) => typeof key === "string")
                    .slice(0, MAX_REVIEW_SENSES)
                : undefined,
              personalizedTranslations: legacyPersonalizedTranslations,
              personalizedSenseLines,
              testStats: {
                remembered:
                  typeof testStats?.remembered === "number"
                    ? testStats.remembered
                    : 0,
                partial:
                  typeof testStats?.partial === "number"
                    ? testStats.partial
                    : 0,
                forgotten:
                  typeof testStats?.forgotten === "number"
                    ? testStats.forgotten
                    : 0,
              },
              lexiconRevision:
                typeof item.lexiconRevision === "number"
                  ? item.lexiconRevision
                  : undefined,
            } satisfies FavoriteWord;
          });
        // Browser-only saved data is restored after hydration.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setFavorites(migratedFavorites);
        window.localStorage.setItem(
          FAVORITES_STORAGE_KEY,
          JSON.stringify(migratedFavorites),
        );
      }
    } catch {
      window.localStorage.removeItem(FAVORITES_STORAGE_KEY);
    }
  }, []);

  useEffect(() => {
    for (const storageKey of LEGACY_PDF_STORAGE_KEYS) {
      window.localStorage.removeItem(storageKey);
    }
  }, []);

  useEffect(() => {
    if (testQueue.length === 0) return;
    const storageKey = TEST_SESSION_STORAGE_KEYS[testMode];
    if (testFinished) {
      window.localStorage.removeItem(storageKey);
      return;
    }
    const session: TestSession = {
      queue: testQueue,
      index: testIndex,
      flipped: testFlipped,
      skippedCount: testSkippedCount,
      results: testResults,
    };
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(session));
    } catch {
      // Test progress is best-effort when browser storage is unavailable.
    }
  }, [
    testFinished,
    testFlipped,
    testIndex,
    testMode,
    testQueue,
    testResults,
    testSkippedCount,
  ]);

  useEffect(() => {
    if (!testModeOpen || testFinished || !testFavorite) return;
    const handleTestShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          'input, textarea, select, button, [contenteditable="true"]',
        )
      ) {
        return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        setTestFlipped((flipped) => !flipped);
      }
    };
    window.addEventListener("keydown", handleTestShortcut);
    return () => window.removeEventListener("keydown", handleTestShortcut);
  }, [testFavorite, testFinished, testModeOpen]);

  useEffect(() => {
    // Keep the editor aligned with the word currently being viewed.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setKnowledgeDraft(currentFavorite?.knowledgePoint ?? "");
  }, [currentFavorite?.knowledgePoint, currentFavorite?.word]);

  useEffect(() => {
    if (!favoritesOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFavoritesOpen(false);
        setOpenFavoriteActions(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [favoritesOpen]);

  useEffect(() => {
    const list = favoritesListRef.current;
    if (!favoritesOpen || !list) return;

    const finishTrackpadSwipe = (word: string) => {
      const gesture = favoriteWheelRef.current;
      if (!gesture || gesture.word !== word) return;
      setOpenFavoriteActions(
        gesture.offset <= -FAVORITE_ACTIONS_WIDTH / 2 ? word : null,
      );
      setFavoriteSwipeOffset(null);
      favoriteWheelRef.current = null;
      favoriteWheelTimerRef.current = null;
    };

    const handleTrackpadWheel = (event: WheelEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const reviewButton = target.closest<HTMLButtonElement>(
        ".favorite-review[data-favorite-word]",
      );
      if (!reviewButton || !list.contains(reviewButton)) return;

      const horizontalIntent =
        Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.15;
      if (!horizontalIntent || Math.abs(event.deltaX) < 1) return;

      const word = reviewButton.dataset.favoriteWord;
      if (!word) return;

      event.preventDefault();
      event.stopPropagation();

      const currentGesture = favoriteWheelRef.current;
      const baseOffset =
        openFavoriteActions === word ? -FAVORITE_ACTIONS_WIDTH : 0;
      const currentOffset =
        currentGesture?.word === word
          ? currentGesture.offset
          : baseOffset;
      const nextOffset = Math.max(
        -FAVORITE_ACTIONS_WIDTH,
        Math.min(0, currentOffset - event.deltaX),
      );

      favoriteWheelRef.current = { word, offset: nextOffset };
      setFavoriteSwipeOffset({ word, offset: nextOffset });

      if (favoriteWheelTimerRef.current !== null) {
        window.clearTimeout(favoriteWheelTimerRef.current);
      }
      favoriteWheelTimerRef.current = window.setTimeout(
        () => finishTrackpadSwipe(word),
        90,
      );
    };

    list.addEventListener("wheel", handleTrackpadWheel, { passive: false });
    return () => {
      list.removeEventListener("wheel", handleTrackpadWheel);
      if (favoriteWheelTimerRef.current !== null) {
        window.clearTimeout(favoriteWheelTimerRef.current);
        favoriteWheelTimerRef.current = null;
      }
      favoriteWheelRef.current = null;
    };
  }, [favoritesOpen, openFavoriteActions]);

  function cacheFavoriteMeanings(
    word: string,
    nextTranslation: string,
    nextSenses: DictionarySense[],
    nextCandidates: RawDictionarySense[],
    nextBatchIndex: number,
  ) {
    if (nextSenses.length === 0) return;
    setFavorites((currentFavorites) => {
      const favorite = currentFavorites.find((item) => item.word === word);
      if (
        !favorite ||
        (favorite.lexiconRevision === CURRENT_LEXICON_REVISION &&
          getUsableFavoriteSenses(favorite).length)
      ) {
        return currentFavorites;
      }
      const nextFavorites = currentFavorites.map((item) =>
        item.word === word
          ? {
              ...item,
              translation: nextTranslation,
              senses: nextSenses,
              senseCandidates: nextCandidates,
              senseBatchIndex: nextBatchIndex,
              reviewSenseKeys: item.reviewSenseKeys?.filter((key) =>
                nextSenses.some((sense) => senseKey(sense) === key),
              ),
              lexiconRevision: CURRENT_LEXICON_REVISION,
            }
          : item,
      );
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(nextFavorites));
      return nextFavorites;
    });
  }

  useEffect(() => {
    if (!normalized) {
      // Reset the result immediately when the controlled search value is cleared.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTranslation("");
      setRemoteSenses([]);
      setRemoteSenseCandidates([]);
      setSenseBatchIndex(0);
      setIsRefreshingSenses(false);
      setStatus("ready");
      return;
    }

    if (localEntry) {
      setTranslation(localEntry.translation);
      setRemoteSenses([]);
      setRemoteSenseCandidates([]);
      setSenseBatchIndex(0);
      setIsRefreshingSenses(false);
      setStatus("ready");
      return;
    }

    const favoriteNeedsRefresh = Boolean(
      currentFavorite &&
        (currentFavorite.lexiconRevision !== CURRENT_LEXICON_REVISION ||
          getUsableFavoriteSenses(currentFavorite).length === 0),
    );

    if (cachedFavoriteTranslation && cachedFavoriteSenses?.length) {
      setTranslation(cachedFavoriteTranslation);
      setRemoteSenses(cachedFavoriteSenses);
      setRemoteSenseCandidates(cachedFavorite?.senseCandidates ?? []);
      setSenseBatchIndex(cachedFavorite?.senseBatchIndex ?? 0);
      setIsRefreshingSenses(false);
      setStatus("ready");
      if (!favoriteNeedsRefresh) return;
    }

    const cachedLookup = favoriteNeedsRefresh
      ? undefined
      : readCachedLookup(normalized);
    if (cachedLookup) {
      setTranslation(cachedLookup.translation);
      setRemoteSenses(cachedLookup.senses);
      setRemoteSenseCandidates(cachedLookup.candidates);
      setSenseBatchIndex(0);
      setIsRefreshingSenses(false);
      setStatus("ready");
      return;
    }

    const currentRequest = ++requestId.current;
    setStatus("loading");
    const timer = window.setTimeout(async () => {
      try {
        const lookup = await lookUpBackendSenseCandidates(normalized);
        const nextCandidates = lookup.senses;
        if (currentRequest !== requestId.current) return;
        const nextSenses = await translateSenseCandidates(
          getSenseBatch(nextCandidates, 0),
        );
        if (currentRequest !== requestId.current) return;
        const nextTranslation = summarizeChineseMeanings(
          lookup.translation,
          nextSenses,
        );
        if (nextTranslation === "中文释义暂缺") {
          throw new DictionaryLookupFailure("missing-translation");
        }
        setTranslation(nextTranslation);
        setRemoteSenses(nextSenses);
        setRemoteSenseCandidates(nextCandidates);
        setSenseBatchIndex(0);
        setStatus("ready");
        writeCachedLookup(normalized, {
          translation: nextTranslation,
          senses: nextSenses,
          candidates: nextCandidates,
        });
        cacheFavoriteMeanings(
          normalized,
          nextTranslation,
          nextSenses,
          nextCandidates,
          0,
        );
      } catch (error) {
        if (currentRequest !== requestId.current) return;
        setTranslation(dictionaryFailureMessage(error));
        setRemoteSenses([]);
        setRemoteSenseCandidates([]);
        setSenseBatchIndex(0);
        setStatus("error");
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [
    cachedFavorite,
    cachedFavoriteSenses,
    cachedFavoriteTranslation,
    currentFavorite,
    localEntry,
    normalized,
  ]);

  function saveFavorites(next: FavoriteWord[]) {
    const normalizedFavorites = next.map((favorite) => ({
      ...favorite,
      translation: summarizeChineseMeanings(
        favorite.translation,
        getFavoriteDisplaySenses(favorite),
      ),
    }));
    try {
      window.localStorage.setItem(
        FAVORITES_STORAGE_KEY,
        JSON.stringify(normalizedFavorites),
      );
      setFavorites(normalizedFavorites);
      setStorageMessage("");
    } catch {
      setStorageMessage("本机浏览器存储空间不足，暂时无法保存这次修改。");
    }
  }

  function clearWordInput() {
    setReviewNavigationActive(false);
    setReviewFlipped(false);
    setInput("");
    wordInputRef.current?.focus();
  }

  function enterWordManually(word: string) {
    setReviewNavigationActive(false);
    setReviewFlipped(false);
    setInput(word);
  }

  function toggleFavorite() {
    if (!normalized || status !== "ready") return;
    if (isFavorite) {
      saveFavorites(favorites.filter((favorite) => favorite.word !== normalized));
      return;
    }
    saveFavorites([
      ...favorites,
      {
        word: normalized,
        translation: entry.translation,
        senses: entry.senses,
        senseCandidates: activeSenseCandidates,
        senseBatchIndex: activeSenseBatchIndex,
        pinned: false,
        testStats: { ...EMPTY_TEST_STATS },
        lexiconRevision: CURRENT_LEXICON_REVISION,
        savedAt: Date.now(),
        reviewCount: 0,
      },
    ]);
  }

  function deleteFavorite(word: string) {
    saveFavorites(favorites.filter((favorite) => favorite.word !== word));
    setOpenFavoriteActions(null);
    setFavoriteSwipeOffset(null);
  }

  function reviewFavorite(word: string) {
    const targetFavorite = favorites.find((favorite) => favorite.word === word);
    if (!targetFavorite) return;
    saveFavorites(
      favorites.map((favorite) =>
        favorite.word === word
          ? { ...favorite, reviewCount: favorite.reviewCount + 1 }
          : favorite,
      ),
    );
    setReviewNavigationActive(true);
    setReviewFlipped(false);
    if (!targetFavorite.reviewSenseKeys?.length) {
      const defaultKeys = getSelectableReviewSenses(targetFavorite)
        .slice(0, MAX_REVIEW_SENSES)
        .map(senseKey);
      setReviewSenseDraft(defaultKeys);
      setReviewSensePickerOpen(true);
    } else {
      setReviewSensePickerOpen(false);
    }
    setInput(word);
    setFavoritesOpen(false);
    setOpenFavoriteActions(null);
    window.setTimeout(() => {
      document.querySelector(".result-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  function exitReviewMode() {
    setReviewNavigationActive(false);
    setReviewFlipped(false);
    setReviewSensePickerOpen(false);
  }

  function openReviewSensePicker() {
    if (!currentFavorite) return;
    setReviewSenseDraft(
      currentFavorite.reviewSenseKeys?.length
        ? currentFavorite.reviewSenseKeys
        : getSelectableReviewSenses(currentFavorite)
            .slice(0, MAX_REVIEW_SENSES)
            .map(senseKey),
    );
    setReviewSensePickerOpen(true);
  }

  function toggleReviewSense(key: string) {
    setReviewSenseDraft((current) => {
      if (current.includes(key)) return current.filter((item) => item !== key);
      if (current.length >= MAX_REVIEW_SENSES) return current;
      return [...current, key];
    });
  }

  function saveReviewSenseSelection() {
    if (!currentFavorite || reviewSenseDraft.length === 0) return;
    saveFavorites(
      favorites.map((favorite) =>
        favorite.word === currentFavorite.word
          ? {
              ...favorite,
              reviewSenseKeys: reviewSenseDraft.slice(0, MAX_REVIEW_SENSES),
            }
          : favorite,
      ),
    );
    setReviewSensePickerOpen(false);
    setReviewFlipped(false);
  }

  function saveKnowledgePoint() {
    if (!currentFavorite) return;
    const knowledgePoint = knowledgeDraft
      .trim()
      .slice(0, MAX_KNOWLEDGE_POINT_LENGTH);
    saveFavorites(
      favorites.map((favorite) =>
        favorite.word === currentFavorite.word
          ? { ...favorite, knowledgePoint: knowledgePoint || undefined }
          : favorite,
      ),
    );
  }

  async function startTest(mode: TestMode = "ordinary") {
    if (isPreparingTest) return;
    setTestMode(mode);
    setIsPreparingTest(true);
    try {
      const refreshedFavorites = [...favorites];
      for (
        let start = 0;
        start < refreshedFavorites.length;
        start += FAVORITE_REFRESH_BATCH_SIZE
      ) {
        const refreshedBatch = await Promise.all(
          refreshedFavorites
            .slice(start, start + FAVORITE_REFRESH_BATCH_SIZE)
            .map(refreshFavoriteFromLexicon),
        );
        refreshedFavorites.splice(start, refreshedBatch.length, ...refreshedBatch);
      }
      saveFavorites(refreshedFavorites);
      const eligibleFavorites = refreshedFavorites
        .filter(
          (favorite) =>
            (mode === "review" ? isMastered(favorite) : !isMastered(favorite)) &&
            getSelectedReviewSenses(favorite).length > 0,
        )
        .map((favorite) => favorite.word);
      const queue = shuffleWords(eligibleFavorites).slice(
        0,
        mode === "review" ? 10 : undefined,
      );
      const skippedCount =
        mode === "ordinary"
          ? refreshedFavorites.filter(
              (favorite) =>
                !isMastered(favorite) &&
                getSelectedReviewSenses(favorite).length === 0,
            ).length
          : 0;
      const savedSession = readTestSession(mode);
      const eligibleWords = new Set(eligibleFavorites);
      const resumedQueue = savedSession?.queue.filter((word) =>
        eligibleWords.has(word),
      );
      const savedCurrentWord = savedSession?.queue[savedSession.index];
      const resumedIndex = savedCurrentWord
        ? resumedQueue?.indexOf(savedCurrentWord) ?? -1
        : -1;
      const canResume = Boolean(
        savedSession && resumedQueue?.length && resumedIndex >= 0,
      );
      const nextQueue = canResume ? resumedQueue! : queue;
      setTestQueue(nextQueue);
      setTestSkippedCount(
        canResume ? savedSession!.skippedCount : skippedCount,
      );
      setTestIndex(canResume ? resumedIndex : 0);
      setTestFlipped(canResume ? savedSession!.flipped : false);
      setTestResults(
        canResume ? savedSession!.results : { ...EMPTY_TEST_STATS },
      );
      setTestFinished(nextQueue.length === 0);
      setEditingTestSenseKey(null);
      setAddingTestSenseKey(null);
      setTestSenseDraft("");
      if (!canResume && nextQueue.length === 0) {
        window.localStorage.removeItem(TEST_SESSION_STORAGE_KEYS[mode]);
      }
      setTestModeOpen(true);
      setFavoritesOpen(false);
    } finally {
      setIsPreparingTest(false);
    }
  }

  function answerTest(choice: TestChoice) {
    if (!testFavorite) return;
    setTestResults((results) => ({
      ...results,
      [choice]: results[choice] + 1,
    }));
    if (testMode === "ordinary" || choice !== "remembered") {
      saveFavorites(
        favorites.map((favorite) => {
          if (favorite.word !== testFavorite.word) return favorite;
          const currentStats = favorite.testStats ?? EMPTY_TEST_STATS;
          return {
            ...favorite,
            testStats:
              testMode === "review"
                ? {
                    ...currentStats,
                    remembered: 0,
                    [choice]: currentStats[choice] + 1,
                  }
                : {
                    ...currentStats,
                    [choice]: currentStats[choice] + 1,
                  },
          };
        }),
      );
    }
    advanceTestCard();
  }

  function advanceTestCard() {
    if (testIndex + 1 >= testQueue.length) {
      setTestFinished(true);
      setEditingTestSenseKey(null);
      setAddingTestSenseKey(null);
      window.localStorage.removeItem(TEST_SESSION_STORAGE_KEYS[testMode]);
    } else {
      setTestIndex((current) => current + 1);
      setTestFlipped(false);
      setEditingTestSenseKey(null);
      setAddingTestSenseKey(null);
      setTestSenseDraft("");
    }
  }

  function skipTestWord() {
    advanceTestCard();
  }

  function testSenseEditorKey(sense: PersonalizedDisplaySense) {
    return `${sense.personalizationKey}:${sense.personalizationIndex}`;
  }

  function beginEditingTestSense(sense: PersonalizedDisplaySense) {
    setAddingTestSenseKey(null);
    setEditingTestSenseKey(testSenseEditorKey(sense));
    setTestSenseDraft(sense.translation);
  }

  function cancelEditingTestSense() {
    setEditingTestSenseKey(null);
    setAddingTestSenseKey(null);
    setTestSenseDraft("");
  }

  function saveTestSenseLines(
    sourceSense: DictionarySense,
    nextLines: string[],
  ) {
    if (!testFavorite) return;
    const key = personalizedTranslationKey(sourceSense);
    saveFavorites(
      favorites.map((favorite) =>
        favorite.word === testFavorite.word
          ? {
              ...favorite,
              personalizedSenseLines: {
                ...favorite.personalizedSenseLines,
                [key]: nextLines,
              },
            }
          : favorite,
      ),
    );
  }

  function savePersonalizedTestSense(sense: PersonalizedDisplaySense) {
    if (!testFavorite) return;
    const personalizedTranslation = cleanChineseTranslation(testSenseDraft).slice(
      0,
      MAX_PERSONALIZED_TRANSLATION_LENGTH,
    );
    if (!personalizedTranslation) {
      cancelEditingTestSense();
      return;
    }
    const nextLines = getPersonalizedSenseTranslations(testFavorite, sense);
    nextLines[sense.personalizationIndex] = personalizedTranslation;
    saveTestSenseLines(sense, nextLines);
    cancelEditingTestSense();
  }

  function deletePersonalizedTestSense(sense: PersonalizedDisplaySense) {
    if (!testFavorite) return;
    const nextLines = getPersonalizedSenseTranslations(testFavorite, sense);
    nextLines.splice(sense.personalizationIndex, 1);
    saveTestSenseLines(sense, nextLines);
    cancelEditingTestSense();
  }

  function beginAddingTestSense(sourceSense: DictionarySense) {
    setEditingTestSenseKey(null);
    setAddingTestSenseKey(personalizedTranslationKey(sourceSense));
    setTestSenseDraft("");
  }

  function saveAddedTestSense(sourceSense: DictionarySense) {
    if (!testFavorite) return;
    const personalizedTranslation = cleanChineseTranslation(testSenseDraft).slice(
      0,
      MAX_PERSONALIZED_TRANSLATION_LENGTH,
    );
    if (!personalizedTranslation) {
      cancelEditingTestSense();
      return;
    }
    const nextLines = getPersonalizedSenseTranslations(
      testFavorite,
      sourceSense,
    );
    saveTestSenseLines(sourceSense, [...nextLines, personalizedTranslation]);
    cancelEditingTestSense();
  }

  function navigateReviewedFavorite(direction: "previous" | "next") {
    const target =
      direction === "previous"
        ? previousReviewedFavorite
        : nextReviewedFavorite;
    if (target) reviewFavorite(target.word);
  }

  function toggleFavoritePinned(word: string) {
    saveFavorites(
      favorites.map((favorite) =>
        favorite.word === word
          ? { ...favorite, pinned: !favorite.pinned }
          : favorite,
      ),
    );
    setOpenFavoriteActions(null);
    setFavoriteSwipeOffset(null);
  }

  function handleFavoritePointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    word: string,
  ) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (openFavoriteActions && openFavoriteActions !== word) {
      setOpenFavoriteActions(null);
    }
    const baseOffset =
      openFavoriteActions === word ? -FAVORITE_ACTIONS_WIDTH : 0;
    favoriteSwipeConsumed.current = false;
    favoriteSwipeRef.current = {
      word,
      startX: event.clientX,
      baseOffset,
      offset: baseOffset,
      moved: false,
    };
    setFavoriteSwipeOffset({ word, offset: baseOffset });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleFavoritePointerMove(
    event: ReactPointerEvent<HTMLButtonElement>,
    word: string,
  ) {
    const gesture = favoriteSwipeRef.current;
    if (!gesture || gesture.word !== word) return;
    const delta = event.clientX - gesture.startX;
    const nextOffset = Math.max(
      -FAVORITE_ACTIONS_WIDTH,
      Math.min(0, gesture.baseOffset + delta),
    );
    gesture.offset = nextOffset;
    if (Math.abs(delta) > 7) gesture.moved = true;
    setFavoriteSwipeOffset({ word, offset: nextOffset });
  }

  function finishFavoriteSwipe(word: string) {
    const gesture = favoriteSwipeRef.current;
    if (!gesture || gesture.word !== word) return;
    favoriteSwipeConsumed.current = gesture.moved;
    setOpenFavoriteActions(
      gesture.offset <= -FAVORITE_ACTIONS_WIDTH / 2 ? word : null,
    );
    setFavoriteSwipeOffset(null);
    favoriteSwipeRef.current = null;
  }

  function handleFavoriteReviewClick(word: string) {
    if (favoriteSwipeConsumed.current) {
      favoriteSwipeConsumed.current = false;
      return;
    }
    if (openFavoriteActions === word) {
      setOpenFavoriteActions(null);
      return;
    }
    reviewFavorite(word);
  }

  function handleFavoriteReviewKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    word: string,
  ) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setOpenFavoriteActions(word);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setOpenFavoriteActions(null);
    }
  }

  async function refreshSenses() {
    if (!canRefreshSenses || isRefreshingSenses) return;
    const nextBatchIndex = (activeSenseBatchIndex + 1) % senseBatchCount;
    const nextBatch = getSenseBatch(activeSenseCandidates, nextBatchIndex);
    const currentRequest = ++requestId.current;
    setIsRefreshingSenses(true);

    try {
      const nextSenses = await translateSenseCandidates(nextBatch);
      if (currentRequest !== requestId.current) return;
      setRemoteSenses(nextSenses);
      setSenseBatchIndex(nextBatchIndex);
      if (isFavorite) {
        saveFavorites(
          favorites.map((favorite) =>
            favorite.word === normalized
              ? {
                  ...favorite,
                  senses: nextSenses,
                  senseCandidates: activeSenseCandidates,
                  senseBatchIndex: nextBatchIndex,
                }
              : favorite,
          ),
        );
      }
    } finally {
      if (currentRequest === requestId.current) {
        setIsRefreshingSenses(false);
      }
    }
  }

  function moveFavoriteSense(fromIndex: number, toIndex: number) {
    if (!isFavorite || fromIndex === toIndex) return;
    const nextSenses = [...entry.senses];
    const [movedSense] = nextSenses.splice(fromIndex, 1);
    if (!movedSense) return;
    nextSenses.splice(toIndex, 0, movedSense);
    saveFavorites(
      favorites.map((favorite) =>
        favorite.word === normalized
          ? { ...favorite, senses: nextSenses }
          : favorite,
      ),
    );
    setRemoteSenses(nextSenses);
  }

  function handleSenseDragStart(
    event: ReactDragEvent<HTMLElement>,
    index: number,
  ) {
    if (!isFavorite) {
      event.preventDefault();
      return;
    }
    setDraggedSenseIndex(index);
    setDragOverSenseIndex(index);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(index));
  }

  function handleSenseDrop(
    event: ReactDragEvent<HTMLElement>,
    targetIndex: number,
  ) {
    event.preventDefault();
    const sourceIndex =
      draggedSenseIndex ??
      Number.parseInt(event.dataTransfer.getData("text/plain"), 10);
    if (Number.isInteger(sourceIndex)) {
      moveFavoriteSense(sourceIndex, targetIndex);
    }
    setDraggedSenseIndex(null);
    setDragOverSenseIndex(null);
  }

  function handleSenseOrderKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const nextIndex =
      event.key === "ArrowUp"
        ? Math.max(0, index - 1)
        : Math.min(entry.senses.length - 1, index + 1);
    moveFavoriteSense(index, nextIndex);
  }

  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#" aria-label="LexiScope 首页">
          <span className="brand-mark">L.</span>
          <span>
            <strong>LexiScope</strong>
            <small>专业英语随身词典</small>
          </span>
        </a>
        <div className="header-actions">
          <div className="header-note">
            <span className="pulse" aria-hidden="true" />
            英译中 · 三大学科语境
          </div>
          <button
            className="test-button"
            type="button"
            onClick={() => startTest("ordinary")}
            disabled={favorites.length === 0 || isPreparingTest}
          >
            {isPreparingTest ? "同步中" : "测试"}
            <small>{remainingTestCount}</small>
          </button>
          <button className="favorites-button" type="button" onClick={() => setFavoritesOpen(true)}>
            <span aria-hidden="true">★</span>
            收藏夹
            <small>{favorites.length}</small>
          </button>
        </div>
      </header>

      <section className="hero">
        <p className="eyebrow">LEARN A WORD IN CONTEXT</p>
        <h1>
          不只翻译一个表达，
          <br />
          更要理解它的<span>专业语境。</span>
        </h1>
        <p className="hero-copy">
          <span>输入英语单词或短语，即时获取中文释义，</span>
          <span>并在数据科学、计算机科学与应用数学中真正理解它。</span>
        </p>

        <div className="search-shell">
          <label htmlFor="word-input">输入英语单词或短语</label>
          <div className="input-row">
            <span className="search-icon" aria-hidden="true" />
            <input
              ref={wordInputRef}
              id="word-input"
              value={input}
              onChange={(event) =>
                enterWordManually(
                  event.target.value.replace(/[^\p{Script=Latin}\s'’-]/gu, ""),
                )
              }
              placeholder="例如：algorithm 或 crude hack"
              autoComplete="off"
              spellCheck="false"
              aria-describedby="search-help"
            />
            {input && (
              <button className="clear-button" type="button" onClick={clearWordInput} aria-label="清空输入">
                ×
              </button>
            )}
          </div>
          <div className="search-footer">
            <p id="search-help">
              {status === "loading" ? "正在查询 LexiScope 词库…" : status === "error" ? "词库暂未收录，或数据库暂时不可用" : "输入后自动查询，无需按回车"}
            </p>
            <div className="suggestions" aria-label="推荐词汇与短语">
              {suggestions.map((word) => (
                <button
                  type="button"
                  key={word}
                  className={normalized === word ? "active" : ""}
                  onClick={() => enterWordManually(word)}
                >
                  {word}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {reviewedFavoriteIndex >= 0 && currentFavorite && (
        <section className="result-section review-mode" aria-live="polite">
          <div className="review-mode-heading">
            <div>
              <p className="section-label">REVIEW MODE</p>
              <h2>复习模式</h2>
              <p>
                第 {reviewedFavoriteIndex + 1} / {sortedFavorites.length} 个 ·
                点击任意卡片，两张卡会同时翻转
              </p>
            </div>
            <div className="review-mode-actions">
              <button type="button" onClick={openReviewSensePicker}>
                调整背面释义
              </button>
              <button type="button" onClick={exitReviewMode}>
                返回词典
              </button>
            </div>
          </div>

          <div className="review-card-grid">
            <button
              className={`study-card word-study-card ${reviewFlipped ? "is-flipped" : ""}`}
              type="button"
              onClick={() => setReviewFlipped((flipped) => !flipped)}
              aria-label={reviewFlipped ? "翻回英文单词正面" : "翻转并查看已选择的释义"}
            >
              <span className="study-card-inner">
                <span className="study-card-face study-card-front">
                  <strong>{currentFavorite.word}</strong>
                </span>
                <span className="study-card-face study-card-back">
                  <small>你选择的释义</small>
                  <span className="review-meaning-list">
                    {reviewSenses.map((sense) => (
                      <span key={senseKey(sense)}>{sense.translation}</span>
                    ))}
                  </span>
                </span>
              </span>
            </button>

            <button
              className={`study-card knowledge-study-card ${reviewFlipped ? "is-flipped" : ""}`}
              type="button"
              onClick={() => setReviewFlipped((flipped) => !flipped)}
              aria-label={reviewFlipped ? "翻回空白知识点卡正面" : "翻转并查看术语知识点"}
            >
              <span className="study-card-inner">
                <span className="study-card-face study-card-front blank-card-front">
                  <span className="sr-only">术语知识点卡正面</span>
                </span>
                <span className="study-card-face study-card-back knowledge-card-back">
                  <small>术语知识点</small>
                  <span>
                    {currentFavorite.knowledgePoint || "尚未为这个单词添加知识点。"}
                  </span>
                </span>
              </span>
            </button>
          </div>
        </section>
      )}

      {normalized && reviewedFavoriteIndex < 0 ? (
        <section
          className={`result-section ${reviewedFavoriteIndex >= 0 ? "has-review-navigation" : ""}`}
          aria-live="polite"
          aria-busy={status === "loading"}
        >
          <div className="result-heading">
            <div>
              <p className="section-label">TRANSLATION</p>
              <div className="word-line">
                <h2>{normalized}</h2>
                <button
                  className={`favorite-toggle ${isFavorite ? "is-favorite" : ""}`}
                  type="button"
                  onClick={toggleFavorite}
                  disabled={status !== "ready"}
                  aria-pressed={isFavorite}
                  aria-label={isFavorite ? `取消收藏 ${normalized}` : `收藏 ${normalized}`}
                  title={isFavorite ? "取消收藏" : "收藏这个释义"}
                >
                  <span aria-hidden="true">{isFavorite ? "★" : "☆"}</span>
                </button>
              </div>
              <p className="part-of-speech">
                {entry.senses.length} 个义项 · {entry.level}
              </p>
            </div>
            <div className={`translation-block ${status === "loading" ? "is-loading" : ""}`}>
              <span>中文释义</span>
              <strong>{entry.translation}</strong>
            </div>
          </div>

          <section className="sense-section" aria-labelledby="sense-title">
            <div className="sense-section-heading">
              <div>
                <p className="section-label">MEANINGS &amp; SENSES</p>
                <h3 id="sense-title">多义项释义</h3>
              </div>
              <span className="dictionary-source-badge">
                {localEntry ? "内置稳定词条" : "LexiScope 后端词库"}
              </span>
            </div>
            <p className="sense-source-note">
              {localEntry
                ? isPhrase
                  ? "该短语保存在网站的内置词库中，不依赖牛津链接或临时网络请求。"
                  : "该词条保存在网站的内置词库中，可离线稳定显示中文释义。"
                : "释义来自 LexiScope 自己的后端数据库；词库由开放许可的英汉 WordNet 数据和经过审核的补充词条构建，不再实时访问牛津或临时翻译服务。"}
            </p>
            {(canRefreshSenses || isFavorite) && (
              <div className="sense-tools">
                {canRefreshSenses && (
                  <button
                    className="sense-refresh-button"
                    type="button"
                    onClick={() => void refreshSenses()}
                    disabled={isRefreshingSenses}
                    aria-label="刷新并显示另一批释义"
                    title="当前词条还有其他义项，点击换一批"
                  >
                    <span aria-hidden="true">↻</span>
                    {isRefreshingSenses ? "正在刷新" : "换一批释义"}
                    <small>
                      {activeSenseBatchIndex + 1} / {senseBatchCount}
                    </small>
                  </button>
                )}
                {isFavorite && (
                  <p className="sense-order-note">
                    <span aria-hidden="true">⋮⋮</span>
                    已收藏：拖动释义卡片可调整顺序
                  </p>
                )}
              </div>
            )}
            <div className="sense-list">
              {entry.senses.map((sense, index) => (
                <article
                  className={[
                    "sense-item",
                    isFavorite ? "is-draggable" : "",
                    draggedSenseIndex === index ? "is-dragging" : "",
                    dragOverSenseIndex === index && draggedSenseIndex !== index
                      ? "is-drag-over"
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  key={`${sense.partOfSpeech}-${sense.translation}-${sense.explanation}`}
                  draggable={isFavorite}
                  onDragStart={(event) => handleSenseDragStart(event, index)}
                  onDragOver={(event) => {
                    if (!isFavorite) return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    setDragOverSenseIndex(index);
                  }}
                  onDrop={(event) => handleSenseDrop(event, index)}
                  onDragEnd={() => {
                    setDraggedSenseIndex(null);
                    setDragOverSenseIndex(null);
                  }}
                >
                  <div className="sense-index-column">
                    <span className="sense-number">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    {isFavorite && (
                      <button
                        className="sense-drag-handle"
                        type="button"
                        onKeyDown={(event) =>
                          handleSenseOrderKeyDown(event, index)
                        }
                        aria-label={`移动第 ${index + 1} 条释义；使用上下方向键调整`}
                        title="拖动，或使用上下方向键调整顺序"
                      >
                        ⋮⋮
                      </button>
                    )}
                  </div>
                  <div>
                    <div className="sense-meta">
                      <strong>{sense.partOfSpeech}</strong>
                      {sense.label && <small>{sense.label}</small>}
                    </div>
                    <h4>{sense.translation}</h4>
                    <p>{renderSenseExplanation(sense)}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="knowledge-editor" aria-labelledby="knowledge-editor-title">
            <div className="knowledge-editor-heading">
              <div>
                <span>术语知识点</span>
                <h3 id="knowledge-editor-title">添加自己的理解</h3>
              </div>
              <small>{entry.level}</small>
            </div>
            <p>
              收藏单词后，可添加一条相关知识点；它会作为复习模式中的第二张卡保存到单词本。
            </p>
            <textarea
              value={knowledgeDraft}
              onChange={(event) => setKnowledgeDraft(event.target.value)}
              disabled={!isFavorite}
              maxLength={MAX_KNOWLEDGE_POINT_LENGTH}
              placeholder={
                isFavorite
                  ? "例如：流形在每个局部区域都类似欧几里得空间。"
                  : "请先收藏这个单词，再添加知识点。"
              }
              aria-label={`为 ${normalized} 添加术语知识点`}
            />
            <div className="knowledge-editor-actions">
              <span>
                {isFavorite
                  ? `${knowledgeDraft.length} / ${MAX_KNOWLEDGE_POINT_LENGTH}`
                  : "收藏后可编辑"}
              </span>
              {currentFavorite?.knowledgePoint && (
                <button
                  type="button"
                  className="knowledge-clear-button"
                  onClick={() => {
                    setKnowledgeDraft("");
                    saveFavorites(
                      favorites.map((favorite) =>
                        favorite.word === normalized
                          ? { ...favorite, knowledgePoint: undefined }
                          : favorite,
                      ),
                    );
                  }}
                >
                  清除
                </button>
              )}
              <button
                type="button"
                onClick={saveKnowledgePoint}
                disabled={!isFavorite}
              >
                保存到复习卡
              </button>
            </div>
            {storageMessage && <p className="storage-error">{storageMessage}</p>}
          </section>
        </section>
      ) : !normalized ? (
        <section className="empty-state" aria-live="polite">
          <span>Aa</span>
          <h2>从一个单词开始</h2>
          <p>在上方输入框写下你今天想学的英语单词。</p>
        </section>
      ) : null}

      <footer>
        <p>LexiScope · 让专业英语有语境</p>
        <p>内置词条优先 · LexiScope 后端词库 · 开放许可数据与审核补充词条</p>
        <p className="source-attribution">
          英文义项基于 Princeton WordNet 3.0；中文词义主要来自{" "}
          <a href="https://bond-lab.github.io/cow/" target="_blank" rel="noreferrer">
            Chinese Open Wordnet 2.0
          </a>
          （Francis Bond、Shan Wang），缺词由{" "}
          <a href="https://freedict.org/downloads/" target="_blank" rel="noreferrer">
            FreeDict English-Chinese
          </a>
          （CC BY-SA 3.0）补充，计算机与数据库术语再由{" "}
          <a href="https://github.com/skywind3000/ECDICT" target="_blank" rel="noreferrer">
            ECDICT
          </a>
          和经过审核的数据库术语表补足。{" "}
          <a href="/THIRD_PARTY_NOTICES.txt" target="_blank" rel="noreferrer">
            完整许可
          </a>
        </p>
      </footer>

      {reviewedFavoriteIndex >= 0 && (
        <nav className="review-navigation" aria-label="收藏词复习导航">
          <button
            type="button"
            onClick={() => navigateReviewedFavorite("previous")}
            disabled={!previousReviewedFavorite}
            aria-label={
              previousReviewedFavorite
                ? `复习上一个单词：${previousReviewedFavorite.word}`
                : "已经是收藏夹中的第一个单词"
            }
            title={
              previousReviewedFavorite
                ? `上一个：${previousReviewedFavorite.word}`
                : "已经是第一个单词"
            }
          >
            <span aria-hidden="true">↑</span>
          </button>
          <button
            type="button"
            onClick={() => navigateReviewedFavorite("next")}
            disabled={!nextReviewedFavorite}
            aria-label={
              nextReviewedFavorite
                ? `复习下一个单词：${nextReviewedFavorite.word}`
                : "已经是收藏夹中的最后一个单词"
            }
            title={
              nextReviewedFavorite
                ? `下一个：${nextReviewedFavorite.word}`
                : "已经是最后一个单词"
            }
          >
            <span aria-hidden="true">↓</span>
          </button>
        </nav>
      )}

      {reviewSensePickerOpen && currentFavorite && (
        <div className="modal-layer" role="presentation">
          <div
            className="sense-picker-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sense-picker-title"
          >
            <p className="section-label">REVIEW SETUP</p>
            <h2 id="sense-picker-title">选择卡片背面的释义</h2>
            <p>
              首次使用复习模式时，请选择 1–{MAX_REVIEW_SENSES} 条。选择会保存在这个单词中，之后仍可调整。
            </p>
            <div className="sense-picker-list">
              {getSelectableReviewSenses(currentFavorite).map((sense) => {
                const key = senseKey(sense);
                const checked = reviewSenseDraft.includes(key);
                return (
                  <label key={key} className={checked ? "is-selected" : ""}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!checked && reviewSenseDraft.length >= MAX_REVIEW_SENSES}
                      onChange={() => toggleReviewSense(key)}
                    />
                    <span>
                      <strong>{compactCardTranslation(sense.translation)}</strong>
                      <small>{sense.partOfSpeech}</small>
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="sense-picker-footer">
              <span>已选择 {reviewSenseDraft.length} / {MAX_REVIEW_SENSES}</span>
              {Boolean(currentFavorite.reviewSenseKeys?.length) && (
                <button type="button" onClick={() => setReviewSensePickerOpen(false)}>
                  取消
                </button>
              )}
              <button
                className="primary"
                type="button"
                onClick={saveReviewSenseSelection}
                disabled={reviewSenseDraft.length === 0}
              >
                保存并开始复习
              </button>
            </div>
          </div>
        </div>
      )}

      {testModeOpen && (
        <div className="modal-layer test-layer" role="presentation">
          <button
            className="modal-backdrop"
            type="button"
            onClick={() => setTestModeOpen(false)}
            aria-label="退出测试"
          />
          <section
            className="test-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="test-title"
          >
            <div className="test-dialog-header">
              <div>
                <p className="section-label">
                  {testMode === "review" ? "REVIEW TEST" : "WORD TEST"}
                </p>
                <h2 id="test-title">
                  {testMode === "review" ? "复习测试" : "单词测试"}
                </h2>
              </div>
              <button type="button" onClick={() => setTestModeOpen(false)} aria-label="退出测试">
                ×
              </button>
            </div>

            {testFinished || !testFavorite ? (
              <div className="test-finished">
                <span aria-hidden="true">✓</span>
                <h3>
                  {testQueue.length === 0
                    ? testMode === "review"
                      ? "暂无可复习单词"
                      : "暂无待测试单词"
                    : testMode === "review"
                      ? "本轮复习完成"
                      : "本轮测试完成"}
                </h3>
                <p>
                  {testQueue.length === 0 && testMode === "review"
                    ? "普通测试中选择“我记住了”累计达到 3 次后，单词会进入复习测试。"
                    : testMode === "review"
                      ? "保持记住的单词仍为已掌握；标记为不熟悉或不记得的单词已重新放回普通测试。"
                      : testSkippedCount > 0
                    ? `有 ${testSkippedCount} 个收藏词暂无可靠中文释义，本轮已自动跳过；其余单词已完成。`
                    : "选择“我记住了”累计达到 3 次的单词已经标绿，并从今后的测试集中移除。"}
                </p>
                {testQueue.length > 0 && (
                  <div className="test-session-results" aria-label="本次测试结果">
                    <article className="remembered">
                      <span>记住</span>
                      <strong>{testResults.remembered}</strong>
                      <small>个</small>
                    </article>
                    <article className="partial">
                      <span>部分词义记住</span>
                      <strong>{testResults.partial}</strong>
                      <small>个</small>
                    </article>
                    <article className="forgotten">
                      <span>完全没记住</span>
                      <strong>{testResults.forgotten}</strong>
                      <small>个</small>
                    </article>
                  </div>
                )}
                <button type="button" onClick={() => setTestModeOpen(false)}>
                  返回单词本
                </button>
              </div>
            ) : (
              <>
                <div className="test-progress">
                  <span>
                    第 {testIndex + 1} / {testQueue.length} 题
                    {testSkippedCount > 0 && ` · 已跳过 ${testSkippedCount} 个缺失释义`}
                  </span>
                  <span className="test-progress-actions">
                    <strong>{testFavorite.word}</strong>
                    <button type="button" onClick={skipTestWord}>
                      跳过
                    </button>
                  </span>
                </div>
                <div
                  className={`test-flashcard ${testFlipped ? "is-flipped" : ""}`}
                  role="button"
                  tabIndex={0}
                  onClick={(event) => {
                    const target = event.target as HTMLElement;
                    if (target.closest("[data-editable-meaning]")) return;
                    setTestFlipped((flipped) => !flipped);
                  }}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter") {
                      event.preventDefault();
                      setTestFlipped((flipped) => !flipped);
                    }
                  }}
                  aria-label={testFlipped ? "翻回英文单词" : "翻转并查看答案"}
                >
                  <span className="study-card-inner">
                    <span className="study-card-face study-card-front">
                      <strong>{testFavorite.word}</strong>
                      <small>点击或按空格键翻转查看答案</small>
                    </span>
                    <span className="study-card-face study-card-back">
                      <small>中文释义</small>
                      <span className="review-meaning-list test-meaning-groups">
                        {testSenseGroups.map((group) => (
                          <span className="test-meaning-group" key={group.partOfSpeech}>
                            <strong>{group.partOfSpeech}</strong>
                            <span>
                              {group.senses.map((sense) => {
                                const editorKey = testSenseEditorKey(sense);
                                const isEditing = editingTestSenseKey === editorKey;
                                return (
                                  <span
                                    className="test-editable-meaning"
                                    data-editable-meaning
                                    key={editorKey}
                                    onClick={(event) => event.stopPropagation()}
                                  >
                                    {isEditing ? (
                                      <span className="test-meaning-editor">
                                        <textarea
                                          autoFocus
                                          value={testSenseDraft}
                                          maxLength={MAX_PERSONALIZED_TRANSLATION_LENGTH}
                                          aria-label={`修改 ${testFavorite.word} 的个人释义`}
                                          onChange={(event) => setTestSenseDraft(event.target.value)}
                                          onClick={(event) => event.stopPropagation()}
                                          onDoubleClick={(event) => event.stopPropagation()}
                                          onKeyDown={(event) => {
                                            event.stopPropagation();
                                            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                                              event.preventDefault();
                                              savePersonalizedTestSense(sense);
                                            } else if (event.key === "Escape") {
                                              event.preventDefault();
                                              cancelEditingTestSense();
                                            }
                                          }}
                                        />
                                        <span>
                                          <small>{testSenseDraft.length} / {MAX_PERSONALIZED_TRANSLATION_LENGTH}</small>
                                          <button type="button" onClick={() => savePersonalizedTestSense(sense)}>保存</button>
                                          <button type="button" onClick={cancelEditingTestSense}>取消</button>
                                        </span>
                                      </span>
                                    ) : (
                                      <>
                                        <button
                                          className="test-meaning-text"
                                          type="button"
                                          onDoubleClick={(event) => {
                                            event.stopPropagation();
                                            beginEditingTestSense(sense);
                                          }}
                                          title="双击修改个人释义"
                                        >
                                          {sense.translation}
                                        </button>
                                        <button
                                          className="test-meaning-delete"
                                          type="button"
                                          onClick={(event) => {
                                            event.stopPropagation();
                                            deletePersonalizedTestSense(sense);
                                          }}
                                          aria-label={`删除释义：${sense.translation}`}
                                        >
                                          删除
                                        </button>
                                      </>
                                    )}
                                  </span>
                                );
                              })}
                              {addingTestSenseKey === personalizedTranslationKey(group.sourceSense) ? (
                                <span className="test-meaning-editor test-meaning-adder" data-editable-meaning>
                                  <textarea
                                    autoFocus
                                    value={testSenseDraft}
                                    maxLength={MAX_PERSONALIZED_TRANSLATION_LENGTH}
                                    aria-label={`为 ${testFavorite.word} 添加${group.partOfSpeech}释义`}
                                    placeholder="输入新的中文释义"
                                    onChange={(event) => setTestSenseDraft(event.target.value)}
                                    onClick={(event) => event.stopPropagation()}
                                    onKeyDown={(event) => {
                                      event.stopPropagation();
                                      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                                        event.preventDefault();
                                        saveAddedTestSense(group.sourceSense);
                                      } else if (event.key === "Escape") {
                                        event.preventDefault();
                                        cancelEditingTestSense();
                                      }
                                    }}
                                  />
                                  <span>
                                    <small>{testSenseDraft.length} / {MAX_PERSONALIZED_TRANSLATION_LENGTH}</small>
                                    <button type="button" onClick={() => saveAddedTestSense(group.sourceSense)}>添加</button>
                                    <button type="button" onClick={cancelEditingTestSense}>取消</button>
                                  </span>
                                </span>
                              ) : (
                                <button
                                  className="test-meaning-add"
                                  type="button"
                                  data-editable-meaning
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    beginAddingTestSense(group.sourceSense);
                                  }}
                                >
                                  ＋ 添加一行释义
                                </button>
                              )}
                            </span>
                          </span>
                        ))}
                      </span>
                      <small className="test-edit-hint">双击可修改；也可添加或删除整行，仅影响个人收藏</small>
                      {testFavorite.knowledgePoint && (
                        <em>{testFavorite.knowledgePoint}</em>
                      )}
                    </span>
                  </span>
                </div>

                <div
                  className={`test-answer-area ${testFlipped ? "is-visible" : ""}`}
                  aria-hidden={!testFlipped}
                >
                  <h3>你记住这个单词的意思了吗？</h3>
                  <small className="test-shortcut-hint">快捷键：空格键翻面</small>
                  <div className="test-choice-grid">
                    <button
                      type="button"
                      onClick={() => answerTest("remembered")}
                      disabled={!testFlipped}
                    >
                      我记住了！😄
                    </button>
                    <button
                      type="button"
                      onClick={() => answerTest("partial")}
                      disabled={!testFlipped}
                    >
                      有几个意思我还不熟悉😵‍💫
                    </button>
                    <button
                      type="button"
                      onClick={() => answerTest("forgotten")}
                      disabled={!testFlipped}
                    >
                      什么意思？我完全不记得了😭
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {favoritesOpen && (
        <div className="favorites-layer" role="presentation">
          <button
            className="favorites-backdrop"
            type="button"
            onClick={() => {
              setFavoritesOpen(false);
              setOpenFavoriteActions(null);
            }}
            aria-label="关闭收藏夹"
          />
          <aside className="favorites-panel" role="dialog" aria-modal="true" aria-labelledby="favorites-title">
            <div className="favorites-panel-header">
              <div>
                <p className="section-label">YOUR WORDS</p>
                <h2 id="favorites-title">收藏夹</h2>
              </div>
              <button
                className="panel-close"
                type="button"
                onClick={() => {
                  setFavoritesOpen(false);
                  setOpenFavoriteActions(null);
                }}
                aria-label="关闭收藏夹"
              >
                ×
              </button>
            </div>

            <div className="favorites-search">
              <label htmlFor="favorites-search-input">查找收藏词</label>
              <span>
                <input
                  id="favorites-search-input"
                  type="search"
                  value={favoriteQuery}
                  placeholder="输入英文单词或中文释义"
                  onChange={(event) => setFavoriteQuery(event.target.value)}
                />
              </span>
            </div>

            <div className="favorites-toolbar">
              <p>
                {favoriteQuery ? (
                  <>找到 <strong>{visibleFavorites.length}</strong> / {favorites.length} 个单词</>
                ) : (
                  <>共 <strong>{favorites.length}</strong> 个单词</>
                )}
                <small> · {(storageBytes / 1024).toFixed(1)} KB 本机数据</small>
              </p>
              <div className="sort-control" aria-label="收藏夹排序方式">
                <button
                  type="button"
                  className={favoriteSort === "alphabetical" ? "active" : ""}
                  onClick={() => setFavoriteSort("alphabetical")}
                >
                  A–Z 首字母
                </button>
                <button
                  type="button"
                  className={favoriteSort === "recent" ? "active" : ""}
                  onClick={() => setFavoriteSort("recent")}
                >
                  收藏时间
                </button>
              </div>
            </div>

            <section className="notebook-tools" aria-label="单词本学习工具">
              <button
                type="button"
                onClick={() => startTest("ordinary")}
                disabled={favorites.length === 0 || isPreparingTest}
              >
                <strong>
                  {isPreparingTest && testMode === "ordinary"
                    ? "正在同步释义"
                    : "开始测试"}
                </strong>
                <span>
                  {isPreparingTest && testMode === "ordinary"
                    ? "完成后自动进入测试"
                    : `${remainingTestCount} 个待掌握单词`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => startTest("review")}
                disabled={masteredTestCount === 0 || isPreparingTest}
              >
                <strong>
                  {isPreparingTest && testMode === "review"
                    ? "正在准备复习"
                    : "复习测试"}
                </strong>
                <span>
                  {isPreparingTest && testMode === "review"
                    ? "完成后自动进入复习"
                    : `从 ${masteredTestCount} 个已掌握单词中抽取最多 10 个`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTestLibraryOpen((open) => !open)}
                aria-expanded={testLibraryOpen}
              >
                <strong>测试记录</strong>
                <span>查看每个选项的累计次数</span>
              </button>
            </section>

            {testLibraryOpen && (
              <section className="test-library" aria-labelledby="test-library-title">
                <div>
                  <h3 id="test-library-title">测试记录库</h3>
                  <small>数据保存在当前浏览器的单词本中</small>
                </div>
                {sortedFavorites.map((favorite) => {
                  const stats = favorite.testStats ?? EMPTY_TEST_STATS;
                  const totalAttempts =
                    stats.remembered + stats.partial + stats.forgotten;
                  return (
                    <article key={favorite.word}>
                      <header>
                        <strong>{favorite.word}</strong>
                        {isMastered(favorite) && <span>已掌握</span>}
                      </header>
                      <div className="test-stat-chart">
                        {(
                          [
                            ["remembered", "我记住了！😄"],
                            ["partial", "有几个意思不熟悉😵‍💫"],
                            ["forgotten", "完全不记得😭"],
                          ] as const
                        ).map(([choice, label]) => (
                          <div className={`test-stat-row ${choice}`} key={choice}>
                            <span>{label}</span>
                            <strong>{stats[choice]} 次</strong>
                            <span
                              className="test-stat-track"
                              role="meter"
                              aria-label={`${favorite.word}：${label}`}
                              aria-valuemin={0}
                              aria-valuemax={Math.max(totalAttempts, 1)}
                              aria-valuenow={stats[choice]}
                            >
                              <span
                                style={{
                                  width: `${
                                    totalAttempts > 0
                                      ? (stats[choice] / totalAttempts) * 100
                                      : 0
                                  }%`,
                                }}
                              />
                            </span>
                          </div>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </section>
            )}

            {storageMessage && <p className="storage-error">{storageMessage}</p>}

            {visibleFavorites.length ? (
              <div className="favorites-list" ref={favoritesListRef}>
                {visibleFavorites.map((favorite) => {
                  const isActionsOpen = openFavoriteActions === favorite.word;
                  const liveSwipeOffset =
                    favoriteSwipeOffset?.word === favorite.word
                      ? favoriteSwipeOffset.offset
                      : null;
                  const cardOffset =
                    liveSwipeOffset ??
                    (isActionsOpen ? -FAVORITE_ACTIONS_WIDTH : 0);

                  return (
                    <article
                      className={[
                        "favorite-item",
                        isActionsOpen ? "is-actions-open" : "",
                        liveSwipeOffset !== null ? "is-swiping" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      key={favorite.word}
                    >
                      <div
                        className="favorite-actions"
                        id={`favorite-actions-${favorite.word.replace(/[^a-z0-9]+/g, "-")}`}
                        aria-hidden={!isActionsOpen}
                      >
                        <button
                          className="favorite-pin-action"
                          type="button"
                          onClick={() => toggleFavoritePinned(favorite.word)}
                          tabIndex={isActionsOpen ? 0 : -1}
                          aria-label={
                            favorite.pinned
                              ? `取消置顶 ${favorite.word}`
                              : `置顶 ${favorite.word}`
                          }
                        >
                          <span aria-hidden="true">↑</span>
                          {favorite.pinned ? "取消置顶" : "置顶"}
                        </button>
                        <button
                          className="favorite-delete-action"
                          type="button"
                          onClick={() => deleteFavorite(favorite.word)}
                          tabIndex={isActionsOpen ? 0 : -1}
                          aria-label={`删除收藏 ${favorite.word}`}
                        >
                          <span aria-hidden="true">×</span>
                          删除
                        </button>
                      </div>
                      <button
                        className="favorite-review"
                        type="button"
                        style={{ transform: `translateX(${cardOffset}px)` }}
                        onPointerDown={(event) =>
                          handleFavoritePointerDown(event, favorite.word)
                        }
                        onPointerMove={(event) =>
                          handleFavoritePointerMove(event, favorite.word)
                        }
                        onPointerUp={() => finishFavoriteSwipe(favorite.word)}
                        onPointerCancel={() => finishFavoriteSwipe(favorite.word)}
                        onClick={() => handleFavoriteReviewClick(favorite.word)}
                        onKeyDown={(event) =>
                          handleFavoriteReviewKeyDown(event, favorite.word)
                        }
                        data-favorite-word={favorite.word}
                        aria-expanded={isActionsOpen}
                        aria-controls={`favorite-actions-${favorite.word.replace(/[^a-z0-9]+/g, "-")}`}
                        aria-label={`${favorite.word}，点击复习，手指或触控板左滑可置顶或删除`}
                      >
                        <span className="favorite-word-row">
                          <span className="favorite-word">{favorite.word}</span>
                          {favorite.pinned && (
                            <small className="favorite-pinned-badge">置顶</small>
                          )}
                          {isMastered(favorite) && (
                            <small className="favorite-mastered-badge">已掌握</small>
                          )}
                        </span>
                        <span className="favorite-translation">
                          {summarizeChineseMeanings(
                            favorite.translation,
                            getFavoriteDisplaySenses(favorite),
                          )}
                        </span>
                        <span className="review-count">
                          已复习 <strong>{favorite.reviewCount}</strong> 次
                          {favorite.knowledgePoint && <em> · 已添加术语知识点</em>}
                        </span>
                      </button>
                      <button
                        className="favorite-visible-delete"
                        type="button"
                        onClick={() => deleteFavorite(favorite.word)}
                        aria-label={`删除收藏 ${favorite.word}`}
                        title={`删除 ${favorite.word}`}
                      >
                        删除
                      </button>
                    </article>
                  );
                })}
              </div>
            ) : favorites.length ? (
              <div className="favorites-empty favorites-search-empty">
                <span aria-hidden="true">⌕</span>
                <h3>没有找到匹配的收藏词</h3>
                <p>可以尝试输入英文单词或中文释义中的其他字词。</p>
              </div>
            ) : (
              <div className="favorites-empty">
                <span aria-hidden="true">☆</span>
                <h3>还没有收藏单词</h3>
                <p>点击释义旁的星号，就能把单词加入这里。</p>
              </div>
            )}

            <p className="favorites-tip">
              点击词语进入双卡复习；左滑可置顶或删除。累计 3 次选择“我记住了”的单词会标绿并退出测试集。
            </p>
          </aside>
        </div>
      )}
    </main>
  );
}
