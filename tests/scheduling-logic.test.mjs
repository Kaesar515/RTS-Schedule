import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../index.html", import.meta.url), "utf8");

function extractFunction(name, nextName) {
  const start = source.indexOf(`function ${name}(`);
  const end = source.indexOf(`function ${nextName}(`, start);

  assert.notEqual(start, -1, `Missing function ${name}`);
  assert.notEqual(end, -1, `Missing function after ${name}: ${nextName}`);

  return source.slice(start, end);
}

function extractNamedFunction(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `Missing function ${name}`);

  let depth = 0;
  let end = -1;
  for(let index = start; index < source.length; index++){
    const char = source[index];
    if(char === "{"){
      depth++;
    } else if(char === "}"){
      depth--;
      if(depth === 0){
        end = index + 1;
        break;
      }
    }
  }

  assert.notEqual(end, -1, `Could not extract function ${name}`);
  return source.slice(start, end);
}

const makeReleaseSequence = eval(`(${extractFunction("makeReleaseSequence", "getFailedJobsAtTime")})`);
const getFailedJobsAtTime = eval(`(${extractFunction("getFailedJobsAtTime", "makeScheduleResult")})`);
const makeScheduleResult = eval(`(${extractFunction("makeScheduleResult", "makeJobs")})`);
const makeJobs = eval(`(${extractFunction("makeJobs", "scheduleEDD")})`);
const scheduleEDD = eval(`(${extractFunction("scheduleEDD", "scheduleEDF")})`);
const scheduleEDF = eval(`(${extractFunction("scheduleEDF", "scheduleRMS")})`);
const scheduleRMS = eval(`(${extractFunction("scheduleRMS", "makeResourceJobs")})`);
const makeResourceJobs = eval(`(${extractFunction("makeResourceJobs", "scheduleRMSWithResources")})`);
const scheduleRMSWithResources = eval(
  `(${extractFunction("scheduleRMSWithResources", "computeSolution")})`,
);
const detectMisses = eval(`(${extractNamedFunction("detectMisses")})`);
const getSlotCount = eval(`(${extractNamedFunction("getSlotCount")})`);
const syncImplicitPeriods = eval(`(${extractNamedFunction("syncImplicitPeriods")})`);
const getDeadlineCellMarker = eval(`(${extractNamedFunction("getDeadlineCellMarker")})`);
const snapshotManualState = eval(`(${extractNamedFunction("snapshotManualState")})`);
const groupConflictsByTime = eval(`(${extractNamedFunction("groupConflictsByTime")})`);
const toggleReqMarker = eval(`(${extractFunction("toggleReqMarker", "toggleDeadlineBang")})`);
const formatNumber = eval(`(${extractFunction("formatNumber", "formatJob")})`);
const formatJob = eval(`(${extractFunction("formatJob", "escapeHtml")})`);
const escapeHtml = eval(`(${extractFunction("escapeHtml", "buildAnalysisReportHtml")})`);
const buildAnalysisReportHtml = eval(
  `(${extractFunction("buildAnalysisReportHtml", "renderAnalysisReport")})`,
);

assert.equal(getSlotCount(60), 61, "A shown horizon of 60 must expose cells 0..60.");

const policyDifferenceTasks = [
  { id: 1, exec: 4, deadline: 10, period: 100 },
  { id: 2, exec: 1, deadline: 3, period: 3 },
];

assert.deepEqual(
  scheduleEDD(policyDifferenceTasks, 10).timeline,
  [2, 1, 1, 1, 1, 2, 2, null, null, 2, null],
  "EDD must not preempt Task 1 when Task 2 is released at t=3.",
);

assert.deepEqual(
  scheduleEDF(policyDifferenceTasks, 10).timeline,
  [2, 1, 1, 2, 1, 1, 2, null, null, 2, null],
  "EDF must preempt Task 1 at t=3 for Task 2's earlier absolute deadline.",
);

const rmsPolicyDifferenceTasks = [
  { id: 1, exec: 1, deadline: 50, period: 4 },
  { id: 2, exec: 2, deadline: 6, period: 10 },
];

