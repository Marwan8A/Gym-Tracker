export type Language = 'en' | 'fr';
export type Theme = 'dark' | 'light';

const messages = {
  home: ["Home","Accueil"],
  calendar: ["Calendar","Calendrier"],
  workout: ["Workout","Séance"],
  navigation: ["Main navigation","Navigation principale"],
  settings: ["Display settings","Paramètres d’affichage"],
  confirmationFailed: ["Sign-in didn’t complete. Try again from the sign-in panel.","La connexion n’a pas abouti. Réessayez à partir du panneau de connexion."],
  continueWithGoogle: ["Continue with Google","Continuer avec Google"],
  googleSignInFailed: ["Could not start Google sign-in. Try again.","Impossible de lancer la connexion avec Google. Réessayez."],
  workoutSync: ["Workout sync","Synchronisation des séances"],
  account: ["Account","Compte"],
  signIn: ["Sign in","Se connecter"],
  welcomeDescription: ["Log strength and cardio workouts, revisit them in your calendar, and sync across devices.","Notez vos séances de musculation et de cardio, retrouvez-les dans votre calendrier et synchronisez-les entre vos appareils."],
  sampleWorkout: ["Sample workout","Exemple de séance"],
  sampleCompletedDay: ["Completed workout","Séance terminée"],
  sampleBenchPress: ["Bench press","Développé couché"],
  sampleTreadmill: ["Treadmill","Tapis roulant"],
  retrySync: ["Retry sync","Relancer la synchronisation"],
  checkingSignIn: ["Checking sign-in…","Vérification de la connexion…"],
  signInUnavailable: ["Sign-in is unavailable. Please try again later.","La connexion est indisponible. Réessayez plus tard."],
  signOut: ["Sign out","Se déconnecter"],
  workoutsSynced: ["Workouts synced.","Séances synchronisées."],
  syncPending: ["Changes saved on this device. Sync pending.","Modifications enregistrées sur cet appareil. Synchronisation en attente."],
  syncingWorkouts: ["Syncing workouts…","Synchronisation des séances…"],
  syncOffline: ["Waiting for a connection. Your workouts are saved on this device.","En attente d’une connexion. Vos séances sont enregistrées sur cet appareil."],
  syncFailed: ["Could not sync workouts. Your browser kept its copy.","Impossible de synchroniser les séances. Votre navigateur a conservé sa copie."],
  syncConflict: ["Another device changed this history. Your edits are saved here, and the cloud copy is intact.","Un autre appareil a modifié cet historique. Vos modifications sont enregistrées ici et la copie en ligne est intacte."],
  signOutFailed: ["Could not sign out. Try again.","Impossible de vous déconnecter. Réessayez."],
  light: ["Light","Clair"],
  dark: ["Dark","Sombre"],
  switchLight: ["Switch to light mode","Activer le mode clair"],
  switchDark: ["Switch to dark mode","Activer le mode sombre"],
  language: ["Switch language to French","Passer à l’anglais"],
  retry: ["Retry","Réessayer"],
  resume: ["Resume workout","Reprendre la séance"],
  start: ["Start workout","Démarrer une séance"],
  startOnSelectedDay: ["Add workout for this day","Ajouter une séance pour ce jour"],
  last: ["Last workout","Dernière séance"],
  removeExercise: ["Remove exercise","Retirer l’exercice"],
  exerciseName: ["Exercise name","Nom de l’exercice"],
  activityType: ["Activity type","Type d’activité"],
  strength: ["Strength","Musculation"],
  cardio: ["Cardio","Cardio"],
  cardioExample: ["e.g. Treadmill","p. ex. tapis roulant"],
  duration: ["Duration (min)","Durée (min)"],
  distance: ["Distance (optional)","Distance (facultative)"],
  saveCardio: ["Save cardio","Enregistrer le cardio"],
  cardioSaved: ["Saved cardio","Cardio enregistré"],
  exerciseExample: ["e.g. Bench press","p. ex. développé couché"],
  addExercise: ["Add exercise","Ajouter un exercice"],
  finish: ["Finish workout","Terminer la séance"],
  discard: ["Discard workout","Abandonner la séance"],
  discardMessage: ["This unfinished workout and all its logged activity will be permanently deleted.","Cette séance en cours et toutes ses données seront supprimées définitivement."],
  deleteWorkout: ["Delete workout","Supprimer la séance"],
  cancel: ["Cancel","Annuler"],
  exercise: ["Exercise","Exercice"],
  unit: ["Unit","Unité"],
  calendarLabel: ["Workout calendar","Calendrier des séances"],
  exportMonthPdf: ["Export month as PDF","Exporter le mois en PDF"],
  monthlyWorkoutReport: ["Monthly workout report","Rapport mensuel des séances"],
  emptyMonthReport: ["No completed workouts to export for this month.","Aucune séance terminée à exporter pour ce mois."],
  previousMonth: ["Previous month","Mois précédent"],
  nextMonth: ["Next month","Mois suivant"],
  emptyDay: ["No completed workouts on this day.","Aucune séance terminée ce jour-là."],
  weight: ["Weight","Poids"],
  reps: ["Reps","Répétitions"],
  logSet: ["Log set","Enregistrer la série"],
  saveChanges: ["Save changes","Enregistrer les modifications"],
  cancelEdit: ["Cancel edit","Annuler la modification"],
  edit: ["Edit","Modifier"],
  editWorkout: ["Edit workout","Modifier la séance"],
  doneEditing: ["Done editing","Terminer la modification"],
  workoutMissing: ["This workout could not be found.","Cette séance est introuvable."],
} as const;

