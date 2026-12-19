import { z } from "zod";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, publicProcedure, router } from "./_core/trpc";
import { isValidClassroom, isValidDate, isValidFullName, isValidPhone, isValidTime } from "../shared/studentValidation";
import { getAdminSetupStatus, initializeAdminAccounts } from "./adminAuth";
import { createStudent, deleteStudentAlarm, deleteStudentRecord, listStudentAlarms, listStudents, saveStudentAlarm, setStudentCompletion, updateStudentRecord } from "./records";

const phoneSchema = z.string().trim().min(7).max(32).refine(value => {
  return isValidPhone(value);
}, "Usa entre 7 y 15 dígitos; se permite +, espacios, paréntesis, puntos y guiones.");

export const studentSchema = z.object({
  fullName: z.string().trim().min(2, "Escribe nombre y apellido.").max(200).refine(isValidFullName, "Escribe al menos nombre y apellido; usa letras y separadores válidos."),
  classroom: z.string().trim().min(1, "Escribe el salón.").max(100).refine(isValidClassroom, "Escribe un salón válido, por ejemplo 3.º B."),
  appointmentDate: z.string().refine(isValidDate, "Escribe una fecha real y válida."),
  phone: phoneSchema,
  appointmentTime: z.string().refine(isValidTime, "Selecciona una hora válida entre 00:00 y 23:59."),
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
    setStudentCompletion: adminProcedure.input(z.object({ id: z.number().int().positive(), completed: z.boolean() })).mutation(({ input }) => setStudentCompletion(input.id, input.completed)),
    deleteStudent: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => deleteStudentRecord(input.id)),
    listAlarms: adminProcedure.query(() => listStudentAlarms()),
    saveAlarm: adminProcedure.input(alarmSchema).mutation(({ input }) => saveStudentAlarm(input)),
    deleteAlarm: adminProcedure.input(z.object({ studentId: z.number().int().positive() })).mutation(({ input }) => deleteStudentAlarm(input.studentId)),
  }),
  students: router({
    submit: publicProcedure.input(studentSchema).mutation(({ input }) => createStudent(input)),
  }),
});

export type AppRouter = typeof appRouter;