assert.deepEqual(
  scheduleRMS(rmsPolicyDifferenceTasks, 6).timeline,
  [1, 2, 2, null, 1, null, null],
  "RMS must choose the shortest-period ready task, not the earliest absolute deadline.",
);

assert.deepEqual(
  scheduleEDF(rmsPolicyDifferenceTasks, 6).timeline,
  [2, 2, 1, null, 1, null, null],
  "EDF must still choose by absolute deadline for the same task set.",
);

const orderingTasks = [
  { id: 1, exec: 2, deadline: 8, period: 100 },
  { id: 2, exec: 1, deadline: 3, period: 100 },
  { id: 3, exec: 1, deadline: 5, period: 100 },
];

const expectedOrdering = [2, 3, 1, 1, null, null, null];

assert.deepEqual(scheduleEDD(orderingTasks, 6).timeline, expectedOrdering);
assert.deepEqual(scheduleEDF(orderingTasks, 6).timeline, expectedOrdering);

assert.deepEqual(
  scheduleEDF([{ id: 1, exec: 1, deadline: 4, period: 4 }], 10).timeline,
  [1, null, null, null, 1, null, null, null, 1, null, null],
  "The processor must remain idle when no job is ready.",
);

assert.deepEqual(
  scheduleRMS(
    [
      { id: 1, exec: 1, deadline: 99, period: 4 },
      { id: 2, exec: 6, deadline: 20, period: 20 },
    ],
    8,
  ).timeline,
  [1, 2, 2, 2, 1, 2, 2, 2, 1],
  "RMS must preempt immediately when a shorter-period job is released.",
);

assert.deepEqual(
  scheduleRMS([{ id: 1, exec: 1, deadline: 2, period: 4 }], 10).jobs.map((job) => job.absDeadline),
  [2, 6, 10],
  "Normal RMS must preserve the entered relative deadline for D markers and miss detection.",
);

assert.deepEqual(
  makeJobs([{ id: 1, exec: 1, deadline: 4, period: 4 }], 8).map((job) => job.req),
  [0, 4, 8],
  "Normal-mode jobs must include a release exactly at the shown horizon so Req/D markers reach t = 60.",
);

assert.deepEqual(
  makeResourceJobs(
    [{ id: 1, exec: 1, deadline: 4, period: 4, resourceAlloc: 0, resourceUse: 0 }],
    8,
  ).map((job) => job.req),
  [0, 4, 8],
  "Resource-mode jobs must include a release exactly at the shown horizon so Req/D markers reach t = 60.",
);

const finalCellTask = [
  { id: 1, exec: 1, deadline: 60, period: 60, resourceAlloc: 0, resourceUse: 0 },
];

for (const [name, solve] of [
  ["EDD", scheduleEDD],
  ["EDF", scheduleEDF],
  ["RMS", scheduleRMS],
  ["RMS_RESOURCE", scheduleRMSWithResources],
]) {
  const result = solve(finalCellTask, 60);
  assert.equal(result.timeline.length, 61, `${name} must expose cells 0..60.`);
  assert.equal(result.timeline[60], 1, `${name} must solve CPU cell 60.`);
}

const resourceFinalCell = scheduleRMSWithResources(
  [{ id: 1, exec: 1, deadline: 60, period: 60, resourceAlloc: 0, resourceUse: 1 }],
  60,
);
assert.equal(resourceFinalCell.resourceTimeline.length, 61);
assert.equal(resourceFinalCell.resourceTimeline[60], 1);

const missAtFinalCell = scheduleRMS(
  [{ id: 1, exec: 61, deadline: 60, period: 100 }],
  60,
);

assert.equal(missAtFinalCell.failureAt, 60);
assert.equal(missAtFinalCell.timeline[60], null);

const noResourceTasks = [
  { id: 1, exec: 1, deadline: 4, period: 4, resourceAlloc: 0, resourceUse: 0 },
  { id: 2, exec: 3, deadline: 10, period: 10, resourceAlloc: 0, resourceUse: 0 },
];

