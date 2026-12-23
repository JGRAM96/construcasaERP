/**
 * Se importa justo después de dotenv y antes que el resto de la app:
 * si falta configuración, el proceso termina con un mensaje claro.
 */
import { validateStartupEnv } from "./authConfig";

const { errors, warnings } = validateStartupEnv();
for (const w of warnings) console.warn(`[configuración] Aviso: ${w}`);
if (errors.length > 0) {
  console.error("[configuración] El sistema no puede arrancar:");
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
