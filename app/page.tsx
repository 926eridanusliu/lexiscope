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
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

type DictionarySense = {
  partOfSpeech: string;
  label?: string;
  translation: string;
  explanation: string;
  emphasis?: string;
};

type RawDictionarySense = {
  partOfSpeech: string;
  label?: string;
  definition: string;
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
  oxfordUrl?: string;
};

type FavoriteWord = {
  word: string;
  translation: string;
  senses?: DictionarySense[];
  senseCandidates?: RawDictionarySense[];
  senseBatchIndex?: number;
  pinned?: boolean;
  savedAt: number;
  reviewCount: number;
};

type FavoriteSort = "alphabetical" | "recent";

type KnowledgeDomain = "math" | "computer";

type KnowledgeLink = {
  id: string;
  word: string;
  sourceName: string;
  page: number;
  domain: KnowledgeDomain;
  topic: string;
  excerpt: string;
  importedAt: number;
};

type DocumentReport = {
  name: string;
  pages: number;
  linkedWords: number;
  knowledgePoints: number;
  analyzedAt: number;
};

const FAVORITES_STORAGE_KEY = "lexiscope-favorites-v1";
const KNOWLEDGE_STORAGE_KEY = "lexiscope-pdf-knowledge-v1";
const DOCUMENT_REPORT_STORAGE_KEY = "lexiscope-document-report-v1";
const REMOTE_SENSE_BATCH_SIZE = 6;
const FAVORITE_ACTIONS_WIDTH = 148;
const MAX_PDF_SIZE_MB = 100;
const MAX_PDF_SIZE_BYTES = MAX_PDF_SIZE_MB * 1024 * 1024;

const knowledgeRules: Array<{
  domain: KnowledgeDomain;
  topic: string;
  terms: string[];
}> = [
  {
    domain: "math",
    topic: "线性代数",
    terms: ["matrix", "vector", "eigenvalue", "linear algebra", "矩阵", "向量", "特征值", "线性代数"],
  },
  {
    domain: "math",
    topic: "概率与统计",
    terms: ["probability", "distribution", "variance", "regression", "statistics", "概率", "分布", "方差", "回归", "统计"],
  },
  {
    domain: "math",
    topic: "微积分",
    terms: ["derivative", "integral", "calculus", "gradient", "differential", "导数", "积分", "微积分", "梯度", "微分"],
  },
  {
    domain: "math",
    topic: "最优化",
    terms: ["optimization", "optimize", "objective function", "convex", "优化", "目标函数", "凸函数"],
  },
  {
    domain: "computer",
    topic: "算法与复杂度",
    terms: ["algorithm", "complexity", "recursion", "dynamic programming", "算法", "复杂度", "递归", "动态规划"],
  },
  {
    domain: "computer",
    topic: "数据结构",
    terms: ["data structure", "tree", "graph", "hash", "queue", "stack", "数据结构", "树", "图", "哈希", "队列", "栈"],
  },
  {
    domain: "computer",
    topic: "计算机系统",
    terms: ["memory", "compiler", "operating system", "network", "database", "内存", "编译器", "操作系统", "网络", "数据库"],
  },
  {
    domain: "computer",
    topic: "机器学习",
    terms: ["machine learning", "neural network", "model", "training", "classification", "机器学习", "神经网络", "模型", "训练", "分类"],
  },
];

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
    oxfordUrl: "https://www.oxfordlearnersdictionaries.com/definition/english/hack_2",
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
              ? "系统已将整个短语作为一个表达进行翻译，而不是逐词拼接。开放词典未返回独立义项时，可通过下方牛津链接继续核对固定搭配和用法。"
              : "正在整理该词的多个义项；你也可以通过下方链接前往牛津词典核对完整词条。",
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

async function translateText(text: string) {
  const response = await fetch(
    `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|zh-CN`,
  );
  if (!response.ok) throw new Error("Translation request failed");
  const data = (await response.json()) as {
    responseData?: { translatedText?: string };
  };
  return data.responseData?.translatedText?.trim() || "";
}

