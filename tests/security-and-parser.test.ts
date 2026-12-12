import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { parseArabicCommandLocally } from '../src/lib/onDeviceVoiceParser';
import {
  buildSafeXlsxUint8Array,
  neutralizeSpreadsheetFormula,
} from '../src/lib/safeXlsxWriter';
import {
  AUTO_MIX_SEQUENCE,
  DEFAULT_MOTION_PREFERENCES,
  getPageTransitionMotionVariants,
  resolveTransitionForStep,
  sanitizeMotionPreferences,
} from '../src/lib/motionEffects';
import {
  ASSISTANT_VOICE_PROFILES,
  normalizeArabicForHumanSpeech,
  sanitizeAssistantVoicePrefs,
} from '../src/lib/assistantVoicePrefs';
import {
  DEFAULT_DEPLOYED_API_BASE,
  resolveEffectiveApiBaseUrl,
} from '../src/lib/apiConfig';
import {
  createDefaultTableColumnsPreferences,
  filterAcademicCriteriaColumns,
  isExcludedCourseCriterionLabel,
  sanitizeTableColumnsPreferences,
} from '../src/lib/tableColumnsConfig';
import { buildStandaloneReportHtml } from '../src/components/PrintableReport';
import {
  GENERAL_TOPIC_CATEGORY,
  getCategoryItemLabel,
  getCategoryLabel,
  normalizeCategoryId,
  sanitizeEvaluationInput,
  setActiveEvaluationCategories,
  type EvaluationCategoryItem,
  type PerformanceEvaluation,
} from '../src/types/quality';
import {
  buildBackupPayload,
  parseAndValidateBackupJson,
} from '../src/lib/backupRestore';
import { findMatchingPersonReports } from '../src/lib/personReportEngine';
import { extractEvaluationsFromDocumentTextLocally } from '../src/lib/documentParser';
import {
  buildEvaluationDraftFromGeneralTopicRating,
  buildEvaluationDraftFromRecordedAnswers,
  buildEvaluationDraftFromSurvey,
  buildGeneralTopicPrompt,
  computeAverageForCriterion,
  extractGeneralTopicRatingOutOfFive,
  extractSurveyCandidates,
  parseCriterionRatingsFromNotes,
  parseOneToFiveAnswer,
  ratingOneToFiveToPercent,
  resolveCriterionScoreForEvaluation,
  resolveEditableSurveyCriteria,
  resolveSurveyCallCandidates,
  resolveSurveyQuestions,
  resolveTableCriteriaColumns,
} from '../src/lib/surveyCallEngine';
import {
  compareSemver,
  FIRESTORE_BASE_COLLECTIONS,
  isDirectReleaseAssetUrl,
  isTrustedGithubRepoUrl,
  normalizeVersionFromTag,
  parseUpdatesManifestForChannel,
  parseVersionCodeFromTag,
  resolveChannelStorageKey,
  resolveFirestoreCollectionName,
} from '../src/lib/appUpdater';
import {
  BUILTIN_RINGTONES,
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_PREFS_STORAGE_KEY,
  NOTIFICATION_STYLE_PRESETS,
  QUICK_FULL_COLOR_SWATCHES,
  buildNativeNotificationStylePayload,
  deriveAutoContrastColors,
  getRingtoneLabel,
  resolveEffectiveNotificationColors,
  sanitizeHexColor,
  sanitizeNotificationPreferences,
} from '../src/lib/notificationPreferences';

let passed = 0;

