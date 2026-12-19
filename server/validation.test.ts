import { describe, expect, it } from "vitest";
import { studentSchema } from "./routers";
import { isPublicAuthSignup } from "./adminAuth";

const validStudent = {
  fullName: "Ana López",
  classroom: "3.º B",
  appointmentDate: "2027-02-28",
  phone: "+1 (555) 123-4567",
  appointmentTime: "09:30",
};

describe("validación del formulario de estudiantes", () => {
  it("acepta un registro completo con fecha, hora y teléfono en formato permitido", () => {
    expect(studentSchema.safeParse(validStudent).success).toBe(true);
  });

  it("rechaza una fecha con formato incorrecto o que no existe en el calendario", () => {
    expect(studentSchema.safeParse({ ...validStudent, appointmentDate: "28/02/2027" }).success).toBe(false);
    expect(studentSchema.safeParse({ ...validStudent, appointmentDate: "2027-02-29" }).success).toBe(false);
  });

  it("rechaza teléfonos vacíos, demasiado cortos o con más de 15 dígitos", () => {
    expect(studentSchema.safeParse({ ...validStudent, phone: "" }).success).toBe(false);
    expect(studentSchema.safeParse({ ...validStudent, phone: "123456" }).success).toBe(false);
    expect(studentSchema.safeParse({ ...validStudent, phone: "+1234567890123456" }).success).toBe(false);
  });

  it("rechaza una hora fuera del rango válido y los campos obligatorios vacíos", () => {
    expect(studentSchema.safeParse({ ...validStudent, appointmentTime: "25:70" }).success).toBe(false);
    expect(studentSchema.safeParse({ ...validStudent, classroom: "  " }).success).toBe(false);
  });
});

describe("protección de altas administrativas", () => {
  it("no permite el endpoint público de alta, pero no bloquea inicio de sesión", () => {
    expect(isPublicAuthSignup("POST", "/sign-up/email")).toBe(true);
    expect(isPublicAuthSignup("POST", "/sign-in/username")).toBe(false);
    expect(isPublicAuthSignup("GET", "/sign-up/email")).toBe(false);
  });
});
