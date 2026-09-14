import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server renders the LexiScope application shell", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>LexiScope｜专业英语随身词典<\/title>/i);
  assert.match(html, /专业英语随身词典/);
  assert.match(html, /测试/);
  assert.match(html, /收藏夹/);
});

test("keeps review, knowledge and test behavior in the source contract", async () => {
  const [page, css, packageJson, lockfile, dictionaryRoute, schema, hosting, migration, coverageMigration, commonTermsMigration, freedictMigration, computingMigration, builder, freedictBuilder, computingBuilder, curated, curatedV2, databaseGlossary, notices, publicNotices] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../package-lock.json", import.meta.url), "utf8"),
    readFile(new URL("../app/api/dictionary/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../.openai/hosting.json", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0001_hard_pete_wisdom.sql", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0002_ili_curated_coverage.sql", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0003_curated_common_abstract_terms.sql", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0004_freedict_missing_headwords.sql", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0005_ecdict_computing_terms.sql", import.meta.url), "utf8"),
    readFile(new URL("../scripts/build_lexicon_migration.py", import.meta.url), "utf8"),
    readFile(new URL("../scripts/build_freedict_migration.py", import.meta.url), "utf8"),
    readFile(new URL("../scripts/build_ecdict_computing_migration.py", import.meta.url), "utf8"),
    readFile(new URL("../db/curated_dictionary_entries.json", import.meta.url), "utf8"),
    readFile(new URL("../db/curated_dictionary_entries_v2.json", import.meta.url), "utf8"),
    readFile(new URL("../db/database_glossary_entries.json", import.meta.url), "utf8"),
    readFile(new URL("../THIRD_PARTY_NOTICES.md", import.meta.url), "utf8"),
    readFile(new URL("../public/THIRD_PARTY_NOTICES.txt", import.meta.url), "utf8"),
  ]);

  assert.match(page, /MAX_REVIEW_SENSES = 3/);
  assert.match(page, /knowledgePoint\?: string/);
  assert.match(page, /testStats\?: TestStats/);
  assert.match(page, /REVIEW MODE/);
  assert.match(page, /WORD TEST/);
  assert.match(page, /我记住了！😄/);
  assert.match(page, /有几个意思我还不熟悉😵‍💫/);
  assert.match(page, /什么意思？我完全不记得了😭/);
  assert.ok(page.includes('glomming: {\n    translation: "偷取；抓取；盯着看；黏附"'));
  assert.ok(page.includes('manifold: {\n    translation: "流形；歧管；多种多样"'));
  assert.ok(page.includes('epsilon: {\n    translation: "艾普西隆；任意小的正数；误差阈值"'));
  assert.match(page, /function cleanChineseTranslation/);
  assert.match(css, /\.review-card-grid/);
  assert.match(css, /\.knowledge-editor/);
  assert.match(css, /\.test-choice-grid/);
  assert.match(page, /className={`test-answer-area \$\{testFlipped \? "is-visible" : ""\}`}/);
  assert.match(page, /disabled={!testFlipped}/);
  assert.match(page, /ordinary: "lexiscope-test-session-v1"/);
  assert.match(page, /review: "lexiscope-review-test-session-v1"/);
  assert.match(page, /function readTestSession\(mode: TestMode\)/);
  assert.match(page, /results: TestStats/);
  assert.match(page, /setTestResults\(\(results\) =>/);
  assert.match(page, /aria-label="本次测试结果"/);
  assert.match(page, /部分词义记住/);
  assert.match(page, /event\.code === "Space"/);
  assert.match(page, /快捷键：空格键翻面/);
  assert.match(page, /function shuffleWords\(words: string\[\]\)/);
  assert.match(page, /shuffleWords\(eligibleFavorites\)\.slice/);
  assert.match(page, /mode === "review" \? 10 : undefined/);
  assert.match(page, /remembered: 0/);
  assert.match(page, /复习测试/);
  assert.match(page, /从 \$\{masteredTestCount\} 个已掌握单词中抽取最多 10 个/);
  assert.match(page, /并在数据科学、计算机科学与应用数学中真正理解它。<\/span>/);
  assert.match(css, /\.hero-copy span\s*\{[\s\S]*?display: block;[\s\S]*?text-align: center;/);
  assert.match(page, /personalizedTranslations\?: Record<string, string>/);
  assert.match(page, /personalizedSenseLines\?: Record<string, string\[\]>/);
  assert.match(page, /MAX_PERSONALIZED_TRANSLATION_LENGTH = 1000/);
  assert.match(page, /＋ 添加一行释义/);
  assert.match(page, /删除释义：/);
  assert.match(page, /双击可修改；也可添加或删除整行，仅影响个人收藏/);
  assert.match(page, /testSenseGroups\.map/);
  assert.match(page, /查找收藏词/);
  assert.doesNotMatch(page, /aria-label="清空收藏夹查找"/);
  assert.match(page, /className="test-stat-chart"/);
  assert.match(page, /role="meter"/);
  assert.match(css, /\.test-stat-row\.remembered[\s\S]*?#4d9a70/);
  assert.match(css, /\.test-stat-row\.partial[\s\S]*?#d1a93d/);
  assert.match(css, /\.test-stat-row\.forgotten[\s\S]*?#c66a58/);
  assert.match(page, /className="favorite-visible-delete"/);
  assert.match(page, /function skipTestWord\(\)/);
  assert.match(page, />\s*跳过\s*<\/button>/);
  const skipTestBody = page.slice(
    page.indexOf("function skipTestWord()"),
    page.indexOf("function testSenseEditorKey"),
  );
  assert.doesNotMatch(skipTestBody, /saveFavorites|testStats/);
  assert.match(css, /\.test-answer-area\s*\{[\s\S]*?visibility: hidden;/);
  assert.match(css, /\.test-answer-area\.is-visible\s*\{[\s\S]*?visibility: visible;/);
  assert.match(css, /\.test-meaning-group/);
  assert.match(css, /\.favorite-visible-delete/);
  assert.match(css, /\.favorites-search/);
  assert.match(page, /\/api\/dictionary\?q=/);
  assert.match(page, /LexiScope 后端词库/);
  assert.match(page, /当前词库尚未收录该词/);
  assert.match(page, /词典服务暂时无法访问，请稍后重试/);
  assert.match(page, /已找到英文义项，但中文释义仍在补充中/);
  assert.match(dictionaryRoute, /dictionaryAliases/);
  assert.match(dictionaryRoute, /dictionarySenses/);
  assert.match(schema, /dictionarySources/);
  assert.match(schema, /translationSourceId/);
  assert.equal(JSON.parse(hosting).d1, "DB");
  assert.match(migration, /Chinese Open Wordnet/);
  assert.match(migration, /\(55818,/);
  assert.match(builder, /parse_synset_ilis/);
  assert.match(builder, /translated_ilis/);
  assert.match(coverageMigration, /lexiscope:intact:1/);
  assert.match(coverageMigration, /02137394-s/);
  assert.match(commonTermsMigration, /lexiscope:caveat:1/);
  assert.match(commonTermsMigration, /lexiscope:axiom:1/);
  assert.match(commonTermsMigration, /lexiscope:rationale:1/);
  assert.match(freedictMigration, /freedict-eng-zho-2025\.11\.23/);
  assert.match(freedictBuilder, /only headwords absent from earlier migrations/);
  assert.match(notices, /FreeDict English-Chinese 2025\.11\.23/);
  assert.match(computingMigration, /ecdict-computing-2025/);
  assert.match(computingMigration, /lexiscope-db:atomicity:1/);
  assert.match(computingBuilder, /corpus-ranked lowercase headwords/);
  assert.match(notices, /ECDICT Computing Terms 2025/);
  assert.match(publicNotices, /ECDICT COMPUTING TERMS 2025/);
  assert.match(page, /CURRENT_LEXICON_REVISION = 5/);
  assert.match(page, /refreshFavoriteFromLexicon/);
  assert.match(page, /MAX_FAVORITE_SUMMARY_MEANINGS = 2/);
  assert.match(css, /\.study-card-front\s*\{\s*transform: rotateY\(0deg\)/s);
  assert.match(css, /\.study-card-face[\s\S]*?width: 100%;[\s\S]*?height: 100%;/);
  assert.equal(JSON.parse(curated).entries[0].headword, "intact");
  assert.deepEqual(JSON.parse(curatedV2).entries.map((entry) => entry.headword), [
    "axiom",
    "caveat",
    "rationale",
  ]);
  assert.ok(JSON.parse(databaseGlossary).entries.length >= 50);
  assert.ok(JSON.parse(databaseGlossary).entries.some((entry) => entry.headword === "atomicity"));
  assert.ok(JSON.parse(databaseGlossary).entries.some((entry) => entry.headword === "hierarchical"));

  for (const source of [page, css, packageJson, lockfile, dictionaryRoute]) {
    assert.doesNotMatch(source, /pdfjs-dist|importPdf|PDF 文档知识助手/);
  }
  assert.doesNotMatch(page, /oxfordlearnersdictionaries|Oxford Learner/);
  assert.doesNotMatch(page, /dictionaryapi\.dev|mymemory\.translated\.net/);
});
