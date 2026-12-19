import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "../drizzle/schema";
import { students } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";

const getDbMock = vi.hoisted(() => vi.fn());
vi.mock("./db", () => ({ getDb: getDbMock }));

import { appRouter } from "./routers";
import { createStudent, deleteStudentRecord, listStudentAlarms, listStudents, saveStudentAlarm, setStudentCompletion } from "./records";

const initialMigration = readFileSync(new URL("../netlify/database/migrations/0000_safe_supreme_intelligence.sql", import.meta.url), "utf8");
const completionMigration = readFileSync(new URL("../netlify/database/migrations/0001_student_completion.sql", import.meta.url), "utf8");
const firstStudent = {
  fullName: "Ana María López",
  classroom: "3.º B",
  appointmentDate: "2028-02-29",
  phone: "+1 555 123 4567",
  appointmentTime: "09:30",
};
const secondStudent = {
  ...firstStudent,
  fullName: "Carolina Gómez",
  phone: "+1 555 123 4568",
};

let dbInstance: PGlite;

async function makeDatabase() {
  const database = new PGlite();
  await database.exec(initialMigration);
  await database.exec(completionMigration);
  return database;
}

beforeAll(async () => {
  dbInstance = await makeDatabase();
  getDbMock.mockResolvedValue(drizzle(dbInstance, { schema }) as never);
});

afterAll(async () => {
  await dbInstance.close();
});

beforeEach(async () => {
  await dbInstance.exec("TRUNCATE TABLE student_alarms, students RESTART IDENTITY CASCADE");
});

describe("migración PostgreSQL de estado de atención", () => {
  it("agrega completed=false sin perder registros que ya existían", async () => {
    const database = new PGlite();
    try {
      await database.exec(initialMigration);
      await database.query(
        'INSERT INTO "students" ("fullName", "classroom", "appointmentDate", "phone", "appointmentTime") VALUES ($1, $2, $3, $4, $5)',
        ["Registro previo", "2.º A", "2028-03-01", "3001234567", "10:00"],
      );
      await database.exec(completionMigration);
      await database.exec(completionMigration);

      const { rows } = await database.query('SELECT "fullName", "completed" FROM "students"');
      expect(rows).toEqual([{ fullName: "Registro previo", completed: false }]);
    } finally {
      await database.close();
    }
  });

  it("mantiene la columna del ORM como obligatoria y con valor por defecto", () => {
    expect(students.completed.notNull).toBe(true);
    expect(students.completed.hasDefault).toBe(true);
  });
});

describe("operaciones persistentes de aspirantes", () => {
  it("guarda y vuelve a leer el estado compartido entre sesiones administrativas", async () => {
    const created = await createStudent(firstStudent);
    expect((await listStudents())[0]).toMatchObject({ id: created.id, completed: false });

    expect(await setStudentCompletion(created.id, true)).toEqual({ id: created.id, completed: true });
    expect((await listStudents())[0]).toMatchObject({ id: created.id, completed: true });

    expect(await setStudentCompletion(created.id, false)).toEqual({ id: created.id, completed: false });
    expect((await listStudents())[0]).toMatchObject({ id: created.id, completed: false });
  });

  it("elimina solo el aspirante elegido y su alarma asociada", async () => {
    const selected = await createStudent(firstStudent);
    const retained = await createStudent(secondStudent);
    await saveStudentAlarm({
      studentId: selected.id,
      alarmAt: new Date("2030-01-01T15:00:00.000Z"),
      soundKey: "chime",
      enabled: true,
    });
    expect(await listStudentAlarms()).toHaveLength(1);

    expect(await deleteStudentRecord(selected.id)).toEqual({ success: true });
    expect((await listStudents()).map(student => student.id)).toEqual([retained.id]);
    expect(await listStudentAlarms()).toEqual([]);
    expect(await deleteStudentRecord(selected.id)).toEqual({ success: false });
  });
});

describe("protección de mutaciones administrativas", () => {
  it("rechaza cambios de estado y borrado sin una sesión administrativa", async () => {
    const caller = appRouter.createCaller({
      req: {} as TrpcContext["req"],
      res: {} as TrpcContext["res"],
      user: null,
    });

    await expect(caller.admin.setStudentCompletion({ id: 1, completed: true })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.admin.deleteStudent({ id: 1 })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});
