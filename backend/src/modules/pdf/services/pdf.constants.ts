import path from "path";

export const TEMPLATES_DIR =
  process.env.TEMPLATES_DIR ?? path.join(process.cwd(), "templates");
