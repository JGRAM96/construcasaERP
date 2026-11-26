"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  type ReactNode,
} from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import { TextStyle, FontSize } from "@tiptap/extension-text-style";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  List,
  ListOrdered,
} from "lucide-react";

export type ContractTemplateRichEditorHandle = {
  insertVariable: (fullPath: string) => void;
};

type Props = {
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  /** Borde de advertencia (p. ej. variables faltantes en vista previa) */
  hasWarning?: boolean;
};

const FONT_SIZES = ["12px", "14px", "16px", "18px", "24px"] as const;

function ToolbarButton({
  onClick,
  active,
  disabled,
  title,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border text-slate-700 transition-colors disabled:opacity-40 ${
        active
          ? "border-tuvia-primary/50 bg-tuvia-primary/10 text-tuvia-primary"
          : "border-slate-200 bg-white hover:bg-slate-50"
      }`}
    >
      {children}
    </button>
  );
}

function getCurrentFontSize(editor: Editor): string {
  const attrs = editor.getAttributes("textStyle");
  const fs = attrs.fontSize as string | undefined;
  if (fs && FONT_SIZES.includes(fs as (typeof FONT_SIZES)[number])) return fs;
  return "14px";
}

export const ContractTemplateRichEditor = forwardRef<
  ContractTemplateRichEditorHandle,
  Props
>(function ContractTemplateRichEditor(
  {
    value,
    onChange,
    disabled = false,
    placeholder = "Escribe el contrato y usa variables como {{worker.name}}…",
    className = "",
    hasWarning = false,
  },
  ref
) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: false,
        bulletList: { HTMLAttributes: { class: "list-disc pl-6 my-2" } },
        orderedList: { HTMLAttributes: { class: "list-decimal pl-6 my-2" } },
      }),
      TextStyle,
      FontSize,
      TextAlign.configure({
        types: ["paragraph"],
      }),
      Placeholder.configure({
        placeholder,
        emptyEditorClass: "is-editor-empty",
      }),
    ],
    content: value || "<p></p>",
    editable: !disabled,
    editorProps: {
      attributes: {
        class:
          "contract-template-rich-editor__content min-h-[280px] w-full px-3 py-3 text-[13px] leading-relaxed text-slate-900 focus:outline-none",
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
  }, [editor, disabled]);

  /** Sincronizar valor externo (carga de plantilla) sin bucles con el tipeo local */
  useEffect(() => {
    if (!editor) return;
    const current = editor.getHTML();
    if (value === current) return;
    editor.commands.setContent(value || "<p></p>", { emitUpdate: false });
  }, [value, editor]);

  useImperativeHandle(
    ref,
    () => ({
      insertVariable: (fullPath: string) => {
        if (!editor) return;
        const snippet = `{{${fullPath}}}`;
        editor.chain().focus().insertContent(snippet).run();
      },
    }),
    [editor]
  );

  if (!editor) {
    return (
      <div
        className={`min-h-[320px] animate-pulse rounded-lg bg-slate-100 ${className}`}
        aria-hidden
      />
    );
  }

  const fontSize = getCurrentFontSize(editor);

  return (
    <div
      className={`flex min-h-[320px] flex-col overflow-hidden rounded-lg bg-white ${hasWarning ? "ring-2 ring-amber-400 border border-amber-300" : "border border-slate-200"} ${className}`}
    >
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2 py-2">
        <ToolbarButton
          title="Negrita"
          disabled={disabled}
          active={editor.isActive("bold")}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="h-4 w-4" strokeWidth={2.5} />
        </ToolbarButton>
        <ToolbarButton
          title="Cursiva"
          disabled={disabled}
          active={editor.isActive("italic")}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="h-4 w-4" />
        </ToolbarButton>

        <span className="mx-1 h-6 w-px bg-slate-200" aria-hidden />

        <ToolbarButton
          title="Lista con viñetas"
          disabled={disabled}
          active={editor.isActive("bulletList")}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          title="Lista numerada"
          disabled={disabled}
          active={editor.isActive("orderedList")}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="h-4 w-4" />
        </ToolbarButton>

        <span className="mx-1 h-6 w-px bg-slate-200" aria-hidden />

        <ToolbarButton
          title="Alinear izquierda"
          disabled={disabled}
          active={editor.isActive({ textAlign: "left" })}
          onClick={() => editor.chain().focus().setTextAlign("left").run()}
        >
          <AlignLeft className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          title="Centrar"
          disabled={disabled}
          active={editor.isActive({ textAlign: "center" })}
          onClick={() => editor.chain().focus().setTextAlign("center").run()}
        >
          <AlignCenter className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          title="Alinear derecha"
          disabled={disabled}
          active={editor.isActive({ textAlign: "right" })}
          onClick={() => editor.chain().focus().setTextAlign("right").run()}
        >
          <AlignRight className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          title="Justificar"
          disabled={disabled}
          active={editor.isActive({ textAlign: "justify" })}
          onClick={() => editor.chain().focus().setTextAlign("justify").run()}
        >
          <AlignJustify className="h-4 w-4" />
        </ToolbarButton>

        <span className="mx-1 h-6 w-px bg-slate-200" aria-hidden />

        <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-600">
          <span className="whitespace-nowrap">Tamaño</span>
          <select
            disabled={disabled}
            value={fontSize}
            onChange={(e) => {
              const next = e.target.value;
              editor.chain().focus().setFontSize(next).run();
            }}
            className="max-w-[100px] rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-tuvia-primary/30 disabled:opacity-50"
          >
            {FONT_SIZES.map((sz) => (
              <option key={sz} value={sz}>
                {sz.replace("px", " px")}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="relative min-h-0 flex-1 overflow-auto">
        <EditorContent editor={editor} className="contract-template-rich-editor h-full" />
      </div>
    </div>
  );
});
