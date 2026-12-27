import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { locales, savedPreferences, savePreference, translate, translateError } from './preferences';
import type { Language } from './preferences';
import { createWorkoutStore, localDateKey, parseCardioInput, parseSetInput, workoutDisplayDate, workoutsByDay } from './workouts';
import type { CardioInput, CompletedWorkout, DistanceUnit, EntryWithSets, LoggedSet, Unit } from './workouts';

import { accountKey, supabase, useAutomaticWorkoutSync, useWorkoutSession } from './workoutSync';
import type { Session } from '@supabase/supabase-js';

type Snapshot = ReturnType<ReturnType<typeof createWorkoutStore>['load']>;
const pages = ['home', 'calendar', 'workout'] as const;
type Page = typeof pages[number];
type Confirmation = { action: string; message: string; onConfirm: () => void };
type MessageKey = Parameters<typeof translate>[1];
const LanguageContext = createContext<Language>('en');

function copyFor(language: Language) {
  return {
    language,
    locale: locales[language],
    t: (message: Parameters<typeof translate>[1]) => translate(language, message),
  };
}

function useCopy() {
  return copyFor(useContext(LanguageContext));
}

function currentPage(hash: string): Page {
  if (hash === '#calendar') return 'calendar';
  if (hash === '#workout' || /^#workout\/\d+$/.test(hash)) return 'workout';
  return 'home';
}

export default function App() {
  const { session, authReady, signInRedirectFailed } = useWorkoutSession();
  return <Tracker key={session?.user.id ?? 'signed-out'} session={session}
    authReady={authReady} signInRedirectFailed={signInRedirectFailed} />;
}

function Tracker({ session, authReady, signInRedirectFailed }: {
  session: Session | null;
  authReady: boolean;
  signInRedirectFailed: boolean;
}) {
  const userId = session?.user.id;
  const canUseTracker = Boolean(userId) || (!supabase && import.meta.env.DEV);
  const [syncStatus, setSyncStatus] = useState<MessageKey>();
  const [busy, setBusy] = useState(false);
  const accountMenu = useRef<HTMLDetailsElement>(null);

  async function signInWithGoogle() {
    if (!supabase || busy) return;
    setBusy(true);
    setSyncStatus(undefined);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: new URL('/', window.location.origin).href },
      });
      if (!error) return;
    } catch {
      // A failed redirect leaves the sign-in controls available to retry.
    }
    setSyncStatus('googleSignInFailed');
    setBusy(false);
  }

  const [hash, setHash] = useState(() => window.location.hash);
  const page = currentPage(hash);
  const editMatch = /^#workout\/(\d+)$/.exec(hash);
  const completedWorkoutId = editMatch ? Number(editMatch[1]) : undefined;
  const [{ language, theme }, setPreferences] = useState(savedPreferences);
  const { locale, t } = copyFor(language);
  const [workouts, setWorkouts] = useState<Snapshot>();
  const [exercise, setExercise] = useState('');
  const [activityType, setActivityType] = useState<'strength' | 'cardio'>('strength');
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const { active, last } = workouts ?? {};
  const editingCompleted = completedWorkoutId !== undefined;
  const workout = editingCompleted ? workouts?.completed.find(item => item.id === completedWorkoutId) : active;
  const totalSets = workout?.entries.reduce((sum, entry) => sum + entry.sets.length, 0) ?? 0;
  const cardioCount = workout?.entries.filter(entry => entry.cardio).length ?? 0;

  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#F4F5EF' : '#0A0A0A');
  }, [locale, theme]);

  const { status: workoutSyncStatus, queueSync, syncNow } =
    useAutomaticWorkoutSync(userId, () => run(store => store.load(), false));
  const syncNeedsAttention = workoutSyncStatus === 'syncFailed' || workoutSyncStatus === 'syncConflict';
  const accountNotice = syncStatus ?? (session && syncNeedsAttention ? workoutSyncStatus
    : signInRedirectFailed && !session && !busy ? 'confirmationFailed' : undefined);

  function run(action: (store: ReturnType<typeof createWorkoutStore>) => Snapshot, shouldSync = true) {
    if (!canUseTracker) return false;
    try {
      setWorkouts(action(createWorkoutStore(window.localStorage, userId ? accountKey(userId) : undefined, completedWorkoutId)));
      setError('');
      if (userId && shouldSync) queueSync();
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not access saved workouts.');
      return false;
    }
  }

  useEffect(() => {
    if (!canUseTracker) return;
    const refresh = () => run(store => store.load(), false);
    refresh();
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [canUseTracker]);

  useEffect(() => {
    const navigate = () => {
      setHash(window.location.hash);
      setExercise('');
      setConfirmation(null);
      if (accountMenu.current) accountMenu.current.open = false;
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);

  function start(date?: Date) {
    if (run(store => store.startWorkout(date && localDateKey(date)))) window.location.hash = 'workout';
  }

  function deleteCompletedWorkout(workout: CompletedWorkout) {
    const date = workoutDisplayDate(workout).toLocaleDateString(locale);
    setConfirmation({
      action: t('deleteWorkout'),
      message: language === 'fr'
        ? `La séance du ${date} et toutes ses données seront supprimées définitivement.`
        : `The workout from ${date} and all its logged activity will be permanently deleted.`,
      onConfirm: () => run(store => store.deleteWorkout(workout.id)),
    });
  }

  return (
    <LanguageContext.Provider value={language}>
      <main>
        <header className="settings-bar">
          <div className="settings-controls" role="group" aria-label={t('settings')}>
            <button type="button" className="secondary" aria-label={t(theme === 'dark' ? 'switchLight' : 'switchDark')}
              onClick={() => {
                const nextTheme = theme === 'dark' ? 'light' : 'dark';
                setPreferences({ language, theme: nextTheme });
                savePreference('theme', nextTheme);
              }}>
              <span aria-hidden="true">{theme === 'dark' ? '\u2600' : '\u263e'}</span>
              {t(theme === 'dark' ? 'light' : 'dark')}
            </button>
            <button type="button" className="secondary" aria-label={t('language')}
              onClick={() => {
                const nextLanguage = language === 'en' ? 'fr' : 'en';
                setPreferences({ language: nextLanguage, theme });
                savePreference('language', nextLanguage);
              }}>{language === 'en' ? 'FR' : 'EN'}</button>
          </div>
          {!authReady && <p className="muted" role="status">{t('checkingSignIn')}</p>}
          {!supabase && !canUseTracker && <p role="alert">{t('signInUnavailable')}</p>}
          {supabase && authReady && (
            <details className="account-menu" ref={accountMenu} onKeyDown={event => {
              if (event.key !== 'Escape' || !event.currentTarget.open) return;
              event.currentTarget.open = false;
              event.currentTarget.querySelector('summary')?.focus();
            }}>
              <summary className={session ? 'account-trigger' : 'account-trigger sign-in-trigger'}>
                <span dir="auto">{session ? session.user.email ?? t('account') : t('signIn')}</span>
                <span className="account-chevron" aria-hidden="true" />
              </summary>
              <div className="card account-panel">
                {session ? <>
                  <h2>{t('workoutSync')}</h2>
                  <p className="muted" role="status">{t(workoutSyncStatus)}</p>
                  {syncStatus && <p className="muted" role="status">{t(syncStatus)}</p>}
                  {workoutSyncStatus === 'syncFailed' && (
                    <button type="button" className="secondary" onClick={syncNow}>{t('retrySync')}</button>
                  )}
                  <button type="button" className="secondary" disabled={busy} onClick={async () => {
                    setBusy(true);
                    try {
                      const result = await supabase?.auth.signOut({ scope: 'local' });
                      if (result?.error) setSyncStatus('signOutFailed');
                    } catch {
                      setSyncStatus('signOutFailed');
                    } finally {
                      setBusy(false);
                    }
                  }}>{t('signOut')}</button>
                </> : <>
                  <button type="button" className="google-sign-in" disabled={busy} onClick={() => void signInWithGoogle()}>
                    <img src="https://developers.google.com/static/identity/images/g-logo.png"
                      alt="" width="20" height="20" referrerPolicy="no-referrer" />
                    {t('continueWithGoogle')}
                  </button>
                  {accountNotice && <p className="muted" role="status">{t(accountNotice)}</p>}
                </>}
              </div>
            </details>
          )}
          {accountNotice && <p className="account-notice muted" role="status">{t(accountNotice)}</p>}
        </header>
        {canUseTracker && <nav className="navigation" aria-label={t('navigation')}>
          {pages.map(item => (
            <a key={item} href={`#${item}`} aria-current={page === item ? 'page' : undefined}>
              {t(item)}
            </a>
          ))}
        </nav>}
        <h1>{!canUseTracker || page === 'home' ? 'Gym Tracker' : t(editingCompleted ? 'editWorkout' : page)}</h1>
        {supabase && authReady && !session && <SignedOutPreview />}
        {error && <p className="error" role="alert">{translateError(language, error)}</p>}
        {!canUseTracker ? null : !workouts ? (
          error && <button onClick={() => run(store => store.load(), false)}>{t('retry')}</button>
        ) : page === 'calendar' ? (
          <WorkoutCalendar workouts={workouts.completed} hasActiveWorkout={Boolean(active)}
            onStart={start} onDelete={deleteCompletedWorkout} />
        ) : page === 'home' ? (
          <>
            {active
              ? <a className="action-link" href="#workout">{t('resume')}</a>
              : <button onClick={() => start()}>{t('start')}</button>}
            {last && (
              <section className="last-workout" aria-labelledby="last-workout-title">
                <h2 id="last-workout-title">{t('last')}</h2>
                <WorkoutSummary workout={last} onDelete={deleteCompletedWorkout} />
              </section>
            )}
          </>
        ) : workout ? (
          <>
            {(workout.workoutDate || workout.finishedAt) && (
              <time className="muted" dateTime={workout.workoutDate ?? workout.finishedAt ?? undefined}>
                {workoutDisplayDate(workout).toLocaleDateString(locale)}
              </time>
            )}
            <p className="muted">{language === 'fr'
              ? `${totalSets} ${totalSets === 1 ? 'série enregistrée' : 'séries enregistrées'}`
              : `${totalSets} ${totalSets === 1 ? 'set' : 'sets'} logged`}</p>
            {cardioCount > 0 && <p className="muted">{language === 'fr'
              ? `${cardioCount} ${cardioCount === 1 ? 'activité cardio enregistrée' : 'activités cardio enregistrées'}`
              : `${cardioCount} cardio ${cardioCount === 1 ? 'activity' : 'activities'} logged`}</p>}
            {workout.entries.map(entry => {
              const remove = () => {
                setConfirmation({
                  action: t('removeExercise'),
                  message: language === 'fr'
                    ? `L’exercice « ${entry.name} » et ses données seront retirés de cette séance.`
                    : `${entry.name} and its logged data will be removed from this workout.`,
                  onConfirm: () => run(store => store.removeExercise(workout.id, entry.id)),
                });
              };
              return entry.kind === 'cardio'
                ? <CardioCard key={entry.id} entry={entry} onRemove={remove}
                    onSave={input => run(store => store.saveCardio(entry.id, input))} />
                : <ExerciseCard key={entry.id} entry={entry} onRemove={remove}
                    onSave={(input, id) => run(store => store.saveSet(entry.id, input, id))} />;
            })}
            <label>
              {t('activityType')}
              <select value={activityType} onChange={event =>
                setActivityType(event.target.value === 'cardio' ? 'cardio' : 'strength')}>
                <option value="strength">{t('strength')}</option>
                <option value="cardio">{t('cardio')}</option>
              </select>
            </label>
            <form className="add-exercise" onSubmit={event => {
              event.preventDefault();
              if (run(store => store.addExercise(workout.id, exercise, activityType))) setExercise('');
            }}>
              <label>
                {t('exerciseName')}
                <input value={exercise} onChange={event => setExercise(event.target.value)}
                  placeholder={t(activityType === 'cardio' ? 'cardioExample' : 'exerciseExample')} maxLength={80} required />
              </label>
              <button disabled={!exercise.trim()}>{t('addExercise')}</button>
            </form>
            {editingCompleted ? (
              <a className="action-link" href="#home">{t('doneEditing')}</a>
            ) : <>
            <button disabled={totalSets === 0 && cardioCount === 0}
              onClick={() => {
                if (run(store => store.finishWorkout(workout.id))) {
                  setExercise('');
                  window.location.hash = 'home';
                }
              }}>{t('finish')}</button>
            <button className="secondary" onClick={() => setConfirmation({
              action: t('discard'),
              message: t('discardMessage'),
              onConfirm: () => {
                if (run(store => store.deleteWorkout(workout.id))) {
                  setExercise('');
                  window.location.hash = 'home';
                }
              },
            })}>{t('discard')}</button>
            </>}
          </>
        ) : editingCompleted ? (
          <p className="muted">{t('workoutMissing')}</p>
        ) : (
          <button onClick={() => start()}>{t('start')}</button>
        )}
        {confirmation && (
          <ConfirmationDialog confirmation={confirmation} onDismiss={() => setConfirmation(null)} />
        )}
      </main>
    </LanguageContext.Provider>
  );
}

function ConfirmationDialog({ confirmation, onDismiss }: {
  confirmation: Confirmation;
  onDismiss: () => void;
}) {
  const { t } = useCopy();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function dismiss() {
    dialogRef.current?.close();
    onDismiss();
  }

  return (
    <dialog ref={dialogRef} className="confirmation"
      aria-labelledby="confirmation-title" aria-describedby="confirmation-message"
      onCancel={event => {
        event.preventDefault();
        dismiss();
      }}>
      <div className="confirmation-content">
        <h2 id="confirmation-title">{confirmation.action}?</h2>
        <p id="confirmation-message" className="muted">{confirmation.message}</p>
        <div className="confirmation-actions">
          <button type="button" className="secondary" onClick={dismiss}>{t('cancel')}</button>
          <button type="button" className="danger" onClick={() => {
            dismiss();
            confirmation.onConfirm();
          }}>{confirmation.action}</button>
        </div>
      </div>
    </dialog>
  );
}

function SignedOutPreview() {
  const { locale, t } = useCopy();
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const month = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
  const sampleDate = new Date(2026, 10, 20, 18);
  const sampleWorkout: CompletedWorkout = {
    id: 1,
    startedAt: new Date(2026, 10, 20, 17).toISOString(),
    finishedAt: sampleDate.toISOString(),
    entries: [
      { id: 2, name: t('sampleBenchPress'), sets: [
        { id: 3, entryId: 2, weight: 135, unit: 'lb', reps: 8 },
        { id: 4, entryId: 2, weight: 135, unit: 'lb', reps: 7 },
      ] },
      { id: 5, name: t('sampleTreadmill'), kind: 'cardio', sets: [],
        cardio: { minutes: 20, distance: { value: 2.5, unit: 'km' } } },
    ],
  };

  return (
    <>
      <p className="welcome-description muted">{t('welcomeDescription')}</p>
      <section className="welcome-preview" aria-labelledby="welcome-preview-title">
        <h2 id="welcome-preview-title">{t('sampleWorkout')}</h2>
        <div className="welcome-preview-grid">
          <div className="card">
            <h3>{t('calendar')}</h3>
            <p className="muted">{month.format(sampleDate)}</p>
            <ul className="calendar-days sample-week">
              {Array.from({ length: 7 }, (_, index) => {
                const day = 16 + index;
                const date = new Date(2026, 10, day);
                const completed = day === 17 || day === 20;
                return (
                  <li key={day}>
                    <span className="muted">{weekday.format(date)}</span>
                    <span className="sample-day" data-completed={completed} title={completed ? t('sampleCompletedDay') : undefined}>
                      {day}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
          <WorkoutSummary workout={sampleWorkout} />
        </div>
      </section>
    </>
  );
}

function WorkoutCalendar({ workouts, hasActiveWorkout, onStart, onDelete }: {
  workouts: CompletedWorkout[];
  hasActiveWorkout: boolean;
  onStart: (date: Date) => void;
  onDelete: (workout: CompletedWorkout) => void;
}) {
  const { language, locale, t } = useCopy();
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'full' });
  const monthName = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
  const weekdayName = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const weekdays = Array.from({ length: 7 }, (_, day) => weekdayName.format(new Date(2024, 0, 7 + day)));
  const [selected, setSelected] = useState(() => new Date());
  const [month, setMonth] = useState(() => new Date(selected.getFullYear(), selected.getMonth(), 1));
  const today = new Date().toDateString();
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const byDay = workoutsByDay(workouts, month);
  const selectedWorkouts = byDay.get(selected.toDateString()) ?? [];

  function moveMonth(offset: number) {
    const next = new Date(year, monthIndex + offset, 1);
    setMonth(next);
    setSelected(next);
  }

  return (
    <>
      <section className="card" aria-label={t('calendarLabel')}>
        <div className="month-header">
          <button className="secondary" onClick={() => moveMonth(-1)} aria-label={t('previousMonth')}>
            &lsaquo;
          </button>
          <h2 aria-live="polite">{monthName.format(month)}</h2>
          <button className="secondary" onClick={() => moveMonth(1)} aria-label={t('nextMonth')}>
            &rsaquo;
          </button>
        </div>
        <div className="calendar-days">
          {weekdays.map(day => <span key={day} className="muted">{day}</span>)}
          {Array.from({ length: month.getDay() }, (_, index) => (
            <span key={`blank-${index}`} aria-hidden="true" />
          ))}
          {Array.from({ length: daysInMonth }, (_, index) => {
            const date = new Date(year, monthIndex, index + 1);
            const day = date.toDateString();
            const count = byDay.get(day)?.length ?? 0;
            const completedLabel = language === 'fr'
              ? `${count} ${count === 1 ? 'séance terminée' : 'séances terminées'}`
              : `${count} completed ${count === 1 ? 'workout' : 'workouts'}`;
            return (
              <button key={date.getTime()} className="calendar-day"
                aria-current={day === today ? 'date' : undefined}
                aria-pressed={day === selected.toDateString()}
                aria-label={`${fullDate.format(date)}, ${completedLabel}`}
                onClick={() => setSelected(date)}>
                {date.getDate()}
                {count > 0 && <span className="workout-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </section>
      <button type="button" className="secondary" disabled={byDay.size === 0}
        onClick={() => window.print()}>
        {t('exportMonthPdf')}
      </button>
      {byDay.size === 0 && <p className="muted">{t('emptyMonthReport')}</p>}
      {byDay.size > 0 && (
        <section className="monthly-report">
          <h1>{t('monthlyWorkoutReport')}</h1>
          <p className="report-month">{monthName.format(month)}</p>
          {[...byDay].map(([day, sessions]) => (
            <section className="report-day" key={day}>
              <h2>{fullDate.format(workoutDisplayDate(sessions[0]))}</h2>
              {sessions.map(workout => <WorkoutSummary key={workout.id} workout={workout} showTime />)}
            </section>
          ))}
        </section>
      )}
      <section className="last-workout" aria-labelledby="selected-date">
        <h2 id="selected-date" aria-live="polite">{fullDate.format(selected)}</h2>
        {hasActiveWorkout
          ? <a className="action-link" href="#workout">{t('resume')}</a>
          : <button type="button" onClick={() => onStart(selected)}>{t('startOnSelectedDay')}</button>}
        {selectedWorkouts.length === 0
          ? <p className="muted">{t('emptyDay')}</p>
          : selectedWorkouts.map(workout => (
            <WorkoutSummary key={workout.id} workout={workout} showTime onDelete={onDelete} />
          ))}
      </section>
    </>
  );
}

function WorkoutSummary({ workout, showTime, onDelete }: {
  workout: CompletedWorkout;
  showTime?: boolean;
  onDelete?: (workout: CompletedWorkout) => void;
}) {
  const { locale, t } = useCopy();
  const date = workoutDisplayDate(workout);
  return (
    <div className="card">
      {(!showTime || !workout.workoutDate) && (
        <time className="muted" dateTime={workout.workoutDate ?? workout.finishedAt}>
          {showTime ? date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
            : date.toLocaleDateString(locale)}
        </time>
      )}
      {workout.entries.filter(entry => entry.sets.length > 0 || entry.cardio).map(entry => (
        <section key={entry.id}>
          <h3>{entry.name}</h3>
          {entry.cardio ? <p className="muted">{formatCardio(entry.cardio, locale)}</p> : (
            <ol className="summary">
              {entry.sets.map(set => <li key={set.id}>{formatSet(set, locale)}</li>)}
            </ol>
          )}
        </section>
      ))}
      {onDelete && <>
        <a className="action-link" href={`#workout/${workout.id}`}>{t('editWorkout')}</a>
        <button className="secondary" onClick={() => onDelete(workout)}>{t('deleteWorkout')}</button>
      </>}
    </div>
  );
}

function CardioCard({ entry, onSave, onRemove }: {
  entry: EntryWithSets;
  onSave: (input: CardioInput) => boolean;
  onRemove: () => void;
}) {
  const { language, locale, t } = useCopy();
  const [minutes, setMinutes] = useState(String(entry.cardio?.minutes ?? ''));
  const [distance, setDistance] = useState(String(entry.cardio?.distance?.value ?? ''));
  const [unit, setUnit] = useState<DistanceUnit>(entry.cardio?.distance?.unit ?? 'km');
  const [error, setError] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    try {
      onSave(parseCardioInput(minutes, distance, unit));
    } catch (failure) {
      if (failure instanceof Error) setError(failure.message);
    }
  }

  return (
    <section className="card" aria-labelledby={`exercise-${entry.id}`}>
      <h2 id={`exercise-${entry.id}`}>{entry.name}</h2>
      {entry.cardio && (
        <p className="muted" role="status">{t('cardioSaved')} · {formatCardio(entry.cardio, locale)}</p>
      )}
      <form className="set-form" onSubmit={submit}>
        <label>
          {t('duration')}
          <input value={minutes} onChange={event => setMinutes(event.target.value)} inputMode="decimal" required />
        </label>
        <div className="cardio-distance">
          <label>
            {t('distance')}
            <input value={distance} onChange={event => setDistance(event.target.value)} inputMode="decimal" />
          </label>
          <label>
            {t('unit')}
            <select value={unit} onChange={event => setUnit(event.target.value === 'mi' ? 'mi' : 'km')}>
              <option value="km">km</option>
              <option value="mi">mi</option>
            </select>
          </label>
        </div>
        {error && <p className="error" role="alert">{translateError(language, error)}</p>}
        <button>{t('saveCardio')}</button>
      </form>
      <button type="button" className="secondary" onClick={onRemove}>{t('removeExercise')}</button>
    </section>
  );
}

function formatCardio({ minutes, distance }: CardioInput, locale: string) {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 20 });
  return `${number.format(minutes)} min${distance ? ` · ${number.format(distance.value)} ${distance.unit}` : ''}`;
}

function ExerciseCard({ entry, onSave, onRemove }: {
  entry: EntryWithSets;
  onSave: (input: ReturnType<typeof parseSetInput>, id?: number) => boolean;
  onRemove: () => void;
}) {
  const { language, locale, t } = useCopy();
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [unit, setUnit] = useState<Unit>(entry.sets.at(-1)?.unit ?? 'lb');
  const [editing, setEditing] = useState<number>();
  const [error, setError] = useState('');

  function reset() {
    setEditing(undefined);
    setWeight('');
    setReps('');
    setError('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    try {
      if (onSave(parseSetInput(weight, reps, unit), editing)) reset();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save the set.');
    }
  }

  return (
    <section className="card" aria-labelledby={`exercise-${entry.id}`}>
      <h2 id={`exercise-${entry.id}`}>{entry.name}</h2>
      {entry.sets.map((set, index) => (
        <button type="button" className="set-row" key={set.id} aria-pressed={editing === set.id}
          aria-label={language === 'fr'
            ? `Modifier la série ${index + 1}, ${formatSet(set, locale)}`
            : `Edit set ${index + 1}, ${formatSet(set, locale)}`} onClick={() => {
            setEditing(set.id);
            setWeight(language === 'fr' ? String(set.weight).replace('.', ',') : String(set.weight));
            setReps(String(set.reps));
            setUnit(set.unit);
            setError('');
          }}>
          <span className="muted">{language === 'fr' ? 'Série' : 'Set'} {index + 1}</span>
          <strong>{formatSet(set, locale)}</strong>
          <span className="edit">{t('edit')}</span>
        </button>
      ))}
      <form className="set-form" onSubmit={submit}>
        <div className="set-fields">
          <label>
            {t('weight')}
            <input value={weight} onChange={event => setWeight(event.target.value)}
              inputMode="decimal" maxLength={9} />
          </label>
          <label>
            {t('reps')}
            <input value={reps} onChange={event => setReps(event.target.value)}
              inputMode="numeric" maxLength={5} />
          </label>
          <label>
            {t('unit')}
            <select value={unit} onChange={event => setUnit(event.target.value as Unit)}>
              <option value="lb">lb</option>
              <option value="kg">kg</option>
            </select>
          </label>
        </div>
        {error && <p className="error" role="alert">{translateError(language, error)}</p>}
        <button>{t(editing === undefined ? 'logSet' : 'saveChanges')}</button>
        {editing !== undefined && <button type="button" className="secondary" onClick={reset}>{t('cancelEdit')}</button>}
      </form>
      <button type="button" className="secondary" onClick={onRemove}>{t('removeExercise')}</button>
    </section>
  );
}

function formatSet(set: LoggedSet, locale: string) {
  return `${set.weight.toLocaleString(locale, { maximumFractionDigits: 20 })} ${set.unit} \u00d7 ${set.reps.toLocaleString(locale)}`;
}



