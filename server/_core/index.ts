import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { toNodeHandler } from "better-auth/node";
import ExcelJS from "exceljs";
import { getAuth, getAdminFromRequest, isPublicAuthSignup } from "../adminAuth";
import { listStudents } from "../records";
import { createContext } from "./context";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { serveStatic, setupVite } from "./vite";

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ limit: "1mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });

  app.use("/api/auth", async (req, res, next) => {
    if (isPublicAuthSignup(req.method, req.path)) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    try {
      const auth = await getAuth();
      return toNodeHandler(auth)(req, res);
    } catch (error) {
      console.error("[Better Auth] Request rejected", error instanceof Error ? error.name : "UNKNOWN");
      res.status(503).json({ error: "Autenticación no disponible." });
    }
  });

  app.get("/api/admin/export.xlsx", async (req, res) => {
    try {
      const identity = await getAdminFromRequest(req);
      if (!identity) {
        res.status(401).json({ error: "Se requiere una sesión de administrador." });
        return;
      }
      const rows = await listStudents();
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Registro de turnos";
      workbook.created = new Date();
      const sheet = workbook.addWorksheet("Estudiantes");
      sheet.columns = [
        { header: "Nombre completo", key: "fullName", width: 32 },
        { header: "Salón", key: "classroom", width: 20 },
        { header: "Fecha", key: "appointmentDate", width: 16 },
        { header: "Número de teléfono", key: "phone", width: 22 },
        { header: "Hora", key: "appointmentTime", width: 14 },
      ];
      rows.forEach(row => sheet.addRow({
        fullName: row.fullName,
        classroom: row.classroom,
        appointmentDate: row.appointmentDate,
        phone: row.phone,
        appointmentTime: row.appointmentTime,
      }));
      sheet.getRow(1).font = { bold: true, color: { argb: "FF123B64" } };
      sheet.views = [{ state: "frozen", ySplit: 1 }];
      const buffer = await workbook.xlsx.writeBuffer();
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", 'attachment; filename="registro-de-turnos.xlsx"');
      res.setHeader("Cache-Control", "private, no-store");
      res.send(Buffer.from(buffer));
    } catch {
      res.status(500).json({ error: "No se pudo crear el archivo Excel." });
    }
  });

  app.use(
    "/api/trpc",
    createExpressMiddleware({ router: appRouter, createContext }),
  );
  if (process.env.NODE_ENV === "development") await setupVite(app, server);
  else serveStatic(app);

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });
