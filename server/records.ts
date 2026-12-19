import { desc, eq } from "drizzle-orm";
import { studentAlarms, students, type NewStudent } from "../drizzle/schema";
import { getDb } from "./db";

export async function createStudent(values: NewStudent) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.insert(students).values(values);
  const header = Array.isArray(result) ? result[0] : result;
  const id = Number((header as { insertId?: number | bigint } | undefined)?.insertId ?? 0);
  if (!id) throw new Error("Could not save student record");
  return { id };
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
  await db.insert(studentAlarms).values(input).onDuplicateKeyUpdate({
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
