// Classroom's at-a-glance line, in the one-screen hero beside the module name
// (new_module_ui.md §1c): "6 classes · 84 students · 12 exams".
//
// Three small lists, already there: the classes, the roster and the exams. No recency
// ("last attendance taken" would need a read across every class's sessions), and no
// primary action (Min, 2026-12-26): taking attendance is the home tab's register.

import type { ExamRepository } from "../exam/ports";
import { formatCount } from "../shared/glance";
import type { AttendanceRepository } from "./ports";

export interface ClassroomGlance {
  classCount: number;
  studentCount: number;
  examCount: number;
}

export function getClassroomGlance(
  attendanceRepo: Pick<AttendanceRepository, "listClasses" | "listStudents">,
  examRepo: Pick<ExamRepository, "listExams">,
): ClassroomGlance {
  return {
    classCount: attendanceRepo.listClasses().length,
    studentCount: attendanceRepo.listStudents().length,
    examCount: examRepo.listExams().length,
  };
}

export function describeClassroomGlance(glance: ClassroomGlance): string {
  if (glance.classCount === 0 && glance.studentCount === 0 && glance.examCount === 0) return "No classes yet";
  const parts = [
    formatCount(glance.classCount, "class", "classes"),
    formatCount(glance.studentCount, "student", "students"),
  ];
  // Exams are the Exam group's; a classroom that never set one doesn't need "0 exams".
  if (glance.examCount > 0) parts.push(formatCount(glance.examCount, "exam", "exams"));
  return parts.join(" · ");
}