function runTest(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    console.error(`FAIL  ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

const sampleHistory: PerformanceEvaluation[] = [
  {
    id: 'eval_1',
    ownerId: 'u1',
    facultyName: 'أ.د. طارق محمود الشافعي',
    academicCategory: 'faculty',
    academicTitle: 'أستاذ',
    department: 'المحاسبة والمراجعة',
    courseName: 'المحاسبة الإدارية',
    evaluationDate: '2026-12-01',
    performanceScore: 95,
    studentSatisfaction: 93,
    commitmentScore: 97,
    academicQuality: 94,
    performanceGrade: 'ممتاز',
    notes: 'التزام كامل ومتميز.',
    source: 'manual',
    voiceTranscript: '',
    status: 'active',
  },
  {
    id: 'eval_2',
    ownerId: 'u1',
    facultyName: 'م. سارة إبراهيم حسن',
    academicCategory: 'assistant',
    academicTitle: 'معيدة',
    department: 'الاقتصاد والعلوم السياسية',
    courseName: 'الاقتصاد الكلي',
    evaluationDate: '2026-12-03',
    performanceScore: 86,
    studentSatisfaction: 91,
    commitmentScore: 88,
    academicQuality: 89,
    performanceGrade: 'جيد جداً',
    notes: 'تفاعل متميز في السكاشن.',
    source: 'voice_ai',
    voiceTranscript: '',
    status: 'active',
  },
];

// 1. Voice / Text Parser Tests
runTest('Parser extracts single faculty evaluation with spoken Arabic percentage', () => {
  const res = parseArabicCommandLocally(
    'قيّم الدكتور أحمد السيد في مادة المحاسبة اليوم الأداء خمسة وتسعين في المية ورضا الطلاب ممتاز',
    sampleHistory
  );
  assert.equal(res.action, 'create_evaluations');
  assert.equal(res.evaluations.length, 1);
  assert.equal(res.evaluations[0].academicCategory, 'faculty');
  assert.match(res.evaluations[0].facultyName, /أحمد السيد/);
  assert.equal(res.evaluations[0].performanceScore, 95);
  assert.ok(res.evaluations[0].studentSatisfaction >= 90);
});

runTest('Parser handles negation accurately (performance high, satisfaction NOT good)', () => {
  const res = parseArabicCommandLocally(
    'قيّم المعيد كريم حسن في مادة نظم المعلومات الأداء ممتاز بس رضا الطلاب مش كويس',
    sampleHistory
  );
  assert.equal(res.action, 'create_evaluations');
  assert.equal(res.evaluations.length, 1);
  assert.equal(res.evaluations[0].academicCategory, 'assistant');
  assert.ok(res.evaluations[0].performanceScore >= 90, 'Performance should stay high');
  assert.ok(res.evaluations[0].studentSatisfaction <= 65, 'Negated satisfaction should drop');
});

runTest('Parser splits multi-person command into separate evaluations', () => {
  const res = parseArabicCommandLocally(
    'سجّل تقييم الدكتور محمد علي أداء ممتاز 94%، وسجّل تقييم المعيدة سارة إبراهيم أداء جيد جداً 86%',
    sampleHistory
  );
  assert.equal(res.action, 'create_evaluations');
  assert.equal(res.evaluations.length, 2);
  assert.equal(res.evaluations[0].academicCategory, 'faculty');
  assert.equal(res.evaluations[1].academicCategory, 'assistant');
});

runTest('Parser separates good work performance from poor student interaction in lectures', () => {
  const res = parseArabicCommandLocally(
    'الدكتور أحمد محمود كويس في الشغل لكن ليس كويس مع الطلاب في المحاضرات',
    sampleHistory
  );
  assert.equal(res.action, 'create_evaluations');
  assert.equal(res.evaluations.length, 1);
  const ev = res.evaluations[0];
  assert.match(ev.facultyName, /أحمد محمود/);
  assert.ok(ev.performanceScore >= 75, `Expected good work performance >=75, got ${ev.performanceScore}`);
  assert.ok(ev.studentSatisfaction <= 55, `Expected low student satisfaction <=55, got ${ev.studentSatisfaction}`);
  assert.ok(ev.academicQuality <= 55, `Expected low lecture quality <=55, got ${ev.academicQuality}`);
  assert.match(res.assistantReply, /الأداء في العمل/);
  assert.match(res.assistantReply, /الطلاب/);
});

runTest('Parser handles reverse contrast (great with students, poor commitment at work)', () => {
  const res = parseArabicCommandLocally(
    'المعيدة سارة إبراهيم ممتازة مع الطلاب في السكاشن بس غير ملتزمة في الشغل والمواعيد',
    sampleHistory
  );
  assert.equal(res.action, 'create_evaluations');
  assert.equal(res.evaluations.length, 1);
  const ev = res.evaluations[0];
  assert.equal(ev.academicCategory, 'assistant');
  assert.ok(ev.studentSatisfaction >= 90, `Expected high student satisfaction >=90, got ${ev.studentSatisfaction}`);
  assert.ok(ev.academicQuality >= 90, `Expected high section quality >=90, got ${ev.academicQuality}`);
  assert.ok(ev.commitmentScore <= 55, `Expected low commitment <=55, got ${ev.commitmentScore}`);
  assert.ok(ev.performanceScore <= 60, `Expected low work performance <=60, got ${ev.performanceScore}`);
});

runTest('Parser answers live summary queries without creating phantom records', () => {
  const res = parseArabicCommandLocally('كم عدد التقييمات المسجلة حتى الآن؟', sampleHistory);
  assert.equal(res.action, 'answer_query');
  assert.equal(res.evaluations.length, 0);
  assert.match(res.assistantReply, /2/);
});

runTest('Instant person search returns separate individual reports when saying multiple names', () => {
  const res = parseArabicCommandLocally(
    'ابحث عن الدكتور طارق الشافعي والمعيدة سارة إبراهيم وهات تقرير مفصل',
    sampleHistory
  );
  assert.equal(res.action, 'person_report');
  assert.equal(res.evaluations.length, 0);
  assert.equal(res.matchedNames?.length, 2);
  const reports = findMatchingPersonReports(res.transcript, sampleHistory, res.matchedNames);
  assert.equal(reports.length, 2);
  assert.ok(reports.some((r) => r.facultyName.includes('طارق')));
  assert.ok(reports.some((r) => r.facultyName.includes('سارة')));
});

runTest('Saying only person name(s) without rating immediately triggers individual report search', () => {
  const res = parseArabicCommandLocally('طارق الشافعي وسارة إبراهيم', sampleHistory);
  assert.equal(res.action, 'person_report');
  assert.equal(res.evaluations.length, 0);
  assert.equal(res.matchedNames?.length, 2);
});

runTest('Document parser extracts structured rows from Excel/CSV tabular reports cleanly', () => {
  const tsv = [
    'الاسم\tالقسم\tالمقرر\tالأداء في العمل\tرضا الطلاب\tالالتزام\tجودة المحاضرات\tالتاريخ\tملاحظات',
    'د. خالد منصور\tإدارة الأعمال\tمبادئ الإدارة\t82\t48\t85\t50\t2026-12-04\tممتاز في الشغل ولكن يحتاج تحسين مع الطلاب',
    'م. ندى يوسف\tنظم المعلومات الإدارية\tقواعد بيانات\t92\t94\t95\t91\t2026-12-04\tأداء متميز في السكاشن',
  ].join('\n');
  const extracted = extractEvaluationsFromDocumentTextLocally(tsv, 'report.xlsx', sampleHistory);
  assert.equal(extracted.length, 2);
  assert.equal(extracted[0].facultyName, 'د. خالد منصور');
  assert.equal(extracted[0].performanceScore, 82);
  assert.equal(extracted[0].studentSatisfaction, 48);
  assert.equal(extracted[1].academicCategory, 'assistant');
  assert.equal(extracted[1].performanceScore, 92);
});

runTest('Parser treats غير منضبط as negative score instead of positive default', () => {
  const res = parseArabicCommandLocally('دكتور يوسف انور اداؤه غير منضبط', []);
  assert.equal(res.action, 'create_evaluations');
  assert.equal(res.evaluations.length, 1);
  assert.ok(res.evaluations[0].performanceScore <= 55);
  assert.equal(res.evaluations[0].performanceGrade, 'يحتاج تحسين');
});

runTest('Colloquial person query (عايز اعرف تقييمه ايه) returns person report without phantom record', () => {
  const res = parseArabicCommandLocally('عايز اعرف الدكتور طارق محمود تقييمه ايه', sampleHistory);
  assert.equal(res.action, 'person_report');
  assert.equal(res.evaluations.length, 0);
  assert.ok((res.matchedNames ?? []).length >= 1);
});

runTest('Parser extracts explicit 1-to-5 spoken & numeric ratings accurately', () => {
  const res = parseArabicCommandLocally(
    'الدكتور طارق الشافعي أداؤه في الشغل أربعة ونص من خمسة والطلاب 5 من 5',
    sampleHistory
  );
  assert.equal(res.action, 'create_evaluations');
  assert.equal(res.evaluations.length, 1);
  assert.equal(res.evaluations[0].performanceScore, 91);
  assert.equal(res.evaluations[0].studentSatisfaction, 96);
});

runTest('Survey call engine activates only when doctor data exists and parses 1-5 Arabic voice replies', () => {
  assert.equal(extractSurveyCandidates([]).length, 0);
  const candidates = extractSurveyCandidates(sampleHistory);
  assert.equal(candidates.length, 2);

  assert.equal(parseOneToFiveAnswer('أربعة من خمسة').rating, 4);
  assert.equal(parseOneToFiveAnswer('تلاتة ونص').rating, 3.5);
  assert.equal(parseOneToFiveAnswer('٥').rating, 5);
  assert.equal(parseOneToFiveAnswer('ممتاز').rating, 5);
  assert.equal(parseOneToFiveAnswer('مش كويس').rating, 1);
  assert.equal(parseOneToFiveAnswer('عيد السؤال تاني').kind, 'repeat');
  assert.equal(parseOneToFiveAnswer('انهي المكالمة').kind, 'end_call');

  const draft = buildEvaluationDraftFromSurvey(candidates[0], {
    work: 4,
    students: 5,
    commitment: 4,
    lectures: 4.5,
  });
  assert.equal(draft.performanceScore, ratingOneToFiveToPercent(4));
  assert.equal(draft.studentSatisfaction, ratingOneToFiveToPercent(5));
  assert.match(draft.notes, /4\/5/);
});

runTest('Survey call resolves editable roster over evaluations and respects active toggles', () => {
  const roster = [
    {
      id: 'rost_1',
      ownerId: 'u1',
      facultyName: 'د. مصطفى كامل',
      academicCategory: 'faculty' as const,
      academicTitle: 'دكتور',
      department: 'إدارة الأعمال',
      courseName: 'إدارة التسويق',
      active: true,
    },
    {
      id: 'rost_2',
      ownerId: 'u1',
      facultyName: 'م. ندى علاء',
      academicCategory: 'assistant' as const,
      academicTitle: 'معيدة',
      department: 'المحاسبة والمراجعة',
      courseName: '',
      active: false,
    },
  ];

  const resolved = resolveSurveyCallCandidates(roster, sampleHistory);
  assert.equal(resolved.source, 'roster');
  assert.equal(resolved.candidates.length, 1);
  assert.equal(resolved.candidates[0].facultyName, 'د. مصطفى كامل');

  const fallback = resolveSurveyCallCandidates([], sampleHistory);
  assert.equal(fallback.source, 'evaluations');
  assert.equal(fallback.candidates.length, 2);

  const allOff = resolveSurveyCallCandidates([{ ...roster[0], active: false }], sampleHistory);
  assert.equal(allOff.source, 'empty');
  assert.equal(allOff.candidates.length, 0);
});

runTest('Survey call orders custom questions, interpolates {الاسم}, and averages multi-question answers', () => {
  const customQuestions = [
    {
      id: 'sq_2',
      ownerId: 'u1',
      questionText: 'ما تقييمك لـ {الاسم} في التواصل مع الطلاب من واحد لخمسة؟',
      shortLabel: 'التواصل الطلابي',
      targetMetric: 'students' as const,
      sortOrder: 2,
      active: true,
    },
    {
      id: 'sq_1',
      ownerId: 'u1',
      questionText: 'إيه رأيك في أداء {الاسم} داخل قسم {القسم}؟',
      shortLabel: 'أداء القسم',
      targetMetric: 'work' as const,
      sortOrder: 1,
      active: true,
    },
    {
      id: 'sq_3',
      ownerId: 'u1',
      questionText: 'سؤال موقوف مؤقتاً',
      shortLabel: 'موقوف',
      targetMetric: 'work' as const,
      sortOrder: 3,
      active: false,
    },
  ];

  const resolved = resolveSurveyQuestions(customQuestions, 'detailed');
  assert.equal(resolved.isCustom, true);
  assert.equal(resolved.questions.length, 2);
  assert.equal(resolved.questions[0].id, 'sq_1');

  const candidate = extractSurveyCandidates(sampleHistory)[0];
  const prompt1 = resolved.questions[0].buildPrompt(candidate, true, true);
  assert.ok(prompt1.includes(candidate.facultyName));
  assert.ok(prompt1.includes(candidate.department));

  const draft = buildEvaluationDraftFromRecordedAnswers(candidate, [
    { questionId: 'sq_1', shortLabel: 'أداء القسم', targetMetric: 'work', rating: 5 },
    { questionId: 'sq_1b', shortLabel: 'جودة التنفيذ', targetMetric: 'work', rating: 3 },
    { questionId: 'sq_2', shortLabel: 'التواصل الطلابي', targetMetric: 'students', rating: 5 },
  ]);
  // Average of 5 and 3 for work = 4 -> 86%
  assert.equal(draft.performanceScore, ratingOneToFiveToPercent(4));
  assert.equal(draft.studentSatisfaction, ratingOneToFiveToPercent(5));
  assert.match(draft.notes, /أداء القسم 5\/5/);
  assert.match(draft.notes, /التواصل الطلابي 5\/5/);
});

runTest('Editable survey criteria falls back to 5 defaults and respects custom user criteria order', () => {
  const defaults = resolveEditableSurveyCriteria([]);
  assert.equal(defaults.length, 5);
  assert.equal(defaults[1].label, 'التعامل ورضا الطلاب');
  assert.equal(defaults[1].isDefaultFallback, true);

  const custom = resolveEditableSurveyCriteria([
    {
      id: 'crit_2',
      ownerId: 'u1',
      label: 'آراء الطلاب في الامتحانات',
      scoreBucket: 'students',
      sortOrder: 2,
    },
    {
      id: 'crit_1',
      ownerId: 'u1',
      label: 'جودة الشرح العملي',
      scoreBucket: 'lectures',
      sortOrder: 1,
    },
  ]);
  assert.equal(custom.length, 2);
  assert.equal(custom[0].label, 'جودة الشرح العملي');
  assert.equal(custom[1].label, 'آراء الطلاب في الامتحانات');
  assert.equal(custom[0].isDefaultFallback, false);
});

runTest('Dynamic table criteria columns mirror additions/deletions and extract exact scores without fabricating unasked criteria', () => {
  // User deleted "التعامل ورضا الطلاب" and added "المقرر الدراسي"
  const userCriteria = [
    { id: 'c_work', ownerId: 'u1', label: 'الأداء في الشغل', scoreBucket: 'work' as const, sortOrder: 1 },
    { id: 'c_course', ownerId: 'u1', label: 'المقرر الدراسي', scoreBucket: 'overall' as const, sortOrder: 2 },
    { id: 'c_overall', ownerId: 'u1', label: 'التقييم العام (كل المعايير)', scoreBucket: 'overall' as const, sortOrder: 3 },
  ];

  const cols = resolveTableCriteriaColumns(userCriteria);
  assert.equal(cols.length, 2);
  assert.deepEqual(
    cols.map((c) => c.label),
    ['الأداء في الشغل', 'المقرر الدراسي']
  );

  // Survey record that ONLY rated "المقرر الدراسي 5/5"
  const surveyRecord: PerformanceEvaluation = {
    ...sampleHistory[0],
    id: 'eval_survey_custom',
    facultyName: 'د. خالد عيد',
    performanceScore: 96,
    studentSatisfaction: 96,
    commitmentScore: 96,
    academicQuality: 96,
    notes: 'استطلاع رأي صوتي (1–5) بمتوسط 5/5 (ممتاز): المقرر الدراسي 5/5',
  };

  const parsed = parseCriterionRatingsFromNotes(surveyRecord.notes);
  assert.equal(parsed.hasExplicitBreakdown, true);
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].label, 'المقرر الدراسي');
  assert.equal(parsed.entries[0].score, 96);
  assert.equal(parsed.entries[0].ratingOutOfFive, 5);

  const courseScore = resolveCriterionScoreForEvaluation(surveyRecord, cols[1]);
  assert.ok(courseScore);
  assert.equal(courseScore.score, 96);
  assert.equal(courseScore.ratingOutOfFive, 5);

  // Unasked criterion must return null (shown as "—"), NOT fabricated 96%
  const unaskedWorkScore = resolveCriterionScoreForEvaluation(surveyRecord, cols[0]);
  assert.equal(unaskedWorkScore, null);

  // Legacy record without explicit breakdown falls back cleanly to mapped score bucket
  const legacyWorkScore = resolveCriterionScoreForEvaluation(sampleHistory[0], cols[0]);
  assert.ok(legacyWorkScore);
  assert.equal(legacyWorkScore.score, sampleHistory[0].performanceScore);

  const courseAvg = computeAverageForCriterion([surveyRecord], cols[1]);
  assert.equal(courseAvg.count, 1);
  assert.equal(courseAvg.average, 96);
});

// 2. Input Sanitization & Boundary Tests
runTest('sanitizeEvaluationInput clamps out-of-range scores and fixes invalid dates', () => {
  const clean = sanitizeEvaluationInput({
    facultyName: '   د. اختبار الأمان   ',
    academicCategory: 'faculty',
    academicTitle: '',
    department: '',
    courseName: '',
    evaluationDate: 'not-a-date',
    performanceScore: 999,
    studentSatisfaction: -40,
    commitmentScore: 105,
    academicQuality: -1,
    notes: 'x'.repeat(2000),
    source: 'manual',
  });
  assert.equal(clean.facultyName, 'د. اختبار الأمان');
  assert.match(clean.evaluationDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(clean.performanceScore, 100);
  assert.equal(clean.studentSatisfaction, 0);
  assert.equal(clean.commitmentScore, 100);
  assert.equal(clean.academicQuality, 0);
  assert.ok(clean.notes.length <= 1000);
});

// 3. Verified Backup & Restore Tests (Checklist #15)
runTest('Backup round-trip exports valid checksum and restores cleanly', () => {
  const payload = buildBackupPayload(sampleHistory, 'مسؤول الجودة');
  assert.equal(payload.recordCount, sampleHistory.length);
  assert.ok(payload.checksum.length === 16);

  // Restore into empty database
  const restored = parseAndValidateBackupJson(JSON.stringify(payload), []);
  assert.equal(restored.ok, true);
  if (restored.ok) {
    assert.equal(restored.recordsToImport.length, sampleHistory.length);
    assert.equal(restored.skippedDuplicates, 0);
    assert.equal(restored.recordsToImport[0].facultyName, 'أ.د. طارق محمود الشافعي');
  }

  // Restore into database that already contains the records -> deduplicates
  const deduped = parseAndValidateBackupJson(JSON.stringify(payload), sampleHistory);
  assert.equal(deduped.ok, true);
  if (deduped.ok) {
    assert.equal(deduped.recordsToImport.length, 0);
    assert.equal(deduped.skippedDuplicates, sampleHistory.length);
  }
});

runTest('Backup restore rejects tampered checksum and invalid JSON', () => {
  const payload = buildBackupPayload(sampleHistory, 'مسؤول الجودة');
  payload.evaluations[0].performanceScore = 10; // Tamper without updating checksum
  const tampered = parseAndValidateBackupJson(JSON.stringify(payload), []);
  assert.equal(tampered.ok, false);

  const malformed = parseAndValidateBackupJson('{not valid json', []);
  assert.equal(malformed.ok, false);
});

runTest('Release updater parses Beta (beta-v1.0.35) and Production (v1.0.35) tags accurately', () => {
  assert.equal(normalizeVersionFromTag('beta-v1.0.35'), '1.0.35');
  assert.equal(normalizeVersionFromTag('v1.0.35'), '1.0.35');
  assert.equal(parseVersionCodeFromTag('beta-v1.0.35'), 35);
  assert.equal(parseVersionCodeFromTag('v1.0.35'), 35);
  assert.ok(compareSemver('beta-v1.0.36', '1.0.35') > 0);
  assert.equal(compareSemver('beta-v1.0.35', 'v1.0.35'), 0);
  assert.ok(compareSemver('1.0.34', 'beta-v1.0.35') < 0);
});

runTest('Beta channel isolates all Firestore collections and localStorage keys from Production', () => {
  assert.equal(FIRESTORE_BASE_COLLECTIONS.length, 9);
  assert.ok(FIRESTORE_BASE_COLLECTIONS.includes('evaluationCategories'));
  assert.ok(FIRESTORE_BASE_COLLECTIONS.includes('generalSurveyTopics'));
  for (const col of FIRESTORE_BASE_COLLECTIONS) {
    assert.equal(resolveFirestoreCollectionName(col, false), col);
    assert.equal(resolveFirestoreCollectionName(col, true), `beta_${col}`);
    assert.notEqual(
      resolveFirestoreCollectionName(col, false),
      resolveFirestoreCollectionName(col, true)
    );
  }
  assert.equal(
    resolveChannelStorageKey('giza_quality_local_evaluations_v1', false),
    'giza_quality_local_evaluations_v1'
  );
  assert.equal(
    resolveChannelStorageKey('giza_quality_local_evaluations_v1', true),
    'giza_quality_local_evaluations_v1_beta'
  );
});

runTest('Custom evaluation categories resolve labels, preserve IDs through sanitization and backup, and work in voice parser', () => {
  const customCategories: EvaluationCategoryItem[] = [
    {
      id: 'cat_labs_01',
      ownerId: 'u1',
      name: 'المعامل والقاعات الدراسية',
      itemLabel: 'معمل / قاعة',
      sortOrder: 1,
    },
    {
      id: 'cat_staff_02',
      ownerId: 'u1',
      name: 'الموظفون والإداريون',
      itemLabel: 'موظف',
      sortOrder: 2,
    },
  ];
  setActiveEvaluationCategories(customCategories);

  assert.equal(normalizeCategoryId('cat_labs_01'), 'cat_labs_01');
  assert.equal(normalizeCategoryId('invalid category!!'), 'faculty');
  assert.equal(getCategoryLabel('cat_labs_01', customCategories), 'المعامل والقاعات الدراسية');
  assert.equal(getCategoryItemLabel('cat_staff_02', customCategories), 'موظف');

  const sanitized = sanitizeEvaluationInput({
    facultyName: 'معمل الحاسب الآلي 1',
    academicCategory: 'cat_labs_01',
    academicTitle: '',
    department: '',
    courseName: '',
    evaluationDate: '2026-12-09',
    performanceScore: 92,
    studentSatisfaction: 90,
    commitmentScore: 95,
    academicQuality: 91,
    notes: 'جاهزية ممتازة للأجهزة والتكييف',
    source: 'manual',
  });
  assert.equal(sanitized.academicCategory, 'cat_labs_01');
  assert.equal(sanitized.academicTitle, 'معمل / قاعة');
  assert.equal(sanitized.department, 'المعامل والقاعات الدراسية');

  const customEval: PerformanceEvaluation = {
    ...sampleHistory[0],
    id: 'eval_custom_1',
    facultyName: 'معمل الحاسب الآلي 1',
    academicCategory: 'cat_labs_01',
    academicTitle: 'معمل / قاعة',
    department: 'المعامل والقاعات الدراسية',
  };
  const backup = buildBackupPayload([customEval], 'مسؤول الجودة');
  const restored = parseAndValidateBackupJson(JSON.stringify(backup), []);
  assert.equal(restored.ok, true);
  if (restored.ok) {
    assert.equal(restored.recordsToImport[0].academicCategory, 'cat_labs_01');
  }

  const parsedVoice = parseArabicCommandLocally(
    'قيّم معمل الحاسب 1 ممتاز 95%',
    sampleHistory,
    customCategories
  );
  assert.equal(parsedVoice.action, 'create_evaluations');
  assert.equal(parsedVoice.evaluations.length, 1);
  assert.equal(parsedVoice.evaluations[0].academicCategory, 'cat_labs_01');
  assert.match(parsedVoice.evaluations[0].facultyName, /معمل الحاسب 1/);
  assert.equal(parsedVoice.evaluations[0].performanceScore, 95);

  setActiveEvaluationCategories([]);
});

runTest('General (non-doctor) survey call builds direct prompts, saves under general_topic category, and extracts 1-5 ratings', () => {
  const topic = {
    topicName: 'المقرر الدراسي',
    questionText: 'ما رأيك في المقرر الدراسي وجودة محتواه؟',
    groupName: 'العملية التعليمية',
  };

  const firstPrompt = buildGeneralTopicPrompt(topic, true);
  assert.ok(firstPrompt.includes('المقرر الدراسي'));
  assert.ok(firstPrompt.includes('من واحد لخمسة'));

  const nextPrompt = buildGeneralTopicPrompt(
    {
      topicName: 'المعامل والقاعات',
      questionText: 'ما رأيك في المعامل من واحد لخمسة؟',
    },
    false,
    'يا سلام!'
  );
  assert.ok(nextPrompt.startsWith('يا سلام!'));
  assert.ok(nextPrompt.includes('المعامل والقاعات'));

  const draft = buildEvaluationDraftFromGeneralTopicRating(topic, 4.5, 'الفرقة الثالثة');
  assert.equal(draft.academicCategory, GENERAL_TOPIC_CATEGORY);
  assert.equal(draft.facultyName, 'المقرر الدراسي');
  assert.equal(draft.department, 'العملية التعليمية');
  assert.equal(draft.courseName, 'الفرقة الثالثة');
  assert.equal(draft.performanceScore, ratingOneToFiveToPercent(4.5));
  assert.equal(draft.performanceGrade, 'ممتاز');
  assert.match(draft.notes, /4\.5\/5/);

  assert.equal(extractGeneralTopicRatingOutOfFive(draft.notes, draft.performanceScore), 4.5);
  assert.equal(extractGeneralTopicRatingOutOfFive('ملاحظة بدون نجوم', 96), 5);
  assert.equal(getCategoryLabel(GENERAL_TOPIC_CATEGORY), 'تقييمات أخرى (غير الدكاترة)');
  assert.equal(getCategoryItemLabel(GENERAL_TOPIC_CATEGORY), 'بند تقييم عام');
});

runTest('Notification preferences sanitize invalid values, protect custom audio data, and support presets', () => {
  const cleaned = sanitizeNotificationPreferences({
    theme: 'invalid_theme' as unknown as typeof DEFAULT_NOTIFICATION_PREFERENCES.theme,
    cardStyle: 'glass_spotlight',
    position: 'top-center',
    animation: 'bounce',
    size: 'large',
    durationSec: 99,
    volume: -25,
    ringtone: 'custom_audio',
    customAudioDataUrl: 'javascript:alert(1)',
    customAudioName: 'malicious',
  });

  assert.equal(cleaned.theme, DEFAULT_NOTIFICATION_PREFERENCES.theme);
  assert.equal(cleaned.cardStyle, 'glass_spotlight');
  assert.equal(cleaned.position, 'top-center');
  assert.equal(cleaned.animation, 'bounce');
  assert.equal(cleaned.size, 'large');
  assert.equal(cleaned.durationSec, 12);
  assert.equal(cleaned.volume, 0);
  // Unsafe non-audio URL must be stripped and ringtone must fall back to built-in chime
  assert.equal(cleaned.customAudioDataUrl, '');
  assert.equal(cleaned.ringtone, DEFAULT_NOTIFICATION_PREFERENCES.ringtone);

  const validCustom = sanitizeNotificationPreferences({
    ringtone: 'custom_audio',
    customAudioDataUrl: 'data:audio/mpeg;base64,SUQzAwAAAAAA',
    customAudioName: 'نغمة المكتب',
  });
  assert.equal(validCustom.ringtone, 'custom_audio');
  assert.equal(getRingtoneLabel(validCustom), 'نغمتك: نغمة المكتب');
  assert.ok(NOTIFICATION_STYLE_PRESETS.length >= 5);
  assert.equal(
    NOTIFICATION_PREFS_STORAGE_KEY,
    resolveChannelStorageKey('giza_notification_prefs_v1')
  );

  // Native Android phone notification fields & unsafe URI stripping
  const unsafeNativeUri = sanitizeNotificationPreferences({
    ringtone: 'native_phone_ringtone',
    nativeRingtoneUri: 'file:///etc/passwd',
    nativeRingtoneName: 'bad',
    phoneLockScreenMode: 'private',
    phoneVibrationPattern: 'strong',
    phoneBadgeText: '   إدارة الجودة   ',
    serviceStatusText: 'متصل لاستقبال التنبيهات',
  });
  assert.equal(unsafeNativeUri.nativeRingtoneUri, '');
  assert.equal(unsafeNativeUri.ringtone, DEFAULT_NOTIFICATION_PREFERENCES.ringtone);
  assert.equal(unsafeNativeUri.phoneLockScreenMode, 'private');
  assert.equal(unsafeNativeUri.phoneVibrationPattern, 'strong');
  assert.equal(unsafeNativeUri.phoneBadgeText, 'إدارة الجودة');
  assert.equal(unsafeNativeUri.serviceStatusText, 'متصل لاستقبال التنبيهات');

  const validNativeRing = sanitizeNotificationPreferences({
    ringtone: 'native_phone_ringtone',
    nativeRingtoneUri: 'content://media/internal/audio/media/42',
    nativeRingtoneName: 'Spaceline',
  });
  assert.equal(validNativeRing.ringtone, 'native_phone_ringtone');
  assert.equal(getRingtoneLabel(validNativeRing), 'نغمة الهاتف: Spaceline');
  const nativePayload = JSON.parse(buildNativeNotificationStylePayload(validNativeRing));
  assert.equal(nativePayload.nativeRingtoneUri, 'content://media/internal/audio/media/42');
  assert.equal(nativePayload.phoneCustomLayout, true);
  assert.equal(nativePayload.phoneColorFillMode, 'full_card');
  assert.equal(nativePayload.colorizeServiceBar, true);

  // Full-card custom RGB color customization & auto-contrast safety
  assert.equal(sanitizeHexColor('#7c3aed', '#064E3B'), '#7C3AED');
  assert.equal(sanitizeHexColor('javascript:bad', '#064E3B'), '#064E3B');
  const darkAuto = deriveAutoContrastColors('#1E1B4B');
  assert.equal(darkAuto.textColor, '#FFFFFF');
  const lightAuto = deriveAutoContrastColors('#FDE047');
  assert.equal(lightAuto.textColor, '#0F172A');

  const customColorPrefs = sanitizeNotificationPreferences({
    theme: 'custom_color',
    customBgColor: '#be185d',
    customBgEndColor: '#db2777',
    useCustomGradient: true,
    phoneColorFillMode: 'full_card',
    colorizeServiceBar: true,
    ringtone: 'oriental_oud',
  });
  assert.equal(customColorPrefs.theme, 'custom_color');
  assert.equal(customColorPrefs.customBgColor, '#BE185D');
  assert.equal(customColorPrefs.ringtone, 'oriental_oud');
  const resolvedPalette = resolveEffectiveNotificationColors(customColorPrefs);
  assert.equal(resolvedPalette.bgColor, '#BE185D');
  assert.equal(resolvedPalette.bgEndColor, '#DB2777');
  assert.equal(resolvedPalette.useGradient, true);
  assert.ok(BUILTIN_RINGTONES.length >= 10);
  assert.ok(QUICK_FULL_COLOR_SWATCHES.length >= 16);

  const customColorPayload = JSON.parse(buildNativeNotificationStylePayload(customColorPrefs));
  assert.equal(customColorPayload.bgColor, '#BE185D');
  assert.equal(customColorPayload.bgEndColor, '#DB2777');
  assert.equal(customColorPayload.phoneColorFillMode, 'full_card');
  assert.equal(customColorPayload.ringtone, 'oriental_oud');
});

runTest('Static updates manifest parser isolates Beta/Production channels and strips untrusted download URLs', () => {
  const repo = 'anwaryousif800-jpg/IGIZA';
  const manifest = {
    schemaVersion: 1,
    generatedAt: '2026-12-10T12:00:00.000Z',
    repo,
    production: {
      latest: {
        tag: 'v1.0.37',
        version: '1.0.37',
        versionCode: 37,
        publishedAt: '2026-12-10T11:00:00Z',
        releaseNotes: 'تحديث رسمي مستقر',
        apkDownloadUrl: `https://github.com/${repo}/releases/download/v1.0.37/giza-quality-v1.0.37.apk`,
        exeDownloadUrl: 'https://evil.example.com/fake.exe',
        liveBundleUrl: `https://github.com/${repo}/releases/download/v1.0.37/giza-web-bundle-v1.0.37.zip`,
        releasePageUrl: `https://github.com/${repo}/releases/tag/v1.0.37`,
      },
      history: [],
    },
    beta: {
      latest: {
        tag: 'beta-v1.0.38',
        version: '1.0.38',
        versionCode: 38,
        publishedAt: '2026-12-10T12:00:00Z',
        releaseNotes: 'نسخة بروفا جديدة',
        apkDownloadUrl: `https://github.com/${repo}/releases/download/beta-v1.0.38/giza-quality-beta-v1.0.38.apk`,
        exeDownloadUrl: `https://github.com/${repo}/releases/download/beta-v1.0.38/giza-quality-beta-setup-v1.0.38.exe`,
        liveBundleUrl: `https://github.com/${repo}/releases/download/beta-v1.0.38/giza-web-bundle-beta-v1.0.38.zip`,
        releasePageUrl: `https://github.com/${repo}/releases/tag/beta-v1.0.38`,
      },
      history: [
        {
          tag: 'beta-v1.0.38',
          version: '1.0.38',
          versionCode: 38,
          publishedAt: '2026-12-10T12:00:00Z',
          releaseNotes: '',
          apkDownloadUrl: `https://github.com/${repo}/releases/download/beta-v1.0.38/giza-quality-beta-v1.0.38.apk`,
          exeDownloadUrl: '',
          liveBundleUrl: '',
          releasePageUrl: `https://github.com/${repo}/releases/tag/beta-v1.0.38`,
        },
        {
          tag: 'beta-v1.0.36',
          version: '1.0.36',
          versionCode: 36,
          publishedAt: '2026-12-09T12:00:00Z',
          releaseNotes: '',
          apkDownloadUrl: `https://github.com/${repo}/releases/download/beta-v1.0.36/giza-quality-beta-v1.0.36.apk`,
          exeDownloadUrl: '',
          liveBundleUrl: '',
          releasePageUrl: `https://github.com/${repo}/releases/tag/beta-v1.0.36`,
        },
      ],
    },
  };

  assert.equal(isTrustedGithubRepoUrl(`https://github.com/${repo}/releases/tag/v1.0.37`, repo), true);
  assert.equal(isTrustedGithubRepoUrl('https://evil.example.com/app.apk', repo), false);
  assert.equal(isTrustedGithubRepoUrl('https://github.com/other/repo/releases/tag/v1', repo), false);

  const prod = parseUpdatesManifestForChannel(manifest, repo, 'production');
  assert.ok(prod?.latest);
  assert.equal(prod.latest.version, '1.0.37');
  assert.equal(prod.latest.versionCode, 37);
  assert.ok(prod.latest.apkDownloadUrl.includes('giza-quality-v1.0.37.apk'));
  // Untrusted host must be stripped to empty string
  assert.equal(prod.latest.exeDownloadUrl, '');

  const beta = parseUpdatesManifestForChannel(manifest, repo, 'beta');
  assert.ok(beta?.latest);
  assert.equal(beta.latest.tag, 'beta-v1.0.38');
  assert.equal(beta.history.length, 2);

  // Malformed payloads must safely return null so failover continues
  assert.equal(parseUpdatesManifestForChannel(null, repo, 'beta'), null);
  assert.equal(parseUpdatesManifestForChannel('not-json', repo, 'beta'), null);
});

