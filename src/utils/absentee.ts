export interface DateReport {
  date: Date;
  dateKey: string;
  subjects: AbsentSubject[];
}

export interface AbsentSubject {
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  absentHours: number[];
}