async function lookUpOpenSenseCandidates(word: string) {
  if (word.includes(" ")) return [];
  const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
  if (!response.ok) return [];
  const entries = (await response.json()) as Array<{
    meanings?: Array<{
      partOfSpeech?: string;
      definitions?: Array<{ definition?: string }>;
    }>;
  }>;
  const allSenses: RawDictionarySense[] = entries
    .flatMap((dictionaryEntry) => dictionaryEntry.meanings ?? [])
    .flatMap((meaning) =>
      (meaning.definitions ?? []).map((definition) => ({
        partOfSpeech: meaning.partOfSpeech || "word",
        definition: definition.definition?.trim() || "",
        label: detectProfessionalLabel(definition.definition?.trim() || ""),
      })),
    )
    .filter((sense) => sense.definition)
    .filter(
      (sense, index, all) =>
        all.findIndex(
          (candidate) =>
            candidate.partOfSpeech === sense.partOfSpeech && candidate.definition === sense.definition,
        ) === index,
    );

  const sensesByPartOfSpeech = new Map<string, RawDictionarySense[]>();
  for (const sense of allSenses) {
    const key = sense.partOfSpeech.toLowerCase();
    const group = sensesByPartOfSpeech.get(key);
    if (group) {
      group.push(sense);
    } else {
      sensesByPartOfSpeech.set(key, [sense]);
    }
  }
  for (const senses of sensesByPartOfSpeech.values()) {
    senses.sort((left, right) => Number(Boolean(right.label)) - Number(Boolean(left.label)));
  }

  // Put one sense from every part of speech in the first pass, then interleave
  // the remaining definitions. Professional senses stay ahead within each pass.
  const orderedSenses: RawDictionarySense[] = [];
  const groups = Array.from(sensesByPartOfSpeech.values());
  const longestGroup = Math.max(0, ...groups.map((group) => group.length));
  for (let senseIndex = 0; senseIndex < longestGroup; senseIndex += 1) {
    const pass = groups
      .map((group) => group[senseIndex])
      .filter((sense): sense is RawDictionarySense => Boolean(sense))
      .sort((left, right) => Number(Boolean(right.label)) - Number(Boolean(left.label)));
    orderedSenses.push(...pass);
  }

  return orderedSenses;
}

