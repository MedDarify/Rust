/** Made-up people. Any likeness to real ones is chance. */
export const FIRST_F = ['Amara', 'Beatriz', 'Celia', 'Dalia', 'Elif', 'Freya', 'Greta', 'Hana', 'Ines', 'Jana', 'Kira', 'Leila', 'Mina', 'Nadia', 'Odile', 'Paula', 'Rania', 'Selma', 'Tessa', 'Vera', 'Wren', 'Yara', 'Zoe', 'Alma', 'Brisa'];
export const FIRST_M = ['Adam', 'Bruno', 'Cyrus', 'Dario', 'Emil', 'Farid', 'Gael', 'Hugo', 'Idris', 'Jonas', 'Karim', 'Luca', 'Milo', 'Nils', 'Omar', 'Pavel', 'Rafael', 'Samir', 'Theo', 'Victor', 'Walid', 'Yanis', 'Zane', 'Anton', 'Basil'];
export const LAST = ['Abbott', 'Benali', 'Castro', 'Duarte', 'Eriksen', 'Fontaine', 'Garcia', 'Haddad', 'Ivanov', 'Jensen', 'Kaya', 'Lindqvist', 'Moreau', 'Nakamura', 'Okafor', 'Pereira', 'Quist', 'Rahman', 'Santos', 'Tanaka', 'Ueda', 'Vasquez', 'Weber', 'Yilmaz', 'Zeman', 'Ashford', 'Brandt', 'Cohen', 'Dimitrov', 'Farouk', 'Grieco', 'Holm', 'Ibarra', 'Joubert', 'Kowalski', 'Larsen', 'Mensah', 'Novak', 'Oduya', 'Petrov'];
export const LANGUAGES = ['English', 'English', 'English', 'Spanish', 'French', 'Arabic', 'Portuguese'];
export const STREETS = ['Alder Street', 'Birch Lane', 'Cedar Road', 'Dove Court', 'Elm Avenue', 'Fern Walk', 'Garden Row'];
export const ALLERGIES = ['Penicillin', 'Latex', 'Peanuts', 'Sulfa', 'Aspirin'];
export const MEDICATIONS = [
  ['Lisinopril', '10 mg', 'Once a day'],
  ['Metformin', '500 mg', 'Twice a day with food'],
  ['Atorvastatin', '20 mg', 'Once a day, evening'],
  ['Levothyroxine', '50 µg', 'Once a day, morning'],
  ['Amlodipine', '5 mg', 'Once a day'],
  ['Omeprazole', '20 mg', 'Once a day before breakfast'],
  ['Salbutamol', '100 µg', 'When needed'],
  ['Ibuprofen', '400 mg', 'When needed, at most 3 a day'],
] as const;
export const NOTES = [
  'Feels better than at the last visit. Sleeps through the night. No new complaints.',
  'Blood pressure measured twice, the second one lower. Asked to keep a diary at home for two weeks.',
  'Pain is less after the exercises. Walks 20 minutes a day. Keep the plan as it is.',
  'Went through the medication list together. No side effects. Next check in three months.',
  'Wound is clean and dry. Stitches come out next week.',
];
export const REASONS = ['Observation after surgery', 'Heart rhythm watch', 'Pneumonia', 'Hip replacement', 'Stroke follow-up', 'Kidney infection', 'Fracture care', 'Chest pain, under watch'];
export const DEPARTMENTS = ['Cardiology', 'Orthopedics', 'Neurology', 'General Surgery', 'Internal Medicine', 'Pediatrics'] as const;
export const TITLES: Record<(typeof DEPARTMENTS)[number], string> = { Cardiology: 'Cardiologist', Orthopedics: 'Orthopedic surgeon', Neurology: 'Neurologist', 'General Surgery': 'Surgeon', 'Internal Medicine': 'Internist', Pediatrics: 'Pediatrician' };
/** name, code, department, beds, patients per nurse */
export const WARDS = [
  ['4 West Cardiology', '4W', 'Cardiology', 22, 8],
  ['3 East Orthopedics', '3E', 'Orthopedics', 18, 8],
  ['5 North Neurology', '5N', 'Neurology', 16, 8],
  ['3 West Surgery', '3W', 'General Surgery', 24, 8],
  ['2 South Medicine', '2S', 'Internal Medicine', 20, 8],
  ['Intensive Care', 'IC', 'Internal Medicine', 12, 4],
] as const;
