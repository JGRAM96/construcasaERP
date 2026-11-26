/**
 * AI Text Improvement Service
 * Usa OpenAI solo para mejorar la redacción, NO para generar cláusulas legales
 */

import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

/**
 * Mejora la redacción de un texto manteniendo el contenido legal intacto
 * Solo se usa para pulir la redacción, no para crear contenido legal
 */
export async function improveWording(text: string): Promise<string> {
  if (!process.env.OPENAI_API_KEY) {
    console.warn('OPENAI_API_KEY no configurada. Se devuelve el texto original.');
    return text;
  }

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `Eres un asistente que mejora la redacción de textos legales en español (México).
Tu tarea es ÚNICAMENTE mejorar la claridad, gramática y fluidez del texto.
NO debes cambiar el significado legal, agregar cláusulas nuevas ni modificar términos jurídicos.
Mantén el formato y estructura del documento. Responde solo con el texto mejorado.`,
        },
        {
          role: 'user',
          content: text,
        },
      ],
      temperature: 0.3,
    });

    const improved = response.choices[0]?.message?.content;
    return improved?.trim() ?? text;
  } catch (error) {
    console.error('Error en mejora de redacción con AI:', error);
    return text; // Fallback al texto original en caso de error
  }
}