const normalRms = scheduleRMS(noResourceTasks, 12);
const resourceRms = scheduleRMSWithResources(noResourceTasks, 12);

assert.deepEqual(
  resourceRms.timeline,
  normalRms.timeline,
  "Resource mode with U=0 must produce the normal RMS CPU timeline.",
);
assert.deepEqual(
  resourceRms.resourceTimeline,
  Array(13).fill(null),
  "Tasks with U=0 must never lock R.",
);

const immediateResource = scheduleRMSWithResources(
  [{ id: 1, exec: 2, deadline: 5, period: 5, resourceAlloc: 0, resourceUse: 1 }],
  3,
);

assert.deepEqual(immediateResource.timeline, [1, 1, null, null]);
assert.deepEqual(immediateResource.resourceTimeline, [1, null, null, null]);

const preemptedOwner = scheduleRMSWithResources(
  [
    { id: 1, exec: 1, deadline: 3, period: 3, resourceAlloc: 0, resourceUse: 0 },
    { id: 2, exec: 4, deadline: 10, period: 10, resourceAlloc: 0, resourceUse: 3 },
  ],
  6,
);

assert.deepEqual(preemptedOwner.timeline, [1, 2, 2, 1, 2, 2, 1]);
assert.deepEqual(
  preemptedOwner.resourceTimeline,
  [null, 2, 2, 2, 2, null, null],
  "R must stay owned by T2 during T2's preemption at t=3.",
);

const blockedHigherPriority = scheduleRMSWithResources(
  [
    { id: 1, exec: 2, deadline: 5, period: 5, resourceAlloc: 1, resourceUse: 1 },
    { id: 2, exec: 5, deadline: 20, period: 20, resourceAlloc: 0, resourceUse: 5 },
  ],
  10,
);

assert.deepEqual(blockedHigherPriority.timeline, [1, 1, 2, 2, 2, 1, 2, 2, 1, null, 1]);
assert.deepEqual(
  blockedHigherPriority.resourceTimeline,
  [null, 1, 2, 2, 2, 2, 2, 2, 1, null, null],
);
assert.deepEqual(
  blockedHigherPriority.conflicts.map(({ time, blockedTaskId, ownerTaskId }) => ({
    time,
    blockedTaskId,
    ownerTaskId,
  })),
  [{ time: 6, blockedTaskId: 1, ownerTaskId: 2 }],
  "A continuous blocked interval must produce one conflict-start record.",
);

const customDeadlineResource = scheduleRMSWithResources(
  [{ id: 1, exec: 3, deadline: 2, period: 10, resourceAlloc: 0, resourceUse: 0 }],
  6,
);
assert.equal(customDeadlineResource.failureAt, 2);

const assignmentA = [
  { id: 1, exec: 5, deadline: 15, period: 15, resourceAlloc: 2, resourceUse: 2 },
  { id: 2, exec: 2, deadline: 10, period: 10, resourceAlloc: 1, resourceUse: 1 },
  { id: 3, exec: 7, deadline: 23, period: 23, resourceAlloc: 1, resourceUse: 2 },
];

const solutionA = scheduleRMSWithResources(assignmentA, 60);

assert.deepEqual(solutionA.priorityOrder, [2, 1, 3]);
assert.deepEqual(
  solutionA.timeline.slice(0, 60),
  [
    2, 2, 1, 1, 1, 1, 1, 3, 3, 3,
    2, 2, 3, 3, 3, 1, 1, 1, 1, 1,
    2, 2, 3, 3, 3, 3, 3, 3, 3, 3,
    2, 2, 1, 1, 1, 1, 1, null, null, null,
    2, 2, null, null, null, 1, 1, 1, 1, 1,
    2, 2, 3, 3, 3, 3, 3, 3, 3, null,
  ],
);
assert.equal(solutionA.timeline.length, 61);
assert.equal(solutionA.timeline[60], 2);
assert.deepEqual(
  solutionA.resourceTimeline.slice(0, 60),
  Array.from({ length: 60 }, (_, time) => {
    const ranges = [
      [1, 2, 2], [4, 6, 1], [8, 10, 3], [11, 12, 2],
      [17, 19, 1], [21, 22, 2], [24, 26, 3], [31, 32, 2],
      [34, 36, 1], [41, 42, 2], [47, 49, 1], [51, 52, 2],
      [53, 55, 3],
    ];
    const match = ranges.find(([start, end]) => time >= start && time < end);
    return match ? match[2] : null;
  }),
);
assert.equal(solutionA.resourceTimeline.length, 61);
assert.equal(solutionA.resourceTimeline[60], null);
assert.deepEqual(solutionA.conflicts, []);
assert.deepEqual(detectMisses(solutionA.jobs, 60), []);

