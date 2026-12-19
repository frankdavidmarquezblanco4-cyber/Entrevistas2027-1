import { desc, eq } from "drizzle-orm";
import { studentAlarms, students, type NewStudent } from "../drizzle/schema";
import { getDb } from "./db";

export async function createStudent(values: NewStudent) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [created] = await db.insert(students).values(values).returning({ id: students.id });
  if (!created) throw new Error("Could not save student record");
  return { id: created.id };
}

export async function listStudents() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.select().from(students).orderBy(desc(students.createdAt), desc(students.id));
}

export async function updateStudentRecord(id: number, values: Omit<NewStudent, "id">) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(students).set({ ...values, updatedAt: new Date() }).where(eq(students.id, id));
  const [updated] = await db.select().from(students).where(eq(students.id, id)).limit(1);
  return updated ?? null;
}

export async function setStudentCompletion(id: number, completed: boolean) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [updated] = await db.update(students)
    .set({ completed, updatedAt: new Date() })
    .where(eq(students.id, id))
    .returning({ id: students.id, completed: students.completed });
  return updated ?? null;
}

export async function deleteStudentRecord(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [deleted] = await db.delete(students).where(eq(students.id, id)).returning({ id: students.id });
  return { success: Boolean(deleted) };
}

export async function listStudentAlarms() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.select().from(studentAlarms).orderBy(studentAlarms.alarmAt);
}

export async function saveStudentAlarm(input: {
  studentId: number;
  alarmAt: Date;
  soundKey: string;
  enabled: boolean;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.insert(studentAlarms).values(input).onConflictDoUpdate({
    target: studentAlarms.studentId,
    set: {
      alarmAt: input.alarmAt,
      soundKey: input.soundKey,
      enabled: input.enabled,
      updatedAt: new Date(),
    },
  });
  const [alarm] = await db.select().from(studentAlarms).where(eq(studentAlarms.studentId, input.studentId)).limit(1);
  return alarm ?? null;
}

export async function deleteStudentAlarm(studentId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.delete(studentAlarms).where(eq(studentAlarms.studentId, studentId));
  return { success: true as const };
}
