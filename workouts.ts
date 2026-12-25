export type Unit = 'lb' | 'kg';
export type DistanceUnit = 'km' | 'mi';
export type CardioInput = { minutes: number; distance?: { value: number; unit: DistanceUnit } };
export type SetInput = { weight: number; reps: number; unit: Unit };
export type LoggedSet = SetInput & { id: number; entryId: number };
export type ExerciseEntry = { id: number; name: string };
export type Workout = { id: number; startedAt: string; finishedAt: string | null; workoutDate?: string };

export type EntryWithSets = ExerciseEntry & { sets: LoggedSet[]; kind?: 'cardio'; cardio?: CardioInput };
type SavedWorkout = Workout & { entries: EntryWithSets[] };
export type CompletedWorkout = SavedWorkout & { finishedAt: string };

export function localDateKey(date: Date) {
  return [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export function workoutDisplayDate(workout: Workout) {
  return workout.workoutDate ? new Date(`${workout.workoutDate}T12:00:00`)
    : new Date(workout.finishedAt ?? workout.startedAt);
}

export function workoutsByDay(workouts: CompletedWorkout[], month: Date) {
  const days = new Map<string, CompletedWorkout[]>();
  const start = new Date(month.getFullYear(), month.getMonth(), 1).getTime();
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 1).getTime();
  const sessions = workouts
    .map(workout => ({ workout, date: workoutDisplayDate(workout) }))
    .filter(({ date }) => date.getTime() >= start && date.getTime() < end)
    .sort((a, b) => localDateKey(a.date).localeCompare(localDateKey(b.date)) ||
      Date.parse(a.workout.finishedAt) - Date.parse(b.workout.finishedAt));
  for (const { workout, date } of sessions) {
    const day = date.toDateString();
    const entries = days.get(day) ?? [];
    entries.push(workout);
    days.set(day, entries);
  }
  return days;
}
type WorkoutData = { nextId: number; workouts: SavedWorkout[] };
type WorkoutStorage = Pick<Storage, 'getItem' | 'setItem'>;

const storageKey = 'gym-tracker:workouts:v1';

function exerciseKey(name: string) {
  return name.normalize('NFKC').toLowerCase();
}

export function createWorkoutStore(storage: WorkoutStorage, key = storageKey, completedWorkoutId?: number) {
  function editableWorkout(data: WorkoutData) {
    return data.workouts.find(workout => completedWorkoutId === undefined
      ? workout.finishedAt === null
      : workout.id === completedWorkoutId && workout.finishedAt !== null);
  }

  function read(): WorkoutData {
    const saved = storage.getItem(key);
    if (saved === null) return { nextId: 1, workouts: [] };
    try {
      const data = JSON.parse(saved);
      if (!Number.isSafeInteger(data?.nextId) || data.nextId < 1 || !Array.isArray(data.workouts)) {
        throw new Error();
      }
      return data;
    } catch {
      throw new Error('Saved workouts could not be read.');
    }
  }

  function change(update: (data: WorkoutData) => void) {
    const data = read();
    update(data);
    storage.setItem(key, JSON.stringify(data));
    return snapshot(data);
  }

  function snapshot(data: WorkoutData) {
    const completed = data.workouts.filter(
      (workout): workout is CompletedWorkout => workout.finishedAt !== null,
    );
    return {
      active: data.workouts.find(workout => workout.finishedAt === null) ?? null,
      last: completed.at(-1) ?? null,
      completed,
    };
  }

  return {
    load: () => snapshot(read()),
    startWorkout: (workoutDate?: string) => change(data => {
      if (data.workouts.some(workout => workout.finishedAt === null)) return;
      if (workoutDate !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(workoutDate) ||
          localDateKey(new Date(`${workoutDate}T12:00:00`)) !== workoutDate)) {
        throw new Error('Choose a valid workout date.');
      }
      data.workouts.push({
        id: data.nextId++,
        startedAt: new Date().toISOString(),
        finishedAt: null,
        entries: [],
        ...(workoutDate === undefined ? {} : { workoutDate }),
      });
    }),
    addExercise: (workoutId: number, input: string, kind: 'strength' | 'cardio' = 'strength') => change(data => {
      const name = input.trim().replace(/\s+/g, ' ');
      if (!name) throw new Error('Enter an exercise name.');
      const workout = editableWorkout(data);
      if (workout?.id !== workoutId) throw new Error('This workout could not be found.');
      const key = exerciseKey(name);
      const isCardio = kind === 'cardio';
      if (workout.entries.some(entry => (entry.kind === 'cardio') === isCardio && exerciseKey(entry.name) === key)) return;
      const existing = data.workouts.flatMap(item => item.entries).find(entry => exerciseKey(entry.name) === key);
      workout.entries.push({
        id: data.nextId++, name: existing?.name ?? name, sets: [],
        ...(isCardio ? { kind: 'cardio' } : {}),
      });
    }),
    saveSet: (entryId: number, input: SetInput, setId?: number) => change(data => {
      const { weight, reps, unit } = input;
      if (!Number.isFinite(weight) || weight < 0 || !Number.isSafeInteger(reps) || reps < 1) {
        throw new Error('Enter a weight of zero or more and a whole number of reps above zero.');
      }
      if (unit !== 'lb' && unit !== 'kg') throw new Error('Choose lb or kg.');
      const entry = editableWorkout(data)
        ?.entries.find(item => item.id === entryId);
      if (!entry || entry.kind === 'cardio') throw new Error('This set could not be saved.');
      if (setId === undefined) {
        entry.sets.push({ id: data.nextId++, entryId, weight, reps, unit });
        return;
      }
      const set = entry.sets.find(item => item.id === setId);
      if (!set) throw new Error('This set could not be saved.');
      Object.assign(set, { weight, reps, unit });
    }),
    saveCardio: (entryId: number, input: CardioInput) => change(data => {
      const entry = editableWorkout(data)
        ?.entries.find(item => item.id === entryId && item.kind === 'cardio');
      if (!entry) throw new Error('This cardio activity could not be saved.');
      validateCardio(input);
      entry.cardio = input;
    }),
    removeExercise: (workoutId: number, entryId: number) => change(data => {
      const workout = editableWorkout(data);
      const index = workout?.entries.findIndex(entry => entry.id === entryId) ?? -1;
      if (workout?.id !== workoutId || index < 0) throw new Error('This exercise could not be removed.');
      if (workout.finishedAt && !workout.entries.some((entry, position) =>
        position !== index && (entry.sets.length > 0 || entry.cardio))) {
        throw new Error('A completed workout must keep at least one logged activity.');
      }
      workout.entries.splice(index, 1);
    }),
    deleteWorkout: (workoutId: number) => change(data => {
      const index = data.workouts.findIndex(workout => workout.id === workoutId);
      if (index < 0) throw new Error('This workout could not be found.');
      data.workouts.splice(index, 1);
    }),
    finishWorkout: (id: number) => change(data => {
      const workout = data.workouts.find(item => item.id === id && item.finishedAt === null);
      if (!workout?.entries.some(entry => entry.sets.length > 0 || entry.cardio)) {
        throw new Error('Log at least one set or cardio activity before finishing.');
      }
      workout.finishedAt = new Date().toISOString();
    }),
  };
}