async function translateSenseCandidates(rawSenses: RawDictionarySense[]) {
  return Promise.all(
    rawSenses.map(async (sense) => {
      let translatedDefinition = sense.definition;
      try {
        translatedDefinition = (await translateText(sense.definition)) || sense.definition;
      } catch {
        // Keep the English definition when the translation service is temporarily unavailable.
      }
      return {
        partOfSpeech:
          partOfSpeechLabels[sense.partOfSpeech.toLowerCase()] ??
          `${sense.partOfSpeech} · 词性`,
        label: sense.label,
        translation: translatedDefinition,
        explanation: sense.definition,
      } satisfies DictionarySense;
    }),
  );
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

function classifyKnowledge(text: string) {
  const normalizedText = text.toLowerCase();
  return knowledgeRules.find((rule) =>
    rule.terms.some((term) => normalizedText.includes(term.toLowerCase())),
  );
}

function sentenceFragments(pageText: string) {
  const normalized = pageText.replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  const sentences = normalized
    .split(/(?<=[.!?。！？])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 24);

  if (sentences.length > 1) return sentences;
  const fragments: string[] = [];
  for (let index = 0; index < normalized.length; index += 360) {
    fragments.push(normalized.slice(index, index + 420).trim());
  }
  return fragments.filter(Boolean);
}

function analyzePages(
  pages: Array<{ page: number; text: string }>,
  favorites: FavoriteWord[],
  sourceName: string,
) {
  const importedAt = Date.now();
  const results: KnowledgeLink[] = [];

  for (const page of pages) {
    for (const excerpt of sentenceFragments(page.text)) {
      const compactExcerpt = excerpt.replace(/\s+/g, "").toLowerCase();
      const rule = classifyKnowledge(excerpt);
      if (!rule) continue;

      for (const favorite of favorites) {
        const translationTerms = favorite.translation
          .split(/[；;，,、]/)
          .map((term) => term.trim().replace(/\s+/g, "").toLowerCase())
          .filter((term) => term.length > 0);
        const matchesWord = excerpt.toLowerCase().includes(favorite.word.toLowerCase());
        const matchesTranslation = translationTerms.some((term) => compactExcerpt.includes(term));
        const currentCount = results.filter((result) => result.word === favorite.word).length;

        if ((matchesWord || matchesTranslation) && currentCount < 4) {
          results.push({
            id: `${sourceName}-${page.page}-${favorite.word}-${results.length}`,
            word: favorite.word,
            sourceName,
            page: page.page,
            domain: rule.domain,
            topic: rule.topic,
            excerpt: excerpt.slice(0, 520),
            importedAt,
          });
        }
      }
    }
  }

  return results;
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
  const [reviewNavigationActive, setReviewNavigationActive] = useState(false);
  const [openFavoriteActions, setOpenFavoriteActions] = useState<string | null>(null);
  const [favoriteSwipeOffset, setFavoriteSwipeOffset] = useState<{
    word: string;
    offset: number;
  } | null>(null);
  const [knowledgeLinks, setKnowledgeLinks] = useState<KnowledgeLink[]>([]);
  const [documentReport, setDocumentReport] = useState<DocumentReport | null>(null);
  const [documentStatus, setDocumentStatus] = useState<"idle" | "analyzing" | "success" | "error">("idle");
  const [documentMessage, setDocumentMessage] = useState("");
  const requestId = useRef(0);
  const wordInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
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
  const localEntry = glossary[normalized];
  const currentFavorite = favorites.find((favorite) => favorite.word === normalized);
  const savedFavoriteSenses = currentFavorite?.senses;
  const entry = useMemo(
    () => {
      const baseEntry = localEntry ?? genericEntry(normalized || "word", translation, remoteSenses);
      if (!savedFavoriteSenses?.length) return baseEntry;
      return {
        ...baseEntry,
        translation: currentFavorite?.translation || baseEntry.translation,
        senses: savedFavoriteSenses,
      };
    },
    [currentFavorite?.translation, localEntry, normalized, remoteSenses, savedFavoriteSenses, translation],
  );
  const oxfordUrl =
    localEntry?.oxfordUrl ??
    (isPhrase
      ? `https://www.oxfordlearnersdictionaries.com/search/english/?q=${encodeURIComponent(normalized)}`
      : `https://www.oxfordlearnersdictionaries.com/definition/english/${encodeURIComponent(normalized)}`);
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
  const linkedKnowledge = useMemo(
    () =>
      knowledgeLinks
        .filter((link) => link.word === normalized)
        .sort((a, b) => b.importedAt - a.importedAt)
        .slice(0, 3),
    [knowledgeLinks, normalized],
  );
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

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (!stored) return;
      const parsed = JSON.parse(stored) as FavoriteWord[];
      if (Array.isArray(parsed)) {
        // Browser-only saved data is restored after hydration.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setFavorites(
          parsed
            .filter(
              (item) =>
                typeof item.word === "string" &&
                typeof item.translation === "string" &&
                typeof item.savedAt === "number" &&
                typeof item.reviewCount === "number",
            )
            .map((item) => ({
              ...item,
              senses: Array.isArray(item.senses)
                ? item.senses
                    .filter(
                      (sense) =>
                        typeof sense.partOfSpeech === "string" &&
                        typeof sense.translation === "string" &&
                        typeof sense.explanation === "string",
                    )
                    .map((sense) => ({
                      ...sense,
                      label: sense.label ?? detectProfessionalLabel(sense.explanation),
                      emphasis: typeof sense.emphasis === "string" ? sense.emphasis : undefined,
                    }))
                : undefined,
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
            })),
        );
      }
    } catch {
      window.localStorage.removeItem(FAVORITES_STORAGE_KEY);
    }
  }, []);

  useEffect(() => {
    try {
      const storedLinks = window.localStorage.getItem(KNOWLEDGE_STORAGE_KEY);
      const storedReport = window.localStorage.getItem(DOCUMENT_REPORT_STORAGE_KEY);
      if (storedLinks) {
        const parsedLinks = JSON.parse(storedLinks) as KnowledgeLink[];
        if (Array.isArray(parsedLinks)) {
          // Browser-only saved data is restored after hydration.
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setKnowledgeLinks(parsedLinks);
        }
      }
      if (storedReport) setDocumentReport(JSON.parse(storedReport) as DocumentReport);
    } catch {
      window.localStorage.removeItem(KNOWLEDGE_STORAGE_KEY);
      window.localStorage.removeItem(DOCUMENT_REPORT_STORAGE_KEY);
    }
  }, []);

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
      if (!favorite || favorite.senses?.length) return currentFavorites;
      const nextFavorites = currentFavorites.map((item) =>
        item.word === word
          ? {
              ...item,
              translation: nextTranslation,
              senses: nextSenses,
              senseCandidates: nextCandidates,
              senseBatchIndex: nextBatchIndex,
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

    if (glossary[normalized]) {
      setTranslation(glossary[normalized].translation);
      setRemoteSenses([]);
      setRemoteSenseCandidates([]);
      setSenseBatchIndex(0);
      setIsRefreshingSenses(false);
      setStatus("ready");
      return;
    }

    if (cachedFavoriteTranslation && cachedFavoriteSenses?.length) {
      setTranslation(cachedFavoriteTranslation);
      setRemoteSenses(cachedFavoriteSenses);
      setRemoteSenseCandidates(cachedFavorite?.senseCandidates ?? []);
      setSenseBatchIndex(cachedFavorite?.senseBatchIndex ?? 0);
      setIsRefreshingSenses(false);
      setStatus("ready");
      return;
    }

    const currentRequest = ++requestId.current;
    setStatus("loading");
    const timer = window.setTimeout(async () => {
      try {
        const [nextTranslation, nextCandidates] = await Promise.all([
          translateText(normalized),
          lookUpOpenSenseCandidates(normalized),
        ]);
        if (currentRequest !== requestId.current) return;
        if (!nextTranslation) throw new Error("No translation returned");
        const nextSenses = await translateSenseCandidates(
          getSenseBatch(nextCandidates, 0),
        );
        if (currentRequest !== requestId.current) return;
        setTranslation(nextTranslation);
        setRemoteSenses(nextSenses);
        setRemoteSenseCandidates(nextCandidates);
        setSenseBatchIndex(0);
        setStatus("ready");
        cacheFavoriteMeanings(
          normalized,
          nextTranslation,
          nextSenses,
          nextCandidates,
          0,
        );
      } catch {
        if (currentRequest !== requestId.current) return;
        setTranslation("暂未找到可靠翻译");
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
    normalized,
  ]);

  function saveFavorites(next: FavoriteWord[]) {
    setFavorites(next);
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
  }

  function clearWordInput() {
    setReviewNavigationActive(false);
    setInput("");
    wordInputRef.current?.focus();
  }

  function enterWordManually(word: string) {
    setReviewNavigationActive(false);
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
        savedAt: Date.now(),
        reviewCount: 0,
      },
    ]);
  }

  function deleteFavorite(word: string) {
    saveFavorites(favorites.filter((favorite) => favorite.word !== word));
    setOpenFavoriteActions(null);
    setFavoriteSwipeOffset(null);
    const nextLinks = knowledgeLinks.filter((link) => link.word !== word);
    setKnowledgeLinks(nextLinks);
    window.localStorage.setItem(KNOWLEDGE_STORAGE_KEY, JSON.stringify(nextLinks));
  }

  function reviewFavorite(word: string) {
    saveFavorites(
      favorites.map((favorite) =>
        favorite.word === word
          ? { ...favorite, reviewCount: favorite.reviewCount + 1 }
          : favorite,
      ),
    );
    setReviewNavigationActive(true);
    setInput(word);
    setFavoritesOpen(false);
    setOpenFavoriteActions(null);
    window.setTimeout(() => {
      document.querySelector(".result-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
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

  async function importPdf(file: File) {
    if (favorites.length === 0) {
      setDocumentStatus("error");
      setDocumentMessage("请先收藏至少一个单词，再导入 PDF 建立关联。");
      return;
    }
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setDocumentStatus("error");
      setDocumentMessage("请选择 PDF 格式的文档。");
      return;
    }
    if (file.size > MAX_PDF_SIZE_BYTES) {
      setDocumentStatus("error");
      setDocumentMessage(`PDF 请控制在 ${MAX_PDF_SIZE_MB} MB 以内。`);
      return;
    }

    setDocumentStatus("analyzing");
    setDocumentMessage("正在读取页面并识别数学、计算机知识点…");

    try {
      const pdfjs = await import("pdfjs-dist/build/pdf.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
      const data = new Uint8Array(await file.arrayBuffer());
      const document = await pdfjs.getDocument({ data }).promise;
      const pages: Array<{ page: number; text: string }> = [];

      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
        const page = await document.getPage(pageNumber);
        const content = await page.getTextContent();
        const text = content.items
          .map((item) => ("str" in item ? item.str : ""))
          .join(" ");
        pages.push({ page: pageNumber, text });
      }

      const detected = analyzePages(pages, favorites, file.name);
      const detectedKeys = new Set(
        detected.map((link) => `${link.word}|${link.sourceName}|${link.page}|${link.excerpt}`),
      );
      const retained = knowledgeLinks.filter(
        (link) => !detectedKeys.has(`${link.word}|${link.sourceName}|${link.page}|${link.excerpt}`),
      );
      const nextLinks = [...retained, ...detected];
      const report: DocumentReport = {
        name: file.name,
        pages: document.numPages,
        linkedWords: new Set(detected.map((link) => link.word)).size,
        knowledgePoints: detected.length,
        analyzedAt: Date.now(),
      };

      setKnowledgeLinks(nextLinks);
      setDocumentReport(report);
      window.localStorage.setItem(KNOWLEDGE_STORAGE_KEY, JSON.stringify(nextLinks));
      window.localStorage.setItem(DOCUMENT_REPORT_STORAGE_KEY, JSON.stringify(report));
      setDocumentStatus("success");
      setDocumentMessage(
        detected.length
          ? `已识别 ${detected.length} 个关联知识点，链接到 ${report.linkedWords} 个收藏词。`
          : "分析完成，但文档中暂未找到与收藏词直接相关的数学或计算机知识点。",
      );
    } catch {
      setDocumentStatus("error");
      setDocumentMessage("无法读取这份 PDF。扫描版 PDF 可能没有可提取文字，请尝试文字版文档。");
    } finally {
      if (pdfInputRef.current) pdfInputRef.current.value = "";
    }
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
          输入英语单词或短语，即时获取中文释义，并在数据科学、计算机科学与应用数学中真正理解它。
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
                  event.target.value.replace(/[^a-zA-Z -]/g, ""),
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
              {status === "loading" ? "正在生成中文释义…" : status === "error" ? "翻译服务暂时不可用，请稍后重试" : "输入后自动生成，无需按回车"}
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

      {normalized ? (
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
              <a href={oxfordUrl} target="_blank" rel="noreferrer">
                {isPhrase
                  ? localEntry?.oxfordUrl
                    ? "在牛津词典核对相关词条 ↗"
                    : "在牛津词典搜索完整短语 ↗"
                  : "在牛津词典核对完整词条 ↗"}
              </a>
            </div>
            <p className="sense-source-note">
              {localEntry
                ? isPhrase
                  ? "以下短语释义结合 Oxford Learner’s Dictionaries 的相关单词义项转述，并补充专业领域用法。"
                  : "以下中文释义按 Oxford Learner’s Dictionaries 的义项结构转述，并补充专业领域义项。"
                : "以下义项由开放词典数据自动整理；识别到的专业领域义项会优先显示并添加绿色标签。牛津官方实时内容需要授权接口，请通过右侧链接核对。"}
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

          <div className="knowledge-note">
            <span>术语提示</span>
            <p>{entry.note}</p>
            <small>{entry.level}</small>
          </div>

          {linkedKnowledge.length > 0 && (
            <section className="pdf-knowledge-section" aria-labelledby="pdf-knowledge-title">
              <div className="examples-heading">
                <div>
                  <p className="section-label">EXTRACTED FROM YOUR PDF</p>
                  <h3 id="pdf-knowledge-title">PDF 原文知识点</h3>
                </div>
                <p>以下内容来自你导入的 PDF，与网站生成的专业段落分开呈现。</p>
              </div>

              <div className="document-knowledge-grid">
                {linkedKnowledge.map((link, index) => (
                  <article className={`document-knowledge-card ${link.domain}`} key={link.id}>
                    <div className="card-top">
                      <span>0{index + 1}</span>
                      <div>
                        <h4>{link.topic}</h4>
                        <small>{link.domain === "math" ? "MATHEMATICS" : "COMPUTER SCIENCE"}</small>
                      </div>
                    </div>
                    <blockquote>{link.excerpt}</blockquote>
                    <div className="document-source">
                      <span>{link.sourceName}</span>
                      <strong>第 {link.page} 页</strong>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </section>
      ) : (
        <section className="empty-state" aria-live="polite">
          <span>Aa</span>
          <h2>从一个单词开始</h2>
          <p>在上方输入框写下你今天想学的英语单词。</p>
        </section>
      )}

      <footer>
        <p>LexiScope · 让专业英语有语境</p>
        <p>翻译结果仅供学习参考</p>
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

            <div className="favorites-toolbar">
              <p>
                共 <strong>{favorites.length}</strong> 个单词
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

            <section className="pdf-agent" aria-labelledby="pdf-agent-title">
              <div className="pdf-agent-heading">
                <div>
                  <span className="agent-status-dot" aria-hidden="true" />
                  <strong id="pdf-agent-title">PDF 文档知识助手</strong>
                </div>
                <small>本地分析</small>
              </div>
              <p>导入 PDF 后，自动识别数学与计算机知识点，并关联当前收藏词。</p>
              <input
                ref={pdfInputRef}
                className="pdf-input"
                type="file"
                accept="application/pdf,.pdf"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void importPdf(file);
                }}
              />
              <button
                className="pdf-import-button"
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                disabled={documentStatus === "analyzing"}
              >
                <span aria-hidden="true">{documentStatus === "analyzing" ? "···" : "↑"}</span>
                {documentStatus === "analyzing" ? "正在分析文档" : "选择 PDF 文档"}
              </button>
              {documentMessage && (
                <p className={`document-message ${documentStatus}`} role="status">
                  {documentMessage}
                </p>
              )}
              {documentReport && documentStatus !== "analyzing" && (
                <div className="document-report">
                  <strong>{documentReport.name}</strong>
                  <span>
                    {documentReport.pages} 页 · {documentReport.knowledgePoints} 个知识点 · 关联{" "}
                    {documentReport.linkedWords} 个收藏词
                  </span>
                </div>
              )}
            </section>

            {sortedFavorites.length ? (
              <div className="favorites-list" ref={favoritesListRef}>
                {sortedFavorites.map((favorite) => {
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
                        </span>
                        <span className="favorite-translation">{favorite.translation}</span>
                        <span className="review-count">
                          已复习 <strong>{favorite.reviewCount}</strong> 次
                          {knowledgeLinks.some((link) => link.word === favorite.word) && (
                            <em>
                              · {knowledgeLinks.filter((link) => link.word === favorite.word).length} 个文档知识点
                            </em>
                          )}
                        </span>
                      </button>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="favorites-empty">
                <span aria-hidden="true">☆</span>
                <h3>还没有收藏单词</h3>
                <p>点击释义旁的星号，就能把单词加入这里。</p>
              </div>
            )}

            <p className="favorites-tip">
              新收藏会保存完整释义；点击词语即可复习，手指或触控板向左滑动可置顶或删除。
            </p>
          </aside>
        </div>
      )}
    </main>
  );
}
