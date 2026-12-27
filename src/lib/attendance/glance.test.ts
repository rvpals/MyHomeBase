import { describe, expect, it } from "vitest";
import type { ExamRepository } from "../exam/ports";
import type { ExamSummary } from "../exam/types";
import { describeClassroomGlance, getClassroomGlance } from "./glance";
import type { AttendanceRepository } from "./ports";
import type { AttendanceClass, Student } from "./types";

function attendance(classes: number, students: number) {
  return {
    listClasses: () => Array.from({ length: classes }, (_, index) => ({ id: index + 1 }) as AttendanceClass),
    listStudents: () => Array.from({ length: students }, (_, index) => ({ id: index + 1 }) as Student),
  } as Pick<AttendanceRepository, "listClasses" | "listStudents">;
}

function exams(count: number) {
  const asked: (number | undefined)[] = [];
  const repo = {
    listExams: (classId?: number) => {
      asked.push(classId);
      return Array.from({ length: count }, (_, index) => ({ id: index + 1 }) as ExamSummary);
    },
  } as Pick<ExamRepository, "listExams">;
  return { repo, asked };
}

describe("getClassroomGlance", () => {
  it("counts classes, students, and every exam (not one class's)", () => {
    const { repo, asked } = exams(12);
    expect(getClassroomGlance(attendance(6, 84), repo)).toEqual({ classCount: 6, studentCount: 84, examCount: 12 });
    expect(asked).toEqual([undefined]);
  });
});

describe("describeClassroomGlance", () => {
  it("says classes, students and exams", () => {
    expect(describeClassroomGlance({ classCount: 6, studentCount: 84, examCount: 12 })).toBe(
      "6 classes · 84 students · 12 exams",
    );
    expect(describeClassroomGlance({ classCount: 1, studentCount: 1, examCount: 1 })).toBe("1 class · 1 student · 1 exam");
  });

  it("leaves out a zero exam count", () => {
    expect(describeClassroomGlance({ classCount: 2, studentCount: 30, examCount: 0 })).toBe("2 classes · 30 students");
  });

  it("says so when there is nothing yet", () => {
    expect(describeClassroomGlance({ classCount: 0, studentCount: 0, examCount: 0 })).toBe("No classes yet");
  });
});