runTest('Android native generator contains zero illegal Java string escape sequences', () => {
  const scriptPath = path.resolve(process.cwd(), 'scripts/setup-android-native.mjs');
  const source = fs.readFileSync(scriptPath, 'utf8');

  // Extract every template literal passed to writeFileSync for a .java file by evaluating
  // string literal escape sequences inside all Java code blocks in setup-android-native.mjs.
  // In Java source code, valid string escapes after a single backslash are strictly: b t n f r " ' \ 0-7 u
  const javaBlockRe = /const\s+\w+Java\s*=\s*`([\s\S]*?)`;/g;
  let blockCount = 0;
  let match: RegExpExecArray | null;
  while ((match = javaBlockRe.exec(source)) !== null) {
    blockCount += 1;
    // Simulate JS template literal unescaping for backslashes: \\ -> \
    const rawTemplate = match[1];
    const evaluated = rawTemplate.replace(/\\(.)/gs, (_m, ch: string) => {
      if (ch === '\\') return '\\';
      if (ch === '`') return '`';
      if (ch === '$') return '$';
      if (ch === 'n') return '\n';
      if (ch === 'r') return '\r';
      if (ch === 't') return '\t';
      return ch;
    });

    // Scan double-quoted Java string literals line-by-line
    const lines = evaluated.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      // Skip single-line comments
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*')) continue;

      let inString = false;
      for (let c = 0; c < line.length; c += 1) {
        const ch = line[c];
        if (!inString) {
          if (ch === '/' && line[c + 1] === '/') break;
          if (ch === '"') inString = true;
        } else if (ch === '\\') {
          const next = line[c + 1];
          assert.ok(
            next !== undefined && /[btnfr"'\\0-7u]/.test(next),
            `Illegal Java escape "\\${next ?? ''}" in generated Java line: ${line.trim()}`
          );
          c += 1;
        } else if (ch === '"') {
          inString = false;
        }
      }
    }
  }
  assert.ok(blockCount >= 3, `Expected at least 3 generated Java class blocks, found ${blockCount}`);
});

