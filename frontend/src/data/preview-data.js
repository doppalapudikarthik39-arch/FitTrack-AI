// Frontend-only fixtures. These values are illustrative and are not imported from user or dataset records.
export const PREVIEW_PROFILE = {
  name: 'Alex Morgan',
  goal: 'Build strength',
  heightCm: 174,
  weightKg: 72.4,
  bmi: 23.9,
  calorieTarget: 2200,
  proteinTarget: 145,
}

export const PREVIEW_WEEK = [
  { day: 'Mon', calories: 1550, protein: 115, workout: true },
  { day: 'Tue', calories: 2110, protein: 138, workout: true },
  { day: 'Wed', calories: 1960, protein: 126, workout: false },
  { day: 'Thu', calories: 2200, protein: 151, workout: true },
  { day: 'Fri', calories: 1730, protein: 108, workout: false },
  { day: 'Sat', calories: 2050, protein: 143, workout: true },
  { day: 'Sun', calories: 0, protein: 0, workout: false },
]

export const PREVIEW_MONTH = [
  { day: 'Wk 1', calories: 1880, protein: 123, workout: true },
  { day: 'Wk 2', calories: 2040, protein: 137, workout: true },
  { day: 'Wk 3', calories: 1930, protein: 129, workout: true },
  { day: 'Wk 4', calories: 1990, protein: 141, workout: true },
]

export const PREVIEW_PROGRESS = [
  { label: 'Week 1', weight: 74.2, volume: 4200 },
  { label: 'Week 2', weight: 73.8, volume: 4650 },
  { label: 'Week 3', weight: 73.5, volume: 4420 },
  { label: 'Week 4', weight: 73.1, volume: 4980 },
  { label: 'Week 5', weight: 72.8, volume: 5210 },
  { label: 'Week 6', weight: 72.4, volume: 5480 },
]

export const PREVIEW_WORKOUTS = [
  { name: 'Upper body strength', focus: 'Chest · Back · Shoulders', time: '45 min', level: 'Intermediate', color: 'lime', exercises: 6 },
  { name: 'Lower body power', focus: 'Quads · Glutes · Hamstrings', time: '50 min', level: 'Intermediate', color: 'violet', exercises: 5 },
  { name: 'Active recovery', focus: 'Mobility · Core', time: '25 min', level: 'All levels', color: 'cyan', exercises: 4 },
]

export const PREVIEW_EXERCISES = [
  { name: 'Barbell back squat', muscle: 'Quads · Glutes', sets: 4, reps: '6–8', rest: '120 sec', load: '60 kg' },
  { name: 'Romanian deadlift', muscle: 'Hamstrings · Back', sets: 3, reps: '8–10', rest: '90 sec', load: '45 kg' },
  { name: 'Walking lunge', muscle: 'Quads · Glutes', sets: 3, reps: '10 / side', rest: '60 sec', load: '12 kg' },
  { name: 'Standing calf raise', muscle: 'Calves', sets: 3, reps: '12–15', rest: '45 sec', load: 'Bodyweight' },
]

export const PREVIEW_FOODS = [
  { id: 'preview-oats', name: 'Rolled oats', serving: 100, calories: 389, protein: 16.9, carbs: 66.3, fats: 6.9 },
  { id: 'preview-yogurt', name: 'Greek yogurt', serving: 100, calories: 97, protein: 9, carbs: 3.9, fats: 5 },
  { id: 'preview-lentils', name: 'Cooked lentils', serving: 100, calories: 116, protein: 9, carbs: 20.1, fats: 0.4 },
  { id: 'preview-rice', name: 'Cooked basmati rice', serving: 100, calories: 121, protein: 3.5, carbs: 25.2, fats: 0.4 },
  { id: 'preview-egg', name: 'Whole egg', serving: 100, calories: 143, protein: 12.6, carbs: 0.7, fats: 9.5 },
  { id: 'preview-chicken', name: 'Chicken breast', serving: 100, calories: 165, protein: 31, carbs: 0, fats: 3.6 },
  { id: 'preview-banana', name: 'Banana', serving: 100, calories: 89, protein: 1.1, carbs: 22.8, fats: 0.3 },
  { id: 'preview-almonds', name: 'Almonds', serving: 100, calories: 579, protein: 21.2, carbs: 21.6, fats: 49.9 },
  { id: 'preview-avocado', name: 'Avocado', serving: 100, calories: 160, protein: 2, carbs: 8.5, fats: 14.7 },
]

export const PREVIEW_FOOD_LOGS = [
  { id: 'meal-1', foodId: 'preview-oats', name: 'Rolled oats', grams: 60, meal: 'Breakfast' },
  { id: 'meal-2', foodId: 'preview-egg', name: 'Whole egg', grams: 100, meal: 'Breakfast' },
  { id: 'meal-3', foodId: 'preview-lentils', name: 'Cooked lentils', grams: 180, meal: 'Lunch' },
  { id: 'meal-4', foodId: 'preview-chicken', name: 'Chicken breast', grams: 150, meal: 'Lunch' },
  { id: 'meal-5', foodId: 'preview-rice', name: 'Cooked basmati rice', grams: 250, meal: 'Lunch' },
  { id: 'meal-6', foodId: 'preview-yogurt', name: 'Greek yogurt', grams: 170, meal: 'Snack' },
  { id: 'meal-7', foodId: 'preview-banana', name: 'Banana', grams: 120, meal: 'Snack' },
  { id: 'meal-8', foodId: 'preview-almonds', name: 'Almonds', grams: 15, meal: 'Snack' },
  { id: 'meal-9', foodId: 'preview-avocado', name: 'Avocado', grams: 35, meal: 'Dinner' },
]

export const PREVIEW_RECOMMENDATIONS = [
  { id: 'rec-1', category: 'TRAINING', title: 'Give your lower body 48 hours to recover', body: 'Your last two sessions both included quad-focused work. Keep today light and pick up the next lower-body session tomorrow.', accent: 'lime', icon: 'recovery' },
  { id: 'rec-2', category: 'NUTRITION', title: 'Bring protein closer to your daily target', body: 'You are averaging 130 g against a 145 g preview target. A protein-rich snack could close the gap on training days.', accent: 'violet', icon: 'nutrition' },
  { id: 'rec-3', category: 'CONSISTENCY', title: 'You are building a steady weekly rhythm', body: 'Four completed sessions this week puts you on track with your selected training cadence.', accent: 'cyan', icon: 'consistency' },
]

export const PREVIEW_WEIGHT_HISTORY = [
  { label: 'Jun 03', weight: 75.1, bmi: 24.8 },
  { label: 'Jun 10', weight: 74.7, bmi: 24.6 },
  { label: 'Jun 17', weight: 74.2, bmi: 24.5 },
  { label: 'Jun 24', weight: 73.8, bmi: 24.3 },
  { label: 'Jul 01', weight: 73.5, bmi: 24.2 },
  { label: 'Jul 08', weight: 73.1, bmi: 24.1 },
  { label: 'Jul 15', weight: 72.8, bmi: 24.0 },
  { label: 'Jul 22', weight: 72.4, bmi: 23.9 },
]