import assert from 'node:assert/strict';
import test from 'node:test';
import { syncHistory, WorkoutSyncConflict } from '../historySync.ts';
import { createWorkoutStore, parseCardioInput, parseSetInput, workoutsByDay } from '../workouts.ts';

test('reopens a workout, edits its saved set, and keeps the finished session', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  let store = createWorkoutStore(storage);
  const { active: workout } = store.startWorkout();
  assert.equal(store.startWorkout().active.id, workout.id);
  assert.throws(() => store.finishWorkout(workout.id), /at least one set/);

  store.addExercise(workout.id, 'Bench press');
  const { active } = store.addExercise(workout.id, ' bench  PRESS ');
  assert.equal(active.entries.length, 1);
  const [{ id: entryId }] = active.entries;
  assert.throws(() => store.saveSet(entryId, { weight: 135, reps: 0, unit: 'lb' }));
  store.saveSet(entryId, parseSetInput('135', '8', 'lb'));

  store = createWorkoutStore(storage);
  const { active: resumed } = store.load();
  assert.equal(resumed.id, workout.id);
  const [set] = resumed.entries[0].sets;
  assert.equal(set.reps, 8);
  const [, extra] = store.addExercise(workout.id, 'Squat').active.entries;
  store.saveSet(extra.id, parseSetInput('100', '5', 'lb'));
  store.saveSet(extra.id, parseSetInput('105', '5', 'lb'));
  store.removeExercise(workout.id, extra.id);
  const remaining = createWorkoutStore(storage).load().active.entries;
  assert.deepEqual(remaining.map(entry => entry.id), [entryId]);
  assert.deepEqual(remaining[0].sets, [set]);
  store.saveSet(entryId, parseSetInput('62,5', '7', 'kg'), set.id);
  store.finishWorkout(workout.id);

  const { active: afterFinish, last } = createWorkoutStore(storage).load();
  assert.equal(afterFinish, null);
  assert.equal(last.id, workout.id);
  assert.deepEqual(last.entries[0].sets, [{
    id: set.id, entryId, weight: 62.5, reps: 7, unit: 'kg',
  }]);
  assert.throws(() => store.saveSet(entryId, { weight: 135, reps: 9, unit: 'lb' }, set.id));
  assert.throws(() => store.removeExercise(workout.id, entryId));

  const editor = createWorkoutStore(storage, undefined, workout.id);
  editor.saveSet(entryId, { weight: 64, reps: 7, unit: 'kg' }, set.id);
  assert.equal(store.load().last.finishedAt, last.finishedAt);
  assert.throws(() => editor.removeExercise(workout.id, entryId), /keep at least one/);

  const second = store.startWorkout().active;
  assert.notEqual(second.id, workout.id);
  assert.deepEqual(second.entries, []);
  const [secondEntry] = store.addExercise(second.id, 'Squat').active.entries;
  assert.throws(() => editor.saveSet(secondEntry.id, parseSetInput('100', '5', 'lb')));
  store.saveSet(secondEntry.id, parseSetInput('80', '5', 'kg'));
  assert.deepEqual(store.load().completed.map(workout => workout.id), [workout.id]);
  store.finishWorkout(second.id);
  const history = createWorkoutStore(storage).load();
  assert.deepEqual(history.completed.map(workout => workout.id), [workout.id, second.id]);
  assert.equal(history.last.id, second.id);
  assert.equal(history.completed[0].entries[0].sets[0].weight, 64);
  store.deleteWorkout(second.id);
  const draft = store.startWorkout().active;
  store.deleteWorkout(draft.id);
  const afterDeletion = createWorkoutStore(storage).load();
  assert.equal(afterDeletion.active, null);
  assert.equal(afterDeletion.last.id, workout.id);
  assert.deepEqual(afterDeletion.completed.map(item => item.id), [workout.id]);
});

test('monthly report groups only local workout days in chronological order', () => {
  const workout = (id, year, month, day, hour) => ({
    id,
    finishedAt: new Date(year, month, day, hour).toISOString(),
    entries: [],
  });
  const month = new Date(2026, 11, 15);
  const first = workout(1, 2026, 11, 1, 0);
  const second = workout(2, 2026, 11, 1, 18);
  const last = workout(3, 2026, 11, 31, 23);
  const report = workoutsByDay([
    last, second, workout(4, 2027, 0, 1, 0), first, workout(5, 2026, 10, 30, 23),
  ], month);
  assert.deepEqual([...report.values()], [[first, second], [last]]);
  assert.equal(workoutsByDay([first], new Date(2027, 0, 1)).size, 0);
});