function validateCardio({ minutes, distance }: CardioInput) {
  if (!Number.isFinite(minutes) || minutes <= 0) throw new Error('Enter a duration greater than zero.');
  if (distance && (!Number.isFinite(distance.value) || distance.value <= 0 ||
      (distance.unit !== 'km' && distance.unit !== 'mi'))) {
    throw new Error('Enter a distance greater than zero in km or mi.');
  }
}

export function parseCardioInput(minutes: string, distance: string, unit: DistanceUnit): CardioInput {
  function decimal(value: string) {
    const text = value.trim();
    return /^\d*(?:[.,]\d+)?$/.test(text) ? Number(text.replace(',', '.')) : NaN;
  }
  const input = {
    minutes: decimal(minutes),
    ...(distance.trim() ? { distance: { value: decimal(distance), unit } } : {}),
  };
  validateCardio(input);
  return input;
}

export function parseSetInput(weight: string, reps: string, unit: Unit): SetInput {
  const weightText = weight.trim();
  const repsText = reps.trim();
  const weightValue = Number(weightText.replace(',', '.'));
  const repsValue = Number(repsText);
  if (!weightText || !/^\d*(?:[.,]\d+)?$/.test(weightText) ||
      !Number.isFinite(weightValue) || !/^\d+$/.test(repsText) ||
      !Number.isSafeInteger(repsValue) || repsValue < 1) {
    throw new Error('Enter a weight and a positive whole number of reps.');
  }
  return { weight: weightValue, reps: repsValue, unit };
}

