import assert from 'node:assert/strict';
import { parseArabicCommandLocally } from '../src/lib/onDeviceVoiceParser';
import { sanitizeEvaluationInput, type PerformanceEvaluation } from '../src/types/quality';
import {
  buildBackupPayload,
  parseAndValidateBackupJson,
} from '../src/lib/backupRestore';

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
  assert.match(res.assistantReply, /1/);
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
  assert.equal(payload.recordCount, 1);
  assert.ok(payload.checksum.length === 16);

  // Restore into empty database
  const restored = parseAndValidateBackupJson(JSON.stringify(payload), []);
  assert.equal(restored.ok, true);
  if (restored.ok) {
    assert.equal(restored.recordsToImport.length, 1);
    assert.equal(restored.skippedDuplicates, 0);
    assert.equal(restored.recordsToImport[0].facultyName, 'أ.د. طارق محمود الشافعي');
  }

  // Restore into database that already contains the record -> deduplicates
  const deduped = parseAndValidateBackupJson(JSON.stringify(payload), sampleHistory);
  assert.equal(deduped.ok, true);
  if (deduped.ok) {
    assert.equal(deduped.recordsToImport.length, 0);
    assert.equal(deduped.skippedDuplicates, 1);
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

if (!process.exitCode) {
  console.log(`\nAll ${passed} automated security, parser, and backup/restore tests passed.`);
}
