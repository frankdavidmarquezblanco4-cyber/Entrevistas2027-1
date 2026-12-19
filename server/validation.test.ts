import { describe, expect, it } from "vitest";
import { isValidClassroom, isValidDate, isValidFullName, isValidPhone, isValidTime } from "../shared/studentValidation";
import { studentSchema } from "./routers";
import { isPublicAuthSignup } from "./adminAuth";

const validStudent = {
  fullName: "Ana María López",
  classroom: "3.º B",
  appointmentDate: "2028-02-29",
  phone: "+1 (555) 123-4567",
  appointmentTime: "09:30",
};

describe("validación del formulario de estudiantes", () => {
  it("acepta un registro completo con nombre, salón, fecha, teléfono y hora válidos", () => {
    expect(studentSchema.safeParse(validStudent).success).toBe(true);
  });

  it("exige al menos nombre y apellido y permite acentos, guiones, apóstrofes e iniciales", () => {
    expect(isValidFullName("Ana López")).toBe(true);
    expect(isValidFullName("Anne-Marie O’Connor")).toBe(true);
    expect(isValidFullName("María J. Pérez")).toBe(true);
    expect(isValidFullName("Ana")).toBe(false);
    expect(isValidFullName("Ana123 Pérez")).toBe(false);
    expect(isValidFullName("🙂 Pérez")).toBe(false);
    expect(studentSchema.safeParse({ ...validStudent, fullName: "Ana" }).success).toBe(false);
  });

  it("acepta códigos de salón legibles y rechaza espacios o símbolos sin letras/números", () => {
    expect(isValidClassroom("3.º B")).toBe(true);
    expect(isValidClassroom("Salón 12")).toBe(true);
    expect(isValidClassroom("A-2")).toBe(true);
    expect(isValidClassroom("  ")).toBe(false);
    expect(isValidClassroom("🙂🙂")).toBe(false);
  });

  it("rechaza fechas mal formadas o imposibles y acepta un día bisiesto real", () => {
    expect(isValidDate("2028-02-29")).toBe(true);
    expect(isValidDate("2027-02-29")).toBe(false);
    expect(isValidDate("2027-02-30")).toBe(false);
    expect(isValidDate("29/02/2028")).toBe(false);
    expect(studentSchema.safeParse({ ...validStudent, appointmentDate: "2027-02-30" }).success).toBe(false);
  });

  it("acepta teléfonos de 7 a 15 dígitos y rechaza longitudes/formato incorrectos", () => {
    expect(isValidPhone("1234567")).toBe(true);
    expect(isValidPhone("+123456789012345")).toBe(true);
    expect(isValidPhone("123456")).toBe(false);
    expect(isValidPhone("+1234567890123456")).toBe(false);
    expect(isValidPhone("555-ABC-1234")).toBe(false);
    expect(isValidPhone("++1234567")).toBe(false);
    expect(studentSchema.safeParse({ ...validStudent, phone: "123456" }).success).toBe(false);
  });

  it("solo acepta horas 24 horas entre 00:00 y 23:59", () => {
    expect(isValidTime("00:00")).toBe(true);
    expect(isValidTime("23:59")).toBe(true);
    expect(isValidTime("24:00")).toBe(false);
    expect(isValidTime("12:60")).toBe(false);
    expect(isValidTime("9:30")).toBe(false);
    expect(studentSchema.safeParse({ ...validStudent, appointmentTime: "25:70" }).success).toBe(false);
  });

  it("bloquea campos requeridos vacíos", () => {
    expect(studentSchema.safeParse({ ...validStudent, fullName: "  " }).success).toBe(false);
    expect(studentSchema.safeParse({ ...validStudent, classroom: "  " }).success).toBe(false);
    expect(studentSchema.safeParse({ ...validStudent, phone: "" }).success).toBe(false);
  });
});

describe("protección de altas administrativas", () => {
  it("no permite el endpoint público de alta, pero no bloquea inicio de sesión", () => {
    expect(isPublicAuthSignup("POST", "/sign-up/email")).toBe(true);
    expect(isPublicAuthSignup("POST", "/sign-in/username")).toBe(false);
    expect(isPublicAuthSignup("GET", "/sign-up/email")).toBe(false);
  });
});