test('a workout entered later stays on the selected date in history', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const store = createWorkoutStore(storage);
  assert.throws(() => store.startWorkout('2026-02-30'), /valid workout date/);
  const { active } = store.startWorkout('2000-02-29');
  assert.equal(store.startWorkout('2000-03-01').active.workoutDate, '2000-02-29');
  const reopened = createWorkoutStore(storage);
  assert.equal(reopened.load().active.workoutDate, '2000-02-29');
  const [entry] = reopened.addExercise(active.id, 'Treadmill', 'cardio').active.entries;
  reopened.saveCardio(entry.id, { minutes: 25 });
  const { completed } = reopened.finishWorkout(active.id);
  assert.equal(completed[0].workoutDate, '2000-02-29');
  assert.notEqual(completed[0].finishedAt.slice(0, 10), '2000-02-29');
  const report = workoutsByDay(completed, new Date(2000, 1, 1));
  assert.deepEqual(report.get(new Date(2000, 1, 29).toDateString()), completed);
  assert.equal(workoutsByDay(completed, new Date(2000, 2, 1)).size, 0);
});

test('sync queues edits made during upload and preserves both copies on conflict', async () => {
  const key = 'history';
  const initial = { nextId: 1, workouts: [] };
  const firstEdit = { nextId: 2, workouts: [{ id: 1 }] };
  const secondEdit = { nextId: 3, workouts: [{ id: 1 }, { id: 2 }] };
  const remoteEdit = { nextId: 4, workouts: [{ id: 1 }, { id: 3 }] };
  const values = new Map([
    [key, JSON.stringify(firstEdit)],
    [`${key}:synced`, JSON.stringify(initial)],
  ]);
  const storage = {
    getItem: name => values.get(name) ?? null,
    setItem: (name, value) => values.set(name, value),
    removeItem: name => values.delete(name),
  };
  let remote = initial;
  const cloud = {
    read: async () => remote,
    write: async (history, expected) => {
      if (JSON.stringify(remote) !== expected) return undefined;
      remote = history;
      storage.setItem(key, JSON.stringify(secondEdit));
      return remote;
    },
  };
  assert.equal(await syncHistory(storage, key, cloud), true);
  assert.deepEqual(remote, firstEdit);
  assert.deepEqual(JSON.parse(storage.getItem(key)), secondEdit);
  assert.deepEqual(JSON.parse(storage.getItem(`${key}:synced`)), firstEdit);

  remote = remoteEdit;
  await assert.rejects(syncHistory(storage, key, cloud), WorkoutSyncConflict);
  assert.deepEqual(remote, remoteEdit);
  assert.deepEqual(JSON.parse(storage.getItem(key)), secondEdit);

  storage.setItem(key, JSON.stringify(firstEdit));
  assert.equal(await syncHistory(storage, key, {
    ...cloud,
    read: async () => {
      storage.setItem(key, JSON.stringify(secondEdit));
      return remote;
    },
  }), true);
  assert.deepEqual(JSON.parse(storage.getItem(`${key}:synced`)), firstEdit);
  await assert.rejects(syncHistory(storage, key, cloud), WorkoutSyncConflict);
});

test('saves a cardio-only workout with optional distance and supports corrections', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const store = createWorkoutStore(storage);
  const { active: workout } = store.startWorkout();
  const { active } = store.addExercise(workout.id, 'Treadmill', 'cardio');
  const [entry] = active.entries;
  assert.throws(() => store.finishWorkout(workout.id), /at least one set or cardio/);
  assert.throws(() => parseCardioInput('0', '', 'km'), /duration/);
  assert.throws(() => parseCardioInput('25', '-1', 'km'), /distance/);
  assert.throws(() => store.saveSet(entry.id, parseSetInput('100', '5', 'lb')));

  store.saveCardio(entry.id, parseCardioInput('25', '3,5', 'km'));
  const reopened = createWorkoutStore(storage);
  assert.deepEqual(reopened.load().active.entries[0].cardio, {
    minutes: 25, distance: { value: 3.5, unit: 'km' },
  });
  reopened.saveCardio(entry.id, parseCardioInput('30', '', 'mi'));
  reopened.finishWorkout(workout.id);
  assert.deepEqual(store.load().last.entries[0].cardio, { minutes: 30 });
  assert.throws(() => store.saveCardio(entry.id, { minutes: 40 }));
  createWorkoutStore(storage, undefined, workout.id).saveCardio(entry.id, { minutes: 40 });
  assert.deepEqual(store.load().last.entries[0].cardio, { minutes: 40 });
});