const assignmentB = [
  { id: 1, exec: 4, deadline: 14, period: 14, resourceAlloc: 1, resourceUse: 2 },
  { id: 2, exec: 2, deadline: 10, period: 10, resourceAlloc: 0, resourceUse: 0 },
  { id: 3, exec: 7, deadline: 30, period: 30, resourceAlloc: 3, resourceUse: 4 },
];

const solutionB = scheduleRMSWithResources(assignmentB, 60);

assert.deepEqual(solutionB.priorityOrder, [2, 1, 3]);
assert.deepEqual(
  solutionB.conflicts.map(({ time, blockedTaskId, ownerTaskId }) => ({
    time,
    blockedTaskId,
    ownerTaskId,
  })),
  [
    { time: 15, blockedTaskId: 1, ownerTaskId: 3 },
    { time: 43, blockedTaskId: 1, ownerTaskId: 3 },
  ],
);
assert.deepEqual(
  solutionB.resourceTimeline.slice(9, 16),
  [3, 3, 3, 3, 3, 3, 3],
  "T3 must retain R across preemptions and T1's conflict at t=15.",
);
assert.deepEqual(
  solutionB.timeline.slice(14, 19),
  [1, 3, 1, 1, 1],
  "T1 must block at t=15, let T3 finish its critical section, then resume.",
);
assert.equal(solutionB.timeline.length, 61);
assert.equal(solutionB.timeline[60], 2);
assert.equal(solutionB.resourceTimeline.length, 61);
assert.equal(solutionB.resourceTimeline[60], null);
assert.deepEqual(detectMisses(solutionB.jobs, 60), []);
assert.ok(Math.abs(solutionB.utilization - (4 / 14 + 2 / 10 + 7 / 30)) < 1e-12);
assert.ok(Math.abs(solutionB.utilizationBound - 3 * (2 ** (1 / 3) - 1)) < 1e-12);

const overloaded = scheduleEDF(
  [{ id: 1, exec: 3, deadline: 2, period: 2 }],
  6,
);

assert.deepEqual(
  overloaded.timeline,
  [1, 1, null, null, null, null, null],
  "Automatic scheduling must stop at the first missed deadline instead of continuing with an infeasible timeline.",
);
assert.equal(overloaded.failureAt, 2);
assert.deepEqual(
  detectMisses(overloaded.jobs, overloaded.failureAt).map((job) => job.jobNo),
  [0],
  "Once scheduling stops at the first miss, only already-missed jobs should be reported.",
);

const lateButContinued = scheduleRMSWithResources(
  [{ id: 1, exec: 3, deadline: 2, period: 2, resourceAlloc: 0, resourceUse: 0 }],
  6,
);

assert.deepEqual(lateButContinued.timeline, [1, 1, null, null, null, null, null]);
assert.equal(lateButContinued.failureAt, 2);
assert.deepEqual(
  detectMisses(lateButContinued.jobs, lateButContinued.failureAt).map((job) => job.jobNo),
  [0],
);

const resourceConflictOnly = scheduleRMSWithResources(assignmentB, 60);
assert.equal(resourceConflictOnly.failureAt, null);
assert.deepEqual(
  resourceConflictOnly.conflicts.map((conflict) => conflict.time),
  [15, 43],
);
assert.notEqual(resourceConflictOnly.timeline[16], null);

