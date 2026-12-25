import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorkoutStore, parseCardioInput, parseSetInput } from '../workouts.ts';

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