runTest('Spreadsheet formula neutralization blocks injection payloads while preserving normal text', () => {
  assert.equal(neutralizeSpreadsheetFormula('=CMD|\' /C calc\'!A0'), '\'=CMD|\' /C calc\'!A0');
  assert.equal(neutralizeSpreadsheetFormula('+SUM(A1:A5)'), '\'+SUM(A1:A5)');
  assert.equal(neutralizeSpreadsheetFormula('@SUM(1+1)*cmd'), '\'@SUM(1+1)*cmd');
  assert.equal(neutralizeSpreadsheetFormula('-2+3+cmd|\' /C calc\'!A0'), '\'-2+3+cmd|\' /C calc\'!A0');
  assert.equal(neutralizeSpreadsheetFormula('\t=1+1'), '\'\t=1+1');
  // Benign placeholders and normal Arabic text stay clean
  assert.equal(neutralizeSpreadsheetFormula('-'), '-');
  assert.equal(neutralizeSpreadsheetFormula('—'), '—');
  assert.equal(neutralizeSpreadsheetFormula('-5'), '-5');
  assert.equal(neutralizeSpreadsheetFormula('د. أحمد محمود'), 'د. أحمد محمود');
});

runTest('Motion effects engine sanitizes preferences, cycles top/bottom/right/left/circle, and builds valid variants', () => {
  const sanitized = sanitizeMotionPreferences({
    enabled: true,
    pageTransition: 'invalid_mode' as unknown as typeof DEFAULT_MOTION_PREFERENCES.pageTransition,
    speed: 'cinematic',
    floatingCircles: true,
    tapRippleCircle: false,
  });
  assert.equal(sanitized.pageTransition, DEFAULT_MOTION_PREFERENCES.pageTransition);
  assert.equal(sanitized.speed, 'cinematic');
  assert.equal(sanitized.tapRippleCircle, false);

  // auto_mix rotates through all directional + circle reveal effects
  const seen = new Set(AUTO_MIX_SEQUENCE.map((_, i) => resolveTransitionForStep('auto_mix', i)));
  assert.ok(seen.has('from_top'));
  assert.ok(seen.has('from_bottom'));
  assert.ok(seen.has('from_right'));
  assert.ok(seen.has('from_left'));
  assert.ok(seen.has('circle_reveal'));

  const circleVariant = getPageTransitionMotionVariants('circle_reveal', 0.38);
  assert.match(String(circleVariant.initial.clipPath), /circle\(/);
  assert.match(String(circleVariant.animate.clipPath), /circle\(145%/);

  // Expanded notification animations & visual effects sanitize properly
  const notifAnim = sanitizeNotificationPreferences({
    animation: 'circle_reveal',
    visualEffect: 'ripple_waves',
  });
  assert.equal(notifAnim.animation, 'circle_reveal');
  assert.equal(notifAnim.visualEffect, 'ripple_waves');

  const notifInvalid = sanitizeNotificationPreferences({
    animation: 'unknown_anim' as unknown as typeof DEFAULT_NOTIFICATION_PREFERENCES.animation,
    visualEffect: 'unknown_fx' as unknown as typeof DEFAULT_NOTIFICATION_PREFERENCES.visualEffect,
  });
  assert.equal(notifInvalid.animation, DEFAULT_NOTIFICATION_PREFERENCES.animation);
  assert.equal(notifInvalid.visualEffect, DEFAULT_NOTIFICATION_PREFERENCES.visualEffect);
});

runTest('Updater enforces direct binary downloads only and blocks all GitHub repo HTML page redirects', () => {
  const repo = 'anwaryousif800-jpg/IGIZA';

  // Valid direct binary release asset URLs pass
  assert.equal(
    isDirectReleaseAssetUrl(
      `https://github.com/${repo}/releases/download/beta-v1.0.45/giza-quality-beta-v1.0.45.apk`,
      repo,
      '.apk'
    ),
    true
  );
  assert.equal(
    isDirectReleaseAssetUrl(
      `https://github.com/${repo}/releases/download/v1.0.45/giza-quality-setup-v1.0.45.exe`,
      repo,
      '.exe'
    ),
    true
  );

  // GitHub repository pages, release tag pages, latest pages, wrong extensions & traversal MUST be rejected
  assert.equal(isDirectReleaseAssetUrl(`https://github.com/${repo}`, repo, '.apk'), false);
  assert.equal(isDirectReleaseAssetUrl(`https://github.com/${repo}/releases/latest`, repo, '.apk'), false);
  assert.equal(isDirectReleaseAssetUrl(`https://github.com/${repo}/releases/tag/v1.0.45`, repo, '.apk'), false);
  assert.equal(
    isDirectReleaseAssetUrl(
      `https://github.com/${repo}/releases/download/v1.0.45/giza-quality-setup-v1.0.45.exe`,
      repo,
      '.apk'
    ),
    false
  );
  assert.equal(
    isDirectReleaseAssetUrl(
      `https://github.com/${repo}/releases/download/../evil.apk`,
      repo,
      '.apk'
    ),
    false
  );

  // Manifest parser must strip releasePageUrl and strip non-APK links from apkDownloadUrl
  const parsed = parseUpdatesManifestForChannel(
    {
      schemaVersion: 1,
      production: {
        latest: {
          tag: 'v1.0.45',
          version: '1.0.45',
          versionCode: 45,
          apkDownloadUrl: `https://github.com/${repo}/releases/tag/v1.0.45`,
          exeDownloadUrl: `https://github.com/${repo}/releases/download/v1.0.45/giza-quality-setup-v1.0.45.exe`,
          releasePageUrl: `https://github.com/${repo}/releases/tag/v1.0.45`,
        },
        history: [],
      },
    },
    repo,
    'production'
  );
  assert.ok(parsed?.latest);
  assert.equal(parsed.latest.apkDownloadUrl, '');
  assert.equal(parsed.latest.releasePageUrl, '');
  assert.ok(parsed.latest.exeDownloadUrl.endsWith('.exe'));

  // Android native generator must NEVER fall back to GitHub releases/latest or html_url,
  // and must stay Google Play Protect clean (NO REQUEST_INSTALL_PACKAGES or in-app APK dropper)
  const androidScript = fs.readFileSync(
    path.resolve(process.cwd(), 'scripts/setup-android-native.mjs'),
    'utf8'
  );
  assert.equal(
    androidScript.includes('downloadUrl = "https://github.com/${GITHUB_REPO}/releases/latest"'),
    false
  );
  assert.equal(androidScript.includes('release.optString("html_url"'), false);
  assert.equal(androidScript.includes('android.permission.REQUEST_INSTALL_PACKAGES'), false);
  assert.equal(androidScript.includes('ACTION_MANAGE_UNKNOWN_APP_SOURCES'), false);
  assert.equal(androidScript.includes('application/vnd.android.package-archive'), false);
  assert.equal(androidScript.includes('ApkUpdateDownloader'), false);
  assert.ok(androidScript.includes('lowerPath.endsWith("/releases/latest")'));
  assert.ok(androidScript.includes('UpdateCheckWorker.isDirectApkDownloadUrl'));
  assert.ok(androidScript.includes('openDirectUpdateUrl'));
});

runTest('Human assistant voice uses Gemini 3.8 Flash TTS profiles, clean Arabic speech, and Android neural voice selection', () => {
  assert.equal(ASSISTANT_VOICE_PROFILES.length, 4);
  const sanitized = sanitizeAssistantVoicePrefs({ voiceProfile: 'invalid', speechRate: 2.5 });
  assert.equal(sanitized.voiceProfile, 'warm_male');
  assert.equal(sanitized.speechRate, 1.15);

  const validFemale = sanitizeAssistantVoicePrefs({ voiceProfile: 'warm_female', speechRate: 0.94 });
  assert.equal(validFemale.voiceProfile, 'warm_female');
  assert.equal(validFemale.speechRate, 0.94);

  const spoken = normalizeArabicForHumanSpeech('**ممتاز** — التقييم 95% #جودة');
  assert.equal(spoken.includes('*'), false);
  assert.equal(spoken.includes('#'), false);
  assert.ok(spoken.includes('95 في المية'));

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.ok(serverSrc.includes("'gemini-3.8-flash-tts'"));
  assert.ok(serverSrc.includes("voiceName: 'Charon'"));
  assert.ok(serverSrc.includes("voiceName: 'Zephyr'"));
  assert.ok(serverSrc.includes("voiceName: 'Kore'"));
  assert.ok(serverSrc.includes("voiceName: 'Fenrir'"));

  const androidScript = fs.readFileSync(
    path.resolve(process.cwd(), 'scripts/setup-android-native.mjs'),
    'utf8'
  );
  assert.ok(androidScript.includes('"com.google.android.tts"'));
  assert.ok(androidScript.includes('applyHumanArabicVoice'));
  assert.ok(androidScript.includes('Voice.QUALITY_VERY_HIGH'));
  assert.ok(androidScript.includes('speakArabicWithProfile'));
});

runTest('Table columns config excludes المقرر الدراسي from academic reports and supports custom labels/ordering/visibility', () => {
  assert.equal(isExcludedCourseCriterionLabel('المقرر الدراسي'), true);
  assert.equal(isExcludedCourseCriterionLabel('المقرر'), true);
  assert.equal(isExcludedCourseCriterionLabel('  مقرر دراسي '), true);
  assert.equal(isExcludedCourseCriterionLabel('جودة الشرح والأداء'), false);

  const customCriteria = [
    {
      id: 'crit_course',
      ownerId: 'u1',
      label: 'المقرر الدراسي',
      description: 'لا يخص الدكاترة',
      scoreBucket: 'students' as const,
      active: true,
      sortOrder: 1,
    },
    {
      id: 'crit_explain',
      ownerId: 'u1',
      label: 'الشرح والتفاعل',
      description: 'تقييم شرح الدكتور',
      scoreBucket: 'lectures' as const,
      active: true,
      sortOrder: 2,
    },
  ];
  const filtered = filterAcademicCriteriaColumns(resolveTableCriteriaColumns(customCriteria));
  assert.equal(filtered.some((c) => c.label.includes('المقرر')), false);
  assert.equal(filtered.some((c) => c.label === 'الشرح والتفاعل'), true);

  const defaults = createDefaultTableColumnsPreferences(customCriteria);
  assert.equal(defaults.academic.columns.some((c) => c.label.includes('المقرر')), false);
  assert.equal(defaults.general.columns.some((c) => c.label.includes('المقرر')), false);

  // Sanitize renamed/reordered/custom columns & reject hiding all columns
  const customized = sanitizeTableColumnsPreferences(
    {
      academic: {
        reportTitle: 'تقرير مخصص <script>alert(1)</script>',
        tableTitle: 'جدول دكاترة المعهد',
        columns: [
          { key: 'department', label: 'الشعبة الدراسية', visible: true },
          { key: 'name', label: 'اسم عضو هيئة التدريس', visible: true },
          { key: 'course', label: 'المقرر', visible: true }, // legacy course key must be stripped
          { key: 'custom:sig1', label: 'توقيع العميد', visible: true, isCustomBlank: true },
        ],
      },
      general: {
        columns: [{ key: 'topic', label: 'البند العام', visible: false }],
      },
    },
    customCriteria
  );
  assert.equal(customized.academic.columns[0].key, 'department');
  assert.equal(customized.academic.columns[0].label, 'الشعبة الدراسية');
  assert.equal(customized.academic.columns.some((c) => c.key === 'course'), false);
  assert.equal(customized.academic.columns.some((c) => c.key === 'custom:sig1'), true);
  // At least one column must stay visible
  assert.equal(customized.general.columns.some((c) => c.visible), true);
});

runTest('PrintableReport strictly separates Academic vs General tables, omits المقرر الدراسي, and escapes custom headers', () => {
  const generalEval: PerformanceEvaluation = {
    ...sampleHistory[0],
    id: 'gen_1',
    facultyName: 'الكافيتريا والخدمات المقدمة للطلاب',
    academicCategory: GENERAL_TOPIC_CATEGORY,
    academicTitle: 'تقييم عام',
    department: 'الخدمات والمرافق',
    courseName: 'ما رأيك في الكافيتريا؟',
    performanceScore: 80,
    performanceGrade: 'جيد جداً',
    notes: 'التقييم العام: 4 من 5',
  };
  const mixed = [...sampleHistory, generalEval];
  const criteriaWithCourse = [
    {
      id: 'crit_course',
      ownerId: 'u1',
      label: 'المقرر الدراسي',
      description: '',
      scoreBucket: 'students' as const,
      active: true,
      sortOrder: 1,
    },
  ];

  const prefs = createDefaultTableColumnsPreferences(criteriaWithCourse);
  prefs.academic.columns[0].label = 'اسم الدكتور <img src=x onerror=alert(1)>';

  const academicHtml = buildStandaloneReportHtml({
    evaluations: mixed,
    surveyCriteria: criteriaWithCourse,
    evaluatorName: 'مسؤول الجودة',
    viewMode: 'detailed',
    reportScope: 'academic',
    filterDescription: 'أعضاء هيئة التدريس والمعيدين',
    logoSrc: '/giza-logo.png',
    columnsPrefs: prefs,
  });
  assert.ok(academicHtml.includes('أ.د. طارق محمود الشافعي'));
  assert.equal(academicHtml.includes('الكافيتريا والخدمات المقدمة للطلاب'), false);
  assert.equal(academicHtml.includes('المقرر الدراسي'), false);
  assert.equal(academicHtml.includes('<th class="text-right">المقرر</th>'), false);
  assert.equal(academicHtml.includes('<img src=x'), false);
  assert.ok(academicHtml.includes('&lt;img src=x onerror=alert(1)&gt;'));

  const generalHtml = buildStandaloneReportHtml({
    evaluations: mixed,
    surveyCriteria: criteriaWithCourse,
    evaluatorName: 'مسؤول الجودة',
    viewMode: 'detailed',
    reportScope: 'general',
    filterDescription: 'التقييمات الأخرى',
    logoSrc: '/giza-logo.png',
    columnsPrefs: prefs,
  });
  assert.ok(generalHtml.includes('الكافيتريا والخدمات المقدمة للطلاب'));
  assert.equal(generalHtml.includes('أ.د. طارق محمود الشافعي'), false);
  assert.equal(generalHtml.includes('المقرر الدراسي'), false);
  assert.equal(generalHtml.includes('أعضاء مقيّمون'), false);
  assert.ok(generalHtml.includes('البنود المقيّمة'));
});

runTest('Native APK, Windows Desktop, and GitHub Pages PWA resolve live Cloud Run API for Gemini 3.8 human voices', () => {
  assert.equal(
    resolveEffectiveApiBaseUrl({ explicitBase: '', isNativeOrStatic: true }),
    DEFAULT_DEPLOYED_API_BASE
  );
  assert.equal(
    resolveEffectiveApiBaseUrl({ explicitBase: '', isNativeOrStatic: false }),
    ''
  );
  assert.equal(
    resolveEffectiveApiBaseUrl({ explicitBase: 'https://custom.example.com/', isNativeOrStatic: true }),
    'https://custom.example.com'
  );

  const workflow = fs.readFileSync(
    path.resolve(process.cwd(), '.github/workflows/build-apk.yml'),
    'utf8'
  );
  assert.ok(workflow.includes(DEFAULT_DEPLOYED_API_BASE));
});

async function runAsyncTests() {
  try {
    const bytes = await buildSafeXlsxUint8Array([
      {
        name: 'سجل التقييم / الاختبار',
        rtl: true,
        colWidths: [10, 28, 16],
        rows: [
          ['م', 'الاسم', 'الدرجة'],
          [1, '=HYPERLINK("https://evil.example","اضغط")', 95],
          [2, 'د. سارة & <اختبار>', 88],
        ],
      },
    ]);
    assert.ok(bytes.length > 200);
    const zip = await JSZip.loadAsync(bytes);
    const workbookXml = await zip.file('xl/workbook.xml')?.async('string');
    const sheetXml = await zip.file('xl/worksheets/sheet1.xml')?.async('string');
    assert.ok(workbookXml && workbookXml.includes('سجل التقييم الاختبار'));
    assert.ok(sheetXml && sheetXml.includes('rightToLeft="1"'));
    // Formula cell must be prefixed with apostrophe (escaped as &apos;) and XML special chars escaped
    assert.ok(sheetXml.includes('&apos;=HYPERLINK('));
    assert.ok(sheetXml.includes('د. سارة &amp; &lt;اختبار&gt;'));
    passed += 1;
    console.log('PASS  Safe JSZip XLSX writer builds valid RTL workbook with formula & XML protection');
  } catch (err) {
    console.error('FAIL  Safe JSZip XLSX writer builds valid RTL workbook with formula & XML protection');
    console.error(err);
    process.exitCode = 1;
  }

  if (!process.exitCode) {
    console.log(`\nAll ${passed} automated security, parser, and backup/restore tests passed.`);
  }
}

void runAsyncTests();