const frenchErrors: Partial<Record<string, string>> = {
  "Saved workouts could not be read.": "Impossible de lire les séances enregistrées.",
  "Enter an exercise name.": "Saisissez un nom d’exercice.",
  "Choose a valid workout date.": "Choisissez une date de séance valide.",
  "Enter a weight of zero or more and a whole number of reps above zero.": "Saisissez un poids de zéro ou plus et un nombre entier positif de répétitions.",
  "Choose lb or kg.": "Choisissez lb ou kg.",
  "This set could not be saved.": "Impossible d’enregistrer cette série.",
  "This exercise could not be removed.": "Impossible de retirer cet exercice.",
  "A completed workout must keep at least one logged activity.": "Une séance terminée doit conserver au moins une activité enregistrée.",
  "This workout could not be found.": "Cette séance est introuvable.",
  "Log at least one set or cardio activity before finishing.": "Enregistrez au moins une série ou une activité cardio avant de terminer.",
  "Enter a duration greater than zero.": "Saisissez une durée supérieure à zéro.",
  "Enter a distance greater than zero in km or mi.": "Saisissez une distance supérieure à zéro en km ou en mi.",
  "This cardio activity could not be saved.": "Impossible d’enregistrer cette activité cardio.",
  "Enter a weight and a positive whole number of reps.": "Saisissez un poids et un nombre entier positif de répétitions.",
  "Could not access saved workouts.": "Impossible d’accéder aux séances enregistrées.",
  "Could not save the set.": "Impossible d’enregistrer la série.",
};

export const locales = { en: 'en-CA', fr: 'fr-CA' } as const;

export function translate(language: Language, message: keyof typeof messages) {
  return messages[message][language === 'fr' ? 1 : 0];
}

export function translateError(language: Language, message: string) {
  return language === 'fr' ? frenchErrors[message] ?? frenchErrors['Could not access saved workouts.'] : message;
}

export function savedPreferences(): { language: Language; theme: Theme } {
  try {
    return {
      language: localStorage.getItem('gym-tracker:language') === 'fr' ? 'fr' : 'en',
      theme: localStorage.getItem('gym-tracker:theme') === 'light' ? 'light' : 'dark',
    };
  } catch {
    return { language: 'en', theme: 'dark' };
  }
}

export function savePreference(key: 'language' | 'theme', value: Language | Theme) {
  try {
    localStorage.setItem(`gym-tracker:${key}`, value);
  } catch {
    // The new preference still applies to the current page.
  }
}
