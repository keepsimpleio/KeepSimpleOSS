/* Checked facts for questions visitors ask and the search index answers only
   in part: taking UX Core out of the site (the public API, an AI coding
   agent, the source code) and the UXCAT certificate. Every address here was
   called and answered on 2026-12-22; change this file together with the API
   page and the profile page. */

const ASKS_EN =
  /\b(api|mcp|codex|claude code|cursor|rag|json|github|repo(sitory)?|fork|open[\s-]?source|dataset|download|export|integrat\w*|scrap(e|ing)|llms?\.txt|(connect|plug|feed)\b.*\b(ux ?core|biases|library|database|agent))\b/i;
const ASKS_RU =
  /(?<![а-яё])(апи|гитхаб|репозитор|исходник|исходный код|открытый код|скача|выгруз|экспорт|интегр|спарс|датасет|подключ|(баз[ауеы]|библиотек[ауеи])\s+(данных|искаж|знаний|себе|целиком|ux)|баз[ауеы]\s+к\s+себе|(забрать|взять|получить|выкачать|использовать)\s+(\S+\s+){0,2}(баз|библиотек|данны)|(ваш|всю|всей)[а-я]*\s+(баз|библиотек))/i;

export const asksToConnect = (question: string) =>
  ASKS_EN.test(question) || ASKS_RU.test(question);

const FACTS_EN = `UX Core is open and free. Ways to use it outside the site:
- The whole library of 105 biases with descriptions and product usage, one request, JSON: https://api.keepsimple.io/uxcore?lang=en&field=[usage,desc,link,questions]
- One bias by number: https://api.keepsimple.io/uxcore/18?lang=en&field=[usage,desc]
- The 63 UXCG questions: https://api.keepsimple.io/uxcg?lang=en ; one question with its answers: https://api.keepsimple.io/uxcg/15?lang=en&answers=10
- lang is en or ru. Without "field" the API returns only titles and links. The endpoints answer without a key. The API page asks people to write for access and has the contact address on it.
- For Codex, Claude Code, Cursor or a RAG setup: have the agent fetch the first address, save the JSON file into the project and work from that file.
- There is no MCP server for UX Core.
- The site's source code is public under the MIT license: https://github.com/keepsimpleio/KeepSimpleOSS
- https://keepsimple.io/llms-full.txt is a text file for LLMs with the AI Atlas Thesis and Ladder and a list of the site's pages. The biases themselves are not in it; they come from the API.
- The AI Atlas pages carry no link to a repository of the Terminal described there.`;

const FACTS_RU = `UX Core открыт и бесплатен. Как пользоваться им вне сайта:
- Вся библиотека из 105 искажений с описаниями и применением в продуктах, одним запросом, JSON: https://api.keepsimple.io/uxcore?lang=ru&field=[usage,desc,link,questions]
- Одно искажение по номеру: https://api.keepsimple.io/uxcore/18?lang=ru&field=[usage,desc]
- 63 вопроса UXCG: https://api.keepsimple.io/uxcg?lang=ru ; один вопрос с ответами: https://api.keepsimple.io/uxcg/15?lang=ru&answers=10
- lang: en или ru. Без "field" API отдаёт только названия и ссылки. Адреса отвечают без ключа. На странице API просят написать для получения доступа, там же указан адрес для связи.
- Для Codex, Claude Code, Cursor или RAG: попросить агента скачать первый адрес, сохранить JSON в проект и работать с этим файлом.
- MCP-сервера для UX Core нет.
- Исходный код сайта открыт под лицензией MIT: https://github.com/keepsimpleio/KeepSimpleOSS
- https://keepsimple.io/llms-full.txt это текстовый файл для LLM: Тезис и Лестница из AI Atlas и список страниц сайта. Самих искажений в нём нет, они берутся из API.
- На страницах AI Atlas нет ссылки на репозиторий описанного там Терминала.`;

const CERTIFICATE = {
  en: 'The UXCAT certificate is given for passing the final test. It opens at level 10, Enlightened, with the "Pass Certification" button on your profile page. Reaching level 10 alone does not give it. After the pass the certificate opens from your own profile page while you are signed in: the "Completion Certificate" line under your level.',
  ru: 'Сертификат UXCAT выдаётся за сданный финальный тест. Он открывается на 10-м уровне, «Просвещенный», кнопкой «Пройти Сертификацию» на вашей странице профиля. Сам по себе 10-й уровень сертификата не даёт. После сдачи сертификат открывается на вашей странице профиля, когда вы вошли в аккаунт: строка «Сертификат прохождения» под уровнем.',
};

export function siteFacts(question: string, lang: 'en' | 'ru'): string {
  const facts: string[] = [];
  if (asksToConnect(question)) facts.push(lang === 'ru' ? FACTS_RU : FACTS_EN);
  if (/certificat|сертификат/i.test(question)) facts.push(CERTIFICATE[lang]);
  return facts.join('\n\n');
}
