import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, Bell, CalendarDays, Check, CheckCircle2, Download, GraduationCap, LockKeyhole, Pencil, ShieldCheck, Trash2, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { isValidClassroom, isValidDate, isValidFullName, isValidPhone, isValidTime } from "@shared/studentValidation";

type Page = "home" | "student" | "admin";
type AdminUsername = "frank" | "carolina";
type StudentForm = { fullName: string; classroom: string; appointmentDate: string; phone: string; appointmentTime: string };
type SoundKey = "chime" | "bell" | "double" | "soft";
const emptyForm: StudentForm = { fullName: "", classroom: "", appointmentDate: "", phone: "", appointmentTime: "" };
const sounds: { key: SoundKey; label: string }[] = [
  { key: "chime", label: "Carillón" }, { key: "bell", label: "Campana" }, { key: "double", label: "Doble tono" }, { key: "soft", label: "Tono suave" },
];

function localDateTimeValue(value: Date) {
  const offset = value.getTimezoneOffset() * 60_000;
  return new Date(value.getTime() - offset).toISOString().slice(0, 16);
}

function playSound(key: SoundKey) {
  const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return;
  const context = new AudioContextClass();
  const patterns: Record<SoundKey, number[]> = {
    chime: [660, 880, 990], bell: [880], double: [740, 740], soft: [520, 620],
  };
  const notes = patterns[key];
  notes.forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = key === "soft" ? "sine" : "triangle";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, context.currentTime + index * 0.18);
    gain.gain.exponentialRampToValueAtTime(0.14, context.currentTime + index * 0.18 + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + index * 0.18 + 0.28);
    oscillator.connect(gain); gain.connect(context.destination);
    oscillator.start(context.currentTime + index * 0.18);
    oscillator.stop(context.currentTime + index * 0.18 + 0.3);
  });
  window.setTimeout(() => void context.close(), 1300);
}

