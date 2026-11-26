/**
 * Alerta en tiempo (casi) real para el equipo. Sustituir por Slack/pager en producción.
 */
export function sendAdminAlert(message: string): void {
  console.log("[ADMIN ALERT]", message);
}
