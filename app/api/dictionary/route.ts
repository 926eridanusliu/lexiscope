import { asc, eq, inArray } from "drizzle-orm";
import { getDb } from "../../../db";
import {
  dictionaryAliases,
  dictionaryEntries,
  dictionarySenses,
  dictionarySources,
} from "../../../db/schema";

const MAX_QUERY_LENGTH = 80;
const ALLOWED_QUERY = /^[a-z][a-z '\-]*$/;

function normalizeQuery(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function lookupForms(word: string) {
  const forms = [word];
  if (word.endsWith("ing") && word.length > 5) {
    const stem = word.slice(0, -3);
    forms.push(stem, `${stem}e`);
    if (stem.length > 2 && stem.at(-1) === stem.at(-2)) {
      forms.push(stem.slice(0, -1));
    }
  }
  if (word.endsWith("ied") && word.length > 4) forms.push(`${word.slice(0, -3)}y`);
  if (word.endsWith("ed") && word.length > 4) {
    forms.push(word.slice(0, -2), word.slice(0, -1));
  }
  if (word.endsWith("ies") && word.length > 4) forms.push(`${word.slice(0, -3)}y`);
  if (word.endsWith("es") && word.length > 4) forms.push(word.slice(0, -2));
  if (word.endsWith("s") && word.length > 3) forms.push(word.slice(0, -1));
  return forms.filter((form, index) => form && forms.indexOf(form) === index);
}

function cleanTranslations(values: string[]) {
  return values
    .flatMap((value) => value.split(/[；;、]+/))
    .map((value) => value.trim())
    .filter((value, index, all) => value && all.indexOf(value) === index);
}

function routeError(error: unknown) {
  const message = error instanceof Error ? error.message : "Unexpected dictionary error";
  if (message.includes("no such table") || message.includes("D1 binding")) {
    return "词典数据库尚未完成初始化，请部署包含 D1 迁移的最新版本。";
  }
  return "词典数据库暂时无法访问。";
}

export async function GET(request: Request) {
  const word = normalizeQuery(new URL(request.url).searchParams.get("q") ?? "");
  if (!word || word.length > MAX_QUERY_LENGTH || !ALLOWED_QUERY.test(word)) {
    return Response.json({ error: "请输入有效的英语单词或短语。" }, { status: 400 });
  }

  try {
    const db = await getDb();
    const forms = lookupForms(word);
    const matches = await db
      .select({
        lookupKey: dictionaryAliases.lookupKey,
        entryId: dictionaryEntries.id,
        headword: dictionaryEntries.headword,
        sourceId: dictionaryEntries.sourceId,
      })
      .from(dictionaryAliases)
      .innerJoin(dictionaryEntries, eq(dictionaryAliases.entryId, dictionaryEntries.id))
      .where(inArray(dictionaryAliases.lookupKey, forms));

    const selected = forms
      .map((form) => matches.find((match) => match.lookupKey === form))
      .find(Boolean);
    if (!selected) {
      return Response.json({ found: false, word }, { status: 404 });
    }

    const senses = await db
      .select({
        sourceSenseId: dictionarySenses.sourceSenseId,
        translationSourceId: dictionarySenses.translationSourceId,
        partOfSpeech: dictionarySenses.partOfSpeech,
        translation: dictionarySenses.chineseTranslation,
        definition: dictionarySenses.englishDefinition,
        label: dictionarySenses.domainLabel,
      })
      .from(dictionarySenses)
      .where(eq(dictionarySenses.entryId, selected.entryId))
      .orderBy(asc(dictionarySenses.sortOrder), asc(dictionarySenses.id))
      .limit(8);

    if (!senses.length) {
      return Response.json({ found: false, word }, { status: 404 });
    }

    const sourceIds = [
      selected.sourceId,
      ...senses.map((sense) => sense.translationSourceId),
    ].filter((sourceId, index, all) => all.indexOf(sourceId) === index);
    const sources = await db
      .select()
      .from(dictionarySources)
      .where(inArray(dictionarySources.id, sourceIds));

    const translations = cleanTranslations(senses.map((sense) => sense.translation));
    return Response.json(
      {
        found: true,
        query: word,
        matchedWord: selected.headword,
        translation: translations.slice(0, 4).join("；"),
        senses,
        sources: sources.map((source) => ({
          name: source.name,
          version: source.version,
          license: source.license,
          url: source.url,
          attribution: source.attribution,
        })),
      },
      { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } },
    );
  } catch (error) {
    return Response.json({ error: routeError(error) }, { status: 503 });
  }
}