const marker = getDeadlineCellMarker(
  { id: 1, exec: 3 },
  [{ jobNo: 0, absDeadline: 2 }],
  2,
  false,
);
assert.equal(marker.text, "D0");

const activeCpu = [1, null, null];
const activeResource = [null, 1, null];
const saved = snapshotManualState(
  activeCpu,
  activeResource,
  { type: "task", taskId: 1 },
);

activeCpu[0] = 2;
activeResource[1] = 2;

assert.deepEqual(saved.userTimeline, [1, null, null]);
assert.deepEqual(saved.userResourceTimeline, [null, 1, null]);
assert.deepEqual(saved.activeTool, { type: "task", taskId: 1 });

const grouped = groupConflictsByTime([
  { time: 5, blockedTaskId: 1, ownerTaskId: 3 },
  { time: 5, blockedTaskId: 2, ownerTaskId: 3 },
]);
assert.equal(grouped.get(5).length, 2);

const deadlineInput = { value: "2" };
const periodInput = { value: "10" };
const taskRow = {
  querySelector(selector) {
    if (selector === ".deadline") return deadlineInput;
    if (selector === ".period") return periodInput;
    throw new Error(`Unexpected selector: ${selector}`);
  },
};

global.document = {
  getElementById(id) {
    assert.equal(id, "samePeriod");
    return { value: "deadline" };
  },
  querySelectorAll(selector) {
    assert.equal(selector, "#taskBody tr");
    return [taskRow];
  },
};

syncImplicitPeriods();
assert.equal(periodInput.value, "2");
delete global.document;

let activeTask = 2;
let activeTool = { type: "task", taskId: 2 };
let showSolutionMode = true;
let compareMode = true;
let reqMark = new Set();
let renderCalls = 0;
const activeTaskText = { textContent: "" };
global.document = {
  getElementById(id) {
    assert.equal(id, "activeTaskText");
    return activeTaskText;
  },
};
global.render = () => {
  renderCalls++;
};

toggleReqMarker(1, 10);

assert.equal(activeTask, 1);
assert.deepEqual(activeTool, { type: "task", taskId: 1 });
assert.equal(activeTaskText.textContent, "Task 1");
assert.equal(showSolutionMode, false);
assert.equal(compareMode, false);
assert.ok(reqMark.has("1:10"));
assert.equal(renderCalls, 1);
delete global.document;
delete global.render;

const edfReport = buildAnalysisReportHtml(
  {
    timeline: [1, 1, null, null, null, null],
    jobs: [{ taskId: 1, jobNo: 0, absDeadline: 2, completed: false, completion: null }],
    failureAt: 2,
    conflicts: [],
    priorityOrder: [],
    utilization: 0.5,
    utilizationBound: 1,
  },
  "EDF",
  [{ id: 1, exec: 1, deadline: 2, period: 4 }],
  6,
);

assert.match(edfReport, /EDF analysis/i);
assert.match(edfReport, /CPU utilization/i);
assert.match(edfReport, /Scheduling stopped at t = 2/i);

assert.ok(
  source.includes("function syncProblemFromInputs(){"),
  "Solution actions must synchronize the current form values.",
);

assert.ok(
  source.includes("if(!syncProblemFromInputs()) return;"),
  "Solution actions must stop when the current form is invalid.",
);

assert.ok(
  source.includes('if(algorithm === "EDD") return scheduleEDD(tasks, horizon);'),
  "EDD must retain its dedicated scheduler.",
);

assert.ok(
  source.includes('if(algorithm === "RMS") return scheduleRMS(tasks, horizon);'),
  "Normal RMS must retain its dedicated scheduler.",
);

assert.ok(
  source.includes("return parsed.every(task =>") &&
    source.includes(") ? parsed : null;"),
  "Task parsing must reject invalid rows instead of silently dropping them.",
);

console.log("EDD/EDF/RMS/RMS-resource scheduling logic is correct and synchronized.");
