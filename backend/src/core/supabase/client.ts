/**
 * Cliente Supabase compartido
 * Usado por auth, storage y otros módulos
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL ?? '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

if (!supabaseUrl || !supabaseServiceKey) {
  console.warn(
    '[Supabase] SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY no configurados; Storage y Auth no funcionarán correctamente'
  );
}

export const supabase = createClient(supabaseUrl, supabaseServiceKey);