export default function Home() {
  const [page, setPage] = useState<Page>("home");
  const [studentForm, setStudentForm] = useState<StudentForm>(emptyForm);
  const [studentErrors, setStudentErrors] = useState<Partial<Record<keyof StudentForm, string>>>({});
  const [success, setSuccess] = useState(false);
  const [selectedAdminAccount, setSelectedAdminAccount] = useState<AdminUsername | null>(null);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [setupKey, setSetupKey] = useState("");
  const [frankPassword, setFrankPassword] = useState("");
  const [carolinaPassword, setCarolinaPassword] = useState("");
  const [setupError, setSetupError] = useState("");
  const [editingStudent, setEditingStudent] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<StudentForm>(emptyForm);
  const [alarmStudent, setAlarmStudent] = useState<number | null>(null);
  const [alarmAt, setAlarmAt] = useState("");
  const [soundKey, setSoundKey] = useState<SoundKey>("chime");
  const [alarmNotice, setAlarmNotice] = useState("");

  const utils = trpc.useUtils();
  const setupStatus = trpc.admin.setupStatus.useQuery(undefined, { retry: false, refetchOnWindowFocus: true });
  const identity = trpc.admin.me.useQuery(undefined, { enabled: page === "admin", retry: false, refetchOnWindowFocus: true });
  const isAdmin = Boolean(identity.data);
  const studentsQuery = trpc.admin.listStudents.useQuery(undefined, { enabled: page === "admin" && isAdmin, refetchInterval: 5000, retry: false });
  const alarmsQuery = trpc.admin.listAlarms.useQuery(undefined, { enabled: page === "admin" && isAdmin, refetchInterval: 10_000, retry: false });
  const addStudent = trpc.students.submit.useMutation();
  const updateStudent = trpc.admin.updateStudent.useMutation();
  const setCompletion = trpc.admin.setStudentCompletion.useMutation();
  const deleteStudentMutation = trpc.admin.deleteStudent.useMutation();
  const saveAlarm = trpc.admin.saveAlarm.useMutation();
  const deleteAlarm = trpc.admin.deleteAlarm.useMutation();
  const initializeAdmins = trpc.admin.initialize.useMutation();
  const students = studentsQuery.data ?? [];
  const alarms = alarmsQuery.data ?? [];
  const alarmByStudent = useMemo(() => new Map(alarms.map(alarm => [alarm.studentId, alarm])), [alarms]);

  useEffect(() => {
    if (page !== "admin" || !isAdmin || !alarms.length) return;
    const check = () => {
      const now = Date.now();
      const due = alarms.filter(alarm => {
        if (!alarm.enabled) return false;
        const time = new Date(alarm.alarmAt).getTime();
        const key = `turnos-alarm:${alarm.id}:${time}`;
        if (time > now || now - time > 2 * 60_000) return false;
        try { return localStorage.getItem(key) !== "played"; } catch { return true; }
      });
      if (!due.length) return;
      due.forEach(alarm => {
        const time = new Date(alarm.alarmAt).getTime();
        try { localStorage.setItem(`turnos-alarm:${alarm.id}:${time}`, "played"); } catch { /* storage may be disabled */ }
        playSound(alarm.soundKey as SoundKey);
      });
      const names = due.map(alarm => students.find(student => student.id === alarm.studentId)?.fullName).filter(Boolean);
      const message = `Alarma de turno: ${names.join(", ") || "estudiante"}`;
      setAlarmNotice(message);
      toast(message);
      if ("Notification" in window && Notification.permission === "granted") new Notification("Turno programado", { body: message });
    };
    check();
    const timer = window.setInterval(check, 1500);
    return () => window.clearInterval(timer);
  }, [page, isAdmin, alarms, students]);

  const submitStudent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: typeof studentErrors = {};
    if (!isValidFullName(studentForm.fullName)) errors.fullName = "Escribe al menos nombre y apellido, usando letras y separadores válidos.";
    if (!isValidClassroom(studentForm.classroom)) errors.classroom = "Escribe un salón válido, por ejemplo 3.º B.";
    if (!isValidDate(studentForm.appointmentDate)) errors.appointmentDate = "Selecciona una fecha real y válida.";
    if (!isValidPhone(studentForm.phone)) errors.phone = "Ingresa entre 7 y 15 dígitos; puedes usar +, espacios, paréntesis, puntos o guiones.";
    if (!isValidTime(studentForm.appointmentTime)) errors.appointmentTime = "Selecciona una hora válida entre 00:00 y 23:59.";
    setStudentErrors(errors);
    if (Object.keys(errors).length) return;
    try {
      await addStudent.mutateAsync(studentForm);
      setSuccess(true); setStudentForm(emptyForm); setStudentErrors({});
    } catch (error) {
      setStudentErrors({ fullName: error instanceof Error ? error.message : "No se pudo guardar. Revisa los datos e inténtalo otra vez." });
    }
  };

  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setLoginError("");
    if (!selectedAdminAccount) { setLoginError("Primero elige la cuenta de Frank o Carolina."); return; }
    try {
      const response = await fetch("/api/auth/sign-in/username", {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: selectedAdminAccount, password, rememberMe: true }),
      });
      if (!response.ok) throw new Error("La cuenta o contraseña no es correcta.");
      setPassword("");
      await utils.admin.me.invalidate();
      const refreshedIdentity = await identity.refetch();
      if (!refreshedIdentity.data) setLoginError("No se pudo verificar la sesión. Verifica la cuenta y la contraseña.");
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "No se pudo iniciar sesión.");
    }
  };

  const setup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSetupError("");
    if (frankPassword.length < 12 || carolinaPassword.length < 12) { setSetupError("Cada contraseña debe tener al menos 12 caracteres."); return; }
    try {
      await initializeAdmins.mutateAsync({ setupKey, frankPassword, carolinaPassword });
      setSetupKey(""); setFrankPassword(""); setCarolinaPassword("");
      await setupStatus.refetch();
      toast.success("Cuentas administrativas creadas. Ya pueden ingresar.");
    } catch (error) { setSetupError(error instanceof Error ? error.message : "No se pudo activar la administración."); }
  };

  const startEdit = (student: (typeof students)[number]) => {
    setEditingStudent(student.id);
    setEditForm({ fullName: student.fullName, classroom: student.classroom, appointmentDate: student.appointmentDate, phone: student.phone, appointmentTime: student.appointmentTime });
  };

  const saveStudentEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (editingStudent === null) return;
    if (!isValidFullName(editForm.fullName) || !isValidClassroom(editForm.classroom) || !isValidDate(editForm.appointmentDate) || !isValidPhone(editForm.phone) || !isValidTime(editForm.appointmentTime)) { toast.error("Revisa nombre completo, salón, fecha, teléfono y hora antes de guardar."); return; }
    try {
      await updateStudent.mutateAsync({ id: editingStudent, values: editForm });
      setEditingStudent(null); await utils.admin.listStudents.invalidate(); toast.success("Registro actualizado.");
    } catch { toast.error("No se pudo actualizar el registro."); }
  };

  const toggleCompletion = async (student: (typeof students)[number]) => {
    try {
      const result = await setCompletion.mutateAsync({ id: student.id, completed: !student.completed });
      if (!result) throw new Error("El registro ya no existe.");
      await utils.admin.listStudents.invalidate();
      toast.success(result.completed ? `${student.fullName} marcado como atendido.` : `${student.fullName} vuelve a pendiente.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el estado del aspirante.");
    }
  };

  const confirmAndDeleteStudent = async (student: (typeof students)[number]) => {
    const confirmed = window.confirm(`¿Eliminar el registro de ${student.fullName}? Esta acción no se puede deshacer. También se eliminará su alarma, si tiene una.`);
    if (!confirmed) return;
    try {
      const result = await deleteStudentMutation.mutateAsync({ id: student.id });
      if (!result.success) throw new Error("El registro ya no existe o fue eliminado.");
      if (editingStudent === student.id) setEditingStudent(null);
      if (alarmStudent === student.id) setAlarmStudent(null);
      await Promise.all([utils.admin.listStudents.invalidate(), utils.admin.listAlarms.invalidate()]);
      toast.success(`Registro de ${student.fullName} eliminado.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo eliminar el registro.");
    }
  };

  const openAlarmEditor = (student: (typeof students)[number]) => {
    const existing = alarmByStudent.get(student.id);
    setAlarmStudent(student.id);
    setAlarmAt(existing ? localDateTimeValue(new Date(existing.alarmAt)) : localDateTimeValue(new Date(`${student.appointmentDate}T${student.appointmentTime}:00`)));
    setSoundKey((existing?.soundKey as SoundKey) || "chime");
  };

  const saveAlarmForStudent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (alarmStudent === null || !alarmAt) { toast.error("Selecciona fecha y hora para la alarma."); return; }
    const date = new Date(alarmAt);
    if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) { toast.error("La alarma debe estar programada para una fecha y hora futuras."); return; }
    try {
      await saveAlarm.mutateAsync({ studentId: alarmStudent, alarmAt: date.toISOString(), soundKey, enabled: true });
      await utils.admin.listAlarms.invalidate(); setAlarmStudent(null); toast.success("Alarma guardada.");
    } catch { toast.error("No se pudo guardar la alarma."); }
  };

  const enableNotifications = async () => {
    if (!("Notification" in window)) { toast.error("Este navegador no admite notificaciones."); return; }
    const permission = await Notification.requestPermission();
    if (permission === "granted") toast.success("Notificaciones activadas para esta página.");
    else toast("El navegador no concedió permiso para las notificaciones.");
  };

  const signOut = async () => {
    try {
      const response = await fetch("/api/auth/sign-out", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (!response.ok) throw new Error("No se pudo cerrar la sesión. Inténtalo de nuevo.");
      await utils.admin.me.invalidate();
      const refreshedIdentity = await identity.refetch();
      if (refreshedIdentity.data) throw new Error("La sesión sigue activa. Inténtalo de nuevo.");
      await Promise.all([utils.admin.me.reset(), utils.admin.listStudents.reset(), utils.admin.listAlarms.reset()]);
      setSelectedAdminAccount(null); setPassword(""); setLoginError(""); setPage("home");
      toast.success("Sesión cerrada. Al volver al panel podrás elegir una cuenta.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cerrar la sesión.");
    }
  };

  const exportExcel = async () => {
    try {
      const response = await fetch("/api/admin/export.xlsx", { credentials: "include" });
      if (!response.ok) throw new Error("No se pudo descargar el archivo. Inicia sesión otra vez.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a"); link.href = url; link.download = "registro-de-turnos.xlsx"; link.click();
      URL.revokeObjectURL(url);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Error al exportar."); }
  };

  type FieldHints = { help?: string; placeholder?: string; maxLength?: number; inputMode?: "tel"; autoComplete?: string };
  const field = (label: string, name: keyof StudentForm, type: string, hints: FieldHints = {}) => (
    <label className="field" key={name}>
      <span>{label}<b aria-hidden="true"> *</b></span>
      <input type={type} required value={studentForm[name]} placeholder={hints.placeholder} maxLength={hints.maxLength} inputMode={hints.inputMode} autoComplete={hints.autoComplete} onChange={event => setStudentForm({ ...studentForm, [name]: event.target.value })} aria-invalid={Boolean(studentErrors[name])} aria-describedby={[hints.help ? `hint-${name}` : null, studentErrors[name] ? `error-${name}` : null].filter(Boolean).join(" ") || undefined} />
      {hints.help && <small id={`hint-${name}`}>{hints.help}</small>}
      {studentErrors[name] && <small id={`error-${name}`} className="field-error" role="alert">{studentErrors[name]}</small>}
    </label>
  );

  const backButton = <button className="back-button" onClick={() => { setPage("home"); setSuccess(false); setLoginError(""); setPassword(""); setSelectedAdminAccount(null); setSetupError(""); }}><ArrowLeft size={17} /> Volver al inicio</button>;

  return (
    <div className="site-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setPage("home")} aria-label="Ir al inicio"><span className="brand-mark"><CalendarDays size={20} /></span><span>Turnos<span className="brand-light"> escolares</span></span></button>
        <div className="topbar-note"><ShieldCheck size={16} /> Registro sencillo · acceso privado</div>
      </header>

      {page === "home" && <main className="welcome-layout">
        <section className="welcome-copy">
          <span className="eyebrow">ORGANIZACIÓN CLARA, PASO A PASO</span>
          <h1>Tu turno, <span>bien organizado.</span></h1>
          <p>Consulta los datos de tu cita, envía tu registro de forma segura y deja que el equipo de administración mantenga todo al día.</p>
          <div className="welcome-actions">
            <button className="primary-button" onClick={() => { setSuccess(false); setPage("student"); }}><GraduationCap size={19} /> Soy estudiante</button>
            <button className="secondary-button" onClick={() => { setSelectedAdminAccount(null); setPassword(""); setLoginError(""); setPage("admin"); }}><LockKeyhole size={18} /> Acceso de administración</button>
          </div>
          <div className="welcome-footnote"><ShieldCheck size={17} /><span>La información enviada solo puede ser consultada por las personas administradoras.</span></div>
        </section>
        <aside className="welcome-card">
          <div className="card-orbit orbit-one" /><div className="card-orbit orbit-two" />
          <div className="welcome-illustration"><div className="calendar-page"><div className="calendar-top"><i /><i /><i /><span>MI TURNO</span></div><div className="calendar-date">15</div><div className="calendar-lines"><i /><i /><i /></div><div className="calendar-check"><CheckCircle2 size={23} /></div></div></div>
          <div className="welcome-card-text"><span>TODO EN SU LUGAR</span><h2>Un registro rápido.<br />Un equipo preparado.</h2><p>Nombre, salón, fecha, teléfono y hora.</p></div>
          <div className="floating-note"><span className="floating-icon"><Users size={18} /></span><span><strong>Acceso separado</strong><small>Estudiante / administrador</small></span></div>
        </aside>
      </main>}

      {page === "student" && <main className="form-page">
        {backButton}
        <section className="form-card">
          <div className="section-icon"><GraduationCap size={23} /></div>
          <span className="eyebrow">REGISTRO DE ASPIRANTE</span>
          <h1>Completa tus datos para confirmar tu entrevista</h1>
          <p className="section-description">Escribe la información tal como te la asignaron. Los campos con asterisco son obligatorios.</p>
          {success ? <div className="success-panel"><CheckCircle2 size={30} /><h2>¡Tu registro quedó guardado!</h2><p>La información se envió correctamente al equipo de administración.</p><button className="primary-button" onClick={() => { setSuccess(false); setPage("home"); }}>Volver al inicio</button><button className="text-button" onClick={() => setSuccess(false)}>Ingresar otro registro</button></div> : <form className="form-grid" onSubmit={submitStudent} noValidate>
            {field("Nombre Completo", "fullName", "text", { placeholder: "Ej. María López García", maxLength: 200, autoComplete: "name", help: "Escribe al menos nombre y apellido." })}
            {field("Salón", "classroom", "text", { placeholder: "Ej.: Ciénaga Grande Sur 205", maxLength: 100, help: "Escribe el salón que te asignaron." })}
            {field("Fecha de Entrevista", "appointmentDate", "date", { placeholder: "dd/mm/aaaa", help: "Formato dd/mm/aaaa. Ej.: 28/02/2027. Elige una fecha real en el calendario." })}
            {field("Número de Teléfono", "phone", "tel", { placeholder: "Ej. 300 123 4567", maxLength: 32, inputMode: "tel", autoComplete: "tel", help: "Usa entre 7 y 15 dígitos; se valida el formato, no si la línea está activa." })}
            {field("Hora de Entrevista", "appointmentTime", "time", { placeholder: "Selecciona una hora", help: "Selecciona la hora asignada. Ej.: 09:30 (formato de 24 horas)." })}
            {studentErrors.fullName && !studentErrors.phone && <p className="form-alert" role="alert">{studentErrors.fullName}</p>}
            <div className="form-submit"><button type="submit" className="primary-button" disabled={addStudent.isPending}>{addStudent.isPending ? "Registrando…" : "Registrar Datos"}</button><small>Solo los administradores pueden ver estos datos.</small></div>
          </form>}
        </section>
      </main>}

      {page === "admin" && <main className="admin-page">
        {backButton}
        {identity.isLoading ? <section className="form-card compact"><div className="loader" /><p>Comprobando acceso seguro…</p></section> : isAdmin ? <section className="dashboard">
          <div className="dashboard-heading"><div><span className="eyebrow">PANEL PRIVADO</span><h1>Hola, {identity.data?.name}</h1><p>Los registros se actualizan automáticamente cada pocos segundos.</p></div><button className="outline-button" onClick={signOut}>Cerrar sesión</button></div>
          <div className="dashboard-toolbar"><div className="stats-card"><span className="stat-icon"><Users size={20} /></span><span><strong>{students.length}</strong><small>registros recibidos</small></span></div><div className="toolbar-actions"><button className="outline-button" onClick={enableNotifications}><Bell size={17} /> Activar avisos</button><button className="primary-button small-button" onClick={exportExcel} disabled={!students.length}><Download size={17} /> Descargar Excel</button></div></div>
          {alarmNotice && <div className="alarm-alert"><Bell size={19} /><span>{alarmNotice}</span><button onClick={() => setAlarmNotice("")}>Entendido</button></div>}
          <div className="table-card"><div className="table-heading"><div><h2>Registros de estudiantes</h2><p>Solo Frank y Carolina pueden ver y editar esta lista.</p></div><span className="live-badge"><i /> Actualización automática</span></div>
            {studentsQuery.isLoading ? <div className="empty-state">Cargando registros…</div> : students.length === 0 ? <div className="empty-state"><Users size={32} /><strong>Aún no hay registros</strong><span>Cuando un estudiante envíe el formulario, aparecerá aquí.</span></div> : <div className="table-scroll"><table>
              <thead><tr><th>Nombre completo</th><th>Salón</th><th>Fecha</th><th>Teléfono</th><th>Hora</th><th>Estado</th><th>Alarma</th><th>Acciones</th></tr></thead>
              <tbody>{students.map(student => {
                const alarm = alarmByStudent.get(student.id);
                return <tr key={student.id} className={student.completed ? "completed-row" : undefined}>
                  {editingStudent === student.id ? <td colSpan={8}><form className="edit-grid" onSubmit={saveStudentEdit}><input aria-label="Nombre completo" value={editForm.fullName} onChange={e => setEditForm({ ...editForm, fullName: e.target.value })} required /><input aria-label="Salón" value={editForm.classroom} onChange={e => setEditForm({ ...editForm, classroom: e.target.value })} required /><input aria-label="Fecha" type="date" value={editForm.appointmentDate} onChange={e => setEditForm({ ...editForm, appointmentDate: e.target.value })} required /><input aria-label="Teléfono" value={editForm.phone} onChange={e => setEditForm({ ...editForm, phone: e.target.value })} required /><input aria-label="Hora" type="time" value={editForm.appointmentTime} onChange={e => setEditForm({ ...editForm, appointmentTime: e.target.value })} required /><button className="primary-button tiny-button" type="submit" disabled={updateStudent.isPending}>Guardar</button><button className="text-button" type="button" onClick={() => setEditingStudent(null)}>Cancelar</button></form></td> : <>
                    <td><strong>{student.fullName}</strong></td><td>{student.classroom}</td><td>{student.appointmentDate}</td><td>{student.phone}</td><td>{student.appointmentTime}</td>
                    <td><button type="button" className={`completion-button ${student.completed ? "is-complete" : ""}`} aria-pressed={student.completed} aria-label={`${student.completed ? "Marcar como pendiente" : "Marcar como atendido"}: ${student.fullName}`} title={student.completed ? "Marcar como pendiente" : "Marcar como atendido"} disabled={setCompletion.isPending || deleteStudentMutation.isPending} onClick={() => void toggleCompletion(student)}><Check size={15} /><span>{student.completed ? "Atendido" : "Marcar hecho"}</span></button></td>
                    <td>{alarm?.enabled ? <span className="alarm-status"><Bell size={14} /> {new Date(alarm.alarmAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</span> : <span className="muted">Sin alarma</span>}</td>
                    <td><div className="row-actions"><button className="icon-button" title="Editar registro" aria-label={`Editar ${student.fullName}`} onClick={() => startEdit(student)}><Pencil size={16} /></button><button className="alarm-button" onClick={() => openAlarmEditor(student)}>{alarm ? "Editar alarma" : "Crear alarma"}</button><button className="icon-button danger-icon-button" title="Eliminar registro" aria-label={`Eliminar ${student.fullName}`} disabled={deleteStudentMutation.isPending} onClick={() => void confirmAndDeleteStudent(student)}><Trash2 size={16} /></button></div></td>
                  </>}
                  {alarmStudent === student.id && editingStudent !== student.id && <td className="alarm-editor-cell" colSpan={8}><form className="alarm-editor" onSubmit={saveAlarmForStudent}><div><strong>Alarma para {student.fullName}</strong><small>La alarma usa la fecha y hora local de este navegador.</small></div><label>Fecha y hora<input type="datetime-local" required value={alarmAt} onChange={e => setAlarmAt(e.target.value)} /></label><label>Sonido<select value={soundKey} onChange={e => setSoundKey(e.target.value as SoundKey)}>{sounds.map(sound => <option key={sound.key} value={sound.key}>{sound.label}</option>)}</select></label><button className="outline-button tiny-button" type="button" onClick={() => playSound(soundKey)}>Probar sonido</button><button className="primary-button tiny-button" type="submit" disabled={saveAlarm.isPending}>Guardar alarma</button><button className="text-button" type="button" onClick={() => setAlarmStudent(null)}>Cancelar</button>{alarm && <button className="danger-text" type="button" onClick={async () => { await deleteAlarm.mutateAsync({ studentId: student.id }); await utils.admin.listAlarms.invalidate(); setAlarmStudent(null); toast.success("Alarma eliminada."); }}>Eliminar</button>}</form></td>}
                </tr>;
              })}</tbody>
            </table></div>}
          </div>
          <p className="privacy-note"><LockKeyhole size={15} /> Los datos de los estudiantes solo se entregan a sesiones administrativas válidas.</p>
          <p className="alarm-note">Las alarmas reproducen el sonido mientras el panel y el navegador estén abiertos. Activa los avisos del navegador para ver notificaciones en pantalla.</p>
        </section> : <section className="form-card admin-access">
          <div className="section-icon"><LockKeyhole size={22} /></div><span className="eyebrow">ACCESO RESTRINGIDO</span><h1>Administración</h1><p className="section-description">Primero elige una cuenta y luego ingresa su contraseña. Esta área es exclusiva para Frank y Carolina.</p>
          {setupStatus.isLoading ? <div className="empty-state">Verificando las cuentas administrativas…</div> : setupStatus.isError ? <div className="account-picker"><p role="alert" className="field-error">No se pudo verificar la configuración de las cuentas.</p><button type="button" className="outline-button" onClick={() => void setupStatus.refetch()}>Reintentar</button></div> : !setupStatus.data?.configured ? <div className="setup-box"><div className="setup-title"><ShieldCheck size={19} /><strong>Primera configuración</strong></div><p>Activa las dos cuentas una sola vez. Usa la clave de activación configurada (mínimo 24 caracteres) y elige contraseñas personales de al menos 12 caracteres. No uses la misma contraseña en ambas cuentas.</p><form className="stack-form" onSubmit={setup}><label className="field"><span>Clave de activación inicial</span><input type="password" autoComplete="off" value={setupKey} onChange={e => setSetupKey(e.target.value)} required minLength={24} /></label><label className="field"><span>Contraseña para Frank</span><input type="password" autoComplete="new-password" value={frankPassword} onChange={e => setFrankPassword(e.target.value)} required minLength={12} maxLength={128} /></label><label className="field"><span>Contraseña para Carolina</span><input type="password" autoComplete="new-password" value={carolinaPassword} onChange={e => setCarolinaPassword(e.target.value)} required minLength={12} maxLength={128} /></label>{setupError && <p className="field-error" role="alert">{setupError}</p>}<button className="primary-button" disabled={initializeAdmins.isPending}>{initializeAdmins.isPending ? "Activando…" : "Crear cuentas administrativas"}</button></form></div> : selectedAdminAccount === null ? <div className="account-picker" role="group" aria-label="Elige la cuenta de administrador"><p className="account-picker-copy">¿Quién va a iniciar sesión?</p><div className="account-choices"><button type="button" className="account-choice" onClick={() => { setSelectedAdminAccount("frank"); setLoginError(""); }}><span className="account-choice-icon"><UserRound size={20} /></span><span><strong>Frank Marquez</strong><small>Cuenta de administrador</small></span><span className="account-choice-action">Elegir</span></button><button type="button" className="account-choice" onClick={() => { setSelectedAdminAccount("carolina"); setLoginError(""); }}><span className="account-choice-icon"><UserRound size={20} /></span><span><strong>Carolina</strong><small>Cuenta de administradora</small></span><span className="account-choice-action">Elegir</span></button></div></div> : <form className="stack-form" onSubmit={login}><div className="selected-account"><span className="account-choice-icon"><UserRound size={19} /></span><span className="selected-account-details"><small>INICIANDO SESIÓN COMO</small><strong>{selectedAdminAccount === "frank" ? "Frank Marquez" : "Carolina"}</strong></span><button type="button" className="text-button" onClick={() => { setSelectedAdminAccount(null); setPassword(""); setLoginError(""); }}>Cambiar cuenta</button></div><label className="field"><span>Contraseña</span><input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label>{loginError && <p className="field-error" role="alert">{loginError}</p>}<button className="primary-button" disabled={!setupStatus.data?.configured || identity.isFetching}>{identity.isFetching ? "Ingresando…" : "Entrar al panel"}</button><p className="secure-hint"><LockKeyhole size={15} /> Los datos administrativos no son visibles para estudiantes.</p></form>}
        </section>}
      </main>}
      <footer className="site-footer"><span>Registro de turnos escolares</span><span>Acceso organizado y responsable</span></footer>
    </div>
  );
}
