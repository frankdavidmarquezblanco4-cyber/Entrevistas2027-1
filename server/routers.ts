import { z } from "zod";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, publicProcedure, router } from "./_core/trpc";
import { getAdminSetupStatus, initializeAdminAccounts } from "./adminAuth";
import { createStudent, deleteStudentAlarm, listStudentAlarms, listStudents, saveStudentAlarm, updateStudentRecord } from "./records";

function isRealDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const phoneSchema = z.string().trim().min(7).max(32).refine(value => {
  if (!/^\+?[0-9\s().-]+$/.test(value)) return false;
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}, "Usa entre 7 y 15 dígitos; se permite +, espacios, paréntesis y guiones.");

export const studentSchema = z.object({
  fullName: z.string().trim().min(2, "Escribe el nombre completo.").max(200),
  classroom: z.string().trim().min(1, "Escribe el salón.").max(100),
  appointmentDate: z.string().refine(isRealDate, "Escribe una fecha real y válida."),
  phone: phoneSchema,
  appointmentTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Selecciona una hora válida."),
});

const alarmSchema = z.object({
  studentId: z.number().int().positive(),
  alarmAt: z.string().datetime({ offset: true }).refine(value => new Date(value).getTime() > Date.now(), "La alarma debe quedar en el futuro.").transform(value => new Date(value)),
  soundKey: z.enum(["chime", "bell", "double", "soft"]),
  enabled: z.boolean().default(true),
});

export const appRouter = router({
  system: systemRouter,
  admin: router({
    setupStatus: publicProcedure.query(() => getAdminSetupStatus()),
    initialize: publicProcedure.input(z.object({
      setupKey: z.string().min(24).max(256),
      frankPassword: z.string().min(12).max(128),
      carolinaPassword: z.string().min(12).max(128),
    })).mutation(async ({ input }) => initializeAdminAccounts(input)),
    me: adminProcedure.query(({ ctx }) => ctx.user),
    listStudents: adminProcedure.query(() => listStudents()),
    updateStudent: adminProcedure.input(z.object({ id: z.number().int().positive(), values: studentSchema })).mutation(({ input }) => updateStudentRecord(input.id, input.values)),
    listAlarms: adminProcedure.query(() => listStudentAlarms()),
    saveAlarm: adminProcedure.input(alarmSchema).mutation(({ input }) => saveStudentAlarm(input)),
    deleteAlarm: adminProcedure.input(z.object({ studentId: z.number().int().positive() })).mutation(({ input }) => deleteStudentAlarm(input.studentId)),
  }),
  students: router({
    submit: publicProcedure.input(studentSchema).mutation(({ input }) => createStudent(input)),
  }),
});

export type AppRouter = typeof appRouter;
